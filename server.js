const express = require("express");
const multer = require("multer");
const FormData = require("form-data");
const fetch = require("node-fetch");
const path = require("path");

const API_BASE = "https://api.audioshake.ai";
const API_KEY =
  process.env.AUDIOSHAKE_API_KEY ||
  "ashke_cefb1a41105928043b6bdccb4c365350eb8854944ea0ce4cd50b8006c4af4c40";

const PORT = process.env.PORT || 3847;
const POLL_MS = 3000;
const MAX_WAIT_MS = 15 * 60 * 1000;

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
});

const PUBLIC_DIR = path.join(__dirname, "public");
app.use(express.static(PUBLIC_DIR));
app.use(express.json({ limit: "2mb" }));

// Explicit entry routes so launchers never hit bare "Cannot GET"
app.get("/", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});
app.get(["/editor", "/editor/"], (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "editor", "index.html"));
});

function headers(json = false) {
  const h = { "x-api-key": API_KEY };
  if (json) h["Content-Type"] = "application/json";
  return h;
}

async function uploadAsset(fileBuffer, filename, contentType) {
  const form = new FormData();
  form.append("file", fileBuffer, {
    filename: filename || "track.mp3",
    contentType: contentType || "application/octet-stream",
  });

  const res = await fetch(`${API_BASE}/assets`, {
    method: "POST",
    headers: { "x-api-key": API_KEY, ...form.getHeaders() },
    body: form,
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Upload failed (${res.status}): ${text}`);
  }
  return JSON.parse(text);
}

/**
 * @param {string} assetId
 * @param {Array<object>} targets
 */
async function createTask(assetId, targets) {
  const res = await fetch(`${API_BASE}/tasks`, {
    method: "POST",
    headers: headers(true),
    body: JSON.stringify({ assetId, targets }),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Create task failed (${res.status}): ${text}`);
  }
  return JSON.parse(text);
}

async function getTask(taskId) {
  const res = await fetch(`${API_BASE}/tasks/${taskId}`, {
    headers: headers(),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Get task failed (${res.status}): ${text}`);
  }
  return JSON.parse(text);
}

/**
 * @param {string} taskId
 * @param {(info: { elapsedMs: number, statuses: string[] }) => void} [onTick]
 */
async function pollTask(taskId, onTick) {
  const start = Date.now();
  while (Date.now() - start < MAX_WAIT_MS) {
    const task = await getTask(taskId);
    const statuses = (task.targets || []).map((t) => t.status);
    const done =
      statuses.length > 0 &&
      statuses.every((s) => s === "completed" || s === "error");
    if (typeof onTick === "function") {
      try {
        onTick({ elapsedMs: Date.now() - start, statuses, task });
      } catch (_) {}
    }
    if (done) return task;
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  throw new Error("Timed out waiting for AudioShake to finish (15 min).");
}

async function fetchOutput(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to download result (${res.status})`);
  }
  return res.text();
}

function baseName(filename) {
  return (filename || "lyrics").replace(/\.[^.]+$/, "") || "lyrics";
}

function mapWord(w) {
  const text = String(w.text ?? w.word ?? "").replace(/\s+$/g, "").trim();
  if (!text) return null;
  return {
    text,
    start: Number(w.start) || 0,
    end: Number(w.end) || Number(w.start) || 0,
  };
}

function lineTextFrom(line) {
  if (!line || typeof line !== "object") return "";
  if (line.text != null && String(line.text).trim()) {
    return String(line.text).replace(/\s+/g, " ").trim();
  }
  if (Array.isArray(line.words)) {
    return line.words
      .map((w) => String(w.text ?? w.word ?? "").trim())
      .filter(Boolean)
      .join(" ");
  }
  return "";
}

