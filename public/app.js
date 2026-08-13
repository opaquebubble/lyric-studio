const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("fileInput");
const statusEl = document.getElementById("status");
const statusTitle = document.getElementById("statusTitle");
const statusDetail = document.getElementById("statusDetail");
const errorEl = document.getElementById("error");
const results = document.getElementById("results");
const fileNameEl = document.getElementById("fileName");
const meta = document.getElementById("meta");
const wordCount = document.getElementById("wordCount");
const editor = document.getElementById("editor");
const dlSrt = document.getElementById("dlSrt");
const resetBtn = document.getElementById("resetBtn");
const addLineBtn = document.getElementById("addLine");
const pipelineSegments = document.getElementById("pipelineSegments");
const pipelineLegend = document.getElementById("pipelineLegend");

/** Pipeline step order for the segmented status bar */
const PIPELINE_STEPS = ["upload", "lines", "words", "merge", "ready"];
const PIPELINE_TITLES = {
  upload: "Uploading audio…",
  lines: "Transcribing lines…",
  words: "Aligning words…",
  merge: "Merging tracks…",
  ready: "Opening editor…",
};

/** @type {{ text?: string, start?: number, end?: number, words: { text: string, start: number, end: number }[] }[]} */
let lines = [];
let sourceFilename = "lyrics";
/** @type {File|null} last dropped audio — handed to video editor module */
let lastAudioFile = null;

/** Pending dual-SRT import (skip MP3 path) */
const srtImportState = {
  lineCues: null,
  wordCues: null,
  lineName: null,
  wordName: null,
  projectName: "lyrics",
};

// Expose for studio host (video module plug-in)
window.lines = lines;
window.readLinesFromDom = readLinesFromDom;

function show(el) {
  el.classList.remove("hidden");
}

function hide(el) {
  el.classList.add("hidden");
}

function setBusy(busy) {
  dropzone.classList.toggle("busy", busy);
  if (busy) {
    show(statusEl);
    hide(errorEl);
    hide(results);
  } else {
    hide(statusEl);
  }
}

function setStatus(title, detail = "") {
  statusTitle.textContent = title;
  statusDetail.textContent = detail;
}

/** Reset all pipeline segments to pending */
function resetPipeline() {
  PIPELINE_STEPS.forEach((id) => setPipelineStep(id, "pending", 0));
}

/**
 * @param {string} stepId
 * @param {"pending"|"active"|"done"|"error"} state
 * @param {number} [progress=0] 0–1 fill within segment
 */
function setPipelineStep(stepId, state, progress) {
  if (!pipelineSegments) return;
  const seg = pipelineSegments.querySelector(`[data-step="${stepId}"]`);
  const legendItem =
    pipelineLegend && pipelineLegend.querySelector(`[data-step="${stepId}"]`);
  if (seg) {
    seg.dataset.state = state;
    const fill = seg.querySelector(".pipeline-seg-fill");
    if (fill) {
      let pct = 0;
      if (state === "done" || state === "error") pct = 100;
      else if (state === "active") {
        const p = progress != null ? Number(progress) : 0.18;
        pct = Math.max(8, Math.min(96, Math.round(p * 100)));
      }
      fill.style.width = pct + "%";
    }
  }
  if (legendItem) legendItem.dataset.state = state;

  // Mark earlier steps done when a later one becomes active
  if (state === "active") {
    const idx = PIPELINE_STEPS.indexOf(stepId);
    for (let i = 0; i < idx; i++) {
      const prev = PIPELINE_STEPS[i];
      const prevSeg = pipelineSegments.querySelector(`[data-step="${prev}"]`);
      if (prevSeg && prevSeg.dataset.state !== "done") {
        setPipelineStep(prev, "done", 1);
      }
    }
  }
}

function applyPipelineEvent(ev) {
  if (!ev || ev.type !== "step" || !ev.step) return;
  const state = ev.status || "active";
  const progress = ev.progress != null ? Number(ev.progress) : undefined;
  setPipelineStep(ev.step, state, progress);
  if (ev.message) {
    const title =
      state === "done"
        ? ev.message
        : PIPELINE_TITLES[ev.step] || ev.message;
    setStatus(title, statusDetail.textContent || "");
  } else if (PIPELINE_TITLES[ev.step] && state === "active") {
    setStatus(PIPELINE_TITLES[ev.step], statusDetail.textContent || "");
  }
}

function showError(message) {
  errorEl.textContent = message;
  show(errorEl);
  // Mark active segment as error if any
  if (pipelineSegments) {
    const active = pipelineSegments.querySelector('[data-state="active"]');
    if (active) setPipelineStep(active.dataset.step, "error", 1);
  }
  hide(statusEl);
  dropzone.classList.remove("busy");
}

