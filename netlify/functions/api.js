/**
 * Netlify Functions router for Lyric Studio API.
 * Paths (after redirect): /.netlify/functions/api/<splat>
 *   health
 *   structure
 *   transcribe/start | poll | align | finish
 */
const Busboy = require("busboy");
const ash = require("../../lib/audioshake");

// Structure LLM helpers — light copies from server.js
function heuristicStructure(lines) {
  const cues = (lines || [])
    .map((l, i) => ({
      i,
      text: String(l.text || "").trim(),
      start: Number(l.start) || 0,
      end: Number(l.end) || 0,
    }))
    .filter((l) => l.text)
    .sort((a, b) => a.start - b.start);
  if (!cues.length) return [];

  const duration = Math.max(...cues.map((c) => c.end), 1);
  const sections = [];
  const step = Math.max(duration / 4, 20);
  const labels = ["intro", "verse", "chorus", "verse", "chorus", "bridge", "outro"];
  let t = 0;
  let li = 0;
  while (t < duration - 0.5 && li < labels.length) {
    const end = Math.min(duration, t + step);
    sections.push({
      label: labels[li % labels.length],
      start: Math.round(t * 100) / 100,
      end: Math.round(end * 100) / 100,
      confidence: 0.4,
    });
    t = end;
    li += 1;
  }
  if (sections.length) sections[sections.length - 1].end = Math.round(duration * 100) / 100;
  return sections;
}

function extractJsonObject(text) {
  const s = String(text || "");
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch {
    return null;
  }
}

function buildStructurePrompt(lines, title) {
  const rows = (lines || [])
    .slice(0, 80)
    .map((l, i) => `${i + 1}. [${Number(l.start).toFixed(1)}-${Number(l.end).toFixed(1)}] ${l.text}`)
    .join("\n");
  return `Label song sections for a lyric video. Title: ${title || "Unknown"}\nLines:\n${rows}\n\nReturn ONLY JSON: {"sections":[{"label":"verse|chorus|bridge|intro|outro|hook|prechorus","start":0,"end":10,"confidence":0.8}]}`;
}