function lineTimes(line, words) {
  let start = line.start != null ? Number(line.start) : NaN;
  let end = line.end != null ? Number(line.end) : NaN;
  if ((!Number.isFinite(start) || !Number.isFinite(end)) && words && words.length) {
    start = words[0].start;
    end = words[words.length - 1].end;
  }
  if (!Number.isFinite(start)) start = 0;
  if (!Number.isFinite(end)) end = start;
  return { start, end: Math.max(end, start) };
}

/**
 * Transcript A — line-level lyric transcript (`transcription` model).
 * @returns {{ text: string, start: number, end: number }[]}
 */
function extractLineTranscript(parsed) {
  if (!parsed || typeof parsed !== "object") return [];

  const rawLines = Array.isArray(parsed.lines)
    ? parsed.lines
    : Array.isArray(parsed.segments)
      ? parsed.segments
      : [];

  const lines = [];
  for (const line of rawLines) {
    const text = lineTextFrom(line);
    if (!text) continue;
    const words = (Array.isArray(line.words) ? line.words : [])
      .map(mapWord)
      .filter(Boolean);
    const { start, end } = lineTimes(line, words);
    lines.push({ text, start, end });
  }

  // Rare: only flat text blob
  if (!lines.length && typeof parsed.text === "string" && parsed.text.trim()) {
    const chunks = parsed.text
      .split(/\n+/)
      .map((t) => t.trim())
      .filter(Boolean);
    chunks.forEach((text, i) => {
      lines.push({ text, start: i, end: i + 1 });
    });
  }

  return lines;
}

/**
 * Transcript B — flat word list (`alignment` model).
 * @returns {{ text: string, start: number, end: number }[]}
 */
function extractWords(parsed) {
  if (!parsed || typeof parsed !== "object") return [];

  const out = [];
  const rawLines = Array.isArray(parsed.lines) ? parsed.lines : [];
  for (const line of rawLines) {
    const words = (Array.isArray(line.words) ? line.words : [])
      .map(mapWord)
      .filter(Boolean);
    out.push(...words);
  }

  if (!out.length && Array.isArray(parsed.words)) {
    for (const w of parsed.words) {
      const m = mapWord(w);
      if (m) out.push(m);
    }
  }

  return out.sort((a, b) => a.start - b.start || a.end - b.end);
}

/** Alignment lines that already nest words (when available). */
function extractAlignmentLines(parsed) {
  if (!parsed || typeof parsed !== "object") return [];
  const rawLines = Array.isArray(parsed.lines) ? parsed.lines : [];
  const lines = [];
  for (const line of rawLines) {
    const words = (Array.isArray(line.words) ? line.words : [])
      .map(mapWord)
      .filter(Boolean);
    if (!words.length) continue;
    const text = lineTextFrom(line) || words.map((w) => w.text).join(" ");
    const { start, end } = lineTimes(line, words);
    lines.push({ text, start, end, words });
  }
  return lines;
}

function normalizeToken(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}']+/gu, "");
}

/**
 * Build editor lines from Transcript A (structure) + Transcript B (word times).
 * Prefer sequential text matching so line breaks come from transcription,
 * not noisy alignment gaps.
 */
function mergeLineAndWordTranscripts(linesA, wordsB, alignmentLines) {
  // If alignment was fed the same transcript, its nested lines are ideal
  if (
    alignmentLines &&
    alignmentLines.length &&
    linesA &&
    linesA.length &&
    Math.abs(alignmentLines.length - linesA.length) <= 2
  ) {
    return alignmentLines.map((l) => ({
      text: l.text,
      start: l.start,
      end: l.end,
      words: l.words.map((w) => ({ ...w })),
    }));
  }

  if (linesA && linesA.length && wordsB && wordsB.length) {
    return assignWordsToLines(linesA, wordsB);
  }

  if (alignmentLines && alignmentLines.length) {
    return alignmentLines.map((l) => ({
      text: l.text,
      start: l.start,
      end: l.end,
      words: l.words.map((w) => ({ ...w })),
    }));
  }

  if (wordsB && wordsB.length) {
    return [{ text: wordsB.map((w) => w.text).join(" "), words: wordsB }];
  }

  if (linesA && linesA.length) {
    return linesA.map((l) => ({
      text: l.text,
      start: l.start,
      end: l.end,
      words: [
        {
          text: l.text,
          start: l.start,
          end: l.end,
        },
      ],
    }));
  }

  return [];
}

