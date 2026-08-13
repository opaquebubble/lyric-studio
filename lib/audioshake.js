/**
 * Shared AudioShake pipeline helpers (local server + Netlify functions).
 */
const FormData = require("form-data");
const fetch = require("node-fetch");

const API_BASE = "https://api.audioshake.ai";
const API_KEY =
  process.env.AUDIOSHAKE_API_KEY ||
  "ashke_cefb1a41105928043b6bdccb4c365350eb8854944ea0ce4cd50b8006c4af4c40";

const POLL_MS = 3000;
const MAX_WAIT_MS = 15 * 60 * 1000;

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



module.exports = {
  API_BASE,
  get API_KEY() { return API_KEY; },
  POLL_MS,
  MAX_WAIT_MS,
  headers,
  uploadAsset,
  createTask,
  getTask,
  pollTask,
  fetchOutput,
  baseName,
  mapWord,
  lineTextFrom,
  lineTimes,
  extractLineTranscript,
  extractWords,
  extractAlignmentLines,
  normalizeToken,
  mergeLineAndWordTranscripts,
  assignWordsToLines,
  findTarget,
  targetOutputLink,
  assertTargetOk,
  downloadJsonOutput,
  runDualTranscripts,
  buildTranscriptPayload,
};