/**
 * Multiphase transcription — works on Netlify Functions (short requests)
 * and local Node (same routes on server.js).
 *
 * Flow: start → poll A → lines → align → poll B → finish
 *
 * @param {File} file
 * @returns {Promise<object>} final result payload
 */
/** Netlify rewrites /api/* → function root; pass __path so routing never gets lost. */
function apiUrl(path, query) {
  const p = path.startsWith("/") ? path : `/${path}`;
  const qs = new URLSearchParams({ __path: p, ...(query || {}) });
  return `/api${p}?${qs.toString()}`;
}

async function readApiJson(res) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    // HTML error pages from Netlify
    const snip = text.replace(/\s+/g, " ").slice(0, 160);
    throw new Error(
      res.ok
        ? `Bad JSON from API: ${snip}`
        : `API error (${res.status}): ${snip}`
    );
  }
}

async function pollTaskUntilDone(taskId, onTick) {
  const maxWait = 15 * 60 * 1000;
  const start = Date.now();
  let delay = 2000;
  while (Date.now() - start < maxWait) {
    const res = await fetch(
      apiUrl("/transcribe/poll", { taskId: String(taskId) })
    );
    const data = await readApiJson(res);
    if (!res.ok) {
      throw new Error(data.error || `Poll failed (${res.status})`);
    }
    const elapsedMs = Date.now() - start;
    if (typeof onTick === "function") onTick({ ...data, elapsedMs });
    if (data.errored) {
      throw new Error(
        `AudioShake task error (${(data.statuses || []).join(", ") || "unknown"})`
      );
    }
    if (data.done) return data;
    await new Promise((r) => setTimeout(r, delay));
    delay = Math.min(5000, delay + 250);
  }
  throw new Error("Timed out waiting for AudioShake (15 min).");
}

const NETLIFY_UPLOAD_MAX = 5.5 * 1024 * 1024;

async function fileToBase64(file) {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const chunk = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function transcribeWithProgress(file) {
  // 1) Upload + start line transcription
  setStatus("Uploading…", file.name || "audio");
  setPipelineStep("upload", "active", 0.05);

  if (file.size > NETLIFY_UPLOAD_MAX) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(
      `File is ${mb}MB — Netlify free tier caps uploads around 6MB. Use a shorter clip, Demo mode, or import SRT / .vls.`
    );
  }

  // Prefer JSON+base64 on Netlify (multipart bodies are flaky through the CDN).
  // Fall back to multipart FormData for local Node.
  let startRes;
  let startData;
  try {
    const b64 = await fileToBase64(file);
    startRes = await fetch(apiUrl("/transcribe/start"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        filename: file.name || "track.mp3",
        mimeType: file.type || "audio/mpeg",
        data: b64,
      }),
    });
    startData = await readApiJson(startRes);
  } catch (err) {
    // Retry multipart once
    const form = new FormData();
    form.append("file", file, file.name || "track.mp3");
    startRes = await fetch(apiUrl("/transcribe/start"), {
      method: "POST",
      body: form,
      headers: { Accept: "application/json" },
    });
    startData = await readApiJson(startRes).catch(() => ({}));
    if (!startRes.ok) {
      throw new Error(
        startData.error || err.message || `Upload failed (${startRes.status})`
      );
    }
  }

  if (!startRes.ok) {
    if (startRes.status === 404) {
      return transcribeWithLegacyStream(file);
    }
    throw new Error(startData.error || `Upload failed (${startRes.status})`);
  }

  setPipelineStep("upload", "done", 1);
  setStatus("Transcribing lines…", "AudioShake transcription");
  setPipelineStep("lines", "active", 0.05);

  // 2) Poll transcription task
  await pollTaskUntilDone(startData.taskAId, ({ elapsedMs }) => {
    const soft = Math.min(0.92, (elapsedMs || 0) / (3 * 60 * 1000));
    setPipelineStep("lines", "active", soft);
  });

  // 3) Fetch line results
  const linesRes = await fetch(
    apiUrl("/transcribe/lines", { taskAId: String(startData.taskAId) })
  );
  const linesData = await readApiJson(linesRes);
  if (!linesRes.ok) {
    throw new Error(linesData.error || `Lines fetch failed (${linesRes.status})`);
  }
  const lineCount = linesData.lineCount || (linesData.linesA || []).length;
  setPipelineStep("lines", "done", 1);
  setStatus("Aligning words…", `${lineCount} lines`);
  setPipelineStep("words", "active", 0.05);

  // 4) Start word alignment
  const alignRes = await fetch(apiUrl("/transcribe/align"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      assetId: startData.assetId,
      linesA: linesData.linesA || [],
    }),
  });
  const alignData = await readApiJson(alignRes);
  if (!alignRes.ok) {
    throw new Error(alignData.error || `Align start failed (${alignRes.status})`);
  }

  // 5) Poll alignment
  await pollTaskUntilDone(alignData.taskBId, ({ elapsedMs }) => {
    const soft = Math.min(0.92, (elapsedMs || 0) / (3 * 60 * 1000));
    setPipelineStep("words", "active", soft);
  });
  setPipelineStep("words", "done", 1);
  setStatus("Merging tracks…", "");
  setPipelineStep("merge", "active", 0.4);

  // 6) Finish / merge
  const finishRes = await fetch(apiUrl("/transcribe/finish"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      taskAId: startData.taskAId,
      taskBId: alignData.taskBId,
      filename: startData.filename || file.name || "track.mp3",
    }),
  });
  const payload = await readApiJson(finishRes);
  if (!finishRes.ok) {
    throw new Error(payload.error || `Finish failed (${finishRes.status})`);
  }

  setPipelineStep("merge", "done", 1);
  setPipelineStep("ready", "done", 1);
  setStatus("Ready", "Opening editor…");
  return payload;
}