/**
 * Place each word into a transcription line.
 * 1) Walk lines in order and consume matching word tokens (best for line text).
 * 2) Fall back to midpoint time inside line windows.
 */
function assignWordsToLines(linesA, wordsB) {
  const words = wordsB.map((w) => ({ ...w }));
  const used = new Array(words.length).fill(false);
  const result = linesA.map((line) => ({
    text: line.text,
    start: line.start,
    end: line.end,
    words: [],
  }));

  // Pass 1: sequential token match against each line's text
  let wi = 0;
  for (let li = 0; li < result.length; li++) {
    const tokens = result[li].text
      .split(/\s+/)
      .map(normalizeToken)
      .filter(Boolean);
    if (!tokens.length) continue;

    let ti = 0;
    // Allow small skips for filler / mismatches
    let skips = 0;
    const maxSkips = 3;
    while (ti < tokens.length && wi < words.length) {
      if (used[wi]) {
        wi += 1;
        continue;
      }
      const wt = normalizeToken(words[wi].text);
      if (!wt) {
        wi += 1;
        continue;
      }
      if (wt === tokens[ti] || wt.includes(tokens[ti]) || tokens[ti].includes(wt)) {
        result[li].words.push({ ...words[wi] });
        used[wi] = true;
        wi += 1;
        ti += 1;
        skips = 0;
      } else {
        // Try peeking ahead a couple of words for insertions
        let found = -1;
        for (let look = 1; look <= 2 && wi + look < words.length; look++) {
          if (used[wi + look]) continue;
          const peek = normalizeToken(words[wi + look].text);
          if (
            peek === tokens[ti] ||
            peek.includes(tokens[ti]) ||
            tokens[ti].includes(peek)
          ) {
            found = wi + look;
            break;
          }
        }
        if (found >= 0) {
          result[li].words.push({ ...words[found] });
          used[found] = true;
          wi = found + 1;
          ti += 1;
          skips = 0;
        } else if (skips < maxSkips) {
          // skip this audio word (ad-lib / mismatch)
          wi += 1;
          skips += 1;
        } else {
          // give up on this token; advance line token
          ti += 1;
          skips = 0;
        }
      }
    }
  }

  // Pass 2: leftover words by midpoint time
  for (let i = 0; i < words.length; i++) {
    if (used[i]) continue;
    const w = words[i];
    const mid = (w.start + w.end) / 2;
    let best = -1;
    let bestDist = Infinity;
    for (let li = 0; li < result.length; li++) {
      const line = result[li];
      if (mid >= line.start && mid <= line.end) {
        best = li;
        bestDist = 0;
        break;
      }
      const dist =
        mid < line.start ? line.start - mid : mid - line.end;
      if (dist < bestDist) {
        bestDist = dist;
        best = li;
      }
    }
    if (best >= 0) {
      result[best].words.push({ ...w });
      used[i] = true;
    }
  }

  // Sort words inside each line; ensure empty lines still have a span
  for (const line of result) {
    line.words.sort((a, b) => a.start - b.start || a.end - b.end);
    if (!line.words.length) {
      line.words.push({
        text: line.text,
        start: line.start,
        end: Math.max(line.end, line.start + 0.05),
      });
    } else {
      // Tighten line window to actual words when transcription times are coarse
      line.start = Math.min(line.start, line.words[0].start);
      line.end = Math.max(line.end, line.words[line.words.length - 1].end);
    }
  }

  return result.filter((l) => l.text || (l.words && l.words.length));
}

function findTarget(task, model) {
  return (
    (task.targets || []).find((t) => t.model === model) || null
  );
}

