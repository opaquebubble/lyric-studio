/**
 * SRT & ASS/SSA subtitle parsers for Lyric Canvas.
 * Returns a normalized array of cues: { id, start, end, text, raw }
 * Times are in seconds (float).
 */

(function (global) {
  "use strict";

  function stripBom(text) {
    if (text.charCodeAt(0) === 0xfeff) return text.slice(1);
    return text;
  }

  function parseTimestampSrt(ts) {
    // 00:00:01,500 or 00:00:01.500 or 0:00:01,500
    const m = String(ts)
      .trim()
      .match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
    if (!m) return null;
    const h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    const s = parseInt(m[3], 10);
    let ms = m[4];
    // pad/truncate to 3 digits
    if (ms.length < 3) ms = ms.padEnd(3, "0");
    else if (ms.length > 3) ms = ms.slice(0, 3);
    return h * 3600 + min * 60 + s + parseInt(ms, 10) / 1000;
  }

  function parseTimestampAss(ts) {
    // H:MM:SS.cc  (centiseconds)  e.g. 0:00:01.50
    const m = String(ts)
      .trim()
      .match(/^(\d+):(\d{2}):(\d{2})[.:](\d{1,2})$/);
    if (!m) return null;
    const h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    const s = parseInt(m[3], 10);
    let cs = m[4];
    if (cs.length === 1) cs = cs + "0";
    return h * 3600 + min * 60 + s + parseInt(cs, 10) / 100;
  }

  function cleanSrtText(text) {
    return text
      .replace(/\{\\an\d\}/gi, "")
      .replace(/<[^>]+>/g, "")
      .replace(/\{[^}]*\}/g, "")
      .replace(/\r/g, "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .join("\n")
      .trim();
  }

  function cleanAssText(text) {
    // ASS override codes like {\i1}, karaoke \k, line breaks \N \n
    return String(text)
      .replace(/\{[^}]*\}/g, "")
      .replace(/\\[Nn]/g, "\n")
      .replace(/\\h/g, " ")
      .replace(/\r/g, "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .join("\n")
      .trim();
  }

  function parseSrt(content) {
    const text = stripBom(content).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const blocks = text.split(/\n\s*\n/);
    const cues = [];
    let id = 0;

    for (const block of blocks) {
      const lines = block.split("\n").filter((l) => l.trim().length || l === "");
      // trim empty edges
      while (lines.length && !lines[0].trim()) lines.shift();
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
      if (!lines.length) continue;

      let i = 0;
      // optional index line
      if (/^\d+$/.test(lines[0].trim())) i = 1;
      if (i >= lines.length) continue;

      const timeLine = lines[i];
      const tm = timeLine.match(
        /(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})/
      );
      if (!tm) continue;

      const start = parseTimestampSrt(tm[1]);
      const end = parseTimestampSrt(tm[2]);
      if (start == null || end == null) continue;

      const body = lines.slice(i + 1).join("\n");
      const cleaned = cleanSrtText(body);
      if (!cleaned) continue;

      id += 1;
      cues.push({
        id,
        start,
        end: Math.max(end, start + 0.05),
        text: cleaned,
        raw: body,
      });
    }

    return cues.sort((a, b) => a.start - b.start);
  }

  function parseAss(content) {
    const text = stripBom(content).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const lines = text.split("\n");
    let formatCols = null;
    let inEvents = false;
    const cues = [];
    let id = 0;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith(";")) continue;

      if (/^\[Events\]/i.test(trimmed)) {
        inEvents = true;
        formatCols = null;
        continue;
      }
      if (/^\[/.test(trimmed)) {
        inEvents = false;
        continue;
      }

      if (!inEvents) continue;

      if (/^Format\s*:/i.test(trimmed)) {
        formatCols = trimmed
          .replace(/^Format\s*:\s*/i, "")
          .split(",")
          .map((c) => c.trim().toLowerCase());
        continue;
      }

      if (!/^Dialogue\s*:/i.test(trimmed)) continue;

      // Dialogue: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
      // Text can contain commas — so we need format or default split strategy
      const payload = trimmed.replace(/^Dialogue\s*:\s*/i, "");

      let startStr, endStr, textPart;

      if (formatCols && formatCols.length) {
        // Split into formatCols.length parts; last column is Text (may contain commas)
        const parts = [];
        let rest = payload;
        for (let c = 0; c < formatCols.length - 1; c++) {
          const comma = rest.indexOf(",");
          if (comma === -1) {
            parts.push(rest);
            rest = "";
            break;
          }
          parts.push(rest.slice(0, comma));
          rest = rest.slice(comma + 1);
        }
        parts.push(rest);

        const map = {};
        formatCols.forEach((name, idx) => {
          map[name] = parts[idx] != null ? parts[idx] : "";
        });
        startStr = map.start;
        endStr = map.end;
        textPart = map.text != null ? map.text : "";
      } else {
        // Fallback: assume standard order, text is after 9th comma
        const parts = [];
        let rest = payload;
        for (let c = 0; c < 9; c++) {
          const comma = rest.indexOf(",");
          if (comma === -1) break;
          parts.push(rest.slice(0, comma));
          rest = rest.slice(comma + 1);
        }
        startStr = parts[1];
        endStr = parts[2];
        textPart = rest;
      }

      const start = parseTimestampAss(startStr);
      const end = parseTimestampAss(endStr);
      if (start == null || end == null) continue;

      const cleaned = cleanAssText(textPart);
      if (!cleaned) continue;

      id += 1;
      cues.push({
        id,
        start,
        end: Math.max(end, start + 0.05),
        text: cleaned,
        raw: textPart,
      });
    }

    return cues.sort((a, b) => a.start - b.start);
  }

  function detectFormat(filename, content) {
    const name = (filename || "").toLowerCase();
    if (name.endsWith(".ass") || name.endsWith(".ssa")) return "ass";
    if (name.endsWith(".srt")) return "srt";

    const head = stripBom(content).slice(0, 400);
    if (/\[Script Info\]/i.test(head) || /\[V4\+?\s*Styles\]/i.test(head) || /Dialogue\s*:/i.test(head)) {
      return "ass";
    }
    if (/\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->\s*\d{1,2}:\d{2}:\d{2}/.test(head)) {
      return "srt";
    }
    // default try srt
    return "srt";
  }

  function parseSubtitles(content, filename) {
    const format = detectFormat(filename, content);
    const cues = format === "ass" ? parseAss(content) : parseSrt(content);
    return { format, cues };
  }

  function formatTime(seconds, withMs) {
    if (!isFinite(seconds) || seconds < 0) seconds = 0;
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 10);
    const mm = String(m).padStart(h > 0 ? 2 : 1, "0");
    const ss = String(s).padStart(2, "0");
    if (h > 0) {
      return withMs ? `${h}:${String(m).padStart(2, "0")}:${ss}.${ms}` : `${h}:${String(m).padStart(2, "0")}:${ss}`;
    }
    return withMs ? `${m}:${ss}.${ms}` : `${m}:${ss}`;
  }

  function formatTimeSrt(seconds) {
    if (!isFinite(seconds) || seconds < 0) seconds = 0;
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    const ms = Math.round((seconds % 1) * 1000);
    // Guard against ms rounding to 1000
    if (ms >= 1000) {
      return formatTimeSrt(Math.floor(seconds) + 1);
    }
    return (
      String(h).padStart(2, "0") +
      ":" +
      String(m).padStart(2, "0") +
      ":" +
      String(s).padStart(2, "0") +
      "," +
      String(ms).padStart(3, "0")
    );
  }

  /**
   * Serialize cues to SRT text. Each cue needs start, end, text.
   * Blank / missing text cues are skipped.
   */
  function cuesToSrt(cues) {
    const list = (cues || []).filter((c) => {
      const t = c && c.text != null ? String(c.text).trim() : "";
      return t.length > 0;
    });
    return list
      .map((c, i) => {
        const start = Number(c.start) || 0;
        const end = Math.max(Number(c.end) || 0, start + 0.05);
        const text = String(c.text).replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
        return `${i + 1}\n${formatTimeSrt(start)} --> ${formatTimeSrt(end)}\n${text}\n`;
      })
      .join("\n");
  }

  /**
   * Flatten line cues with nested words into one cue per word (for *-words.srt).
   */
  function flattenWordCues(cues) {
    const out = [];
    for (const c of cues || []) {
      if (c.words && c.words.length) {
        for (const w of c.words) {
          const text = w && w.text != null ? String(w.text).trim() : "";
          if (!text) continue;
          const start = Number(w.start);
          const end = Number(w.end);
          out.push({
            start: Number.isFinite(start) ? start : Number(c.start) || 0,
            end: Number.isFinite(end)
              ? end
              : (Number.isFinite(start) ? start : Number(c.start) || 0) + 0.05,
            text,
          });
        }
      } else if (c && c.text != null && String(c.text).trim()) {
        // Already word-level (or plain line) — emit as-is
        out.push({
          start: Number(c.start) || 0,
          end: Number(c.end) || (Number(c.start) || 0) + 0.05,
          text: String(c.text).trim(),
        });
      }
    }
    return out.sort((a, b) => a.start - b.start || a.end - b.end);
  }

  /**
   * Line-level cues for *-lines.srt export (uses cue text, not nested words).
   */
  function toLineCues(cues) {
    return (cues || [])
      .map((c) => {
        let text = c && c.text != null ? String(c.text).trim() : "";
        if (!text && c.words && c.words.length) {
          text = c.words.map((w) => w.text).filter(Boolean).join(" ").trim();
        }
        if (!text) return null;
        return {
          start: Number(c.start) || 0,
          end: Number(c.end) || (Number(c.start) || 0) + 0.05,
          text,
        };
      })
      .filter(Boolean);
  }

  function durationFromCues(cues, pad) {
    if (!cues.length) return 0;
    const end = Math.max(...cues.map((c) => c.end));
    return end + (pad != null ? pad : 0.5);
  }

  function findActiveCue(cues, t) {
    // binary search for cue where start <= t < end
    let lo = 0;
    let hi = cues.length - 1;
    let best = null;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const c = cues[mid];
      if (t < c.start) hi = mid - 1;
      else if (t >= c.end) lo = mid + 1;
      else return c;
    }
    // overlapping / edge: linear scan nearby if needed
    for (let i = Math.max(0, lo - 2); i < Math.min(cues.length, lo + 3); i++) {
      const c = cues[i];
      if (t >= c.start && t < c.end) return c;
    }
    return best;
  }

  /**
   * Keep a line on screen for up to `holdSec` after its sung end.
   * Never overlaps the next cue (hold is clamped to the gap).
   */
  function findActiveCueHeld(cues, t, holdSec) {
    const active = findActiveCue(cues, t);
    if (active) return active;
    const hold = Math.max(0, Number(holdSec) || 0);
    if (hold <= 0 || !cues || !cues.length) return null;

    // Last cue that has already finished
    let prevIdx = -1;
    for (let i = 0; i < cues.length; i++) {
      if (t >= Number(cues[i].end)) prevIdx = i;
      else break; // time-ordered
    }
    if (prevIdx < 0) return null;
    const prev = cues[prevIdx];
    const prevEnd = Number(prev.end) || 0;
    const nextStart =
      prevIdx + 1 < cues.length ? Number(cues[prevIdx + 1].start) : Infinity;
    const holdUntil = Math.min(prevEnd + hold, nextStart);
    if (t >= prevEnd && t < holdUntil) return prev;
    return null;
  }

  /**
   * Karaoke fill: show the next line up to `leadSec` early, but never before
   * the previous line has fully left (sung end + optional hold).
   * Fill stays at 0 until real word/line start times.
   */
  function findActiveCueKaraoke(cues, t, leadSec, holdSec) {
    if (!cues || !cues.length) return null;
    const lead =
      leadSec != null && Number.isFinite(Number(leadSec))
        ? Math.max(0, Number(leadSec))
        : 1;
    const hold = Math.max(0, Number(holdSec) || 0);

    // Body or post-end hold first
    const held = findActiveCueHeld(cues, t, hold);
    if (held) return held;

    // Gap / pre-roll: next upcoming cue
    let nextIdx = -1;
    for (let i = 0; i < cues.length; i++) {
      if (t < cues[i].start) {
        nextIdx = i;
        break;
      }
    }
    if (nextIdx < 0) return null;

    const next = cues[nextIdx];
    const prevEnd = nextIdx > 0 ? Number(cues[nextIdx - 1].end) || 0 : -Infinity;
    // Previous line is fully gone after its hold (clamped to this start)
    const prevGone =
      nextIdx > 0 ? Math.min(prevEnd + hold, Number(next.start)) : -Infinity;
    if (t < prevGone) return null;

    const showFrom = Math.max(prevGone, Number(next.start) - lead);
    if (t >= showFrom && t < next.start) return next;
    return null;
  }

  function findActiveCueIndex(cues, t) {
    for (let i = 0; i < cues.length; i++) {
      if (t >= cues[i].start && t < cues[i].end) return i;
    }
    // nearest upcoming or last past
    for (let i = 0; i < cues.length; i++) {
      if (cues[i].start > t) return i - 1;
    }
    return cues.length - 1;
  }

  /**
   * Fade display window:
   * - Active cue body
   * - Optional solid hold after end (`holdSec`)
   * - Fade out after hold (remaining gap before next line)
   * - Pre-roll before start (fade in a bit early)
   * Never two lines at once; next line shoves previous out at nextStart.
   */
  function findActiveCueFade(cues, t, fadeInSec, fadeOutSec, holdSec) {
    if (!cues || !cues.length) return null;
    const fin = Math.max(0, Number(fadeInSec) || 0.35);
    const fout = Math.max(0, Number(fadeOutSec) || 0.4);
    const hold = Math.max(0, Number(holdSec) || 0);

    // Body + solid hold
    const held = findActiveCueHeld(cues, t, hold);
    if (held) return held;

    let nextIdx = -1;
    for (let i = 0; i < cues.length; i++) {
      if (t < cues[i].start) {
        nextIdx = i;
        break;
      }
    }
    const prevIdx = nextIdx >= 0 ? nextIdx - 1 : cues.length - 1;
    const prev = prevIdx >= 0 ? cues[prevIdx] : null;
    const next = nextIdx >= 0 ? cues[nextIdx] : null;
    const prevEnd = prev ? Number(prev.end) || 0 : -Infinity;
    const nextStart = next ? Number(next.start) || 0 : Infinity;
    const solidUntil = prev ? Math.min(prevEnd + hold, nextStart) : -Infinity;
    const prevGone = prev ? Math.min(solidUntil + fout, nextStart) : -Infinity;

    // Fade-out after solid hold (priority over pre-roll)
    if (prev && t >= solidUntil && t < prevGone) return prev;

    // Pre-roll: next line after previous is fully gone
    if (next && t < nextStart) {
      const preFrom = Math.max(prevGone > -Infinity ? prevGone : -Infinity, nextStart - fin);
      if (t >= preFrom) return next;
    }

    return null;
  }

  /** Previous cue end before this one (-Infinity if first). */
  function prevCueEnd(cues, cue) {
    if (!cues || !cue) return -Infinity;
    let idx = -1;
    if (cue.id != null) {
      for (let i = 0; i < cues.length; i++) {
        if (cues[i].id === cue.id) {
          idx = i;
          break;
        }
      }
    }
    if (idx < 0) {
      for (let i = 0; i < cues.length; i++) {
        if (cues[i] === cue) {
          idx = i;
          break;
        }
      }
    }
    if (idx < 0) {
      const s0 = Number(cue.start);
      const e0 = Number(cue.end);
      for (let i = 0; i < cues.length; i++) {
        if (Number(cues[i].start) === s0 && Number(cues[i].end) === e0) {
          idx = i;
          break;
        }
      }
    }
    if (idx > 0) return Number(cues[idx - 1].end) || 0;
    return -Infinity;
  }

  /** Next cue start after this one (Infinity if last). */
  function nextCueStart(cues, cue) {
    if (!cues || !cue) return Infinity;
    // Prefer sequential index (cues are time-ordered)
    let idx = -1;
    if (cue.id != null) {
      for (let i = 0; i < cues.length; i++) {
        if (cues[i].id === cue.id) {
          idx = i;
          break;
        }
      }
    }
    if (idx < 0) {
      for (let i = 0; i < cues.length; i++) {
        if (cues[i] === cue) {
          idx = i;
          break;
        }
      }
    }
    if (idx < 0) {
      // Match by start/end
      const s0 = Number(cue.start);
      const e0 = Number(cue.end);
      for (let i = 0; i < cues.length; i++) {
        if (Number(cues[i].start) === s0 && Number(cues[i].end) === e0) {
          idx = i;
          break;
        }
      }
    }
    if (idx >= 0 && idx + 1 < cues.length) {
      return Number(cues[idx + 1].start) || Infinity;
    }
    return Infinity;
  }

  function looksWordLevel(cues) {
    if (!cues || cues.length < 6) return false;
    let single = 0;
    let shortDur = 0;
    for (const c of cues) {
      const t = String(c.text || "").trim();
      if (!t) continue;
      if (!/\s/.test(t)) single += 1;
      if (c.end - c.start <= 1.25) shortDur += 1;
    }
    const n = cues.length;
    return single / n >= 0.65 && shortDur / n >= 0.5;
  }

  /**
   * Guess role from filename (AudioShake exports: *-lines.srt / *-words.srt)
   * or cue shape. Returns "lines" | "words" | "unknown".
   */
  function classifyCues(cues, filename) {
    const name = (filename || "").toLowerCase();
    if (/-lines?\.(srt|ass|ssa)$/.test(name) || /lines?\.(srt|ass|ssa)$/.test(name)) {
      return "lines";
    }
    if (/-words?\.(srt|ass|ssa)$/.test(name) || /words?\.(srt|ass|ssa)$/.test(name)) {
      return "words";
    }
    if (looksWordLevel(cues)) return "words";
    if (cues && cues.length && cues.every((c) => /\s/.test(String(c.text || "").trim()) || String(c.text || "").length > 12)) {
      return "lines";
    }
    if (cues && cues.length >= 2 && !looksWordLevel(cues)) return "lines";
    return "unknown";
  }

  function normalizeToken(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}']+/gu, "");
  }

  /**
   * Merge line-level cues (display structure) with word-level cues (timings).
   * Display text + span come from lines; each line gets a `words` array.
   */
  function mergeLinesAndWords(lineCues, wordCues) {
    const lines = (lineCues || []).map((c, i) => ({
      id: i + 1,
      start: c.start,
      end: Math.max(c.end, c.start + 0.05),
      text: String(c.text || "").trim(),
      raw: c.raw,
      words: [],
    }));
    const words = (wordCues || [])
      .map((w) => ({
        text: String(w.text || "").trim(),
        start: Number(w.start) || 0,
        end: Number(w.end) || Number(w.start) || 0,
      }))
      .filter((w) => w.text.length)
      .sort((a, b) => a.start - b.start || a.end - b.end);

    if (!lines.length) {
      // words only — each word is its own "line" (no fake grouping)
      return words.map((w, i) => ({
        id: i + 1,
        start: w.start,
        end: Math.max(w.end, w.start + 0.05),
        text: w.text,
        words: [{ ...w }],
      }));
    }

    if (!words.length) {
      return lines.map((l) => ({
        ...l,
        words: [{ text: l.text.replace(/\n/g, " "), start: l.start, end: l.end }],
      }));
    }

    const used = new Array(words.length).fill(false);

    // Pass 1: sequential token match against each line's text
    let wi = 0;
    for (let li = 0; li < lines.length; li++) {
      const tokens = lines[li].text
        .split(/\s+/)
        .map(normalizeToken)
        .filter(Boolean);
      if (!tokens.length) continue;
      let ti = 0;
      let skips = 0;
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
          lines[li].words.push({ ...words[wi] });
          used[wi] = true;
          wi += 1;
          ti += 1;
          skips = 0;
        } else {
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
            lines[li].words.push({ ...words[found] });
            used[found] = true;
            wi = found + 1;
            ti += 1;
            skips = 0;
          } else if (skips < 3) {
            wi += 1;
            skips += 1;
          } else {
            ti += 1;
            skips = 0;
          }
        }
      }
    }

    // Pass 2: leftovers by midpoint into line windows
    for (let i = 0; i < words.length; i++) {
      if (used[i]) continue;
      const w = words[i];
      const mid = (w.start + w.end) / 2;
      let best = 0;
      let bestDist = Infinity;
      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        if (mid >= line.start && mid < line.end) {
          best = li;
          bestDist = 0;
          break;
        }
        const dist = mid < line.start ? line.start - mid : mid - line.end;
        if (dist < bestDist) {
          bestDist = dist;
          best = li;
        }
      }
      lines[best].words.push({ ...w });
      used[i] = true;
    }

    for (const line of lines) {
      line.words.sort((a, b) => a.start - b.start || a.end - b.end);
      if (!line.words.length) {
        line.words.push({
          text: line.text.replace(/\n/g, " "),
          start: line.start,
          end: line.end,
        });
      }
    }

    return lines;
  }

  /**
   * Import timing lead — subtracted once from every start/end (lines + words)
   * when subtitle data first enters the editor. Simple, universal, no per-effect hacks.
   */
  const TIMING_LEAD_SEC = 0.2; // 200ms earlier

  /**
   * Shift all cue/word times earlier by `lead` seconds (default TIMING_LEAD_SEC).
   * Idempotent via `_timingLeadApplied` so loadProject isn't double-shifted.
   */
  function applyImportTimingLead(cues, leadSec) {
    const lead = leadSec != null ? Number(leadSec) : TIMING_LEAD_SEC;
    if (!Array.isArray(cues) || !cues.length || !lead) return cues || [];
    return cues.map((c) => {
      if (!c || c._timingLeadApplied) return c;
      const start = Math.max(0, Number(c.start) - lead);
      const end = Math.max(start + 0.02, Number(c.end) - lead);
      const out = { ...c, start, end, _timingLeadApplied: true };
      if (Array.isArray(c.words) && c.words.length) {
        out.words = c.words.map((w) => {
          const ws = Math.max(0, Number(w.start) - lead);
          const we = Math.max(ws + 0.02, Number(w.end) - lead);
          return { ...w, start: ws, end: we };
        });
      }
      return out;
    });
  }

  /**
   * Karaoke / typewriter fill 0..1 from nested word timestamps when present.
   */
  function cueFillProgress(cue, time) {
    if (!cue) return 0;
    const words = cue.words;
    if (!words || words.length < 2) {
      const dur = Math.max(0.001, cue.end - cue.start);
      return clamp01((time - cue.start) / dur);
    }

    let totalChars = 0;
    const segments = [];
    for (let i = 0; i < words.length; i++) {
      if (i > 0) {
        const spaceStart = words[i - 1].end;
        const spaceEnd = Math.max(spaceStart, words[i].start);
        segments.push({ len: 1, start: spaceStart, end: spaceEnd });
        totalChars += 1;
      }
      const w = words[i];
      const len = String(w.text || "").length;
      segments.push({
        len,
        start: w.start,
        end: Math.max(w.end, w.start + 0.02),
      });
      totalChars += len;
    }
    if (totalChars <= 0) return 0;

    let filled = 0;
    for (const seg of segments) {
      if (time >= seg.end) filled += seg.len;
      else if (time > seg.start) {
        const d = Math.max(0.001, seg.end - seg.start);
        filled += seg.len * clamp01((time - seg.start) / d);
        break;
      } else break;
    }
    return clamp01(filled / totalChars);
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  /**
   * Combined package from AudioShake Lyrics (or hand-authored):
   * { lines: [{ text, start, end, words: [{ text, start, end }] }] }
   */
  function parseLyricPackage(text, filename) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return null;
    }
    if (!data || typeof data !== "object") return null;

    // Nested lines with words
    if (Array.isArray(data.lines) && data.lines.length) {
      const hasWords = data.lines.some(
        (l) => Array.isArray(l.words) && l.words.length
      );
      const cues = data.lines.map((l, i) => {
        const words = (Array.isArray(l.words) ? l.words : [])
          .map((w) => ({
            text: String(w.text || "").trim(),
            start: Number(w.start) || 0,
            end: Number(w.end) || Number(w.start) || 0,
          }))
          .filter((w) => w.text);
        const textLine =
          String(l.text || "").trim() ||
          words.map((w) => w.text).join(" ");
        let start = l.start != null ? Number(l.start) : NaN;
        let end = l.end != null ? Number(l.end) : NaN;
        if (words.length) {
          if (!Number.isFinite(start)) start = words[0].start;
          if (!Number.isFinite(end)) end = words[words.length - 1].end;
        }
        if (!Number.isFinite(start)) start = 0;
        if (!Number.isFinite(end)) end = start + 0.05;
        return {
          id: i + 1,
          start,
          end: Math.max(end, start + 0.05),
          text: textLine,
          words:
            words.length > 0
              ? words
              : [{ text: textLine, start, end: Math.max(end, start + 0.05) }],
        };
      });
      return {
        format: "json",
        cues,
        dual: hasWords,
        source: filename || "lyrics.json",
      };
    }

    // Separate arrays
    if (Array.isArray(data.transcriptA?.lines) || Array.isArray(data.lineCues)) {
      const lineSrc = data.transcriptA?.lines || data.lineCues || data.lines || [];
      const wordSrc =
        data.transcriptB?.words || data.wordCues || data.words || [];
      const lineCues = lineSrc.map((l) => ({
        start: Number(l.start) || 0,
        end: Number(l.end) || 0,
        text: String(l.text || "").trim(),
      }));
      const wordCues = wordSrc.map((w) => ({
        start: Number(w.start) || 0,
        end: Number(w.end) || 0,
        text: String(w.text || "").trim(),
      }));
      const cues = mergeLinesAndWords(lineCues, wordCues);
      return {
        format: "json",
        cues,
        dual: wordCues.length > 0 && lineCues.length > 0,
        source: filename || "lyrics.json",
      };
    }

    return null;
  }

  function countWords(cues) {
    return (cues || []).reduce((n, c) => {
      if (c.words && c.words.length) return n + c.words.length;
      return n + 1;
    }, 0);
  }

  global.LyricParsers = {
    parseSrt,
    parseAss,
    parseSubtitles,
    detectFormat,
    formatTime,
    formatTimeSrt,
    cuesToSrt,
    flattenWordCues,
    toLineCues,
    durationFromCues,
    findActiveCue,
    findActiveCueHeld,
    findActiveCueKaraoke,
    findActiveCueFade,
    prevCueEnd,
    nextCueStart,
    findActiveCueIndex,
    looksWordLevel,
    classifyCues,
    mergeLinesAndWords,
    cueFillProgress,
    TIMING_LEAD_SEC,
    applyImportTimingLead,
    parseLyricPackage,
    countWords,
  };
})(typeof window !== "undefined" ? window : globalThis);