/** Legacy local NDJSON stream (optional fallback) */
async function transcribeWithLegacyStream(file) {
  const form = new FormData();
  form.append("file", file, file.name || "track.mp3");

  const res = await fetch("/api/transcribe?stream=1", {
    method: "POST",
    body: form,
    headers: { Accept: "application/x-ndjson" },
  });

  const ct = String(res.headers.get("content-type") || "");
  if (!ct.includes("ndjson") && !ct.includes("jsonl")) {
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(payload.error || `Request failed (${res.status})`);
    PIPELINE_STEPS.forEach((id) => setPipelineStep(id, "done", 1));
    return payload;
  }

  if (!res.body) {
    throw new Error("No response body from transcription server");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let resultPayload = null;
  let streamError = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n");
    buffer = parts.pop() || "";
    for (const line of parts) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let ev;
      try {
        ev = JSON.parse(trimmed);
      } catch (_) {
        continue;
      }
      if (ev.type === "step") {
        applyPipelineEvent(ev);
      } else if (ev.type === "result") {
        resultPayload = ev;
        setPipelineStep("ready", "done", 1);
      } else if (ev.type === "error") {
        streamError = new Error(ev.error || "Transcription failed");
        streamError.details = ev.details;
      }
    }
  }

  if (buffer.trim()) {
    try {
      const ev = JSON.parse(buffer.trim());
      if (ev.type === "step") applyPipelineEvent(ev);
      else if (ev.type === "result") {
        resultPayload = ev;
        setPipelineStep("ready", "done", 1);
      } else if (ev.type === "error") {
        streamError = new Error(ev.error || "Transcription failed");
      }
    } catch (_) {}
  }

  if (streamError) throw streamError;
  if (!resultPayload) {
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    throw new Error("Transcription finished without a result payload");
  }
  return resultPayload;
}