function targetOutputLink(target, format) {
  const outputs = target?.output || [];
  return outputs.find((o) => o.format === format)?.link || null;
}

function assertTargetOk(target, label) {
  if (!target) {
    throw new Error(`No ${label} target in response.`);
  }
  if (target.status === "error") {
    const msg = target.error?.message || `${label} failed`;
    const err = new Error(msg);
    err.details = target.error;
    throw err;
  }
  return target;
}

async function downloadJsonOutput(target, label) {
  assertTargetOk(target, label);
  const link = targetOutputLink(target, "json");
  if (!link) {
    throw new Error(`${label} completed but no JSON output was returned.`);
  }
  const body = await fetchOutput(link);
  try {
    return JSON.parse(body);
  } catch {
    throw new Error(`Could not parse ${label} JSON.`);
  }
}

/**
 * Preferred pipeline:
 *   1) transcription → line-level lyrics (Transcript A)
 *   2) upload A as .txt
 *   3) alignment guided by that transcript → word times (Transcript B)
 *
 * Fallback: run both models in one task (no transcript feed) and merge by time/text.
 * @param {string} audioAssetId
 * @param {(ev: object) => void} [onProgress]
 */
async function runDualTranscripts(audioAssetId, onProgress) {
  const progress = (ev) => {
    if (typeof onProgress === "function") {
      try {
        onProgress(ev);
      } catch (_) {}
    }
  };

  // —— Transcript A: line-level ——
  progress({
    type: "step",
    step: "lines",
    status: "active",
    message: "Transcribing sung lines…",
  });
  console.log("[pipeline] transcription (line-level)…");
  const taskA = await createTask(audioAssetId, [
    { model: "transcription", formats: ["json", "txt"] },
  ]);
  console.log(`[task A] ${taskA.id}`);
  const polledA = await pollTask(taskA.id, ({ elapsedMs }) => {
    // Soft progress while AudioShake works (caps before 100%)
    const soft = Math.min(0.92, elapsedMs / (3 * 60 * 1000));
    progress({
      type: "step",
      step: "lines",
      status: "active",
      progress: soft,
      message: "Transcribing sung lines…",
    });
  });
  const transcriptionTarget = findTarget(polledA, "transcription");
  const transcriptionJson = await downloadJsonOutput(
    transcriptionTarget,
    "transcription"
  );
  const linesA = extractLineTranscript(transcriptionJson);
  console.log(`[transcript A] ${linesA.length} lines`);
  progress({
    type: "step",
    step: "lines",
    status: "done",
    progress: 1,
    message: `${linesA.length} lines ready`,
  });

  let wordsB = [];
  let alignmentLines = [];
  let taskBId = null;
  let alignmentMode = "none";
  let cost =
    (polledA.cost != null ? Number(polledA.cost) : 0) || 0;

  // —— Transcript B: word-level, preferably guided by A ——
  progress({
    type: "step",
    step: "words",
    status: "active",
    message: "Aligning word timestamps…",
  });
  if (linesA.length) {
    const plain = linesA.map((l) => l.text).join("\n") + "\n";
    try {
      console.log("[pipeline] upload transcript text for alignment…");
      const transcriptAsset = await uploadAsset(
        Buffer.from(plain, "utf8"),
        "lyrics-transcript.txt",
        "text/plain"
      );
      console.log(`[transcript asset] ${transcriptAsset.id}`);

      console.log("[pipeline] alignment (word-level, with transcript)…");
      const taskB = await createTask(audioAssetId, [
        {
          model: "alignment",
          formats: ["json"],
          transcriptAssetId: transcriptAsset.id,
        },
      ]);
      taskBId = taskB.id;
      console.log(`[task B] ${taskB.id}`);
      const polledB = await pollTask(taskB.id, ({ elapsedMs }) => {
        const soft = Math.min(0.92, elapsedMs / (3 * 60 * 1000));
        progress({
          type: "step",
          step: "words",
          status: "active",
          progress: soft,
          message: "Aligning word timestamps…",
        });
      });
      cost += (polledB.cost != null ? Number(polledB.cost) : 0) || 0;
      const alignmentTarget = findTarget(polledB, "alignment");
      const alignmentJson = await downloadJsonOutput(
        alignmentTarget,
        "alignment"
      );
      wordsB = extractWords(alignmentJson);
      alignmentLines = extractAlignmentLines(alignmentJson);
      alignmentMode = "guided";
      console.log(
        `[transcript B] ${wordsB.length} words · ${alignmentLines.length} aligned lines (guided)`
      );
    } catch (err) {
      console.warn(
        "[pipeline] guided alignment failed, falling back to dual free-run:",
        err.message
      );
    }
  }

  if (!wordsB.length) {
    console.log("[pipeline] alignment (word-level, free)…");
    // Free alignment (and optionally re-get transcription if A was empty)
    const targets = linesA.length
      ? [{ model: "alignment", formats: ["json"] }]
      : [
          { model: "transcription", formats: ["json"] },
          { model: "alignment", formats: ["json"] },
        ];
    const taskF = await createTask(audioAssetId, targets);
    taskBId = taskF.id;
    console.log(`[task fallback] ${taskF.id}`);
    const polledF = await pollTask(taskF.id, ({ elapsedMs }) => {
      const soft = Math.min(0.92, elapsedMs / (3 * 60 * 1000));
      progress({
        type: "step",
        step: "words",
        status: "active",
        progress: soft,
        message: "Aligning word timestamps…",
      });
    });
    cost += (polledF.cost != null ? Number(polledF.cost) : 0) || 0;

    if (!linesA.length) {
      const tTarget = findTarget(polledF, "transcription");
      if (tTarget && tTarget.status === "completed") {
        const tJson = await downloadJsonOutput(tTarget, "transcription");
        linesA.push(...extractLineTranscript(tJson));
      }
    }

    const aTarget = findTarget(polledF, "alignment");
    const aJson = await downloadJsonOutput(aTarget, "alignment");
    wordsB = extractWords(aJson);
    alignmentLines = extractAlignmentLines(aJson);
    alignmentMode = "free";
    console.log(
      `[transcript B] ${wordsB.length} words · ${alignmentLines.length} aligned lines (free)`
    );
  }

  progress({
    type: "step",
    step: "words",
    status: "done",
    progress: 1,
    message: `${wordsB.length} words aligned`,
  });

  progress({
    type: "step",
    step: "merge",
    status: "active",
    message: "Merging lines + words…",
  });
  const lines = mergeLineAndWordTranscripts(linesA, wordsB, alignmentLines);
  const language =
    transcriptionJson?.metadata?.language ||
    transcriptionJson?.language ||
    null;
  progress({
    type: "step",
    step: "merge",
    status: "done",
    progress: 1,
    message: "Tracks merged",
  });

  return {
    lines,
    transcriptA: linesA,
    transcriptB: wordsB,
    alignmentMode,
    taskIds: { transcription: polledA.id, alignment: taskBId },
    cost: cost || null,
    language,
    lineCount: lines.length,
    wordCount: lines.reduce((n, l) => n + (l.words?.length || 0), 0),
  };
}

