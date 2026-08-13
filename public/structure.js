/**
 * Song-section labeling from line-level lyrics/SRT timestamps.
 * Free path: local heuristic + optional online LLM (/api/structure).
 * Sections feed the video editor for timed looks (text backdrop, etc.).
 */
(function (global) {
  "use strict";

  const LABELS = [
    "intro",
    "verse",
    "prechorus",
    "chorus",
    "hook",
    "bridge",
    "breakdown",
    "instrumental",
    "outro",
  ];

  function normalizeText(t) {
    return String(t || "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function jaccard(a, b) {
    const sa = new Set(normalizeText(a).split(" ").filter(Boolean));
    const sb = new Set(normalizeText(b).split(" ").filter(Boolean));
    if (!sa.size || !sb.size) return 0;
    let inter = 0;
    sa.forEach((w) => {
      if (sb.has(w)) inter += 1;
    });
    return inter / (sa.size + sb.size - inter);
  }

  /**
   * Heuristic structure from line cues (free, offline).
   * Detects repeated lyric blocks as chorus/hook; gaps as boundaries.
   */
  function analyzeHeuristic(lines) {
    const cues = (lines || [])
      .map((l, i) => ({
        i,
        text: String(l.text || "").trim(),
        start: Number(l.start) || 0,
        end: Number(l.end) || Number(l.start) || 0,
      }))
      .filter((l) => l.text)
      .sort((a, b) => a.start - b.start);

    if (!cues.length) return { sections: [], source: "heuristic", note: "No lines" };

    // Similarity matrix — find chorus-like repeats
    const n = cues.length;
    const repeatScore = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const sim = jaccard(cues[i].text, cues[j].text);
        if (sim >= 0.55) {
          repeatScore[i] += 1;
          repeatScore[j] += 1;
        }
      }
    }
    const maxRep = Math.max(...repeatScore, 0);
    const isChorusLine = repeatScore.map((s) => maxRep > 0 && s >= Math.max(1, maxRep * 0.6));

    // Segment by large time gaps or chorus/verse flips
    const segments = [];
    let cur = {
      startIdx: 0,
      chorusish: isChorusLine[0],
    };
    for (let i = 1; i < n; i++) {
      const gap = cues[i].start - cues[i - 1].end;
      const flip = isChorusLine[i] !== cur.chorusish;
      if (gap > 3.5 || flip) {
        segments.push({ ...cur, endIdx: i - 1 });
        cur = { startIdx: i, chorusish: isChorusLine[i] };
      }
    }
    segments.push({ ...cur, endIdx: n - 1 });

    // Label segments in musical order
    let verseN = 0;
    let chorusN = 0;
    const sections = segments.map((seg, si) => {
      const start = cues[seg.startIdx].start;
      const end = Math.max(cues[seg.endIdx].end, start + 0.5);
      const len = end - start;
      const lineCount = seg.endIdx - seg.startIdx + 1;
      let label = "verse";

      if (si === 0 && (start > 2.5 || lineCount <= 2) && !seg.chorusish) {
        label = start > 1.2 ? "intro" : "verse";
      } else if (seg.chorusish) {
        chorusN += 1;
        label = chorusN === 1 ? "chorus" : "chorus";
      } else {
        verseN += 1;
        // Bridge: late non-chorus after at least one chorus
        if (chorusN >= 1 && si >= segments.length - 2 && verseN > 1) {
          label = "bridge";
        } else if (si === segments.length - 1 && !seg.chorusish) {
          label = "outro";
        } else {
          label = "verse";
        }
      }

      // Short middle section after chorus → prechorus or hook
      if (!seg.chorusish && chorusN >= 1 && lineCount <= 2 && len < 12 && si < segments.length - 1) {
        label = "prechorus";
      }

      // Final short stretch
      if (si === segments.length - 1 && len < 10 && lineCount <= 2) {
        label = "outro";
      }

      return {
        id: "sec-" + (si + 1),
        label,
        start: Math.round(start * 100) / 100,
        end: Math.round(end * 100) / 100,
        lineStart: seg.startIdx,
        lineEnd: seg.endIdx,
        confidence: seg.chorusish ? 0.72 : 0.55,
      };
    });

    // Ensure continuous coverage
    for (let i = 0; i < sections.length - 1; i++) {
      if (sections[i].end < sections[i + 1].start) {
        sections[i].end = sections[i + 1].start;
      }
    }

    return {
      sections,
      source: "heuristic",
      note: "Local structure analysis (lyric repeats + timing gaps)",
    };
  }

  function coerceSections(raw, fallbackLines) {
    const list = Array.isArray(raw) ? raw : raw && raw.sections;
    if (!Array.isArray(list) || !list.length) {
      return analyzeHeuristic(fallbackLines);
    }
    const sections = list
      .map((s, i) => {
        let label = String(s.label || s.type || s.name || "verse")
          .toLowerCase()
          .replace(/[^a-z]/g, "");
        if (label === "prechorus" || label === "prechorus") label = "prechorus";
        if (label === "pre" || label === "prechrous") label = "prechorus";
        if (label === "hookchorus") label = "hook";
        if (!LABELS.includes(label)) {
          if (/chorus|hook|refrain/.test(label)) label = "chorus";
          else if (/bridge/.test(label)) label = "bridge";
          else if (/outro|end/.test(label)) label = "outro";
          else if (/intro/.test(label)) label = "intro";
          else label = "verse";
        }
        return {
          id: s.id || "sec-" + (i + 1),
          label,
          start: Math.max(0, Number(s.start) || 0),
          end: Math.max(Number(s.end) || 0, Number(s.start) || 0) + 0.01,
          confidence: s.confidence != null ? Number(s.confidence) : 0.7,
        };
      })
      .filter((s) => s.end > s.start)
      .sort((a, b) => a.start - b.start);

    return {
      sections,
      source: (raw && raw.source) || "llm",
      note: (raw && raw.note) || "Model-labeled sections",
    };
  }

  /**
   * Call free/online structure API; falls back to heuristic.
   */
  async function analyzeStructure(lines, opts) {
    const options = opts || {};
    const heuristic = analyzeHeuristic(lines);

    if (options.forceHeuristic) return heuristic;

    try {
      const res = await fetch("/api/structure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: (lines || []).map((l) => ({
            text: l.text,
            start: l.start,
            end: l.end,
          })),
          title: options.title || "",
        }),
      });
      if (!res.ok) throw new Error("structure API " + res.status);
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.sections) && data.sections.length) {
        return coerceSections(data, lines);
      }
    } catch (err) {
      console.warn("Structure LLM unavailable, using heuristic:", err);
    }

    return heuristic;
  }

  function formatTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const r = s - m * 60;
    return m + ":" + r.toFixed(1).padStart(4, "0");
  }

  global.LyricStructure = {
    LABELS,
    analyzeHeuristic,
    analyzeStructure,
    coerceSections,
    formatTime,
  };
})(typeof window !== "undefined" ? window : globalThis);