function toSrtTime(sec) {
  const n = Math.max(0, Number(sec) || 0);
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = Math.floor(n % 60);
  const ms = Math.round((n - Math.floor(n)) * 1000);
  const pad = (v, w = 2) => String(v).padStart(w, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

function toDisplayTime(sec) {
  const n = Number(sec);
  if (!Number.isFinite(n)) return "0.000";
  return n.toFixed(3);
}

function parseTimeInput(value) {
  const n = parseFloat(String(value).replace(",", "."));
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function sizeTextInput(input) {
  const len = Math.max(input.value.length, (input.placeholder || "").length, 2);
  input.style.width = `${Math.min(Math.max(len, 2) + 1, 18)}ch`;
}

function readLinesFromDom() {
  const next = [];
  editor.querySelectorAll(".line-block").forEach((block) => {
    const words = [];
    block.querySelectorAll(".word-chip").forEach((chip) => {
      const text = (chip.querySelector("input.text")?.value ?? "").trim();
      const start = parseTimeInput(chip.querySelector("input.start")?.value);
      const end = parseTimeInput(chip.querySelector("input.end")?.value);
      words.push({
        text,
        start,
        end: end >= start ? end : start,
      });
    });
    // Prefer joined chip text; fall back to label suffix from transcription
    const label = block.querySelector(".line-label")?.textContent || "";
    const labelText = label.includes(" · ")
      ? label.slice(label.indexOf(" · ") + 3).trim()
      : "";
    const text = words.map((w) => w.text).filter(Boolean).join(" ") || labelText;
    const start = words.length ? Math.min(...words.map((w) => w.start)) : 0;
    const end = words.length
      ? Math.max(...words.map((w) => w.end))
      : start + 0.05;
    next.push({ text, start, end, words });
  });
  lines = next;
  window.lines = lines;
  return lines;
}

function flattenWords(lineList) {
  return lineList.flatMap((l) => l.words);
}

function buildSrt(cues) {
  const list = cues.filter((w) => w.text && String(w.text).length > 0);
  return list
    .map((w, i) => {
      const end = w.end > w.start ? w.end : w.start + 0.05;
      return `${i + 1}\n${toSrtTime(w.start)} --> ${toSrtTime(end)}\n${w.text}\n`;
    })
    .join("\n");
}

function linesToLineCues(lineList) {
  return lineList.map((line) => {
    const words = (line.words || []).filter((w) => w.text);
    const text =
      (line.text && String(line.text).trim()) ||
      words.map((w) => w.text).join(" ");
    const start = words.length
      ? Math.min(...words.map((w) => w.start))
      : Number(line.start) || 0;
    const end = words.length
      ? Math.max(...words.map((w) => w.end))
      : Number(line.end) || start + 0.05;
    return { text, start, end };
  });
}

function downloadBlob(filename, content, mime) {
  const blob = new Blob([content], {
    type: mime || "application/x-subrip;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function downloadWordSrt() {
  readLinesFromDom();
  const srt = buildSrt(flattenWords(lines));
  if (!srt.trim()) {
    showError("Nothing to download — add at least one word.");
    return;
  }
  downloadBlob(`${sourceFilename}-words.srt`, srt);
}

function downloadLineSrt() {
  readLinesFromDom();
  const srt = buildSrt(linesToLineCues(lines));
  if (!srt.trim()) {
    showError("Nothing to download — add at least one line.");
    return;
  }
  downloadBlob(`${sourceFilename}-lines.srt`, srt);
}

function downloadDualJson() {
  readLinesFromDom();
  const payload = {
    version: 1,
    filename: sourceFilename,
    lines: lines.map((line) => {
      const words = (line.words || [])
        .filter((w) => w.text)
        .map((w) => ({
          text: w.text,
          start: w.start,
          end: w.end >= w.start ? w.end : w.start + 0.05,
          effect: w.effect || null,
        }));
      const text =
        (line.text && String(line.text).trim()) ||
        words.map((w) => w.text).join(" ");
      const start = words.length
        ? Math.min(...words.map((w) => w.start))
        : Number(line.start) || 0;
      const end = words.length
        ? Math.max(...words.map((w) => w.end))
        : Number(line.end) || start + 0.05;
      return { text, start, end, words };
    }),
  };
  if (!payload.lines.length) {
    showError("Nothing to download — add at least one line.");
    return;
  }
  downloadBlob(
    `${sourceFilename}-lyrics.json`,
    JSON.stringify(payload, null, 2),
    "application/json;charset=utf-8"
  );
}

function updateCounts() {
  const nWords = editor.querySelectorAll(".word-chip").length;
  const nLines = editor.querySelectorAll(".line-block").length;
  wordCount.textContent = `${nLines} line${nLines === 1 ? "" : "s"} · ${nWords} word${
    nWords === 1 ? "" : "s"
  }`;
}

function makeWordChip(word) {
  const chip = document.createElement("div");
  chip.className = "word-chip";

  const top = document.createElement("div");
  top.className = "chip-top";

  const text = document.createElement("input");
  text.type = "text";
  text.className = "text";
  text.value = word.text || "";
  text.placeholder = "…";
  text.spellcheck = true;
  text.setAttribute("aria-label", "Word text");
  sizeTextInput(text);
  text.addEventListener("input", () => sizeTextInput(text));

  const del = document.createElement("button");
  del.type = "button";
  del.className = "chip-del";
  del.title = "Remove word";
  del.setAttribute("aria-label", "Remove word");
  del.textContent = "×";
  del.addEventListener("click", () => {
    const block = chip.closest(".line-block");
    chip.remove();
    if (block && !block.querySelector(".word-chip")) {
      const wrap = block.querySelector(".line-words");
      if (wrap && !wrap.querySelector(".line-empty")) {
        const empty = document.createElement("p");
        empty.className = "line-empty";
        empty.textContent = "Empty line — add a word";
        wrap.appendChild(empty);
      }
    }
    updateCounts();
  });

  top.append(text, del);

  const times = document.createElement("div");
  times.className = "chip-times";

  const start = document.createElement("input");
  start.type = "text";
  start.className = "time start";
  start.inputMode = "decimal";
  start.value = toDisplayTime(word.start);
  start.title = "Start (seconds)";
  start.setAttribute("aria-label", "Start time in seconds");

  const sep = document.createElement("span");
  sep.className = "sep";
  sep.textContent = "→";

  const end = document.createElement("input");
  end.type = "text";
  end.className = "time end";
  end.inputMode = "decimal";
  end.value = toDisplayTime(word.end);
  end.title = "End (seconds)";
  end.setAttribute("aria-label", "End time in seconds");

  times.append(start, sep, end);
  chip.append(top, times);
  return chip;
}

function lastWordTiming(lineEl) {
  const chips = lineEl.querySelectorAll(".word-chip");
  if (!chips.length) {
    // Use last word in document if any
    const all = editor.querySelectorAll(".word-chip");
    const last = all[all.length - 1];
    if (!last) return { start: 0, end: 0.3 };
    const end = parseTimeInput(last.querySelector("input.end")?.value);
    return { start: end, end: end + 0.3 };
  }
  const last = chips[chips.length - 1];
  const end = parseTimeInput(last.querySelector("input.end")?.value);
  return { start: end, end: end + 0.3 };
}

function makeLineBlock(line, lineIndex) {
  const block = document.createElement("section");
  block.className = "line-block";

  const head = document.createElement("div");
  head.className = "line-head";

  const label = document.createElement("span");
  label.className = "line-label";
  const lineTextPreview = (line.text || "").trim();
  label.textContent = lineTextPreview
    ? `Line ${lineIndex + 1} · ${lineTextPreview}`
    : `Line ${lineIndex + 1}`;
  label.title = lineTextPreview || `Line ${lineIndex + 1}`;

  const actions = document.createElement("div");
  actions.className = "line-actions";

  const addWord = document.createElement("button");
  addWord.type = "button";
  addWord.className = "btn mini";
  addWord.textContent = "+ Word";
  addWord.addEventListener("click", () => {
    const wrap = block.querySelector(".line-words");
    wrap.querySelector(".line-empty")?.remove();
    const t = lastWordTiming(block);
    const chip = makeWordChip({ text: "", start: t.start, end: t.end });
    wrap.appendChild(chip);
    chip.querySelector("input.text")?.focus();
    updateCounts();
  });

  const removeLine = document.createElement("button");
  removeLine.type = "button";
  removeLine.className = "btn mini danger";
  removeLine.textContent = "Remove line";
  removeLine.addEventListener("click", () => {
    block.remove();
    renumberLines();
    updateCounts();
  });

  actions.append(addWord, removeLine);
  head.append(label, actions);

  const wrap = document.createElement("div");
  wrap.className = "line-words";

  const words = Array.isArray(line.words) ? line.words : [];
  if (!words.length) {
    const empty = document.createElement("p");
    empty.className = "line-empty";
    empty.textContent = "Empty line — add a word";
    wrap.appendChild(empty);
  } else {
    words.forEach((w) => wrap.appendChild(makeWordChip(w)));
  }

  block.append(head, wrap);
  return block;
}

function renumberLines() {
  editor.querySelectorAll(".line-block").forEach((block, i) => {
    const label = block.querySelector(".line-label");
    if (!label) return;
    // Preserve " · line text" suffix if present
    const rest = label.textContent.includes(" · ")
      ? label.textContent.slice(label.textContent.indexOf(" · "))
      : "";
    label.textContent = `Line ${i + 1}${rest}`;
  });
}

function renderEditor(lineList) {
  editor.innerHTML = "";
  const frag = document.createDocumentFragment();
  lineList.forEach((line, i) => frag.appendChild(makeLineBlock(line, i)));
  editor.appendChild(frag);
  updateCounts();
}

function presentResults(data, sourceName, audioFile) {
  if (Array.isArray(data.lines) && data.lines.length) {
    lines = data.lines.map((l) => ({
      text: l.text || "",
      start: l.start,
      end: l.end,
      words: (l.words || []).map((w) => ({ ...w })),
    }));
  } else if (Array.isArray(data.words)) {
    // Back-compat if server still returns flat words
    lines = [{ text: "", words: data.words.map((w) => ({ ...w })) }];
  } else {
    lines = [];
  }
  window.lines = lines;

  sourceFilename =
    data.filename || sourceName.replace(/\.[^.]+$/, "") || "lyrics";

  if (audioFile) lastAudioFile = audioFile;

  fileNameEl.textContent = sourceName;
  const nWords = flattenWords(lines).length;
  const bits = [];
  if (data.alignmentMode) bits.push(`align: ${data.alignmentMode}`);
  if (data.taskIds?.transcription) {
    bits.push(`tx ${String(data.taskIds.transcription).slice(0, 8)}…`);
  }
  if (data.cost != null) bits.push(`${data.cost} credits`);
  if (data.language) bits.push(data.language);
  bits.push(`${lines.length} lines · ${nWords} words`);
  meta.textContent = bits.join(" · ");

  renderEditor(lines);
  show(results);
  hide(errorEl);
  setPipelineStep("ready", "done", 1);
  setStatus("Ready", `${lines.length} lines · ${nWords} words`);
  // Brief beat so the completed bar is visible, then hand off / hide
  setTimeout(() => {
    hide(statusEl);
    dropzone.classList.remove("busy");
  }, 450);

  // Plug into video editor module: dual lines+words + source audio
  if (window.Studio && typeof window.Studio.onTranscriptReady === "function") {
    window.Studio.onTranscriptReady({
      lines,
      filename: sourceFilename,
      sourceName,
      audioFile: lastAudioFile || audioFile || null,
    });
  }
}

async function openVlsFromFront(file) {
  const name = file.name || "project.vls";
  setBusy(true);
  resetPipeline();
  // Skip transcription segments — jump to “ready”
  ["upload", "lines", "words", "merge"].forEach((id) =>
    setPipelineStep(id, "done", 1)
  );
  setPipelineStep("ready", "active", 0.4);
  setStatus("Opening project…", name);

  try {
    if (window.Studio && typeof window.Studio.openVlsProject === "function") {
      await window.Studio.openVlsProject(file);
      setPipelineStep("ready", "done", 1);
      setStatus("Project open", name);
      setTimeout(() => {
        hide(statusEl);
        dropzone.classList.remove("busy");
      }, 400);
      return;
    }
    // Fallback: go straight to editor with a file pick reminder
    window.location.href = "/editor/";
    throw new Error("Studio host not ready — open .vls from the editor (Open .vls)");
  } catch (err) {
    showError(err.message || String(err));
  }
}

async function processFile(file) {
  if (!file) return;

  const name = file.name || "track.mp3";
  const isVls =
    /\.vls$/i.test(name) ||
    /visual-lyric-studio/i.test(file.type || "") ||
    (file.type === "application/json" && /\.vls$/i.test(name));

  if (isVls) {
    await openVlsFromFront(file);
    return;
  }

  const isAudio =
    /audio\//.test(file.type) ||
    /\.(mp3|wav|flac|aiff|aif|m4a|aac)$/i.test(name);

  if (!isAudio) {
    showError("Please drop an audio file (MP3) or a .vls project.");
    return;
  }

  lastAudioFile = file;

  setBusy(true);
  resetPipeline();
  setPipelineStep("upload", "active", 0.12);
  setStatus(
    "Starting pipeline…",
    `${name} · upload → lines → words → merge → editor`
  );

  try {
    const payload = await transcribeWithProgress(file);
    setPipelineStep("ready", "active", 0.5);
    setStatus("Opening editor…", name);
    presentResults(payload, name, file);
  } catch (err) {
    showError(err.message || String(err));
  }
}

dropzone.addEventListener("click", () => fileInput.click());
dropzone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fileInput.click();
  }
});

fileInput.addEventListener("change", () => {
  processFile(fileInput.files?.[0]);
  fileInput.value = "";
});

["dragenter", "dragover"].forEach((evt) => {
  dropzone.addEventListener(evt, (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.add("dragover");
  });
});

["dragleave", "drop"].forEach((evt) => {
  dropzone.addEventListener(evt, (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.remove("dragover");
  });
});

dropzone.addEventListener("drop", (e) => {
  processFile(e.dataTransfer?.files?.[0]);
});

["dragover", "drop"].forEach((evt) => {
  window.addEventListener(evt, (e) => e.preventDefault());
});

// —— Skip MP3: import line + word SRT files ——
const srtImportEl = document.getElementById("srtImport");
const skipMp3Btn = document.getElementById("skipMp3Btn");
const srtImportCancel = document.getElementById("srtImportCancel");
const linesDrop = document.getElementById("linesDrop");
const wordsDrop = document.getElementById("wordsDrop");
const linesFileInput = document.getElementById("linesFileInput");
const wordsFileInput = document.getElementById("wordsFileInput");
const linesDropMeta = document.getElementById("linesDropMeta");
const wordsDropMeta = document.getElementById("wordsDropMeta");
const srtImportStatus = document.getElementById("srtImportStatus");
const openFromSrtBtn = document.getElementById("openFromSrtBtn");

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsText(file);
  });
}