function buildTranscriptPayload(originalName, result) {
  const lines = result.lines.map((l) => ({
    text: l.text || (l.words || []).map((w) => w.text).join(" "),
    start: l.start,
    end: l.end,
    words: (l.words || []).map((w) => ({
      text: w.text,
      start: w.start,
      end: w.end,
    })),
  }));

  return {
    ok: true,
    filename: baseName(originalName),
    taskId: result.taskIds.alignment || result.taskIds.transcription,
    taskIds: result.taskIds,
    cost: result.cost,
    language: result.language,
    alignmentMode: result.alignmentMode,
    lines,
    lineCount: lines.length,
    wordCount: result.wordCount,
    transcriptA: {
      label: "lines",
      description: "Full sung lines + timestamps (transcription model)",
      lines: result.transcriptA,
    },
    transcriptB: {
      label: "words",
      description: "Individual words + timestamps (alignment model)",
      words: result.transcriptB,
    },
  };
}

app.post("/api/transcribe", upload.single("file"), async (req, res) => {
  const wantStream =
    String(req.query.stream || "") === "1" ||
    /ndjson|x-ndjson/i.test(String(req.headers.accept || ""));

  const sendNdjson = (obj) => {
    if (!wantStream || res.writableEnded) return;
    res.write(JSON.stringify(obj) + "\n");
  };

  try {
    if (!req.file) {
      if (wantStream) {
        res.status(400);
        res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
        sendNdjson({ type: "error", error: "No file uploaded. Drop an MP3." });
        return res.end();
      }
      return res.status(400).json({ error: "No file uploaded. Drop an MP3." });
    }

    if (wantStream) {
      res.status(200);
      res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("X-Content-Type-Options", "nosniff");
      // Flush headers early so the client can paint the pipeline bar
      if (typeof res.flushHeaders === "function") res.flushHeaders();
    }

    const originalName = req.file.originalname || "track.mp3";
    console.log(`[upload] ${originalName} (${req.file.size} bytes)`);

    sendNdjson({
      type: "step",
      step: "upload",
      status: "active",
      message: "Uploading audio to AudioShake…",
    });

    const asset = await uploadAsset(
      req.file.buffer,
      originalName,
      req.file.mimetype || "audio/mpeg"
    );
    console.log(`[asset] ${asset.id}`);
    sendNdjson({
      type: "step",
      step: "upload",
      status: "done",
      progress: 1,
      message: "Upload complete",
    });

    const result = await runDualTranscripts(asset.id, (ev) => sendNdjson(ev));

    if (!result.wordCount && !result.lineCount) {
      const errMsg = "No lyrics found in transcription or alignment results.";
      if (wantStream) {
        sendNdjson({ type: "error", error: errMsg });
        return res.end();
      }
      return res.status(502).json({ error: errMsg });
    }

    const payload = buildTranscriptPayload(originalName, result);
    console.log(
      `[done] ${result.lineCount} lines · ${result.wordCount} words · mode=${result.alignmentMode}`
    );

    sendNdjson({
      type: "step",
      step: "ready",
      status: "done",
      progress: 1,
      message: "Opening editor…",
    });

    if (wantStream) {
      sendNdjson({ type: "result", ...payload });
      return res.end();
    }

    res.json(payload);
  } catch (err) {
    console.error(err);
    if (wantStream) {
      try {
        if (!res.headersSent) {
          res.status(500);
          res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
        }
        sendNdjson({
          type: "error",
          error: err.message || String(err),
          details: err.details || undefined,
        });
        return res.end();
      } catch (_) {
        /* ignore */
      }
    }
    if (!res.headersSent) {
      res.status(500).json({
        error: err.message || String(err),
        details: err.details || undefined,
      });
    }
  }
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, runtime: "node" });
});