async function structureViaGroq(prompt) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || "llama-3.1-8b-instant",
      messages: [
        { role: "system", content: "Return only valid JSON." },
        { role: "user", content: prompt },
      ],
      temperature: 0.2,
    }),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}`);
  const data = await res.json();
  const content = data.choices?.[0]?.message?.content || "";
  const parsed = extractJsonObject(content);
  return parsed ? { parsed, source: "groq" } : null;
}

async function structureViaXai(prompt) {
  const key = process.env.XAI_API_KEY;
  if (!key) return null;
  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.XAI_MODEL || "grok-4-1-fast-non-reasoning",
      messages: [
        { role: "system", content: "Return only valid JSON." },
        { role: "user", content: prompt },
      ],
      temperature: 0.2,
    }),
  });
  if (!res.ok) throw new Error(`xAI ${res.status}`);
  const data = await res.json();
  const content = data.choices?.[0]?.message?.content || "";
  const parsed = extractJsonObject(content);
  return parsed ? { parsed, source: "xai" } : null;
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Accept",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    },
    body: JSON.stringify(body),
  };
}

function headerMap(event) {
  const headers = event.headers || {};
  const h = {};
  Object.keys(headers).forEach((k) => {
    h[String(k).toLowerCase()] = headers[k];
  });
  return h;
}

/**
 * Resolve API subpath after Netlify rewrite.
 * Redirect is always `/.netlify/functions/api` (no trailing segments),
 * so we prefer the *original* URL from rawUrl / forwarded headers.
 */
function getPath(event) {
  const h = headerMap(event);
  const candidates = [];

  // 1) Explicit client path (most reliable through Netlify rewrites)
  const qs = event.queryStringParameters || {};
  if (qs.__path || qs.path) {
    candidates.push(String(qs.__path || qs.path));
  }

  // 2) Full original URL
  if (event.rawUrl) {
    try {
      candidates.push(new URL(event.rawUrl).pathname);
    } catch (_) {}
  }

  // 3) Common proxy / CDN headers
  for (const key of [
    "x-forwarded-uri",
    "x-original-uri",
    "x-rewrite-url",
    "x-netlify-original-pathname",
  ]) {
    if (h[key]) candidates.push(String(h[key]).split("?")[0]);
  }

  // 4) event.path / rawPath (may already be rewritten to /.netlify/functions/api)
  if (event.path) candidates.push(String(event.path));
  if (event.rawPath) candidates.push(String(event.rawPath));

  const normalize = (raw) => {
    let p = String(raw || "").split("?")[0];
    // Strip host if a full path somehow includes it
    p = p.replace(/^https?:\/\/[^/]+/i, "");
    p = p.replace(/^\/\.netlify\/functions\/api\/?/, "/");
    p = p.replace(/^\/api\/?/, "/");
    if (!p.startsWith("/")) p = "/" + p;
    p = p.replace(/\/+$/, "") || "/";
    // Ignore pure function root
    if (p === "/" || p === "/api") return null;
    return p;
  };

  for (const c of candidates) {
    const n = normalize(c);
    if (n && n !== "/") return n;
  }

  // Health at bare /api
  return "/";
}

function bodyBuffer(event) {
  if (event.body == null || event.body === "") {
    return Buffer.alloc(0);
  }
  if (Buffer.isBuffer(event.body)) return event.body;
  if (event.isBase64Encoded) {
    return Buffer.from(String(event.body), "base64");
  }
  // Some runtimes send binary as latin1 string when not base64-flagged
  return Buffer.from(String(event.body), "latin1");
}

function parseMultipart(event) {
  return new Promise((resolve, reject) => {
    const h = headerMap(event);
    const ct = h["content-type"] || "";
    if (!ct || !String(ct).toLowerCase().includes("multipart/form-data")) {
      return reject(new Error("Expected multipart/form-data"));
    }

    const bb = Busboy({
      headers: { "content-type": ct },
      limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    });
    const result = { file: null, fields: {} };
    let fileTooBig = false;

    bb.on("file", (_name, file, info) => {
      const chunks = [];
      file.on("data", (d) => chunks.push(d));
      file.on("limit", () => {
        fileTooBig = true;
      });
      file.on("end", () => {
        const filename =
          (info && (info.filename || info.fileName)) || "track.mp3";
        const mimeType =
          (info && (info.mimeType || info.mime)) || "audio/mpeg";
        result.file = {
          buffer: Buffer.concat(chunks),
          filename,
          mimeType,
        };
      });
    });
    bb.on("field", (name, val) => {
      result.fields[name] = val;
    });
    bb.on("error", reject);
    bb.on("finish", () => {
      if (fileTooBig) {
        reject(
          new Error(
            "File too large for Netlify (max ~6MB on free tier). Try a shorter clip, Demo mode, or import SRT/.vls."
          )
        );
      } else resolve(result);
    });

    const buf = bodyBuffer(event);
    if (!buf.length) {
      return reject(
        new Error(
          "Empty upload body. File may exceed Netlify’s request size limit (~6MB free)."
        )
      );
    }
    bb.end(buf);
  });
}

/** JSON body with base64 file — more reliable than multipart on some hosts */
function parseJsonUpload(event) {
  const body = parseJsonBody(event);
  if (!body || (!body.data && !body.fileBase64 && !body.audioBase64)) {
    return null;
  }
  const b64 = String(body.data || body.fileBase64 || body.audioBase64 || "");
  const cleaned = b64.replace(/^data:[^;]+;base64,/, "").replace(/\s/g, "");
  if (!cleaned) return null;
  let buffer;
  try {
    buffer = Buffer.from(cleaned, "base64");
  } catch {
    throw new Error("Invalid base64 audio payload");
  }
  if (!buffer.length) throw new Error("Empty audio payload");
  return {
    file: {
      buffer,
      filename: body.filename || body.name || "track.mp3",
      mimeType: body.mimeType || body.type || "audio/mpeg",
    },
    fields: body,
  };
}

async function parseUpload(event) {
  const h = headerMap(event);
  const ct = String(h["content-type"] || "").toLowerCase();
  if (ct.includes("application/json")) {
    const parsed = parseJsonUpload(event);
    if (!parsed || !parsed.file) {
      throw new Error("JSON upload requires { filename, mimeType, data: base64 }");
    }
    return parsed;
  }
  return parseMultipart(event);
}

function parseJsonBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, "base64").toString("utf8")
    : event.body;
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}

async function handleHealth() {
  // Key may come from Netlify env OR the packaged fallback in lib/audioshake.js
  const key = String(ash.API_KEY || process.env.AUDIOSHAKE_API_KEY || "").trim();
  return json(200, {
    ok: true,
    runtime: "netlify",
    hasAudioShakeKey: Boolean(key),
  });
}

async function handleStructure(event) {
  const body = parseJsonBody(event);
  const lines = body.lines || [];
  const title = body.title || "";
  if (!Array.isArray(lines) || !lines.length) {
    return json(400, { ok: false, error: "lines[] required" });
  }
  const prompt = buildStructurePrompt(lines, title);
  let result = null;
  const errors = [];
  for (const fn of [structureViaXai, structureViaGroq]) {
    try {
      result = await fn(prompt);
      if (result && result.parsed) break;
    } catch (err) {
      errors.push(String(err.message || err));
      result = null;
    }
  }
  let sections = [];
  let source = "heuristic";
  if (result && result.parsed) {
    const raw = result.parsed.sections || result.parsed;
    if (Array.isArray(raw)) {
      sections = raw
        .map((s) => ({
          label: String(s.label || s.type || "verse").toLowerCase(),
          start: Number(s.start) || 0,
          end: Number(s.end) || 0,
          confidence: s.confidence != null ? Number(s.confidence) : 0.75,
        }))
        .filter((s) => s.end > s.start);
      source = result.source;
    }
  }
  if (!sections.length) {
    sections = heuristicStructure(lines);
    source = "heuristic";
  }
  return json(200, {
    ok: true,
    source,
    sections,
    note:
      source === "heuristic"
        ? "Local structure analysis (LLM unavailable or empty)"
        : `Labeled via ${source}`,
    errors: errors.length ? errors : undefined,
  });
}

async function handleTranscribeStart(event) {
  // Prefer Netlify env; otherwise use packaged key in lib/audioshake.js
  const key = String(ash.API_KEY || process.env.AUDIOSHAKE_API_KEY || "").trim();
  if (!key) {
    return json(500, {
      ok: false,
      error:
        "No AudioShake API key available. Set AUDIOSHAKE_API_KEY in Netlify env, or package a key in lib/audioshake.js.",
    });
  }
  const { file } = await parseUpload(event);
  if (!file || !file.buffer || !file.buffer.length) {
    return json(400, { ok: false, error: "No file uploaded. Drop an MP3." });
  }
  if (file.buffer.length > 5.5 * 1024 * 1024) {
    return json(413, {
      ok: false,
      error:
        "File too large for Netlify free tier (~6MB max). Use a shorter clip, Demo mode, or import SRT / .vls.",
      bytes: file.buffer.length,
    });
  }
  const asset = await ash.uploadAsset(
    file.buffer,
    file.filename,
    file.mimeType
  );
  const taskA = await ash.createTask(asset.id, [
    { model: "transcription", formats: ["json", "txt"] },
  ]);
  return json(200, {
    ok: true,
    assetId: asset.id,
    taskAId: taskA.id,
    filename: file.filename,
  });
}

async function handleTranscribePoll(event) {
  const qs = event.queryStringParameters || {};
  const taskId = String(qs.taskId || "").trim();
  if (!taskId) return json(400, { ok: false, error: "taskId required" });
  const task = await ash.getTask(taskId);
  const statuses = (task.targets || []).map((t) => t.status || "unknown");
  const done =
    statuses.length > 0 &&
    statuses.every((s) => s === "completed" || s === "error");
  const errored = statuses.some((s) => s === "error");
  return json(200, {
    ok: true,
    taskId,
    done,
    errored,
    statuses,
    cost: task.cost != null ? Number(task.cost) : null,
  });
}

async function handleTranscribeAlign(event) {
  const body = parseJsonBody(event);
  const assetId = String(body.assetId || "").trim();
  const linesA = body.linesA || [];
  if (!assetId) return json(400, { ok: false, error: "assetId required" });

  let taskB;
  let mode = "free";
  if (Array.isArray(linesA) && linesA.length) {
    try {
      const plain = linesA.map((l) => l.text).join("\n") + "\n";
      const transcriptAsset = await ash.uploadAsset(
        Buffer.from(plain, "utf8"),
        "lyrics-transcript.txt",
        "text/plain"
      );
      taskB = await ash.createTask(assetId, [
        {
          model: "alignment",
          formats: ["json"],
          transcriptAssetId: transcriptAsset.id,
        },
      ]);
      mode = "guided";
    } catch (e) {
      console.warn("[align] guided failed:", e.message);
      taskB = await ash.createTask(assetId, [
        { model: "alignment", formats: ["json"] },
      ]);
      mode = "free";
    }
  } else {
    taskB = await ash.createTask(assetId, [
      { model: "transcription", formats: ["json"] },
      { model: "alignment", formats: ["json"] },
    ]);
    mode = "free";
  }
  return json(200, { ok: true, taskBId: taskB.id, alignmentMode: mode });
}

async function handleTranscribeFinish(event) {
  const body = parseJsonBody(event);
  const { taskAId, taskBId, filename } = body;
  if (!taskAId) return json(400, { ok: false, error: "taskAId required" });

  const polledA = await ash.getTask(taskAId);
  const transcriptionTarget = ash.findTarget(polledA, "transcription");
  let linesA = [];
  let transcriptionJson = null;
  let cost = (polledA.cost != null ? Number(polledA.cost) : 0) || 0;

  if (transcriptionTarget && transcriptionTarget.status === "completed") {
    transcriptionJson = await ash.downloadJsonOutput(
      transcriptionTarget,
      "transcription"
    );
    linesA = ash.extractLineTranscript(transcriptionJson);
  }

  let wordsB = [];
  let alignmentLines = [];
  let alignmentMode = "none";

  if (taskBId) {
    const polledB = await ash.getTask(taskBId);
    cost += (polledB.cost != null ? Number(polledB.cost) : 0) || 0;

    if (!linesA.length) {
      const tTarget = ash.findTarget(polledB, "transcription");
      if (tTarget && tTarget.status === "completed") {
        const tJson = await ash.downloadJsonOutput(tTarget, "transcription");
        linesA = ash.extractLineTranscript(tJson);
        transcriptionJson = transcriptionJson || tJson;
      }
    }

    const aTarget = ash.findTarget(polledB, "alignment");
    if (aTarget && aTarget.status === "completed") {
      const aJson = await ash.downloadJsonOutput(aTarget, "alignment");
      wordsB = ash.extractWords(aJson);
      alignmentLines = ash.extractAlignmentLines(aJson);
      alignmentMode = "guided";
    } else if (aTarget && aTarget.status === "error") {
      ash.assertTargetOk(aTarget, "alignment");
    }
  }

  const lines = ash.mergeLineAndWordTranscripts(linesA, wordsB, alignmentLines);
  const language =
    transcriptionJson?.metadata?.language ||
    transcriptionJson?.language ||
    null;
  const wordCount = lines.reduce((n, l) => n + (l.words?.length || 0), 0);

  if (!wordCount && !lines.length) {
    return json(502, {
      ok: false,
      error: "No lyrics found in transcription or alignment results.",
    });
  }

  const payload = ash.buildTranscriptPayload(filename || "track.mp3", {
    lines,
    transcriptA: linesA,
    transcriptB: wordsB,
    alignmentMode,
    taskIds: { transcription: taskAId, alignment: taskBId || null },
    cost: cost || null,
    language,
    lineCount: lines.length,
    wordCount,
  });
  return json(200, payload);
}

/** Intermediate: pull lines from completed task A for align step */
async function handleTranscribeLines(event) {
  const qs = event.queryStringParameters || {};
  const taskAId = String(qs.taskAId || qs.taskId || "").trim();
  if (!taskAId) return json(400, { ok: false, error: "taskAId required" });
  const polledA = await ash.getTask(taskAId);
  const transcriptionTarget = ash.findTarget(polledA, "transcription");
  if (!transcriptionTarget) {
    return json(404, { ok: false, error: "No transcription target" });
  }
  if (transcriptionTarget.status !== "completed") {
    return json(409, {
      ok: false,
      error: "Transcription not completed yet",
      status: transcriptionTarget.status,
    });
  }
  const transcriptionJson = await ash.downloadJsonOutput(
    transcriptionTarget,
    "transcription"
  );
  const linesA = ash.extractLineTranscript(transcriptionJson);
  return json(200, {
    ok: true,
    linesA,
    lineCount: linesA.length,
    language:
      transcriptionJson?.metadata?.language ||
      transcriptionJson?.language ||
      null,
  });
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return json(204, {});
  }

  const path = getPath(event);
  const method = (event.httpMethod || "GET").toUpperCase();

  try {
    // Bare function hit or /api → health (useful for deploy checks)
    if (path === "/health" || path === "/" || path === "") {
      return handleHealth();
    }
    if (path === "/structure" && method === "POST") {
      return await handleStructure(event);
    }
    if (path === "/transcribe/start" && method === "POST") {
      return await handleTranscribeStart(event);
    }
    if (path === "/transcribe/poll" && method === "GET") {
      return await handleTranscribePoll(event);
    }
    if (path === "/transcribe/lines" && method === "GET") {
      return await handleTranscribeLines(event);
    }
    if (path === "/transcribe/align" && method === "POST") {
      return await handleTranscribeAlign(event);
    }
    if (path === "/transcribe/finish" && method === "POST") {
      return await handleTranscribeFinish(event);
    }
    // Legacy single-shot not supported on Netlify (timeout)
    if (path === "/transcribe" && method === "POST") {
      return json(400, {
        ok: false,
        error:
          "Long-running /api/transcribe is not available on Netlify. Use multiphase start/poll/align/finish (the web app does this automatically).",
      });
    }

    return json(404, { ok: false, error: `Unknown API path: ${path}` });
  } catch (err) {
    console.error(err);
    return json(500, {
      ok: false,
      error: err.message || String(err),
      details: err.details || undefined,
    });
  }
};