function showSrtImport() {
  if (!srtImportEl) return;
  hide(errorEl);
  hide(results);
  hide(statusEl);
  srtImportEl.classList.remove("hidden");
  if (skipMp3Btn) skipMp3Btn.classList.add("hidden");
  updateSrtImportUi();
  srtImportEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function hideSrtImport() {
  if (!srtImportEl) return;
  srtImportEl.classList.add("hidden");
  if (skipMp3Btn) skipMp3Btn.classList.remove("hidden");
  srtImportState.lineCues = null;
  srtImportState.wordCues = null;
  srtImportState.lineName = null;
  srtImportState.wordName = null;
  if (linesDrop) linesDrop.classList.remove("ready");
  if (wordsDrop) wordsDrop.classList.remove("ready");
  if (linesDropMeta) {
    linesDropMeta.innerHTML = 'Drop <code>*-lines.srt</code> or click';
  }
  if (wordsDropMeta) {
    wordsDropMeta.innerHTML = 'Drop <code>*-words.srt</code> or click';
  }
  updateSrtImportUi();
}

function updateSrtImportUi() {
  const hasL = !!(srtImportState.lineCues && srtImportState.lineCues.length);
  const hasW = !!(srtImportState.wordCues && srtImportState.wordCues.length);
  if (openFromSrtBtn) openFromSrtBtn.disabled = !(hasL && hasW);
  if (!srtImportStatus) return;
  if (hasL && hasW) {
    srtImportStatus.textContent = `Ready · ${srtImportState.lineCues.length} lines · ${srtImportState.wordCues.length} words`;
  } else if (hasL) {
    srtImportStatus.textContent = "Lines loaded — drop the word-level SRT";
  } else if (hasW) {
    srtImportStatus.textContent = "Words loaded — drop the line-level SRT";
  } else {
    srtImportStatus.textContent = "Waiting for both files…";
  }
}

async function handleSrtSideFile(file, preferredSide) {
  if (!file || !window.LyricParsers) {
    showError("Could not load subtitle parsers.");
    return;
  }
  hide(errorEl);
  const name = file.name || "transcript.srt";
  const lower = name.toLowerCase();

  // Dual JSON package → open immediately
  if (lower.endsWith(".json")) {
    try {
      const text = await readFileAsText(file);
      const pkg = LyricParsers.parseLyricPackage(text, name);
      if (!pkg || !pkg.cues.length) {
        showError("No lyrics found in that JSON.");
        return;
      }
      const merged = pkg.cues.map((c) => ({
        text: c.text,
        start: c.start,
        end: c.end,
        words: (c.words || []).map((w) => ({ ...w })),
      }));
      presentResults(
        {
          lines: merged,
          filename: name.replace(/\.json$/i, ""),
          alignmentMode: "import",
        },
        name,
        null
      );
      hideSrtImport();
      return;
    } catch (err) {
      showError(err.message || "Could not parse JSON.");
      return;
    }
  }

  try {
    const text = await readFileAsText(file);
    const { cues } = LyricParsers.parseSubtitles(text, name);
    if (!cues.length) {
      showError(`No cues found in ${name}.`);
      return;
    }

    let side = preferredSide;
    const role = LyricParsers.classifyCues(cues, name);
    if (role === "lines" || role === "words") side = role;
    // If preferredSide forced and role unknown, keep preferred

    if (side === "lines") {
      srtImportState.lineCues = cues;
      srtImportState.lineName = name;
      if (linesDrop) linesDrop.classList.add("ready");
      if (linesDropMeta) {
        linesDropMeta.textContent = `${name} · ${cues.length} cues`;
      }
      srtImportState.projectName = name
        .replace(/\.(srt|ass|ssa)$/i, "")
        .replace(/-lines?$/i, "");
    } else {
      srtImportState.wordCues = cues;
      srtImportState.wordName = name;
      if (wordsDrop) wordsDrop.classList.add("ready");
      if (wordsDropMeta) {
        wordsDropMeta.textContent = `${name} · ${cues.length} cues`;
      }
      if (!srtImportState.lineName) {
        srtImportState.projectName = name
          .replace(/\.(srt|ass|ssa)$/i, "")
          .replace(/-words?$/i, "");
      }
    }

    updateSrtImportUi();

    // Auto-open when both sides ready
    if (
      srtImportState.lineCues &&
      srtImportState.lineCues.length &&
      srtImportState.wordCues &&
      srtImportState.wordCues.length
    ) {
      // small delay so user sees "Ready" state
      setTimeout(() => openVideoFromSrtImport(), 120);
    }
  } catch (err) {
    console.error(err);
    showError(err.message || "Could not parse subtitle file.");
  }
}

async function handleSrtDropFiles(fileList, preferredSide) {
  const files = Array.from(fileList || []).filter(Boolean);
  if (!files.length) return;

  // Two files at once: assign by name/shape
  if (files.length >= 2) {
    const pair = files.slice(0, 2);
    if (pair.some((f) => f.name.toLowerCase().endsWith(".json"))) {
      const json = pair.find((f) => f.name.toLowerCase().endsWith(".json"));
      await handleSrtSideFile(json, preferredSide);
      return;
    }
    const classified = [];
    for (const f of pair) {
      const text = await readFileAsText(f);
      const { cues } = LyricParsers.parseSubtitles(text, f.name);
      const role = LyricParsers.classifyCues(cues, f.name);
      classified.push({ f, role });
    }
    let linesF = classified.find((c) => c.role === "lines");
    let wordsF = classified.find((c) => c.role === "words");
    if (!linesF || !wordsF) {
      // Fall back: more cues → words; fewer/longer text → lines
      const sorted = [...classified].sort((a, b) => {
        // Prefer filename hints already failed; use file size as weak signal
        return (a.f.size || 0) - (b.f.size || 0);
      });
      // Smaller file often lines (fewer cues as text blocks… unreliable)
      // Assign first unfilled: preferred zone first for first file
      linesF = linesF || sorted[0];
      wordsF = wordsF || sorted.find((c) => c !== linesF) || sorted[1];
    }
    if (linesF) await handleSrtSideFile(linesF.f, "lines");
    if (wordsF && wordsF !== linesF) await handleSrtSideFile(wordsF.f, "words");
    return;
  }

  await handleSrtSideFile(files[0], preferredSide);
}

function openVideoFromSrtImport() {
  if (!srtImportState.lineCues || !srtImportState.wordCues) {
    showError("Add both a line SRT and a word SRT.");
    return;
  }
  if (!window.LyricParsers || !LyricParsers.mergeLinesAndWords) {
    showError("Subtitle merge is unavailable.");
    return;
  }

  const merged = LyricParsers.mergeLinesAndWords(
    srtImportState.lineCues,
    srtImportState.wordCues
  ).map((l) => ({
    text: l.text,
    start: l.start,
    end: l.end,
    words: (l.words || []).map((w) => ({
      text: w.text,
      start: w.start,
      end: w.end,
      effect: w.effect || null,
    })),
  }));

  if (!merged.length) {
    showError("Could not merge line and word transcripts.");
    return;
  }

  lastAudioFile = null;
  presentResults(
    {
      lines: merged,
      filename: srtImportState.projectName || "lyrics",
      alignmentMode: "import",
      lineCount: merged.length,
      wordCount: merged.reduce((n, l) => n + (l.words?.length || 0), 0),
    },
    `${srtImportState.lineName || "lines"} + ${srtImportState.wordName || "words"}`,
    null
  );
}

function bindSrtDropZone(zone, input, side) {
  if (!zone || !input) return;

  const onDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };
  ["dragenter", "dragover"].forEach((ev) => {
    zone.addEventListener(ev, (e) => {
      onDrag(e);
      zone.classList.add("dragover");
    });
  });
  ["dragleave", "drop"].forEach((ev) => {
    zone.addEventListener(ev, (e) => {
      onDrag(e);
      zone.classList.remove("dragover");
    });
  });
  zone.addEventListener("drop", (e) => {
    handleSrtDropFiles(e.dataTransfer?.files, side);
  });
  zone.addEventListener("click", () => input.click());
  zone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      input.click();
    }
  });
  input.addEventListener("change", () => {
    if (input.files?.length) handleSrtDropFiles(input.files, side);
    input.value = "";
  });
}