// —— Multiphase transcription (Netlify-friendly short requests) ——
// Used by the client when long-lived NDJSON streaming isn't available.
const ash = require("./lib/audioshake");

app.post("/api/transcribe/start", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ ok: false, error: "No file uploaded. Drop an MP3." });
    }
    const originalName = req.file.originalname || "track.mp3";
    const asset = await ash.uploadAsset(
      req.file.buffer,
      originalName,
      req.file.mimetype || "audio/mpeg"
    );
    const taskA = await ash.createTask(asset.id, [
      { model: "transcription", formats: ["json", "txt"] },
    ]);
    res.json({
      ok: true,
      assetId: asset.id,
      taskAId: taskA.id,
      filename: originalName,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: err.message || String(err) });
  }
});

app.get("/api/transcribe/poll", async (req, res) => {
  try {
    const taskId = String(req.query.taskId || "").trim();
    if (!taskId) {
      return res.status(400).json({ ok: false, error: "taskId required" });
    }
    const task = await ash.getTask(taskId);
    const statuses = (task.targets || []).map((t) => t.status || "unknown");
    const done =
      statuses.length > 0 &&
      statuses.every((s) => s === "completed" || s === "error");
    const errored = statuses.some((s) => s === "error");
    res.json({
      ok: true,
      taskId,
      done,
      errored,
      statuses,
      cost: task.cost != null ? Number(task.cost) : null,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: err.message || String(err) });
  }
});

app.post("/api/transcribe/align", express.json({ limit: "2mb" }), async (req, res) => {
  try {
    const assetId = String((req.body && req.body.assetId) || "").trim();
    const linesA = (req.body && req.body.linesA) || [];
    if (!assetId) {
      return res.status(400).json({ ok: false, error: "assetId required" });
    }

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
        console.warn("[align] guided failed, free-run:", e.message);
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

    res.json({ ok: true, taskBId: taskB.id, alignmentMode: mode });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: err.message || String(err) });
  }
});

app.post("/api/transcribe/finish", express.json({ limit: "4mb" }), async (req, res) => {
  try {
    const {
      taskAId,
      taskBId,
      filename,
    } = req.body || {};
    if (!taskAId) {
      return res.status(400).json({ ok: false, error: "taskAId required" });
    }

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
      return res.status(502).json({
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
    res.json(payload);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      ok: false,
      error: err.message || String(err),
      details: err.details || undefined,
    });
  }
});

/**
 * Free / online LLM song-section labeling from line timestamps.
 * Order: XAI_API_KEY (SpaceXAI/Grok) → GROQ_API_KEY → free Pollinations → heuristic.
 */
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

  const norm = (t) =>
    String(t)
      .toLowerCase()
      .replace(/[^\w\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const words = (t) => new Set(norm(t).split(" ").filter(Boolean));
  const jaccard = (a, b) => {
    const sa = words(a);
    const sb = words(b);
    if (!sa.size || !sb.size) return 0;
    let inter = 0;
    sa.forEach((w) => {
      if (sb.has(w)) inter += 1;
    });
    return inter / (sa.size + sb.size - inter);
  };

  const n = cues.length;
  const rep = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (jaccard(cues[i].text, cues[j].text) >= 0.55) {
        rep[i]++;
        rep[j]++;
      }
    }
  }
  const maxRep = Math.max(...rep, 0);
  const chorusish = rep.map((s) => maxRep > 0 && s >= Math.max(1, maxRep * 0.6));

  const segs = [];
  let cur = { startIdx: 0, chorusish: chorusish[0] };
  for (let i = 1; i < n; i++) {
    const gap = cues[i].start - cues[i - 1].end;
    if (gap > 3.5 || chorusish[i] !== cur.chorusish) {
      segs.push({ ...cur, endIdx: i - 1 });
      cur = { startIdx: i, chorusish: chorusish[i] };
    }
  }
  segs.push({ ...cur, endIdx: n - 1 });

  let chorusN = 0;
  let verseN = 0;
  return segs.map((seg, si) => {
    const start = cues[seg.startIdx].start;
    const end = Math.max(cues[seg.endIdx].end, start + 0.5);
    const lineCount = seg.endIdx - seg.startIdx + 1;
    let label = "verse";
    if (si === 0 && start > 2.5 && !seg.chorusish) label = "intro";
    else if (seg.chorusish) {
      chorusN++;
      label = "chorus";
    } else if (chorusN >= 1 && si >= segs.length - 2 && verseN > 0) label = "bridge";
    else if (si === segs.length - 1) label = "outro";
    else {
      verseN++;
      label = "verse";
    }
    if (si === segs.length - 1 && end - start < 10 && lineCount <= 2) label = "outro";
    return {
      label,
      start: Math.round(start * 100) / 100,
      end: Math.round(end * 100) / 100,
      confidence: seg.chorusish ? 0.72 : 0.55,
    };
  });
}