if (skipMp3Btn) {
  skipMp3Btn.addEventListener("click", () => showSrtImport());
}
if (srtImportCancel) {
  srtImportCancel.addEventListener("click", () => hideSrtImport());
}
if (openFromSrtBtn) {
  openFromSrtBtn.addEventListener("click", () => openVideoFromSrtImport());
}
bindSrtDropZone(linesDrop, linesFileInput, "lines");
bindSrtDropZone(wordsDrop, wordsFileInput, "words");

dlSrt.addEventListener("click", downloadWordSrt);
const dlLineSrt = document.getElementById("dlLineSrt");
if (dlLineSrt) dlLineSrt.addEventListener("click", downloadLineSrt);
const dlJson = document.getElementById("dlJson");
if (dlJson) dlJson.addEventListener("click", downloadDualJson);

addLineBtn.addEventListener("click", () => {
  readLinesFromDom();
  const flat = flattenWords(lines);
  const last = flat[flat.length - 1];
  const start = last ? last.end : 0;
  lines.push({ words: [{ text: "", start, end: start + 0.3 }] });
  renderEditor(lines);
  const blocks = editor.querySelectorAll(".line-block");
  const lastBlock = blocks[blocks.length - 1];
  lastBlock?.querySelector("input.text")?.focus();
  lastBlock?.scrollIntoView({ block: "nearest" });
});

resetBtn.addEventListener("click", () => {
  lines = [];
  window.lines = lines;
  lastAudioFile = null;
  hide(results);
  hide(errorEl);
  hide(statusEl);
  hideSrtImport();
  dropzone.classList.remove("busy");
  editor.innerHTML = "";
  if (window.Studio && typeof window.Studio.showTranscribe === "function") {
    window.Studio.showTranscribe();
  }
});