function buildStructurePrompt(lines, title) {
  const body = (lines || [])
    .slice(0, 120)
    .map(
      (l, i) =>
        `${i + 1}. [${Number(l.start).toFixed(2)}–${Number(l.end).toFixed(2)}] ${String(l.text || "").slice(0, 120)}`
    )
    .join("\n");
  return `You label song form from timed lyrics for a lyric video tool.
Song title (optional): ${title || "unknown"}

Lines (index [start–end seconds] text):
${body}

Return ONLY valid JSON (no markdown) of the shape:
{"sections":[{"label":"verse","start":0,"end":12.5,"confidence":0.8}]}

Rules:
- Labels must be one of: intro, verse, prechorus, chorus, hook, bridge, breakdown, instrumental, outro
- Sections should cover the full lyric span with minimal gaps
- Prefer musical form (verse/chorus alternation) over arbitrary splits
- start/end are seconds (numbers)
- confidence 0–1`;
}

function extractJsonObject(text) {
  const raw = String(text || "").trim();
  try {
    return JSON.parse(raw);
  } catch (_) {}
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) {
    try {
      return JSON.parse(fence[1].trim());
    } catch (_) {}
  }
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(raw.slice(start, end + 1));
    } catch (_) {}
  }
  return null;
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
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content: "You are a music structure annotator. Reply with JSON only.",
        },
        { role: "user", content: prompt },
      ],
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`xAI ${res.status}: ${text.slice(0, 200)}`);
  const data = JSON.parse(text);
  const content =
    data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content
      : "";
  return { parsed: extractJsonObject(content), source: "xai" };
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
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content: "You are a music structure annotator. Reply with JSON only.",
        },
        { role: "user", content: prompt },
      ],
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Groq ${res.status}: ${text.slice(0, 200)}`);
  const data = JSON.parse(text);
  const content =
    data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content
      : "";
  return { parsed: extractJsonObject(content), source: "groq" };
}

/** Free public text endpoint (no key) — best-effort */
async function structureViaPollinations(prompt) {
  const url =
    "https://text.pollinations.ai/" +
    encodeURIComponent(
      prompt + "\n\nRespond with JSON only, no markdown fences."
    );
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "text/plain" },
  }).catch(() => null);
  if (!res || !res.ok) return null;
  const content = await res.text();
  const parsed = extractJsonObject(content);
  if (!parsed) return null;
  return { parsed, source: "pollinations" };
}

app.post("/api/structure", async (req, res) => {
  try {
    const lines = (req.body && req.body.lines) || [];
    const title = (req.body && req.body.title) || "";
    if (!Array.isArray(lines) || !lines.length) {
      return res.status(400).json({ ok: false, error: "lines[] required" });
    }

    const prompt = buildStructurePrompt(lines, title);
    let result = null;
    const errors = [];

    for (const fn of [structureViaXai, structureViaGroq, structureViaPollinations]) {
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

    res.json({
      ok: true,
      source,
      sections,
      note:
        source === "heuristic"
          ? "Local structure analysis (LLM unavailable or empty)"
          : `Labeled via ${source}`,
      errors: errors.length ? errors : undefined,
    });
  } catch (err) {
    console.error(err);
    const lines = (req.body && req.body.lines) || [];
    res.json({
      ok: true,
      source: "heuristic",
      sections: heuristicStructure(lines),
      note: "Fallback heuristic after error",
      error: err.message || String(err),
    });
  }
});

app.listen(PORT, () => {
  console.log(`Lyric Studio → http://localhost:${PORT}`);
  console.log("Pipeline: transcription → structure labels → video editor");
  if (process.env.XAI_API_KEY) console.log("Structure LLM: xAI (SpaceXAI)");
  else if (process.env.GROQ_API_KEY) console.log("Structure LLM: Groq");
  else console.log("Structure LLM: free online fallback + local heuristic");
});
