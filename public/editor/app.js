/**
 * Lyric Canvas — main application
 */
(function () {
  "use strict";

  // Dual-track sample: lines for display + words for karaoke fill
  const SAMPLE_LINES_SRT = `1
00:00:00,400 --> 00:00:02,000
Drop your lyrics file

2
00:00:02,400 --> 00:00:04,200
Watch the graphics bloom

3
00:00:04,600 --> 00:00:06,800
Every line becomes a scene

4
00:00:07,200 --> 00:00:09,400
Neon nights and quiet films

5
00:00:09,800 --> 00:00:12,200
Style it. Time it. Export it.

6
00:00:12,600 --> 00:00:14,800
This is Lyric Canvas
`;

  const SAMPLE_WORDS_SRT = `1
00:00:00,400 --> 00:00:00,650
Drop

2
00:00:00,650 --> 00:00:00,900
your

3
00:00:00,900 --> 00:00:01,350
lyrics

4
00:00:01,350 --> 00:00:01,900
file

5
00:00:02,400 --> 00:00:02,700
Watch

6
00:00:02,700 --> 00:00:02,900
the

7
00:00:02,900 --> 00:00:03,450
graphics

8
00:00:03,450 --> 00:00:04,100
bloom

9
00:00:04,600 --> 00:00:04,950
Every

10
00:00:04,950 --> 00:00:05,250
line

11
00:00:05,250 --> 00:00:05,800
becomes

12
00:00:05,800 --> 00:00:06,000
a

13
00:00:06,000 --> 00:00:06,700
scene

14
00:00:07,200 --> 00:00:07,550
Neon

15
00:00:07,550 --> 00:00:07,950
nights

16
00:00:07,950 --> 00:00:08,150
and

17
00:00:08,150 --> 00:00:08,550
quiet

18
00:00:08,550 --> 00:00:09,300
films

19
00:00:09,800 --> 00:00:10,200
Style

20
00:00:10,200 --> 00:00:10,450
it

21
00:00:10,550 --> 00:00:10,900
Time

22
00:00:10,900 --> 00:00:11,150
it

23
00:00:11,300 --> 00:00:11,700
Export

24
00:00:11,700 --> 00:00:12,100
it

25
00:00:12,600 --> 00:00:12,900
This

26
00:00:12,900 --> 00:00:13,100
is

27
00:00:13,100 --> 00:00:13,500
Lyric

28
00:00:13,500 --> 00:00:14,600
Canvas
`;

  // —— State ——
  const state = {
    cues: [],
    lineCues: null, // raw line-level (before merge)
    wordCues: null, // raw word-level
    dual: false,
    format: "srt",
    projectName: "Untitled",
    duration: 0,
    time: 0,
    playing: false,
    speed: 1,
    audio: null,
    audioUrl: null,
    /** Original audio filename when known (for .vls export) */
    audioName: null,
    /** MIME type of loaded audio */
    audioMime: null,
    style: {
      ...(
        LyricPresets.find((p) => p.id === "scholar") ||
        LyricPresets[0]
      ).style,
    },
    presetId: "scholar",
    /** @type {Array<{id?:string,label:string,start:number,end:number,style?:object}>} */
    sections: [],
    raf: null,
    lastTs: 0,
    exportAbort: false,
    /** @type {{ cueId: number, wordIndex: number } | null} */
    selectedWord: null,
    expandedCueId: null,
    /** @type {number|null} cue id being edited on the video preview */
    inlineEditCueId: null,
    /** Live + offline audio analysis for visualizer backgrounds */
    audioGraph: null,
    /** Word timeline zoom (px per second) */
    wordTimelinePxPerSec: 90,
  };

  // —— DOM ——
  const $ = (id) => document.getElementById(id);
  const landing = $("landing");
  const editor = $("editor");
  const dropzone = $("dropzone");
  const fileInput = $("fileInput");
  const canvas = $("stage");
  const renderer = new LyricRenderer(canvas);

  // —— Audio analysis ——
  // Precompute continuous filter envelopes + multi-band spectrum (timeline-locked).
  // Compensate speaker/pipeline latency so motion matches what you hear.
  const WAVE_POINTS = 96;
  const ENV_FPS = 100; // envelope samples per second
  /** EQ bar count — each bar is a real log-spaced frequency band */
  const SPECTRUM_BARS = 32;
  const SPEC_FMIN = 40; // Hz
  const SPEC_FMAX = 12000; // Hz
  const audioViz = {
    ctx: null,
    analyser: null,
    source: null,
    /** Master gain — keeps MediaElementSource always audible */
    gain: null,
    timeDom: null,
    floatWave: null,
    prevBass: 0,
    beat: 0,
    /**
     * @type {null | {
     *   pcm: Float32Array,
     *   sampleRate: number,
     *   fps: number,
     *   bass: Float32Array,
     *   mid: Float32Array,
     *   treble: Float32Array,
     *   energy: Float32Array,
     *   beat: Float32Array,
     *   spectrum: Float32Array,
     *   spectrumBars: number,
     *   spectrumEdges: Float32Array,
     * }}
     */
    offline: null,
    offlineUrl: null,
  };

  function ensureAudioGraph(audioEl) {
    if (!audioEl) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      // Never reuse a closed context
      if (audioViz.ctx && audioViz.ctx.state === "closed") {
        audioViz.ctx = null;
        audioViz.gain = null;
        audioViz.source = null;
      }
      if (!audioViz.ctx) audioViz.ctx = new AC();

      // Master gain (unity) so we always have a stable sink
      if (!audioViz.gain || audioViz.gain.context !== audioViz.ctx) {
        audioViz.gain = audioViz.ctx.createGain();
        audioViz.gain.gain.value = 1;
        audioViz.gain.connect(audioViz.ctx.destination);
      }

      // createMediaElementSource can only run once per element — and once called,
      // element audio ONLY exits through the Web Audio graph.
      if (!audioEl._lyricSource || audioEl._lyricSource.context !== audioViz.ctx) {
        // If element was bound to a dead context, we cannot re-bind the same element.
        // Caller should create a fresh Audio() in that case.
        if (audioEl._lyricSource && audioEl._lyricSource.context !== audioViz.ctx) {
          console.warn("Audio element bound to old context — recreate the element");
          return null;
        }
        audioViz.source = audioViz.ctx.createMediaElementSource(audioEl);
        audioEl._lyricSource = audioViz.source;
      } else {
        audioViz.source = audioEl._lyricSource;
      }

      // Reconnect pass-through: source → gain → speakers
      try {
        audioViz.source.disconnect();
      } catch (_) {}
      audioViz.source.connect(audioViz.gain);

      // Ensure element itself isn't muted
      try {
        audioEl.muted = false;
        if (!(audioEl.volume > 0)) audioEl.volume = 1;
      } catch (_) {}

      return audioViz.ctx;
    } catch (err) {
      console.warn("Audio graph unavailable", err);
      return null;
    }
  }

  function resumeAudioCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!audioViz.ctx && AC) {
      try {
        audioViz.ctx = new AC();
      } catch (err) {
        console.warn("AudioContext create failed", err);
        return Promise.resolve();
      }
    }
    if (!audioViz.ctx) return Promise.resolve();
    if (audioViz.ctx.state === "suspended" || audioViz.ctx.state === "interrupted") {
      return audioViz.ctx.resume().catch((err) => {
        console.warn("AudioContext resume failed", err);
      });
    }
    return Promise.resolve();
  }

  function normalizeAudioMime(mime, name) {
    const m = String(mime || "").toLowerCase().trim();
    if (m === "audio/mp3" || m === "audio/x-mp3" || m === "audio/mpeg3") {
      return "audio/mpeg";
    }
    if (m === "audio/x-wav" || m === "audio/wave") return "audio/wav";
    if (m === "audio/x-m4a" || m === "audio/m4a") return "audio/mp4";
    if (m === "audio/x-flac") return "audio/flac";
    if (m.indexOf("audio/") === 0) return m;
    return guessAudioMime(name) || "audio/mpeg";
  }

  /** Detect container from magic bytes when mime is missing/wrong. */
  function sniffAudioMime(bytes, fallback) {
    if (!bytes || bytes.length < 4) return fallback || "audio/mpeg";
    const b = bytes;
    // ID3 tag or MPEG frame sync
    if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) return "audio/mpeg";
    if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return "audio/mpeg";
    // RIFF....WAVE
    if (
      b[0] === 0x52 &&
      b[1] === 0x49 &&
      b[2] === 0x46 &&
      b[3] === 0x46 &&
      b.length >= 12 &&
      b[8] === 0x57 &&
      b[9] === 0x41 &&
      b[10] === 0x56 &&
      b[11] === 0x45
    ) {
      return "audio/wav";
    }
    // OggS
    if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) {
      return "audio/ogg";
    }
    // fLaC
    if (b[0] === 0x66 && b[1] === 0x4c && b[2] === 0x61 && b[3] === 0x43) {
      return "audio/flac";
    }
    // ....ftyp (MP4/M4A)
    if (
      b.length >= 8 &&
      b[4] === 0x66 &&
      b[5] === 0x74 &&
      b[6] === 0x79 &&
      b[7] === 0x70
    ) {
      return "audio/mp4";
    }
    return fallback || "audio/mpeg";
  }

  /**
   * Convert a data: URL into a blob: object URL with correct audio mime.
   * Prefer this over fetch(dataUrl) — more reliable for large embedded VLS audio.
   */
  function dataUrlToObjectUrl(dataUrl, preferredMime, name) {
    const raw = String(dataUrl || "");
    if (!/^data:/i.test(raw)) return raw;
    const comma = raw.indexOf(",");
    if (comma < 0) throw new Error("Malformed data URL");
    const meta = raw.slice(0, comma);
    const payload = raw.slice(comma + 1).replace(/\s/g, "");
    const mimeMatch = meta.match(/^data:([^;,]+)/i);
    let mime = normalizeAudioMime(
      (mimeMatch && mimeMatch[1]) || preferredMime,
      name
    );
    const isB64 = /;base64/i.test(meta);
    let bytes;
    if (isB64) {
      const bin = atob(payload);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } else {
      const str = decodeURIComponent(payload);
      bytes = new Uint8Array(str.length);
      for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i);
    }
    if (!bytes.length) throw new Error("Empty audio payload");
    mime = sniffAudioMime(bytes, mime);
    const blob = new Blob([bytes], { type: mime });
    return { url: URL.createObjectURL(blob), mime, byteLength: bytes.length };
  }

  async function toPlayableUrl(url, preferredMime, name) {
    if (!url) return { url, mime: preferredMime };
    if (/^data:/i.test(url)) {
      try {
        return dataUrlToObjectUrl(url, preferredMime, name);
      } catch (err) {
        console.warn("data→blob conversion failed", err);
        return { url, mime: preferredMime };
      }
    }
    // Already blob:/http(s): — keep as-is
    return { url, mime: preferredMime };
  }

  function whenAudioCanPlay(audio, timeoutMs = 8000) {
    if (!audio) return Promise.resolve();
    if (audio.readyState >= 2 /* HAVE_CURRENT_DATA */) return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        audio.removeEventListener("canplay", finish);
        audio.removeEventListener("loadeddata", finish);
        audio.removeEventListener("error", finish);
        resolve();
      };
      audio.addEventListener("canplay", finish, { once: true });
      audio.addEventListener("loadeddata", finish, { once: true });
      audio.addEventListener("error", finish, { once: true });
      setTimeout(finish, timeoutMs);
    });
  }

  /**
   * Speaker buffer: HTMLMediaElement.currentTime runs slightly ahead of what
   * leaves the DAC (especially via MediaElementSource). Small number only —
   * over-subtracting made the whole visualizer feel late.
   */
  function speakerLagSec() {
    const ctx = audioViz.ctx;
    if (ctx) {
      const out = typeof ctx.outputLatency === "number" ? ctx.outputLatency : 0;
      const base = typeof ctx.baseLatency === "number" ? ctx.baseLatency : 0;
      // Use a fraction of reported latency; Safari often over-reports.
      return clamp((out + base) * 0.35, 0, 0.04);
    }
    return 0.015;
  }

  /**
   * Look-ahead so precomputed envelopes (one-pole + attack/release) and
   * per-frame display smoothing land on the beat you hear — not after it.
   * Positive = sample later in the file than currentTime (graphics lead the clock).
   */
  const VIZ_LOOKAHEAD_SEC = 0.09;

  /** Soft map raw RMS → open dynamic range (no early hard clip at 1). */
  function softUnit(rms, knee) {
    // Asymptotic: half-scale at rms≈knee, still climbing well past that
    if (rms <= 0) return 0;
    return rms / (rms + knee);
  }

  /** Percentile of a Float32Array (copy-sort — n is ~few thousand max). */
  function percentile(arr, p) {
    const n = arr.length;
    if (!n) return 1e-6;
    const tmp = new Float32Array(n);
    tmp.set(arr);
    tmp.sort();
    const i = clamp(Math.floor(p * (n - 1)), 0, n - 1);
    return Math.max(tmp[i], 1e-6);
  }

  /**
   * Normalize envelope so only true peaks approach 1.
   * Uses ~97th percentile as “full scale” with headroom for spikes.
   */
  function normalizeEnvelope(arr, peakP = 0.97) {
    const peak = percentile(arr, peakP);
    // Leave ~12% headroom above p97 so the absolute loudest still grow
    const scale = 1 / (peak * 1.12);
    for (let i = 0; i < arr.length; i++) {
      const x = arr[i] * scale;
      // Gentle curve: keep quiet readable, preserve loud differentiation
      arr[i] = x <= 0 ? 0 : Math.min(1, Math.pow(x, 0.9));
    }
    return peak;
  }

  /** Log-spaced band edges (Hz) for EQ bars: bar i covers edges[i]..edges[i+1]. */
  function buildSpectrumEdges(nBars, fMin, fMax) {
    const edges = new Float32Array(nBars + 1);
    for (let i = 0; i <= nBars; i++) {
      edges[i] = fMin * Math.pow(fMax / fMin, i / nBars);
    }
    return edges;
  }

  /**
   * One continuous pass over PCM → envelope arrays + true multi-band spectrum.
   * Spectrum uses a filter bank: band i = LP(f[i+1]) − LP(f[i]) (log-spaced Hz).
   * Named aggregates: bass = kick/sub 50–90 Hz (2-pole), mid = 90–2k, treble > 2k.
   * Isolation via steeper skirts — not kill-gates that zero usable signal.
   */
  function precomputeEnvelopes(pcm, sr) {
    const fps = ENV_FPS;
    const nFrames = Math.max(1, Math.ceil((pcm.length / sr) * fps) + 1);
    const nBars = SPECTRUM_BARS;
    const edges = buildSpectrumEdges(nBars, SPEC_FMIN, SPEC_FMAX);
    const nEdges = edges.length; // nBars + 1

    const bassArr = new Float32Array(nFrames);
    const midArr = new Float32Array(nFrames);
    const trebArr = new Float32Array(nFrames);
    const engArr = new Float32Array(nFrames);
    const beatArr = new Float32Array(nFrames);
    // Flat: frame-major [frame * nBars + bar]
    const spectrumArr = new Float32Array(nFrames * nBars);

    // Named aggregates — 2 cascaded one-poles ≈ steeper skirts (less mid bleed into bass)
    // 50–90 Hz: captures sub + kick body without going up into low-mid/vocal mud
    const a50 = Math.exp((-2 * Math.PI * 50) / sr);
    const a90 = Math.exp((-2 * Math.PI * 90) / sr);
    const a2k = Math.exp((-2 * Math.PI * 2000) / sr);
    // Stage A / stage B for each cutoff
    let y50a = 0;
    let y50b = 0;
    let y90a = 0;
    let y90b = 0;
    let y2ka = 0;
    let y2kb = 0;

    // Full spectrum filter bank (one-pole LP at each edge freq)
    const coeffs = new Float32Array(nEdges);
    const yLp = new Float32Array(nEdges);
    for (let i = 0; i < nEdges; i++) {
      coeffs[i] = Math.exp((-2 * Math.PI * edges[i]) / sr);
    }

    let envB = 0;
    let envM = 0;
    let envT = 0;
    let envE = 0;
    const envSpec = new Float32Array(nBars);
    const atkB = 1 - Math.exp(-1 / (0.008 * fps));
    // Snappy release (faster than the old ~100ms tails, not instant)
    const relB = 1 - Math.exp(-1 / (0.05 * fps));
    const atkM = 1 - Math.exp(-1 / (0.012 * fps));
    const relM = 1 - Math.exp(-1 / (0.055 * fps));
    const atkT = 1 - Math.exp(-1 / (0.006 * fps));
    const relT = 1 - Math.exp(-1 / (0.04 * fps));
    // Fast attack; snappy spectrum release for EQ graphics
    const atkS = 1 - Math.exp(-1 / (0.008 * fps));
    const relS = 1 - Math.exp(-1 / (0.048 * fps));

    let prevEnvB = 0;
    let beatHold = 0;
    let sampleIdx = 0;
    const hop = sr / fps;
    const eBand = new Float32Array(nBars);

    for (let f = 0; f < nFrames; f++) {
      const end = Math.min(pcm.length, Math.floor((f + 1) * hop));
      let eB = 0;
      let eM = 0;
      let eT = 0;
      let eA = 0;
      let c = 0;
      eBand.fill(0);

      while (sampleIdx < end) {
        const x = pcm[sampleIdx++];
        // 2-pole LPs at 50 / 90 / 2k
        y50a = a50 * y50a + (1 - a50) * x;
        y50b = a50 * y50b + (1 - a50) * y50a;
        y90a = a90 * y90a + (1 - a90) * x;
        y90b = a90 * y90b + (1 - a90) * y90a;
        y2ka = a2k * y2ka + (1 - a2k) * x;
        y2kb = a2k * y2kb + (1 - a2k) * y2ka;
        // Kick/sub 50–90 Hz; mid 90–2k; treble > 2k
        const b = y90b - y50b;
        const m = y2kb - y90b;
        const hi = x - y2kb;
        eB += b * b;
        eM += m * m;
        eT += hi * hi;
        eA += x * x;

        // Multi-band: cascade LPs at each edge, band = high LP − low LP
        for (let e = 0; e < nEdges; e++) {
          const a = coeffs[e];
          yLp[e] = a * yLp[e] + (1 - a) * x;
          if (e > 0) {
            const band = yLp[e] - yLp[e - 1];
            eBand[e - 1] += band * band;
          }
        }
        c++;
      }

      if (!c) {
        bassArr[f] = envB;
        midArr[f] = envM;
        trebArr[f] = envT;
        engArr[f] = envE;
        beatArr[f] = beatHold;
        for (let j = 0; j < nBars; j++) {
          spectrumArr[f * nBars + j] = envSpec[j];
        }
        continue;
      }

      const invC = 1 / c;
      const rmsB = Math.sqrt(eB * invC);
      const rmsM = Math.sqrt(eM * invC);
      const rmsT = Math.sqrt(eT * invC);
      const rmsA = Math.sqrt(eA * invC);

      // Mild mid-bleed trim only (never zeros usable kick energy)
      const bleed = rmsM * 0.18 + rmsT * 0.05;
      const cleanB = Math.max(0, rmsB - bleed);

      const instB = softUnit(cleanB, 0.028);
      const instM = softUnit(rmsM, 0.045);
      const instT = softUnit(rmsT, 0.04);
      const instE = softUnit(rmsA, 0.06);

      envB = instB > envB ? envB + (instB - envB) * atkB : envB + (instB - envB) * relB;
      envM = instM > envM ? envM + (instM - envM) * atkM : envM + (instM - envM) * relM;
      envT = instT > envT ? envT + (instT - envT) * atkT : envT + (instT - envT) * relT;
      envE = instE > envE ? envE + (instE - envE) * atkB : envE + (instE - envE) * relB;

      if (envB > prevEnvB + 0.04 && envB > 0.12) beatHold = 1;
      else beatHold *= 0.72;
      prevEnvB = envB;

      bassArr[f] = envB;
      midArr[f] = envM;
      trebArr[f] = envT;
      engArr[f] = envE;
      beatArr[f] = beatHold;

      // Per-bar spectrum: keep linear RMS (no softUnit).
      // softUnit would compress quiet energy and break true dB mapping.
      for (let j = 0; j < nBars; j++) {
        const rms = Math.sqrt(eBand[j] * invC);
        envSpec[j] =
          rms > envSpec[j]
            ? envSpec[j] + (rms - envSpec[j]) * atkS
            : envSpec[j] + (rms - envSpec[j]) * relS;
        spectrumArr[f * nBars + j] = envSpec[j];
      }
    }

    normalizeEnvelope(bassArr, 0.97);
    normalizeEnvelope(midArr, 0.97);
    normalizeEnvelope(trebArr, 0.97);
    normalizeEnvelope(engArr, 0.97);

    // Peak-normalize spectrum to linear 0..1 (1 ≈ track peak for that band).
    // Preserve linear ratios so linearToDbDisplay can show −30 dB … 0 dB.
    for (let j = 0; j < nBars; j++) {
      let peak = 1e-12;
      for (let f = 0; f < nFrames; f++) {
        const v = spectrumArr[f * nBars + j];
        if (v > peak) peak = v;
      }
      // Small headroom so absolute peaks sit just under 0 dB
      const scale = 1 / (peak * 1.05);
      for (let f = 0; f < nFrames; f++) {
        const idx = f * nBars + j;
        spectrumArr[idx] = Math.min(1, spectrumArr[idx] * scale);
      }
    }

    return {
      fps,
      bass: bassArr,
      mid: midArr,
      treble: trebArr,
      energy: engArr,
      beat: beatArr,
      spectrum: spectrumArr,
      spectrumBars: nBars,
      spectrumEdges: edges,
    };
  }

  /**
   * Map peak-normalized linear amplitude (0..1) → EQ display height (0..1)
   * using a dB scale. floorDb = -30 means −30 dB is the bottom of the meter.
   */
  function linearToDbDisplay(lin, floorDb, ceilDb) {
    const floor = floorDb != null ? floorDb : -30;
    const ceil = ceilDb != null ? ceilDb : 0;
    const x = Math.max(Number(lin) || 0, 1e-12);
    const db = 20 * Math.log10(x);
    if (db <= floor) return 0;
    if (db >= ceil) return 1;
    return (db - floor) / (ceil - floor);
  }

  function lerpArr(arr, t, fps) {
    if (!arr || !arr.length) return 0;
    const f = t * fps;
    const i0 = clamp(Math.floor(f), 0, arr.length - 1);
    const i1 = clamp(i0 + 1, 0, arr.length - 1);
    const u = f - Math.floor(f);
    return arr[i0] + (arr[i1] - arr[i0]) * u;
  }

  /**
   * Recent raw waveform ending at `end`.
   * Fixed full-scale ref (not per-window peak) so loud ≠ same as quiet.
   */
  function extractWave(pcm, end, points) {
    const wave = new Array(points);
    const start = Math.max(0, end - points);
    // ~0.35 full-scale ≈ “loud” — quieter sections draw smaller
    const inv = 1 / 0.35;
    for (let i = 0; i < points; i++) {
      const idx = start + i;
      const v = idx < end && idx < pcm.length ? pcm[idx] : 0;
      wave[i] = clamp(v * inv, -1.5, 1.5);
    }
    return wave;
  }

  /** Highpassed residual for treble hairline (fixed scale, not peak-normed). */
  function extractWaveHi(pcm, sr, end, points) {
    const hiStart = Math.max(0, end - points);
    const aM = Math.exp((-2 * Math.PI * 2000) / sr);
    let yM = 0;
    const warm = Math.max(0, hiStart - Math.floor(sr * 0.025));
    for (let i = warm; i < hiStart; i++) {
      const x = pcm[i] || 0;
      yM = aM * yM + (1 - aM) * x;
    }
    const waveHi = new Array(points);
    const inv = 1 / 0.22;
    for (let i = 0; i < points; i++) {
      const idx = hiStart + i;
      const x = idx < end && idx < pcm.length ? pcm[idx] : 0;
      yM = aM * yM + (1 - aM) * x;
      waveHi[i] = clamp((x - yM) * inv, -1.5, 1.5);
    }
    return waveHi;
  }

  /**
   * Graphic dead-zone: below 0.5 reads as zero; 0.5→1 remaps to 0→1
   * so meters/visuals only move on the upper half of the envelope.
   */
  function gateForGraphics(v) {
    const x = Number(v) || 0;
    if (x < 0.5) return 0;
    return clamp((x - 0.5) / 0.5, 0, 1);
  }

  function lerpSpectrum(off, t, fps) {
    const nBars = off.spectrumBars || SPECTRUM_BARS;
    const spec = off.spectrum;
    if (!spec || !spec.length) return null;
    const nFrames = Math.floor(spec.length / nBars);
    if (nFrames < 1) return null;
    const f = t * fps;
    const i0 = clamp(Math.floor(f), 0, nFrames - 1);
    const i1 = clamp(i0 + 1, 0, nFrames - 1);
    const u = f - Math.floor(f);
    const out = new Array(nBars);
    for (let j = 0; j < nBars; j++) {
      const a = spec[i0 * nBars + j] || 0;
      const b = spec[i1 * nBars + j] || 0;
      // Linear peak-relative amplitude → dB meter (−30 dB floor, 0 dB ceiling)
      // No 0.5 gate — quiet spectrum must remain visible
      out[j] = linearToDbDisplay(a + (b - a) * u, -30, 0);
    }
    return out;
  }

  function sampleFromOffline(tMedia) {
    const off = audioViz.offline;
    if (!off || !off.bass) return null;

    // Sync: pull back for speaker buffer, push forward for envelope/display lag.
    // Net is slightly ahead of media clock so hits feel on-beat, not late.
    const t = Math.max(0, tMedia - speakerLagSec() + VIZ_LOOKAHEAD_SEC);
    const fps = off.fps || ENV_FPS;

    const bassRaw = lerpArr(off.bass, t, fps);
    const midRaw = lerpArr(off.mid, t, fps);
    const trebleRaw = lerpArr(off.treble, t, fps);
    const energyRaw = lerpArr(off.energy, t, fps);
    const beat = lerpArr(off.beat, t, fps);
    const spectrum = lerpSpectrum(off, t, fps);

    const end = clamp(Math.floor(t * off.sampleRate), 0, off.pcm.length);
    const wave = extractWave(off.pcm, end, WAVE_POINTS);
    const waveHi = extractWaveHi(off.pcm, off.sampleRate, end, WAVE_POINTS);

    // Gate levels for graphics (raw envelopes stay in off.* for future debug).
    // Isolation is handled in the filter bank — no extra kill-gate here.
    return {
      energy: gateForGraphics(energyRaw),
      bass: gateForGraphics(bassRaw),
      mid: gateForGraphics(midRaw),
      treble: gateForGraphics(trebleRaw),
      beat: beat > 0.05 && bassRaw >= 0.5 ? beat : 0,
      spectrum,
      spectrumEdges: off.spectrumEdges || null,
      wave,
      waveHi,
      _raw: { bass: bassRaw, mid: midRaw, treble: trebleRaw, energy: energyRaw },
    };
  }

  function sampleLiveAudio() {
    // Fallback only if PCM not ready yet
    if (!state.audio || state.audio.paused) return null;
    return {
      energy: 0,
      bass: 0,
      mid: 0,
      treble: 0,
      beat: 0,
      wave: new Array(WAVE_POINTS).fill(0),
      waveHi: new Array(WAVE_POINTS).fill(0),
    };
  }

  function sampleAudioAt(time) {
    let t = time;
    if (state.audio && !state.audio.paused && !state.audio.ended) {
      try {
        if (isFinite(state.audio.currentTime)) t = state.audio.currentTime;
      } catch (_) {}
    }
    const off = sampleFromOffline(t);
    if (off) return off;
    return sampleLiveAudio();
  }

  async function buildOfflineAudioTimeline(url, duration) {
    if (!url) return null;
    if (audioViz.offlineUrl === url && audioViz.offline && audioViz.offline.bass) {
      return audioViz.offline;
    }
    try {
      const res = await fetch(url);
      const buf = await res.arrayBuffer();
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      // Always decode on a throwaway context — never steal / replace the playback graph.
      // (Reusing decode ctx as playback was a silent-audio failure mode.)
      const decodeCtx = new AC();
      let audioBuf;
      try {
        audioBuf = await decodeCtx.decodeAudioData(buf.slice(0));
      } finally {
        try {
          await decodeCtx.close();
        } catch (_) {}
      }

      const ch = audioBuf.getChannelData(0);
      const pcm = new Float32Array(ch.length);
      pcm.set(ch);
      const sr = audioBuf.sampleRate;
      const env = precomputeEnvelopes(pcm, sr);
      audioViz.offline = {
        pcm,
        sampleRate: sr,
        fps: env.fps,
        bass: env.bass,
        mid: env.mid,
        treble: env.treble,
        energy: env.energy,
        beat: env.beat,
        spectrum: env.spectrum,
        spectrumBars: env.spectrumBars,
        spectrumEdges: env.spectrumEdges,
      };
      audioViz.offlineUrl = url;
      console.log(
        `[viz] envelopes ready · ${env.bass.length} frames @ ${env.fps}fps · ${env.spectrumBars || 0} bands · ${((pcm.length / sr) | 0)}s`
      );
      if (typeof toast === "function") toast("Visualizer locked to audio");
      return audioViz.offline;
    } catch (err) {
      console.warn("Offline audio timeline failed", err);
      return null;
    }
  }

  function hookAudioElement(audio) {
    if (!audio) return;
    // Do NOT create MediaElementSource here — Safari often blocks the first
    // play() if the element is wired to a suspended AudioContext before a gesture.
    // Graph is created inside play() after resumeAudioCtx().
    if (state.audioUrl) {
      const dur = state.duration || audio.duration || 0;
      const run = () => {
        buildOfflineAudioTimeline(state.audioUrl, dur).then(() => {
          // Refresh a frame once analysis is ready
          if (typeof renderFrame === "function") renderFrame();
        }).catch(() => {});
      };
      if (dur > 0) run();
      else {
        audio.addEventListener(
          "loadedmetadata",
          () => {
            if (isFinite(audio.duration)) run();
          },
          { once: true }
        );
      }
    }
  }

  // —— User presets (localStorage) ——
  const USER_PRESETS_KEY = "lyricStudio.userPresets.v1";

  function loadUserPresets() {
    try {
      const raw = localStorage.getItem(USER_PRESETS_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return [];
      return list
        .filter((p) => p && p.id && p.name && p.style && typeof p.style === "object")
        .map((p) => ({
          id: String(p.id),
          name: String(p.name),
          desc: p.desc != null ? String(p.desc) : "Custom",
          user: true,
          style: { ...p.style },
        }));
    } catch (err) {
      console.warn("[presets] load failed:", err);
      return [];
    }
  }

  function persistUserPresets(list) {
    try {
      localStorage.setItem(USER_PRESETS_KEY, JSON.stringify(list));
    } catch (err) {
      console.warn("[presets] save failed:", err);
      toast("Could not save presets (storage full?)", true);
    }
  }

  /** Built-in + user-saved presets */
  function allPresets() {
    return [...LyricPresets, ...loadUserPresets()];
  }

  function findPreset(id) {
    return allPresets().find((x) => x.id === id) || null;
  }

  function snapshotCurrentStyle() {
    // Full deep clone of every style parameter currently in use
    try {
      return JSON.parse(JSON.stringify(state.style || {}));
    } catch (_) {
      return { ...(state.style || {}) };
    }
  }

  function sanitizeFilename(name) {
    return String(name || "preset")
      .trim()
      .replace(/[^\w\-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 64) || "preset";
  }

  /**
   * Portable preset file: every current style parameter.
   * Extension: .vlsp (JSON). Also accepts plain JSON with a style object.
   */
  function buildPresetFilePayload(name, desc) {
    const source = findPreset(state.presetId);
    return {
      format: "visual-lyric-studio-preset",
      version: 1,
      name: name,
      desc: desc || "Custom · full style snapshot",
      exportedAt: new Date().toISOString(),
      sourcePresetId: state.presetId || null,
      sourcePresetName: source?.name || null,
      style: snapshotCurrentStyle(),
    };
  }

  function parsePresetFile(data) {
    if (!data || typeof data !== "object") {
      throw new Error("Invalid preset file");
    }
    // Full package format
    if (
      data.format === "visual-lyric-studio-preset" ||
      data.format === "lyric-studio-preset"
    ) {
      if (!data.style || typeof data.style !== "object") {
        throw new Error("Preset file missing style parameters");
      }
      return {
        name: data.name || "Imported preset",
        desc: data.desc || "Imported · full style snapshot",
        style: data.style,
      };
    }
    // Bare style object (style-only JSON)
    if (data.fontFamily != null || data.bg != null || data.animation != null) {
      return {
        name: data.name || "Imported style",
        desc: "Imported style object",
        style: data.style && typeof data.style === "object" ? data.style : data,
      };
    }
    // { name, style } without format tag
    if (data.style && typeof data.style === "object") {
      return {
        name: data.name || "Imported preset",
        desc: data.desc || "Imported",
        style: data.style,
      };
    }
    throw new Error("Unrecognized preset file format");
  }

  function exportPresetFile() {
    const defaultName = state.presetId
      ? findPreset(state.presetId)?.name || "My preset"
      : "My preset";
    const name = window.prompt("Preset file name", defaultName);
    if (name == null) return;
    const trimmed = String(name).trim();
    if (!trimmed) {
      toast("Preset name required", true);
      return;
    }
    const descRaw = window.prompt(
      "Short description (optional)",
      "Full style snapshot · all parameters"
    );
    if (descRaw == null) return;
    const desc = String(descRaw).trim() || "Full style snapshot · all parameters";

    const payload = buildPresetFilePayload(trimmed, desc);
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], {
      type: "application/json",
    });
    const filename = `${sanitizeFilename(trimmed)}.vlsp`;
    downloadBlob(blob, filename);
    toast(`Exported ${filename}`);
  }

  async function importPresetFile(file) {
    if (!file) return;
    try {
      const text = await file.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch (_) {
        throw new Error("Preset file is not valid JSON");
      }
      const parsed = parsePresetFile(data);
      if (!parsed.style || typeof parsed.style !== "object") {
        throw new Error("No style parameters in file");
      }

      // Deep-clone style so we don't share refs
      let style;
      try {
        style = JSON.parse(JSON.stringify(parsed.style));
      } catch (_) {
        style = { ...parsed.style };
      }

      const list = loadUserPresets();
      const baseName = String(parsed.name || file.name.replace(/\.(vlsp|json)$/i, "") || "Imported");
      let name = baseName;
      // Avoid exact id collisions; allow same display name with unique id
      const preset = {
        id: `user_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        name,
        desc: parsed.desc || `Imported from ${file.name}`,
        user: true,
        style,
        createdAt: new Date().toISOString(),
        importedFrom: file.name,
      };
      list.push(preset);
      persistUserPresets(list);

      // Apply immediately
      state.presetId = preset.id;
      state.style = { ...style };
      buildPresetGrid();
      buildAnimGrid();
      buildBgGrid();
      syncStyleControls();
      applyStyleBackgroundImage(state.style).finally(() => {
        renderFrame();
        toast(`Imported preset: ${name}`);
      });
    } catch (err) {
      console.error(err);
      toast(`Import failed: ${err.message || err}`, true);
    }
  }

  function saveCurrentAsPreset() {
    const defaultName = state.presetId
      ? `${findPreset(state.presetId)?.name || "Look"} copy`
      : "My preset";
    const name = window.prompt("Preset name", defaultName);
    if (name == null) return; // cancelled
    const trimmed = String(name).trim();
    if (!trimmed) {
      toast("Preset name required", true);
      return;
    }
    const descRaw = window.prompt(
      "Short description (optional)",
      "Custom · all current parameters"
    );
    if (descRaw == null) return;
    const desc = String(descRaw).trim() || "Custom";

    const list = loadUserPresets();
    // Overwrite same-named user preset if confirmed
    const existingIdx = list.findIndex(
      (p) => p.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (existingIdx >= 0) {
      const ok = window.confirm(
        `A custom preset named “${list[existingIdx].name}” already exists. Replace it?`
      );
      if (!ok) return;
      list[existingIdx] = {
        ...list[existingIdx],
        name: trimmed,
        desc,
        user: true,
        style: snapshotCurrentStyle(),
        updatedAt: new Date().toISOString(),
      };
      persistUserPresets(list);
      state.presetId = list[existingIdx].id;
      buildPresetGrid();
      toast(`Updated preset: ${trimmed}`);
      return;
    }

    const preset = {
      id: `user_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      name: trimmed,
      desc,
      user: true,
      style: snapshotCurrentStyle(),
      createdAt: new Date().toISOString(),
    };
    list.push(preset);
    persistUserPresets(list);
    state.presetId = preset.id;
    buildPresetGrid();
    toast(`Saved preset: ${trimmed}`);
  }

  function deleteUserPreset(id) {
    const list = loadUserPresets();
    const p = list.find((x) => x.id === id);
    if (!p) return;
    const ok = window.confirm(`Delete custom preset “${p.name}”?`);
    if (!ok) return;
    const next = list.filter((x) => x.id !== id);
    persistUserPresets(next);
    if (state.presetId === id) state.presetId = null;
    buildPresetGrid();
    toast(`Deleted preset: ${p.name}`);
  }

  // —— Init UI grids ——
  function makePresetCard(p) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className =
      "preset-card" +
      (state.presetId === p.id ? " active" : "") +
      (p.user ? " user" : "");
    btn.dataset.id = p.id;
    const badge = p.user ? `<span class="user-badge">custom</span>` : "";
    btn.innerHTML = `<span class="name">${escapeHtml(p.name)}${badge}</span><span class="desc">${escapeHtml(p.desc || "")}</span>`;
    btn.addEventListener("click", () => applyPreset(p.id));
    if (p.user) {
      const del = document.createElement("button");
      del.type = "button";
      del.className = "preset-delete";
      del.title = "Delete custom preset";
      del.setAttribute("aria-label", `Delete ${p.name}`);
      del.textContent = "×";
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteUserPreset(p.id);
      });
      btn.appendChild(del);
    }
    return btn;
  }

  function buildPresetGrid() {
    const grid = $("presetGrid");
    if (!grid) return;
    grid.innerHTML = "";
    const all = allPresets();
    const main = all.filter(
      (p) => String(p.category || "").toLowerCase() !== "diagnostic"
    );
    const diagnostic = all.filter(
      (p) => String(p.category || "").toLowerCase() === "diagnostic"
    );

    main.forEach((p) => grid.appendChild(makePresetCard(p)));

    if (diagnostic.length) {
      const details = document.createElement("details");
      details.className = "preset-category";
      // Keep open if a diagnostic preset is currently active
      if (diagnostic.some((p) => p.id === state.presetId)) {
        details.open = true;
      }
      const summary = document.createElement("summary");
      summary.className = "preset-category-summary";
      summary.textContent = "Diagnostic";
      details.appendChild(summary);
      const inner = document.createElement("div");
      inner.className = "preset-grid preset-category-grid";
      diagnostic.forEach((p) => inner.appendChild(makePresetCard(p)));
      details.appendChild(inner);
      // Full-width row under the main 2-col grid
      details.style.gridColumn = "1 / -1";
      grid.appendChild(details);
    }
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildAnimGrid() {
    const grid = $("animGrid");
    grid.innerHTML = "";
    LyricAnimations.forEach((a) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip" + (state.style.animation === a.id ? " active" : "");
      btn.dataset.id = a.id;
      btn.textContent = a.name;
      btn.addEventListener("click", () => {
        state.style.animation = a.id;
        syncStyleControls();
        buildAnimGrid();
        renderFrame();
      });
      grid.appendChild(btn);
    });
  }

  function buildBgGrid() {
    const grid = $("bgGrid");
    grid.innerHTML = "";
    LyricBackgrounds.forEach((b) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset-card" + (state.style.bg === b.id ? " active" : "");
      btn.dataset.id = b.id;
      const colors = bgSwatch(b.id);
      btn.innerHTML = `<span class="swatch" style="background:${colors}"></span><span class="name">${b.name}</span>`;
      btn.addEventListener("click", () => {
        state.style.bg = b.id;
        // Ensure schematic graph looks get default lyric shake when unset
        if (
          b.id === "schematic" &&
          (state.style.shakeLyrics == null || state.style.shakeLyrics === undefined)
        ) {
          state.style.shakeLyrics = 1;
        }
        buildBgGrid();
        syncStyleControls();
        renderFrame();
      });
      grid.appendChild(btn);
    });
  }

  function bgSwatch(id) {
    const c1 = state.style.bgColor1;
    const c2 = state.style.bgColor2;
    const c3 = state.style.bgColor3 || c2;
    if (id === "solid") return c1;
    if (id === "sunburst")
      return `conic-gradient(from 0deg, ${c1}, ${c2}, ${c3}, ${c1})`;
    // Match stop bar when possible
    const a = Math.round((state.style.gradStopA != null ? state.style.gradStopA : 0) * 100);
    const b = Math.round((state.style.gradStopB != null ? state.style.gradStopB : 0.5) * 100);
    const c = Math.round((state.style.gradStopC != null ? state.style.gradStopC : 1) * 100);
    const ang = state.style.gradAngle != null ? state.style.gradAngle : 135;
    return `linear-gradient(${ang}deg, ${c1} ${a}%, ${c2} ${b}%, ${c3} ${c}%)`;
  }

  const GRAD_NODE_GAP = 0.04;

  function clampGradStops(a, b, c) {
    let stopA = clamp(a, 0, 1);
    let stopB = clamp(b, 0, 1);
    let stopC = clamp(c, 0, 1);
    if (stopB < stopA + GRAD_NODE_GAP) stopB = stopA + GRAD_NODE_GAP;
    if (stopC < stopB + GRAD_NODE_GAP) stopC = stopB + GRAD_NODE_GAP;
    if (stopC > 1) {
      stopC = 1;
      stopB = Math.min(stopB, stopC - GRAD_NODE_GAP);
      stopA = Math.min(stopA, stopB - GRAD_NODE_GAP);
    }
    if (stopA < 0) stopA = 0;
    if (stopB < stopA + GRAD_NODE_GAP) stopB = stopA + GRAD_NODE_GAP;
    if (stopC < stopB + GRAD_NODE_GAP) stopC = Math.min(1, stopB + GRAD_NODE_GAP);
    return { stopA, stopB, stopC };
  }

  /** Match renderer ease so the color bar preview reflects Softness. */
  function gradSmootherstep(t) {
    const u = clamp(t, 0, 1);
    return u * u * u * (u * (u * 6 - 15) + 10);
  }

  function gradEaseForSoftness(t, softness) {
    const u = clamp(t, 0, 1);
    const s = clamp(softness, 0, 1);
    if (s <= 0.001) return u;
    const sm = gradSmootherstep(u);
    const soft = gradSmootherstep(sm);
    if (s <= 0.5) {
      const k = s / 0.5;
      return u * (1 - k) + sm * k;
    }
    const k = (s - 0.5) / 0.5;
    return sm * (1 - k) + soft * k;
  }

  function lerpHexLocal(a, b, t) {
    const parse = (hex) => {
      const h = String(hex || "#ffffff").replace("#", "");
      const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
      const n = parseInt(full, 16);
      if (Number.isNaN(n)) return { r: 255, g: 255, b: 255 };
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    };
    const A = parse(a);
    const B = parse(b);
    const u = clamp(t, 0, 1);
    const r = Math.round(A.r + (B.r - A.r) * u);
    const g = Math.round(A.g + (B.g - A.g) * u);
    const bl = Math.round(A.b + (B.b - A.b) * u);
    return (
      "#" +
      [r, g, bl].map((n) => n.toString(16).padStart(2, "0")).join("")
    );
  }

  function sampleGradPreview(c1, c2, c3, t, stopA, stopB, stopC, softness) {
    const sA = clamp(stopA, 0, 1);
    const sB = clamp(stopB, 0, 1);
    const sC = clamp(stopC, 0, 1);
    const soft = clamp(softness, 0, 1);
    const u = clamp(t, 0, 1);
    const a = c1 || "#000";
    const b = c2 || a;
    const c = c3 || b;
    if (u <= sA) return a;
    if (u >= sC) return c;
    if (u <= sB) {
      const span = Math.max(1e-6, sB - sA);
      return lerpHexLocal(a, b, gradEaseForSoftness((u - sA) / span, soft));
    }
    const span = Math.max(1e-6, sC - sB);
    return lerpHexLocal(
      b,
      c,
      gradEaseForSoftness((u - sB) / span, Math.min(1, soft * 1.12 + 0.04))
    );
  }

  function buildGradBarBackground(c1, c2, c3, stopA, stopB, stopC, softness) {
    const n = 32;
    const parts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const col = sampleGradPreview(c1, c2, c3, t, stopA, stopB, stopC, softness);
      parts.push(`${col} ${(t * 100).toFixed(2)}%`);
    }
    return `linear-gradient(90deg, ${parts.join(", ")})`;
  }

  function updateGradEditorUI() {
    const s = state.style;
    let stopA = s.gradStopA != null ? Number(s.gradStopA) : 0;
    let stopB = s.gradStopB != null ? Number(s.gradStopB) : 0.5;
    let stopC = s.gradStopC != null ? Number(s.gradStopC) : 1;
    const ordered = clampGradStops(stopA, stopB, stopC);
    stopA = ordered.stopA;
    stopB = ordered.stopB;
    stopC = ordered.stopC;
    s.gradStopA = stopA;
    s.gradStopB = stopB;
    s.gradStopC = stopC;
    if (s.gradSoftness == null) s.gradSoftness = 0.3;
    if (s.gradAngle == null) s.gradAngle = 135;
    const softness = clamp(Number(s.gradSoftness), 0, 1);
    const angle = Number(s.gradAngle);

    const c1 = s.bgColor1 || "#0f0a1a";
    const c2 = s.bgColor2 || "#2a1458";
    const c3 = s.bgColor3 || c2;
    const track = $("gradBarTrack");
    if (track) {
      // Softness shapes the blend on the bar (same math as canvas)
      track.style.background = buildGradBarBackground(
        c1,
        c2,
        c3,
        stopA,
        stopB,
        stopC,
        softness
      );
      // Angle: subtle tilt so the slider reads on the bar (nodes stay L→R)
      const tilt = ((angle % 360) + 360) % 360;
      const skew = Math.sin((tilt * Math.PI) / 180) * 4;
      track.style.transform = `skewX(${(-skew).toFixed(2)}deg)`;
    }
    const place = (id, pos, color) => {
      const el = $(id);
      if (!el) return;
      el.style.left = pos * 100 + "%";
      el.style.background = color;
    };
    place("gradNodeA", stopA, c1);
    place("gradNodeB", stopB, c2);
    place("gradNodeC", stopC, c3);

    if ($("gradStopAVal")) $("gradStopAVal").textContent = `A ${Math.round(stopA * 100)}%`;
    if ($("gradStopBVal")) $("gradStopBVal").textContent = `B ${Math.round(stopB * 100)}%`;
    if ($("gradStopCVal")) $("gradStopCVal").textContent = `C ${Math.round(stopC * 100)}%`;

    if ($("gradSoftness") && document.activeElement !== $("gradSoftness")) {
      const soft = Math.round(softness * 100);
      $("gradSoftness").value = soft;
    }
    if ($("gradSoftnessVal")) {
      $("gradSoftnessVal").textContent = Math.round(softness * 100) + "%";
    }
    if ($("gradAngle") && document.activeElement !== $("gradAngle")) {
      $("gradAngle").value = Math.round(angle);
    }
    if ($("gradAngleVal")) {
      $("gradAngleVal").textContent = Math.round(angle) + "°";
    }
  }

  function bindGradEditor() {
    if (bindGradEditor._done) return;
    bindGradEditor._done = true;

    const onInput = (id, fn) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener("input", fn);
      el.addEventListener("change", fn);
    };

    const bar = $("gradBar");
    if (bar) {
      const onPointer = (node, stopKey) => {
        node.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          e.stopPropagation();
          node.setPointerCapture(e.pointerId);
          node.classList.add("is-dragging");
          const move = (ev) => {
            const rect = bar.getBoundingClientRect();
            let t = (ev.clientX - rect.left) / Math.max(1, rect.width);
            t = clamp(t, 0, 1);
            let a = state.style.gradStopA != null ? state.style.gradStopA : 0;
            let b = state.style.gradStopB != null ? state.style.gradStopB : 0.5;
            let c = state.style.gradStopC != null ? state.style.gradStopC : 1;
            if (stopKey === "A") a = t;
            else if (stopKey === "B") b = t;
            else c = t;
            // Keep order: A left of B left of C
            if (stopKey === "A") {
              a = Math.min(a, b - GRAD_NODE_GAP);
              a = clamp(a, 0, 1 - 2 * GRAD_NODE_GAP);
            } else if (stopKey === "B") {
              b = clamp(b, a + GRAD_NODE_GAP, c - GRAD_NODE_GAP);
            } else {
              c = Math.max(c, b + GRAD_NODE_GAP);
              c = clamp(c, 2 * GRAD_NODE_GAP, 1);
            }
            const ordered = clampGradStops(a, b, c);
            state.style.gradStopA = ordered.stopA;
            state.style.gradStopB = ordered.stopB;
            state.style.gradStopC = ordered.stopC;
            updateGradEditorUI();
            buildBgGrid();
            renderFrame();
          };
          const up = (ev) => {
            try {
              node.releasePointerCapture(ev.pointerId);
            } catch (_) {}
            node.classList.remove("is-dragging");
            node.removeEventListener("pointermove", move);
            node.removeEventListener("pointerup", up);
            node.removeEventListener("pointercancel", up);
          };
          node.addEventListener("pointermove", move);
          node.addEventListener("pointerup", up);
          node.addEventListener("pointercancel", up);
          move(e);
        });
      };
      if ($("gradNodeA")) onPointer($("gradNodeA"), "A");
      if ($("gradNodeB")) onPointer($("gradNodeB"), "B");
      if ($("gradNodeC")) onPointer($("gradNodeC"), "C");
    }

    onInput("gradSoftness", (e) => {
      state.style.gradSoftness = (+e.target.value) / 100;
      updateGradEditorUI();
      buildBgGrid();
      renderFrame();
    });
    onInput("gradAngle", (e) => {
      state.style.gradAngle = +e.target.value;
      updateGradEditorUI();
      buildBgGrid();
      renderFrame();
    });
  }

  /** Resolve preset/project bg image path relative to the editor page. */
  function resolveAssetUrl(url) {
    if (!url) return null;
    const s = String(url);
    if (
      s.startsWith("http://") ||
      s.startsWith("https://") ||
      s.startsWith("data:") ||
      s.startsWith("blob:") ||
      s.startsWith("/")
    ) {
      return s;
    }
    try {
      return new URL(s, window.location.href).href;
    } catch (_) {
      return s;
    }
  }

  /**
   * Load style.bgImageUrl into the renderer (or clear if none).
   * Used by Cloud 9 and any preset/project that ships a default photo.
   */
  function applyStyleBackgroundImage(style) {
    const url = style && style.bgImageUrl ? resolveAssetUrl(style.bgImageUrl) : null;
    if (!url) {
      renderer.clearBackgroundImage();
      if ($("clearBgImage")) $("clearBgImage").classList.add("hidden");
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        renderer.setBackgroundImage(img);
        if ($("clearBgImage")) $("clearBgImage").classList.remove("hidden");
        resolve();
      };
      img.onerror = () => {
        console.warn("[bg] failed to load", url);
        resolve();
      };
      img.src = url;
    });
  }

  function applyPreset(id) {
    const p = findPreset(id);
    if (!p) return;
    state.presetId = id;
    // Full style replace from preset snapshot (includes negativeColors if saved)
    state.style = { ...p.style };
    buildPresetGrid();
    buildAnimGrid();
    buildBgGrid();
    syncStyleControls();
    const fam = state.style.fontFamily || "Outfit";
    const size = state.style.fontSize || 72;
    const finish = () => {
      renderFrame();
      toast(`Preset: ${p.name}`);
    };
    const afterAssets = () => {
      // Ensure web faces (e.g. Edo SZ for Cloud 9) are ready before first paint
      if (document.fonts && document.fonts.load) {
        document.fonts
          .load(`${size}px "${fam}"`)
          .then(finish)
          .catch(finish);
      } else {
        finish();
      }
    };
    applyStyleBackgroundImage(state.style).then(afterAssets).catch(afterAssets);
  }

  function syncNegativeColorsBtn() {
    const btn = $("negativeColorsBtn");
    if (!btn) return;
    const on = !!state.style.negativeColors;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  }

  function syncStyleControls() {
    const s = state.style;
    const fontSel = $("fontSelect");
    if (s.fontFamily && ![...fontSel.options].some((o) => o.value === s.fontFamily)) {
      const opt = document.createElement("option");
      opt.value = s.fontFamily;
      opt.textContent = s.fontFamily;
      fontSel.appendChild(opt);
    }
    fontSel.value = s.fontFamily;
    $("fontSize").value = s.fontSize;
    $("fontSizeVal").textContent = s.fontSize;
    if ($("fontWeight")) $("fontWeight").value = String(s.fontWeight || 600);
    if ($("letterSpacing")) {
      $("letterSpacing").value = s.letterSpacing != null ? s.letterSpacing : 0;
      $("letterSpacingVal").textContent = String(s.letterSpacing != null ? s.letterSpacing : 0);
    }
    if ($("lineHoldSec")) {
      if (s.lineHoldSec == null || !Number.isFinite(Number(s.lineHoldSec))) {
        s.lineHoldSec = 0.8;
      }
      const hold = clamp(Number(s.lineHoldSec), 0, 3);
      $("lineHoldSec").value = Math.round(hold * 10);
      if ($("lineHoldSecVal"))
        $("lineHoldSecVal").textContent = hold.toFixed(1) + "s";
    }
    $("textColor").value = toHexInput(s.textColor);
    $("accentColor").value = toHexInput(s.accentColor);
    $("shadowStrength").value = s.shadowStrength;
    $("alignSelect").value = s.align;
    $("vPos").value = s.vPos;
    $("vPosVal").textContent = s.vPos + "%";
    $("maxWidth").value = s.maxWidth;
    $("maxWidthVal").textContent = s.maxWidth + "%";
    if ($("textTransform")) $("textTransform").value = s.textTransform || "none";
    if ($("vignette")) {
      const v = Math.round((s.vignette != null ? s.vignette : 0) * 100);
      $("vignette").value = v;
      $("vignetteVal").textContent = v + "%";
    }
    if ($("textOutline")) {
      const o = Math.round((s.textOutline != null ? s.textOutline : 0.45) * 100);
      $("textOutline").value = o;
      $("textOutlineVal").textContent = o + "%";
    }
    $("bgColor1").value = toHexInput(s.bgColor1);
    $("bgColor2").value = toHexInput(s.bgColor2);
    if ($("bgColor3")) {
      $("bgColor3").value = toHexInput(s.bgColor3 || s.bgColor2 || "#4c1d95");
    }
    // Gradient editor defaults (A@0 · B@50% · C@100% · soft · 135°)
    if (s.gradStopA == null) s.gradStopA = 0;
    if (s.gradStopB == null) s.gradStopB = 0.5;
    if (s.gradStopC == null) s.gradStopC = 1;
    if (s.gradSoftness == null) s.gradSoftness = 0.3;
    if (s.gradAngle == null) s.gradAngle = 135;
    updateGradEditorUI();
    $("particleToggle").checked = !!s.particles;
    $("pulseToggle").checked = !!s.pulse;
    $("showProgress").checked = !!s.progress;
    if ($("letterboxToggle")) {
      $("letterboxToggle").checked = !!s.letterbox;
    }
    if ($("letterboxSize")) {
      const lb =
        s.letterboxSize != null && Number.isFinite(Number(s.letterboxSize))
          ? clamp(Number(s.letterboxSize), 0.02, 0.2)
          : 0.08;
      const pct = Math.round(lb * 100);
      $("letterboxSize").value = pct;
      if ($("letterboxSizeVal")) $("letterboxSizeVal").textContent = pct + "%";
    }
    if ($("letterboxSizeField")) {
      $("letterboxSizeField").classList.toggle("hidden", !s.letterbox);
    }
    if ($("bgSpeed")) {
      $("bgSpeed").value = s.bgSpeed != null ? s.bgSpeed : 1;
      if ($("bgSpeedVal")) $("bgSpeedVal").textContent = String(s.bgSpeed != null ? s.bgSpeed : 1);
    }
    if ($("bgIntensity")) {
      const iv = Math.round((s.bgIntensity != null ? s.bgIntensity : 0.55) * 100);
      $("bgIntensity").value = iv;
      if ($("bgIntensityVal")) $("bgIntensityVal").textContent = iv + "%";
    }
    if ($("bgGrain")) {
      const g = Math.round((s.bgGrain != null ? s.bgGrain : 0) * 100);
      $("bgGrain").value = g;
      if ($("bgGrainVal")) $("bgGrainVal").textContent = g + "%";
    }
    const isSchematicViz = String(s.bg || "") === "schematic";
    const syncShake = (id, key, fallback) => {
      const el = $(id);
      const val = $(id + "Val");
      if (!el) return;
      const def = fallback != null ? fallback : 1;
      const raw = s[key] != null ? Number(s[key]) : def;
      const pct = Math.round(raw * 100);
      el.value = clamp(pct, 0, 200);
      if (val) val.textContent = el.value + "%";
    };
    syncShake("shakeMaster", "shakeMaster", 1);
    // Match renderer: lyrics default on only for schematic visualizer
    syncShake("shakeLyrics", "shakeLyrics", isSchematicViz ? 1 : 0);
    syncShake("wordShuffle", "wordShuffle", 0);
    syncShake("shakeFrame", "shakeFrame", 1);
    syncShake("shakeGrid", "shakeGrid", 1);
    syncShake("shakeNumbers", "shakeNumbers", 1);
    syncShake("shakePlot", "shakePlot", 1);
    syncShake("shakeLabels", "shakeLabels", 1);
    if ($("wordShuffleFps")) {
      const fps =
        s.wordShuffleFps != null && Number.isFinite(Number(s.wordShuffleFps))
          ? Math.round(Number(s.wordShuffleFps))
          : 10;
      $("wordShuffleFps").value = clamp(fps, 4, 24);
      if ($("wordShuffleFpsVal"))
        $("wordShuffleFpsVal").textContent = String($("wordShuffleFps").value);
    }
    if ($("textBackdrop")) $("textBackdrop").value = s.textBackdrop || "none";
    if ($("textBackdropOpacity")) {
      const o = Math.round((s.textBackdropOpacity != null ? s.textBackdropOpacity : 0.32) * 100);
      $("textBackdropOpacity").value = o;
      if ($("textBackdropOpacityVal")) $("textBackdropOpacityVal").textContent = o + "%";
    }
    syncNegativeColorsBtn();
    renderSectionList();
  }

  function renderSectionList() {
    const host = $("sectionList");
    if (!host) return;
    host.innerHTML = "";
    if (!state.sections || !state.sections.length) {
      host.innerHTML = `<p class="cues-hint">No song sections yet. Label them in Studio before opening the editor — data stays available when present.</p>`;
      return;
    }
    state.sections.forEach((sec) => {
      const row = document.createElement("div");
      row.className = "section-chip-row";
      const active =
        state.time >= Number(sec.start) && state.time < Number(sec.end);
      row.innerHTML = `<button type="button" class="chip${active ? " active" : ""}" data-t="${sec.start}">${sec.label}</button>
        <span class="meta-chip">${Number(sec.start).toFixed(1)}s–${Number(sec.end).toFixed(1)}s</span>`;
      row.querySelector("button").addEventListener("click", () => seek(Number(sec.start) + 0.05));
      host.appendChild(row);
    });
  }

  function toHexInput(c) {
    if (!c) return "#ffffff";
    if (c.startsWith("#") && (c.length === 7 || c.length === 4)) return c.length === 4
      ? "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]
      : c;
    return "#ffffff";
  }

  // —— Toast ——
  let toastTimer;
  function toast(msg, isError) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.toggle("error", !!isError);
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  // —— File loading ——
  function readFileText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsText(file);
    });
  }

  function isSubtitleFile(file) {
    const n = (file.name || "").toLowerCase();
    return (
      n.endsWith(".srt") ||
      n.endsWith(".ass") ||
      n.endsWith(".ssa") ||
      n.endsWith(".json") ||
      n.endsWith(".vls") ||
      /text|subrip|ass|json|visual-lyric/i.test(file.type || "")
    );
  }

  async function handleSubtitleFiles(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;

    try {
      // Visual Lyric Studio project (.vls)
      if (files.length === 1 && /\.vls$/i.test(files[0].name)) {
        await loadVlsFile(files[0]);
        return;
      }

      // Single JSON package (lines + words nested)
      if (files.length === 1 && /\.json$/i.test(files[0].name)) {
        const text = await readFileText(files[0]);
        const pkg = LyricParsers.parseLyricPackage(text, files[0].name);
        if (!pkg || !pkg.cues.length) {
          toast("No lyrics found in that JSON.", true);
          return;
        }
        state.lineCues = null;
        state.wordCues = null;
        loadProject(pkg.cues, pkg.format, files[0].name.replace(/\.json$/i, ""), {
          dual: !!pkg.dual,
        });
        toast(
          pkg.dual
            ? `Loaded ${pkg.cues.length} lines with word timings`
            : `Loaded ${pkg.cues.length} lines from JSON`
        );
        return;
      }

      // Parse all subtitle files
      const parsed = [];
      for (const file of files) {
        if (!isSubtitleFile(file) && files.length > 1) continue;
        const text = await readFileText(file);
        if (/\.json$/i.test(file.name)) {
          const pkg = LyricParsers.parseLyricPackage(text, file.name);
          if (pkg && pkg.cues.length) {
            state.lineCues = null;
            state.wordCues = null;
            loadProject(pkg.cues, "json", file.name.replace(/\.json$/i, ""), {
              dual: !!pkg.dual,
            });
            toast(`Loaded dual package · ${pkg.cues.length} lines`);
            return;
          }
          continue;
        }
        const { format, cues } = LyricParsers.parseSubtitles(text, file.name);
        if (!cues.length) continue;
        const role = LyricParsers.classifyCues(cues, file.name);
        parsed.push({ file, format, cues, role });
      }

      if (!parsed.length) {
        toast("No cues found. Drop .srt / .ass / lyric JSON.", true);
        return;
      }

      // Two files at once: lines + words
      if (parsed.length >= 2) {
        let linesPart =
          parsed.find((p) => p.role === "lines") ||
          parsed.find((p) => !LyricParsers.looksWordLevel(p.cues));
        let wordsPart =
          parsed.find((p) => p.role === "words") ||
          parsed.find((p) => p !== linesPart && LyricParsers.looksWordLevel(p.cues));

        // If classification ambiguous, prefer longer-text file as lines
        if (!linesPart || !wordsPart || linesPart === wordsPart) {
          const sorted = [...parsed].sort(
            (a, b) =>
              avgTextLen(b.cues) - avgTextLen(a.cues) ||
              a.cues.length - b.cues.length
          );
          linesPart = sorted[0];
          wordsPart = sorted.find((p) => p !== linesPart) || sorted[1];
        }

        state.lineCues = linesPart.cues;
        state.wordCues = wordsPart.cues;
        const merged = LyricParsers.mergeLinesAndWords(
          state.lineCues,
          state.wordCues
        );
        const base = (linesPart.file.name || "lyrics").replace(
          /\.(srt|ass|ssa)$/i,
          ""
        ).replace(/-lines?$/i, "");
        loadProject(merged, linesPart.format, base, { dual: true });
        toast(
          `Dual track: ${merged.length} lines · ${LyricParsers.countWords(merged)} words`
        );
        return;
      }

      // Single file — may pair with track already in the project
      const one = parsed[0];
      const isWords =
        one.role === "words" || LyricParsers.looksWordLevel(one.cues);

      if (isWords) {
        // Attach words onto existing line structure
        if (
          !editor.classList.contains("hidden") &&
          state.lineCues &&
          state.lineCues.length
        ) {
          state.wordCues = one.cues;
          const merged = LyricParsers.mergeLinesAndWords(
            state.lineCues,
            state.wordCues
          );
          loadProject(merged, state.format, state.projectName, { dual: true });
          toast(
            `Attached ${one.cues.length} words → ${merged.length} lines`
          );
          return;
        }
        // Words alone: one cue per word (no heuristic regroup)
        state.lineCues = null;
        state.wordCues = one.cues;
        loadProject(
          one.cues,
          one.format,
          one.file.name.replace(/\.(srt|ass|ssa)$/i, ""),
          { dual: false }
        );
        toast(
          `Loaded ${one.cues.length} words · drop a *-lines.srt to group display`
        );
        return;
      }

      // Line-level file
      if (
        !editor.classList.contains("hidden") &&
        state.wordCues &&
        state.wordCues.length &&
        LyricParsers.looksWordLevel(state.wordCues)
      ) {
        state.lineCues = one.cues;
        const merged = LyricParsers.mergeLinesAndWords(
          state.lineCues,
          state.wordCues
        );
        const base = one.file.name
          .replace(/\.(srt|ass|ssa)$/i, "")
          .replace(/-lines?$/i, "");
        loadProject(merged, one.format, base, { dual: true });
        toast(
          `Attached ${one.cues.length} lines · ${LyricParsers.countWords(merged)} words`
        );
        return;
      }

      state.lineCues = one.cues;
      state.wordCues = null;
      loadProject(
        one.cues,
        one.format,
        one.file.name.replace(/\.(srt|ass|ssa)$/i, ""),
        { dual: false }
      );
      toast(
        `Loaded ${one.cues.length} lines · drop a *-words.srt for karaoke timing`
      );
    } catch (err) {
      console.error(err);
      toast(err.message || "Could not parse file(s).", true);
    }
  }

  function avgTextLen(cues) {
    if (!cues.length) return 0;
    return (
      cues.reduce((s, c) => s + String(c.text || "").length, 0) / cues.length
    );
  }

  function updatePairHint(show) {
    const el = $("pairHint");
    if (!el) return;
    if (!show || state.dual) {
      el.classList.add("hidden");
      return;
    }
    const need = state.wordCues && !state.lineCues
      ? "Drop a line-level SRT (*-lines.srt) to group display"
      : "Drop a word-level SRT (*-words.srt) for karaoke fill";
    el.textContent = need;
    el.classList.remove("hidden");
  }

  function handleSubtitleFile(file) {
    return handleSubtitleFiles([file]);
  }

  function loadProject(cues, format, name, opts) {
    pause();
    const dual = !!(opts && opts.dual);
    // Universal import lead: all line + word times shifted once at the door
    // (skipped when reopening a .vls — times are already final)
    const skipLead = !!(opts && opts.skipTimingLead);
    const shifted =
      !skipLead && LyricParsers.applyImportTimingLead != null
        ? LyricParsers.applyImportTimingLead(cues)
        : cues;
    state.cues = shifted.map((c, i) => ({
      ...c,
      id: i + 1,
      words: c.words
        ? c.words.map((w) => ({
            text: w.text,
            start: w.start,
            end: w.end,
            effect: w.effect || null,
          }))
        : [
            {
              text: String(c.text || "").replace(/\n/g, " "),
              start: c.start,
              end: c.end,
              effect: null,
            },
          ],
    }));
    state.selectedWord = null;
    state.expandedCueId = null;
    // Keep raw sides for later pairing
    if (!dual && LyricParsers.looksWordLevel(cues)) {
      state.wordCues = cues.map((c) => ({ ...c }));
      if (!state.lineCues) state.lineCues = null;
    } else if (!dual) {
      state.lineCues = cues.map((c) => ({ ...c }));
    }
    state.dual = dual || state.cues.some((c) => c.words && c.words.length > 1);
    state.format = format;
    state.projectName = name || "Untitled";
    state.duration = Math.max(LyricParsers.durationFromCues(state.cues, 1.2), 3);
    state.time = 0;
    state.lastCueId = null;
    if (renderer) renderer.lastCueId = null;

    $("projectName").textContent = state.projectName;
    const nLines = state.cues.length;
    const nWords = LyricParsers.countWords(state.cues);
    const dualBit = state.dual && nWords > nLines ? ` · ${nWords} words` : "";
    $("cueMeta").textContent = `${nLines} line${nLines === 1 ? "" : "s"}${dualBit} · ${format.toUpperCase()} · ${LyricParsers.formatTime(state.duration)}`;
    landing.classList.add("hidden");
    editor.classList.remove("hidden");
    updatePairHint(!state.dual);

    updateTimeUI();
    buildCueMarks();
    renderWordTimeline();
    renderCueList();
    renderFrame();
  }

  // —— Drop zone ——
  function setupDropzone() {
    const onDrag = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };
    ["dragenter", "dragover"].forEach((ev) => {
      dropzone.addEventListener(ev, (e) => {
        onDrag(e);
        dropzone.classList.add("dragover");
      });
    });
    ["dragleave", "drop"].forEach((ev) => {
      dropzone.addEventListener(ev, (e) => {
        onDrag(e);
        if (ev === "dragleave" && e.target !== dropzone) return;
        dropzone.classList.remove("dragover");
      });
    });
    dropzone.addEventListener("drop", (e) => {
      const list = e.dataTransfer?.files;
      if (list && list.length) handleSubtitleFiles(list);
    });
    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fileInput.click();
      }
    });
    fileInput.addEventListener("change", () => {
      if (fileInput.files?.length) handleSubtitleFiles(fileInput.files);
      fileInput.value = "";
    });
    $("loadSample").addEventListener("click", (e) => {
      e.stopPropagation();
      const lines = LyricParsers.parseSubtitles(
        SAMPLE_LINES_SRT,
        "sample-lines.srt"
      ).cues;
      const words = LyricParsers.parseSubtitles(
        SAMPLE_WORDS_SRT,
        "sample-words.srt"
      ).cues;
      state.lineCues = lines;
      state.wordCues = words;
      const merged = LyricParsers.mergeLinesAndWords(lines, words);
      loadProject(merged, "srt", "Sample Song", { dual: true });
      toast(
        `Sample dual-track: ${merged.length} lines · ${LyricParsers.countWords(merged)} words — press play`
      );
    });

    const loadDemoBtn = $("loadDemo");
    if (loadDemoBtn) {
      loadDemoBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        loadDemoMode();
      });
    }
  }

  /**
   * Demo mode — boots dual-track lyrics + audio from /demo assets
   * (vibemode future bass sneakers test pack).
   */
  async function loadDemoMode() {
    const base = "/demo";
    const linesUrl = `${base}/demo-lines.srt`;
    const wordsUrl = `${base}/demo-words.srt`;
    const audioUrl = `${base}/demo.mp3`;
    const btn = $("loadDemo");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Loading demo…";
    }
    toast("Loading demo pack…");
    try {
      const [linesRes, wordsRes] = await Promise.all([
        fetch(linesUrl),
        fetch(wordsUrl),
      ]);
      if (!linesRes.ok) throw new Error(`Lines SRT failed (${linesRes.status})`);
      if (!wordsRes.ok) throw new Error(`Words SRT failed (${wordsRes.status})`);
      const [linesText, wordsText] = await Promise.all([
        linesRes.text(),
        wordsRes.text(),
      ]);
      const lines = LyricParsers.parseSubtitles(linesText, "demo-lines.srt").cues;
      const words = LyricParsers.parseSubtitles(wordsText, "demo-words.srt").cues;
      if (!lines.length) throw new Error("Demo lines SRT is empty");
      state.lineCues = lines;
      state.wordCues = words;
      const merged = LyricParsers.mergeLinesAndWords(lines, words);
      loadProject(merged, "srt", "Vibemode · Future Bass Sneakers", {
        dual: true,
      });
      // Demo boots into Scholar (schematic graph + full bass-shake params)
      if (typeof applyPreset === "function") applyPreset("scholar");
      // Same-origin static file — attach without CORS issues
      state.audioName = "demo.mp3";
      state.audioMime = "audio/mpeg";
      attachAudioUrl(audioUrl, { revokeOnReplace: false });
      toast(
        `Demo loaded · ${merged.length} lines · ${LyricParsers.countWords(merged)} words · Scholar · press play`
      );
    } catch (err) {
      console.error(err);
      toast(`Demo failed: ${err.message || err}`, true);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Demo mode";
      }
    }
  }

  // —— Also accept drops on window when in editor ——
  function setupGlobalDrop() {
    window.addEventListener("dragover", (e) => {
      if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
    });
    window.addEventListener("drop", (e) => {
      const files = Array.from(e.dataTransfer?.files || []);
      if (!files.length) return;

      const vls = files.find((f) => /\.vls$/i.test(f.name));
      if (vls) {
        e.preventDefault();
        loadVlsFile(vls).catch((err) => {
          console.error(err);
          toast(`Open failed: ${err.message || err}`, true);
        });
        return;
      }

      const subFiles = files.filter((f) => {
        const n = f.name.toLowerCase();
        return (
          n.endsWith(".srt") ||
          n.endsWith(".ass") ||
          n.endsWith(".ssa") ||
          n.endsWith(".json")
        );
      });
      if (subFiles.length) {
        e.preventDefault();
        handleSubtitleFiles(subFiles);
        return;
      }

      const file = files[0];
      const n = file.name.toLowerCase();
      if (file.type.startsWith("audio/") || /\.(mp3|wav|m4a|ogg|flac)$/i.test(n)) {
        e.preventDefault();
        loadAudio(file);
      } else if (file.type.startsWith("image/")) {
        e.preventDefault();
        loadBgImage(file);
      }
    });
  }

  // —— Audio ——
  function loadAudio(file) {
    if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
    state.audioUrl = URL.createObjectURL(file);
    state.audioName = file.name || "audio";
    state.audioMime = file.type || guessAudioMime(file.name);
    audioViz.offline = null;
    audioViz.offlineUrl = null;
    if (state.audio) {
      state.audio.pause();
      state.audio = null;
    }
    // Clear source handle so a fresh element can bind cleanly
    audioViz.source = null;
    const audio = new Audio();
    audio.preload = "auto";
    // blob: is same-origin — do NOT set crossOrigin (Safari can mute Web Audio)
    audio.muted = false;
    audio.volume = 1;
    audio.src = state.audioUrl;
    audio.addEventListener("loadedmetadata", () => {
      if (isFinite(audio.duration) && audio.duration > state.duration) {
        state.duration = audio.duration;
        updateTimeUI();
        buildCueMarks();
        renderWordTimeline();
      }
      hookAudioElement(audio);
      toast(`Audio: ${file.name}`);
    });
    audio.addEventListener("ended", () => {
      state.playing = false;
      updatePlayBtn();
    });
    state.audio = audio;
    try {
      audio.currentTime = state.time;
    } catch (_) {}
    hookAudioElement(audio);
  }

  function guessAudioMime(name) {
    const n = String(name || "").toLowerCase();
    if (n.endsWith(".wav")) return "audio/wav";
    if (n.endsWith(".m4a") || n.endsWith(".mp4")) return "audio/mp4";
    if (n.endsWith(".ogg")) return "audio/ogg";
    if (n.endsWith(".flac")) return "audio/flac";
    if (n.endsWith(".mp3")) return "audio/mpeg";
    return "audio/mpeg";
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error || new Error("Failed to read audio"));
      r.readAsDataURL(blob);
    });
  }

  function cloneCuesForSave(cues) {
    if (!Array.isArray(cues)) return null;
    return cues.map((c) => ({
      id: c.id,
      text: c.text,
      start: c.start,
      end: c.end,
      words: Array.isArray(c.words)
        ? c.words.map((w) => ({
            text: w.text,
            start: w.start,
            end: w.end,
            effect: w.effect || null,
          }))
        : undefined,
    }));
  }

  /**
   * Build a single-file Visual Lyric Studio package (.vls).
   * JSON document embedding lyrics, style, sections, and optional audio.
   */
  async function buildVlsDocument() {
    let audioBlock = null;
    if (state.audioUrl) {
      try {
        const res = await fetch(state.audioUrl);
        if (!res.ok) throw new Error(`audio fetch ${res.status}`);
        const blob = await res.blob();
        const mime = normalizeAudioMime(
          state.audioMime || blob.type || "audio/mpeg",
          state.audioName
        );
        // Re-wrap so data URL always carries a browser-valid audio/* type
        const typed =
          blob.type && blob.type.indexOf("audio/") === 0
            ? blob
            : new Blob([await blob.arrayBuffer()], { type: mime });
        const dataUrl = await blobToDataUrl(typed);
        audioBlock = {
          name: state.audioName || "audio.mp3",
          mime,
          dataUrl,
        };
      } catch (err) {
        console.warn("[vls] could not embed audio:", err);
      }
    }

    return {
      format: "vls",
      version: 1,
      app: "Visual Lyric Studio",
      name: state.projectName || "Untitled",
      createdAt: new Date().toISOString(),
      project: {
        dual: !!state.dual,
        subtitleFormat: state.format || "srt",
        presetId: state.presetId || null,
        style: { ...(state.style || {}) },
        sections: Array.isArray(state.sections)
          ? state.sections.map((s) => ({ ...s }))
          : [],
        duration: state.duration || 0,
        cues: cloneCuesForSave(state.cues) || [],
        lineCues: cloneCuesForSave(state.lineCues),
        wordCues: cloneCuesForSave(state.wordCues),
      },
      audio: audioBlock,
    };
  }

  async function exportVls() {
    if (!state.cues.length) {
      toast("No project to save", true);
      return;
    }
    const btn = $("saveVlsBtn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Saving…";
    }
    try {
      toast("Packing .vls…");
      const doc = await buildVlsDocument();
      const json = JSON.stringify(doc);
      const blob = new Blob([json], {
        type: "application/vnd.visual-lyric-studio+json",
      });
      const base = safeFilenameBase(state.projectName || "project");
      downloadBlob(blob, `${base}.vls`);
      toast(
        doc.audio
          ? `Saved ${base}.vls (lyrics + style + audio)`
          : `Saved ${base}.vls (lyrics + style · no audio embedded)`
      );
    } catch (err) {
      console.error(err);
      toast(`Save failed: ${err.message || err}`, true);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Save .vls";
      }
    }
  }

  /**
   * Open a .vls single-file project (lyrics, style, optional audio).
   */
  async function loadVlsFile(file) {
    const text = await readFileText(file);
    let doc;
    try {
      doc = JSON.parse(text);
    } catch (_) {
      throw new Error("Not valid JSON");
    }
    if (!doc || (doc.format !== "vls" && doc.type !== "vls")) {
      // Also accept versioned docs that forgot format if cues exist
      if (!(doc && doc.project && Array.isArray(doc.project.cues))) {
        throw new Error("Not a Visual Lyric Studio (.vls) file");
      }
    }
    const proj = doc.project || doc;
    const cues = Array.isArray(proj.cues) ? proj.cues : [];
    if (!cues.length) throw new Error("Project has no lyrics");

    if (Array.isArray(proj.lineCues)) state.lineCues = proj.lineCues;
    else state.lineCues = null;
    if (Array.isArray(proj.wordCues)) state.wordCues = proj.wordCues;
    else state.wordCues = null;

    const name =
      doc.name ||
      (file.name || "project").replace(/\.vls$/i, "") ||
      "Untitled";

    loadProject(cues, proj.subtitleFormat || "vls", name, {
      dual: !!proj.dual,
      skipTimingLead: true,
    });

    if (proj.style && typeof proj.style === "object") {
      state.style = { ...proj.style };
    }
    if (proj.presetId) state.presetId = proj.presetId;
    if (Array.isArray(proj.sections)) state.sections = proj.sections.slice();
    if (proj.duration > state.duration) state.duration = proj.duration;

    syncStyleControls();
    buildPresetGrid();
    buildAnimGrid();
    buildBgGrid();
    renderSectionList();
    applyStyleBackgroundImage(state.style).then(() => renderFrame());

    // Embed audio if present (top-level or under project)
    const audio = doc.audio || proj.audio || null;
    if (audio && (audio.dataUrl || audio.data || audio.base64)) {
      let dataUrl = audio.dataUrl;
      if (!dataUrl) {
        const b64 = audio.data || audio.base64;
        const mime = normalizeAudioMime(
          audio.mime || guessAudioMime(audio.name),
          audio.name
        );
        // Strip accidental data: prefix if raw field already includes it
        if (/^data:/i.test(String(b64))) dataUrl = String(b64);
        else dataUrl = `data:${mime};base64,${String(b64).replace(/\s/g, "")}`;
      }
      // Normalize legacy audio/mp3 → audio/mpeg inside the data URL header
      dataUrl = String(dataUrl).replace(
        /^data:audio\/(mp3|x-mp3|mpeg3)/i,
        "data:audio/mpeg"
      );
      state.audioName = audio.name || "audio.mp3";
      state.audioMime = normalizeAudioMime(
        audio.mime || guessAudioMime(state.audioName),
        state.audioName
      );
      try {
        await attachAudioUrl(dataUrl, {
          revokeOnReplace: true,
          mime: state.audioMime,
          name: state.audioName,
        });
      } catch (err) {
        console.warn("VLS audio attach failed", err);
        toast("Project opened, but audio failed to load", true);
      }
    }

    renderFrame();
    updateTimeUI();
    toast(
      `Opened ${name}.vls` +
        (audio && (audio.dataUrl || audio.data || audio.base64)
          ? " · audio included"
          : "")
    );
  }

  $("audioInput").addEventListener("change", () => {
    const f = $("audioInput").files?.[0];
    if (f) loadAudio(f);
    $("audioInput").value = "";
  });

  const pairInput = $("pairInput");
  if (pairInput) {
    pairInput.addEventListener("change", () => {
      if (pairInput.files?.length) handleSubtitleFiles(pairInput.files);
      pairInput.value = "";
    });
  }

  // —— BG image ——
  function loadBgImage(file) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      renderer.setBackgroundImage(img);
      $("clearBgImage").classList.remove("hidden");
      renderFrame();
      toast("Background image set");
    };
    img.onerror = () => toast("Could not load image", true);
    img.src = url;
  }

  $("bgImageInput").addEventListener("change", () => {
    const f = $("bgImageInput").files?.[0];
    if (f) loadBgImage(f);
    $("bgImageInput").value = "";
  });
  $("clearBgImage").addEventListener("click", () => {
    renderer.clearBackgroundImage();
    if (state.style) delete state.style.bgImageUrl;
    $("clearBgImage").classList.add("hidden");
    renderFrame();
  });

  // —— Style controls ——
  function bindStyleControls() {
    const bind = (id, fn) => $(id).addEventListener("input", fn);
    bind("fontSelect", (e) => {
      state.style.fontFamily = e.target.value;
      if (state.inlineEditCueId != null) positionLyricOverlay();
      renderFrame();
    });
    bind("fontSize", (e) => {
      state.style.fontSize = +e.target.value;
      $("fontSizeVal").textContent = e.target.value;
      if (state.inlineEditCueId != null) positionLyricOverlay();
      renderFrame();
    });
    if ($("fontWeight")) {
      bind("fontWeight", (e) => {
        state.style.fontWeight = +e.target.value;
        if (state.inlineEditCueId != null) positionLyricOverlay();
        renderFrame();
      });
    }
    if ($("letterSpacing")) {
      bind("letterSpacing", (e) => {
        state.style.letterSpacing = +e.target.value;
        $("letterSpacingVal").textContent = e.target.value;
        if (state.inlineEditCueId != null) positionLyricOverlay();
        renderFrame();
      });
    }
    if ($("lineHoldSec")) {
      bind("lineHoldSec", (e) => {
        // Slider is tenths of a second (0–30 → 0.0–3.0s)
        const sec = (+e.target.value) / 10;
        state.style.lineHoldSec = sec;
        if ($("lineHoldSecVal"))
          $("lineHoldSecVal").textContent = sec.toFixed(1) + "s";
        renderFrame();
      });
    }
    bind("textColor", (e) => {
      state.style.textColor = e.target.value;
      if (state.inlineEditCueId != null) positionLyricOverlay();
      renderFrame();
    });
    bind("accentColor", (e) => {
      state.style.accentColor = e.target.value;
      if (state.inlineEditCueId != null) positionLyricOverlay();
      renderFrame();
    });
    bind("shadowStrength", (e) => {
      state.style.shadowStrength = +e.target.value;
      if (state.inlineEditCueId != null) positionLyricOverlay();
      renderFrame();
    });
    bind("alignSelect", (e) => {
      state.style.align = e.target.value;
      if (state.inlineEditCueId != null) positionLyricOverlay();
      renderFrame();
    });
    bind("vPos", (e) => {
      state.style.vPos = +e.target.value;
      $("vPosVal").textContent = e.target.value + "%";
      if (state.inlineEditCueId != null) positionLyricOverlay();
      renderFrame();
    });
    bind("maxWidth", (e) => {
      state.style.maxWidth = +e.target.value;
      $("maxWidthVal").textContent = e.target.value + "%";
      if (state.inlineEditCueId != null) positionLyricOverlay();
      renderFrame();
    });
    if ($("textTransform")) {
      bind("textTransform", (e) => {
        state.style.textTransform = e.target.value;
        if (state.inlineEditCueId != null) positionLyricOverlay();
        renderFrame();
      });
    }
    if ($("vignette")) {
      bind("vignette", (e) => {
        state.style.vignette = (+e.target.value) / 100;
        $("vignetteVal").textContent = e.target.value + "%";
        renderFrame();
      });
    }
    if ($("textOutline")) {
      bind("textOutline", (e) => {
        state.style.textOutline = (+e.target.value) / 100;
        $("textOutlineVal").textContent = e.target.value + "%";
        renderFrame();
      });
    }
    bind("bgColor1", (e) => {
      state.style.bgColor1 = e.target.value;
      buildBgGrid();
      updateGradEditorUI();
      renderFrame();
    });
    bind("bgColor2", (e) => {
      state.style.bgColor2 = e.target.value;
      buildBgGrid();
      updateGradEditorUI();
      renderFrame();
    });
    if ($("bgColor3")) {
      bind("bgColor3", (e) => {
        state.style.bgColor3 = e.target.value;
        buildBgGrid();
        updateGradEditorUI();
        renderFrame();
      });
    }
    bindGradEditor();
    $("particleToggle").addEventListener("change", (e) => {
      state.style.particles = e.target.checked;
      renderFrame();
    });
    $("pulseToggle").addEventListener("change", (e) => {
      state.style.pulse = e.target.checked;
      renderFrame();
    });
    $("showProgress").addEventListener("change", (e) => {
      state.style.progress = e.target.checked;
      renderFrame();
    });
    if ($("letterboxToggle")) {
      $("letterboxToggle").addEventListener("change", (e) => {
        state.style.letterbox = e.target.checked;
        if (state.style.letterboxSize == null) state.style.letterboxSize = 0.08;
        if ($("letterboxSizeField")) {
          $("letterboxSizeField").classList.toggle(
            "hidden",
            !e.target.checked
          );
        }
        if (state.inlineEditCueId != null) positionLyricOverlay();
        renderFrame();
      });
    }
    if ($("letterboxSize")) {
      bind("letterboxSize", (e) => {
        state.style.letterboxSize = (+e.target.value) / 100;
        if ($("letterboxSizeVal"))
          $("letterboxSizeVal").textContent = e.target.value + "%";
        if (!state.style.letterbox) {
          state.style.letterbox = true;
          if ($("letterboxToggle")) $("letterboxToggle").checked = true;
          if ($("letterboxSizeField"))
            $("letterboxSizeField").classList.remove("hidden");
        }
        if (state.inlineEditCueId != null) positionLyricOverlay();
        renderFrame();
      });
    }
    if ($("bgSpeed")) {
      bind("bgSpeed", (e) => {
        state.style.bgSpeed = +e.target.value;
        if ($("bgSpeedVal")) $("bgSpeedVal").textContent = e.target.value;
        renderFrame();
      });
    }
    if ($("bgIntensity")) {
      bind("bgIntensity", (e) => {
        state.style.bgIntensity = (+e.target.value) / 100;
        if ($("bgIntensityVal")) $("bgIntensityVal").textContent = e.target.value + "%";
        renderFrame();
      });
    }
    if ($("bgGrain")) {
      bind("bgGrain", (e) => {
        state.style.bgGrain = (+e.target.value) / 100;
        if ($("bgGrainVal")) $("bgGrainVal").textContent = e.target.value + "%";
        renderFrame();
      });
    }
    const bindShake = (id, key) => {
      if (!$(id)) return;
      bind(id, (e) => {
        state.style[key] = (+e.target.value) / 100;
        if ($(id + "Val")) $(id + "Val").textContent = e.target.value + "%";
        renderFrame();
      });
    };
    bindShake("shakeMaster", "shakeMaster");
    bindShake("shakeLyrics", "shakeLyrics");
    bindShake("wordShuffle", "wordShuffle");
    bindShake("shakeFrame", "shakeFrame");
    bindShake("shakeGrid", "shakeGrid");
    bindShake("shakeNumbers", "shakeNumbers");
    bindShake("shakePlot", "shakePlot");
    bindShake("shakeLabels", "shakeLabels");
    if ($("wordShuffleFps")) {
      bind("wordShuffleFps", (e) => {
        state.style.wordShuffleFps = +e.target.value;
        if ($("wordShuffleFpsVal"))
          $("wordShuffleFpsVal").textContent = e.target.value;
        renderFrame();
      });
    }
    if ($("textBackdrop")) {
      bind("textBackdrop", (e) => {
        state.style.textBackdrop = e.target.value;
        renderFrame();
      });
    }
    if ($("textBackdropOpacity")) {
      bind("textBackdropOpacity", (e) => {
        state.style.textBackdropOpacity = (+e.target.value) / 100;
        if ($("textBackdropOpacityVal"))
          $("textBackdropOpacityVal").textContent = e.target.value + "%";
        renderFrame();
      });
    }
  }

  // —— Tabs ——
  document.querySelectorAll(".panel-tabs .tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".panel-tabs .tab").forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      tab.classList.add("active");
      $("tab-" + tab.dataset.tab).classList.add("active");
    });
  });

  // —— Cue list (edit lines/words + per-word effects) ——
  function ensureCueWords(cue) {
    if (!cue.words || !cue.words.length) {
      cue.words = [
        {
          text: String(cue.text || "").replace(/\n/g, " ").trim() || "…",
          start: cue.start,
          end: cue.end,
          effect: null,
        },
      ];
    } else {
      cue.words.forEach((w) => {
        if (w.effect === undefined) w.effect = null;
      });
    }
    return cue.words;
  }

  function rebuildLineTextFromWords(cue) {
    cue.text = (cue.words || [])
      .map((w) => String(w.text || "").trim())
      .filter(Boolean)
      .join(" ");
  }

  /** When line text changes, keep word timings/effects as well as possible */
  function syncWordsFromLineText(cue, newText) {
    const tokens = String(newText || "")
      .replace(/\n/g, " ")
      .split(/\s+/)
      .filter(Boolean);
    const old = ensureCueWords(cue).map((w) => ({ ...w }));
    cue.text = tokens.join(" ");

    if (!tokens.length) {
      cue.words = [
        { text: "", start: cue.start, end: cue.end, effect: null },
      ];
      return;
    }

    if (tokens.length === old.length) {
      cue.words = tokens.map((t, i) => ({
        ...old[i],
        text: t,
      }));
      return;
    }

    // Redistribute times across the line; carry effects by index when possible
    const span = Math.max(0.05, cue.end - cue.start);
    const slot = span / tokens.length;
    cue.words = tokens.map((t, i) => {
      const prev = old[i];
      return {
        text: t,
        start: cue.start + i * slot,
        end: cue.start + (i + 1) * slot,
        effect: (prev && prev.effect) || null,
      };
    });
  }

  function selectWord(cueId, wordIndex) {
    state.selectedWord = { cueId, wordIndex };
    state.expandedCueId = cueId;
    // Seek to that word so you can preview the effect
    const cue = state.cues.find((c) => c.id === cueId);
    if (cue && cue.words && cue.words[wordIndex]) {
      const w = cue.words[wordIndex];
      const mid = (w.start + w.end) / 2;
      seek(mid);
    }
    renderCueList();
    updateEffectBar();
    document.querySelectorAll(".wt-word").forEach((el) => {
      el.classList.toggle(
        "active",
        el.dataset.cueId === String(cueId) &&
          el.dataset.wordIndex === String(wordIndex)
      );
    });
  }

  function getSelectedWord() {
    if (!state.selectedWord) return null;
    const cue = state.cues.find((c) => c.id === state.selectedWord.cueId);
    if (!cue) return null;
    const words = ensureCueWords(cue);
    const w = words[state.selectedWord.wordIndex];
    if (!w) return null;
    return { cue, word: w, index: state.selectedWord.wordIndex };
  }

  function setWordEffect(effectId) {
    const sel = getSelectedWord();
    if (!sel) return;
    sel.word.effect =
      !effectId || effectId === "none" ? null : effectId;
    renderCueList();
    updateEffectBar();
    renderFrame();
    toast(
      effectId && effectId !== "none"
        ? `“${sel.word.text}” → ${effectId}`
        : `“${sel.word.text}” effect cleared`
    );
  }

  function updateEffectBar() {
    const bar = $("effectBar");
    const grid = $("effectGrid");
    const label = $("effectBarLabel");
    if (!bar || !grid) return;

    const sel = getSelectedWord();
    if (!sel) {
      bar.classList.add("hidden");
      return;
    }

    bar.classList.remove("hidden");
    const t = LyricParsers.formatTime(sel.word.start, true);
    label.textContent = `“${sel.word.text}” · ${t} · effect`;
    const current = sel.word.effect || "none";
    grid.innerHTML = "";
    (window.LyricWordEffects || []).forEach((fx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip" + (current === fx.id || (current === null && fx.id === "none") ? " active" : "");
      btn.textContent = fx.name;
      btn.title = fx.desc || fx.name;
      btn.addEventListener("click", () => setWordEffect(fx.id));
      grid.appendChild(btn);
    });
  }

  function renderCueList(filter) {
    const list = $("cueList");
    const q = (filter != null ? filter : $("cueSearch").value || "").toLowerCase().trim();
    const items = state.cues.filter((c) => !q || c.text.toLowerCase().includes(q));
    $("cueCount").textContent = String(items.length);
    list.innerHTML = "";
    const activeIdx = LyricParsers.findActiveCueIndex(state.cues, state.time);
    const activeCue =
      activeIdx >= 0 && state.cues[activeIdx] ? state.cues[activeIdx] : null;

    items.forEach((cue) => {
      ensureCueWords(cue);
      const card = document.createElement("div");
      const isActive = activeCue && activeCue.id === cue.id;
      const isExpanded =
        state.expandedCueId === cue.id ||
        (state.selectedWord && state.selectedWord.cueId === cue.id);
      card.className =
        "cue-card" +
        (isActive ? " active" : "") +
        (isExpanded ? " expanded" : "");
      card.dataset.id = cue.id;

      const nW = cue.words.length;
      const fxCount = cue.words.filter((w) => w.effect && w.effect !== "none").length;
      const head = document.createElement("div");
      head.className = "cue-card-head";
      head.innerHTML = `<span class="t">${LyricParsers.formatTime(cue.start, true)} → ${LyricParsers.formatTime(cue.end, true)} · ${nW}w${fxCount ? ` · ${fxCount} fx` : ""}</span>`;
      const seekBtn = document.createElement("button");
      seekBtn.type = "button";
      seekBtn.className = "btn ghost small";
      seekBtn.textContent = "Seek";
      seekBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        seek(cue.start);
      });
      head.appendChild(seekBtn);
      card.appendChild(head);

      // Editable full line text
      const lineInput = document.createElement("input");
      lineInput.type = "text";
      lineInput.className = "line-text-input";
      lineInput.value = cue.text.replace(/\n/g, " ");
      lineInput.placeholder = "Line text…";
      lineInput.spellcheck = true;
      lineInput.addEventListener("click", (e) => e.stopPropagation());
      lineInput.addEventListener("focus", () => {
        state.expandedCueId = cue.id;
      });
      lineInput.addEventListener("change", () => {
        syncWordsFromLineText(cue, lineInput.value);
        renderCueList();
        renderWordTimeline();
        renderFrame();
      });
      lineInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          lineInput.blur();
        }
      });
      card.appendChild(lineInput);

      // Word chips
      const wordRow = document.createElement("div");
      wordRow.className = "word-row";
      cue.words.forEach((w, wi) => {
        const chip = document.createElement("button");
        chip.type = "button";
        const selected =
          state.selectedWord &&
          state.selectedWord.cueId === cue.id &&
          state.selectedWord.wordIndex === wi;
        const hasFx = w.effect && w.effect !== "none";
        chip.className =
          "word-chip" +
          (selected ? " selected" : "") +
          (hasFx ? " has-fx" : "");
        chip.title = `${LyricParsers.formatTime(w.start, true)}–${LyricParsers.formatTime(w.end, true)}${hasFx ? ` · ${w.effect}` : ""} · click to select · double-click to edit`;
        chip.innerHTML = `<span class="wt"></span>${hasFx ? `<span class="fx-dot" title="${w.effect}"></span>` : ""}`;
        chip.querySelector(".wt").textContent = w.text || "…";
        chip.addEventListener("click", (e) => {
          e.stopPropagation();
          selectWord(cue.id, wi);
        });
        chip.addEventListener("dblclick", (e) => {
          e.preventDefault();
          e.stopPropagation();
          startWordTextEdit(chip, cue, wi);
        });
        wordRow.appendChild(chip);
      });
      card.appendChild(wordRow);

      card.addEventListener("click", () => {
        state.expandedCueId = cue.id;
        seek(cue.start);
        renderCueList();
      });

      list.appendChild(card);
    });

    updateEffectBar();
  }

  function startWordTextEdit(chip, cue, wordIndex) {
    const words = ensureCueWords(cue);
    const w = words[wordIndex];
    if (!w) return;
    const input = document.createElement("input");
    input.type = "text";
    input.className = "word-edit-input";
    input.value = w.text || "";
    chip.replaceWith(input);
    input.focus();
    input.select();
    const commit = () => {
      const val = input.value.trim();
      if (val) w.text = val;
      rebuildLineTextFromWords(cue);
      // keep line times spanning words
      if (cue.words.length) {
        cue.start = Math.min(cue.start, cue.words[0].start);
        cue.end = Math.max(cue.end, cue.words[cue.words.length - 1].end);
      }
      renderCueList();
      renderWordTimeline();
      renderFrame();
    };
    input.addEventListener("blur", commit);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        input.blur();
      }
      if (e.key === "Escape") {
        renderCueList();
      }
    });
  }

  $("cueSearch").addEventListener("input", () => renderCueList());

  // Effect bar clear
  if ($("effectBarClear")) {
    $("effectBarClear").addEventListener("click", () => setWordEffect("none"));
  }

  function buildCueMarks() {
    const wrap = $("cueMarks");
    if (!wrap) return;
    wrap.innerHTML = "";
    if (!state.duration) return;
    // cap marks for performance
    const maxMarks = 80;
    const step = Math.max(1, Math.ceil(state.cues.length / maxMarks));
    state.cues.forEach((c, i) => {
      if (i % step !== 0) return;
      const el = document.createElement("span");
      el.className = "cue-mark";
      el.style.left = (c.start / state.duration) * 100 + "%";
      wrap.appendChild(el);
    });
  }

  // —— Word timeline: drag handles on individual words (no separate editor UI) ——
  const MIN_WORD_DUR = 0.04;

  function wordTimelineDuration() {
    const d = Number(state.duration) || 0;
    if (d > 0.05) return d;
    let max = 8;
    for (const c of state.cues) {
      if (Number(c.end) > max) max = Number(c.end);
      if (Array.isArray(c.words)) {
        for (const w of c.words) {
          if (Number(w.end) > max) max = Number(w.end);
        }
      }
    }
    return Math.max(8, max + 0.5);
  }

  function wordTimelineWidthPx() {
    const dur = wordTimelineDuration();
    const pps = Math.max(14, Number(state.wordTimelinePxPerSec) || 90);
    const scroll = $("wordTimelineScroll");
    const minW = scroll ? Math.max(280, scroll.clientWidth - 2) : 480;
    return Math.max(minW, Math.ceil(dur * pps));
  }

  function wordClientXToTime(clientX) {
    const scroll = $("wordTimelineScroll");
    if (!scroll) return 0;
    const rect = scroll.getBoundingClientRect();
    const x = clientX - rect.left + scroll.scrollLeft;
    const w = wordTimelineWidthPx();
    const dur = wordTimelineDuration();
    return clamp((x / Math.max(1, w)) * dur, 0, dur);
  }

  function syncCueBoundsFromWords(cue) {
    if (!cue || !Array.isArray(cue.words) || !cue.words.length) return;
    let s = Infinity;
    let e = -Infinity;
    cue.words.forEach((w) => {
      s = Math.min(s, Number(w.start));
      e = Math.max(e, Number(w.end));
    });
    if (Number.isFinite(s)) cue.start = s;
    if (Number.isFinite(e)) cue.end = Math.max(cue.start + MIN_WORD_DUR, e);
  }

  function updateWordTimelinePlayhead() {
    const ph = $("wordTimelinePlayhead");
    if (!ph) return;
    const dur = wordTimelineDuration();
    const w = wordTimelineWidthPx();
    ph.style.left = (dur > 0 ? (state.time / dur) * w : 0) + "px";
  }

  function renderWordTimeline() {
    const inner = $("wordTimelineInner");
    const track = $("wordTimelineTrack");
    if (!inner || !track) return;

    const dur = wordTimelineDuration();
    const width = wordTimelineWidthPx();
    inner.style.width = width + "px";
    track.innerHTML = "";

    // Flatten all words across cues
    const items = [];
    state.cues.forEach((cue) => {
      const words = ensureCueWords(cue);
      words.forEach((w, wi) => {
        items.push({ cue, word: w, wi });
      });
    });

    // Cap for very long songs
    const maxItems = 400;
    const step = Math.max(1, Math.ceil(items.length / maxItems));

    items.forEach((item, idx) => {
      if (idx % step !== 0 && step > 1) return;
      const { cue, word, wi } = item;
      let ws = Number(word.start);
      let we = Number(word.end);
      if (!Number.isFinite(ws)) ws = Number(cue.start) || 0;
      if (!Number.isFinite(we) || we <= ws) we = ws + MIN_WORD_DUR;

      const left = (ws / dur) * width;
      const wpx = Math.max(6, ((we - ws) / dur) * width);

      const el = document.createElement("div");
      el.className = "wt-word";
      el.style.left = left + "px";
      el.style.width = wpx + "px";
      el.title = `${word.text || "…"} · ${LyricParsers.formatTime(ws, true)}–${LyricParsers.formatTime(we, true)}\nDrag edges to time · drag body to move`;
      el.dataset.cueId = String(cue.id);
      el.dataset.wordIndex = String(wi);

      const hL = document.createElement("div");
      hL.className = "wt-handle";
      hL.dataset.handle = "start";
      const lab = document.createElement("div");
      lab.className = "wt-label";
      lab.textContent = word.text || "…";
      const hR = document.createElement("div");
      hR.className = "wt-handle";
      hR.dataset.handle = "end";

      el.appendChild(hL);
      el.appendChild(lab);
      el.appendChild(hR);

      const bindDrag = (mode) => (e) => {
        if (e.button != null && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        el.classList.add("active");
        const originX = e.clientX;
        const originT = wordClientXToTime(e.clientX);
        const origS = Number(word.start);
        const origE = Math.max(origS + MIN_WORD_DUR, Number(word.end));
        const span = origE - origS;
        let dragging = false;

        // Neighbor clamps (same cue)
        const words = ensureCueWords(cue);
        const prev = wi > 0 ? words[wi - 1] : null;
        const next = wi < words.length - 1 ? words[wi + 1] : null;
        const minS = prev ? Number(prev.end) : 0;
        const maxE = next
          ? Number(next.start)
          : wordTimelineDuration();

        const onMove = (ev) => {
          if (!dragging) {
            if (Math.abs(ev.clientX - originX) < 3) return;
            dragging = true;
            el.classList.add("dragging");
          }
          const t = wordClientXToTime(ev.clientX);
          const d = t - originT;
          if (mode === "move") {
            let ns = origS + d;
            let ne = ns + span;
            if (ns < minS) {
              ns = minS;
              ne = ns + span;
            }
            if (ne > maxE) {
              ne = maxE;
              ns = Math.max(minS, ne - span);
            }
            word.start = ns;
            word.end = Math.max(ns + MIN_WORD_DUR, ne);
          } else if (mode === "start") {
            let ns = origS + d;
            ns = Math.max(minS, Math.min(ns, origE - MIN_WORD_DUR));
            word.start = ns;
          } else if (mode === "end") {
            let ne = origE + d;
            ne = Math.min(maxE, Math.max(ne, origS + MIN_WORD_DUR));
            word.end = ne;
          }
          syncCueBoundsFromWords(cue);
          const s = Number(word.start);
          const en = Number(word.end);
          const W = wordTimelineWidthPx();
          const D = wordTimelineDuration();
          el.style.left = (s / D) * W + "px";
          el.style.width = Math.max(6, ((en - s) / D) * W) + "px";
          el.title = `${word.text || "…"} · ${LyricParsers.formatTime(s, true)}–${LyricParsers.formatTime(en, true)}`;
          renderFrame();
        };

        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          el.classList.remove("dragging");
          if (dragging) {
            syncCueBoundsFromWords(cue);
            buildCueMarks();
            renderWordTimeline();
            renderCueList();
            renderFrame();
          }
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);

        document.querySelectorAll(".wt-word").forEach((n) => {
          n.classList.toggle(
            "active",
            n.dataset.cueId === String(cue.id) &&
              n.dataset.wordIndex === String(wi)
          );
        });
      };

      hL.addEventListener("pointerdown", bindDrag("start"));
      hR.addEventListener("pointerdown", bindDrag("end"));
      // Body drag (label is pointer-events: none)
      el.addEventListener("pointerdown", (e) => {
        if (e.target.classList.contains("wt-handle")) return;
        bindDrag("move")(e);
      });

      el.addEventListener("click", (e) => {
        e.stopPropagation();
        selectWord(cue.id, wi);
      });

      track.appendChild(el);
    });

    updateWordTimelinePlayhead();
  }

  function bindWordTimelineZoom() {
    if ($("wtZoomIn")) {
      $("wtZoomIn").addEventListener("click", () => {
        state.wordTimelinePxPerSec = Math.min(
          260,
          (state.wordTimelinePxPerSec || 90) * 1.35
        );
        renderWordTimeline();
      });
    }
    if ($("wtZoomOut")) {
      $("wtZoomOut").addEventListener("click", () => {
        state.wordTimelinePxPerSec = Math.max(
          18,
          (state.wordTimelinePxPerSec || 90) / 1.35
        );
        renderWordTimeline();
      });
    }
    if ($("wtFit")) {
      $("wtFit").addEventListener("click", () => {
        const scroll = $("wordTimelineScroll");
        const dur = wordTimelineDuration();
        if (scroll && dur > 0) {
          state.wordTimelinePxPerSec = Math.max(
            18,
            (scroll.clientWidth - 4) / dur
          );
        }
        renderWordTimeline();
      });
    }
  }
  bindWordTimelineZoom();

  // —— On-canvas lyric edit ——
  const stageWrap = $("stageWrap") || canvas && canvas.parentElement;
  const lyricOverlay = $("lyricOverlay");
  const lyricOverlayInput = $("lyricOverlayInput");

  function findCueForInlineEdit() {
    let cue = LyricParsers.findActiveCue(state.cues, state.time);
    if (cue) return cue;
    // Nearest cue by start time if between lines
    if (!state.cues.length) return null;
    let best = state.cues[0];
    let bestDist = Infinity;
    for (const c of state.cues) {
      const mid = (c.start + c.end) / 2;
      const dist = Math.abs(mid - state.time);
      if (dist < bestDist) {
        bestDist = dist;
        best = c;
      }
    }
    return best;
  }

  function positionLyricOverlay() {
    if (!lyricOverlay || !stageWrap) return;
    const s = state.style;
    const vPos = s.vPos != null ? s.vPos : 72;
    const maxW = s.maxWidth != null ? s.maxWidth : 78;
    const align = s.align || "center";
    // Match renderer letterbox: full-width aperture, composition scaled by s on X+Y
    let topPct = vPos;
    let lbScale = 1;
    if (s.letterbox) {
      const sizeRaw =
        s.letterboxSize != null ? Number(s.letterboxSize) : 0.08;
      const size = clamp(
        Number.isFinite(sizeRaw) ? sizeRaw : 0.08,
        0.01,
        0.28
      );
      lbScale = Math.max(0.01, 1 - size * 2);
      const barPct = size * 100;
      const contentPct = Math.max(1, 100 - barPct * 2);
      topPct = barPct + (vPos / 100) * contentPct;
    }
    lyricOverlay.style.top = topPct + "%";
    lyricOverlay.style.width = maxW + "%";
    lyricOverlay.style.left = "50%";
    lyricOverlay.style.transform = "translate(-50%, -50%)";
    if (lyricOverlayInput) {
      lyricOverlayInput.style.fontFamily = `"${s.fontFamily || "Outfit"}", system-ui, sans-serif`;
      // Scale font to preview size (canvas is 1080p logical; wrap is smaller)
      // Letterbox applies the same uniform scale to type as the canvas composition.
      const wrapH = stageWrap.clientHeight || 400;
      const scale = (wrapH / 1080) * lbScale;
      const px = Math.max(16, Math.round((s.fontSize || 72) * scale));
      lyricOverlayInput.style.fontSize = px + "px";
      lyricOverlayInput.style.fontWeight = "600";
      lyricOverlayInput.style.color = s.textColor || "#ffffff";
      lyricOverlayInput.style.textAlign = align;
      lyricOverlayInput.style.lineHeight = "1.25";
      // Soft glow matching preview
      const glow = s.shadowStrength || 0;
      if (glow > 0) {
        lyricOverlayInput.style.textShadow = `0 0 ${Math.min(24, glow)}px ${s.accentColor || "#a78bfa"}`;
      } else {
        lyricOverlayInput.style.textShadow = "0 1px 3px rgba(0,0,0,0.65)";
      }
    }
  }

  function beginInlineEdit(cue) {
    if (!cue || !lyricOverlay || !lyricOverlayInput) return;
    pause();
    state.inlineEditCueId = cue.id;
    state.expandedCueId = cue.id;
    // Jump into the line if we're outside its window
    if (state.time < cue.start || state.time >= cue.end) {
      state.time = cue.start;
      if (state.audio) state.audio.currentTime = state.time;
      updateTimeUI();
    }
    positionLyricOverlay();
    lyricOverlay.classList.remove("hidden");
    lyricOverlay.setAttribute("aria-hidden", "false");
    lyricOverlayInput.value = String(cue.text || "").replace(/\n/g, " ");
    // Autosize rows
    const lines = Math.max(1, Math.min(4, (cue.text || "").split("\n").length + 1));
    lyricOverlayInput.rows = lines;
    renderFrame();
    // Focus after paint
    requestAnimationFrame(() => {
      lyricOverlayInput.focus();
      lyricOverlayInput.select();
    });
  }

  function cancelInlineEdit() {
    if (state.inlineEditCueId == null) return;
    state.inlineEditCueId = null;
    if (lyricOverlay) {
      lyricOverlay.classList.add("hidden");
      lyricOverlay.setAttribute("aria-hidden", "true");
    }
    renderFrame();
  }

  function commitInlineEdit() {
    if (state.inlineEditCueId == null) return;
    const cue = state.cues.find((c) => c.id === state.inlineEditCueId);
    const val = lyricOverlayInput ? lyricOverlayInput.value.trim() : "";
    state.inlineEditCueId = null;
    if (lyricOverlay) {
      lyricOverlay.classList.add("hidden");
      lyricOverlay.setAttribute("aria-hidden", "true");
    }
    if (cue && val) {
      syncWordsFromLineText(cue, val);
      // Keep line window covering words
      if (cue.words && cue.words.length) {
        cue.start = Math.min(cue.start, cue.words[0].start);
        cue.end = Math.max(cue.end, cue.words[cue.words.length - 1].end);
      }
    }
    renderCueList();
    renderFrame();
  }

  function setupInlineLyricEdit() {
    if (!canvas || !lyricOverlayInput) return;

    canvas.style.cursor = "text";
    if (stageWrap) stageWrap.style.cursor = "text";

    canvas.addEventListener("click", (e) => {
      if (state.inlineEditCueId != null) return;
      if (!state.cues.length) {
        toast("Load lyrics first", true);
        return;
      }
      e.preventDefault();
      const cue = findCueForInlineEdit();
      if (!cue) {
        toast("No line at this time — scrub to a lyric", true);
        return;
      }
      beginInlineEdit(cue);
    });

    // Clicking empty stage chrome (padding) also works
    if (stageWrap) {
      stageWrap.addEventListener("click", (e) => {
        if (e.target === lyricOverlay || e.target === lyricOverlayInput) return;
        if (e.target !== stageWrap && e.target !== canvas && e.target.id !== "stageEmpty")
          return;
        if (state.inlineEditCueId != null) return;
        if (!state.cues.length) return;
        const cue = findCueForInlineEdit();
        if (cue) beginInlineEdit(cue);
      });
    }

    lyricOverlayInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        commitInlineEdit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        cancelInlineEdit();
      }
      e.stopPropagation();
    });
    lyricOverlayInput.addEventListener("blur", () => {
      // Defer so Enter can commit first
      setTimeout(() => {
        if (state.inlineEditCueId != null && document.activeElement !== lyricOverlayInput) {
          commitInlineEdit();
        }
      }, 80);
    });

    // Keep overlay styled when controls change during edit
    window.addEventListener("resize", () => {
      if (state.inlineEditCueId != null) positionLyricOverlay();
    });
  }

  // —— Playback ——
  function renderFrame() {
    const audioLevels = sampleAudioAt(state.time);
    renderer.draw({
      time: state.time,
      duration: state.duration,
      cues: state.cues,
      style: state.style,
      sections: state.sections,
      audio: audioLevels,
      hideLyrics: state.inlineEditCueId != null,
    });
    // Keep section chips in sync without thrashing every frame
    if (Math.floor(state.time * 2) !== Math.floor((state._lastSectionUiT || 0) * 2)) {
      state._lastSectionUiT = state.time;
      renderSectionList();
    }
  }

  function updateTimeUI() {
    $("timeCurrent").textContent = LyricParsers.formatTime(state.time, true);
    $("timeTotal").textContent = LyricParsers.formatTime(state.duration, true);
    const scrub = $("scrub");
    if (scrub && !scrub.matches(":active")) {
      scrub.max = 1000;
      scrub.value = state.duration > 0 ? Math.round((state.time / state.duration) * 1000) : 0;
    }
    updateWordTimelinePlayhead();
  }

  function updatePlayBtn() {
    $("playBtn").textContent = state.playing ? "❚❚" : "▶";
  }

  function play() {
    if (!state.cues.length) return;
    if (state.inlineEditCueId != null) commitInlineEdit();
    if (state.time >= state.duration - 0.05) {
      state.time = 0;
      if (state.audio) {
        try {
          state.audio.currentTime = 0;
        } catch (_) {}
      }
    }
    state.playing = true;
    state.lastTs = 0;
    updatePlayBtn();

    // Playback uses the native HTMLAudioElement only.
    // Visualizers read the offline PCM timeline — no MediaElementSource needed.
    // IMPORTANT: do not await anything before audio.play() or Safari drops the
    // user-gesture token and throws NotAllowedError ("Audio blocked").
    if (state.audio) {
      const audio = state.audio;
      audio.muted = false;
      audio.volume = 1;
      try {
        audio.playbackRate = state.speed || 1;
      } catch (_) {}
      try {
        if (Math.abs((audio.currentTime || 0) - state.time) > 0.08) {
          audio.currentTime = state.time;
        }
      } catch (_) {}

      // Fire resume in parallel (doesn't require chaining before play)
      resumeAudioCtx();

      const fail = (err) => {
        console.warn("Audio play failed", err);
        state.playing = false;
        updatePlayBtn();
        if (typeof toast === "function") {
          const name = (err && err.name) || "";
          const msg =
            name === "NotAllowedError"
              ? "Audio blocked — click play again"
              : name === "NotSupportedError"
                ? "Audio format not supported"
                : "Audio failed to play — click play again";
          toast(msg);
        }
      };

      let p;
      try {
        p = audio.play();
      } catch (err) {
        fail(err);
        p = null;
      }

      if (p && typeof p.then === "function") {
        p.catch((err) => {
          // Buffering / not-ready: wait briefly then retry once (still after gesture
          // chain is broken, but often works for AbortError / empty readyState)
          console.warn("Audio play rejected, retrying after canplay", err);
          return whenAudioCanPlay(audio, 4000).then(() => {
            audio.muted = false;
            audio.volume = 1;
            try {
              audio.currentTime = state.time || 0;
            } catch (_) {}
            state.playing = true;
            updatePlayBtn();
            return audio.play();
          });
        }).catch(fail);
      }
    }

    loop();
  }

  function pause() {
    state.playing = false;
    updatePlayBtn();
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = null;
    if (state.audio) state.audio.pause();
  }

  function togglePlay() {
    if (state.playing) pause();
    else play();
  }

  function seek(t) {
    state.time = clamp(t, 0, state.duration);
    if (state.audio) state.audio.currentTime = state.time;
    updateTimeUI();
    renderCueList();
    renderFrame();
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function loop(ts) {
    if (!state.playing) return;
    if (state.audio && !state.audio.paused) {
      state.time = state.audio.currentTime;
    } else {
      if (state.lastTs) {
        const dt = ((ts - state.lastTs) / 1000) * state.speed;
        state.time += dt;
      }
      state.lastTs = ts;
    }

    if (state.time >= state.duration) {
      state.time = state.duration;
      pause();
      updateTimeUI();
      renderFrame();
      return;
    }

    updateTimeUI();
    renderFrame();
    // refresh active cue highlight occasionally
    if (Math.floor(state.time * 4) !== Math.floor((state.time - 0.016) * 4)) {
      highlightActiveCue();
    }
    state.raf = requestAnimationFrame(loop);
  }

  function highlightActiveCue() {
    const active = LyricParsers.findActiveCue(state.cues, state.time);
    document.querySelectorAll(".cue-card").forEach((el) => {
      el.classList.toggle("active", active && String(active.id) === el.dataset.id);
    });
    // Highlight active word on the word timeline
    document.querySelectorAll(".wt-word").forEach((el) => {
      const cid = el.dataset.cueId;
      const wi = +el.dataset.wordIndex;
      const cue = state.cues.find((c) => String(c.id) === String(cid));
      const w = cue && cue.words && cue.words[wi];
      const on =
        w &&
        state.time >= Number(w.start) &&
        state.time < Number(w.end);
      el.classList.toggle("active", !!on);
    });
    updateWordTimelinePlayhead();
  }

  $("playBtn").addEventListener("click", togglePlay);
  $("scrub").addEventListener("input", (e) => {
    const v = +e.target.value / 1000;
    seek(v * state.duration);
  });
  $("speedSelect").addEventListener("change", (e) => {
    state.speed = +e.target.value;
    if (state.audio) state.audio.playbackRate = state.speed;
  });

  $("backBtn").addEventListener("click", () => {
    pause();
    if (state.audio) {
      state.audio.pause();
      state.audio = null;
    }
    if (state.audioUrl) {
      URL.revokeObjectURL(state.audioUrl);
      state.audioUrl = null;
    }
    state.cues = [];
    state.lineCues = null;
    state.wordCues = null;
    state.dual = false;
    updatePairHint(false);
    editor.classList.add("hidden");
    landing.classList.remove("hidden");
  });

  // Keyboard
  window.addEventListener("keydown", (e) => {
    if (editor.classList.contains("hidden")) return;
    const tag = (e.target && e.target.tagName) || "";
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      (e.target && e.target.isContentEditable)
    ) {
      return;
    }

    if (
      (e.key === "f" || e.key === "F") &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey
    ) {
      e.preventDefault();
      togglePreviewFullscreen();
      return;
    }

    if (e.code === "Space") {
      e.preventDefault();
      togglePlay();
    } else if (e.code === "ArrowLeft") {
      e.preventDefault();
      seek(state.time - (e.shiftKey ? 5 : 1));
    } else if (e.code === "ArrowRight") {
      e.preventDefault();
      seek(state.time + (e.shiftKey ? 5 : 1));
    } else if (e.code === "Home") {
      seek(0);
    }
  });

  // —— Download SRT ——
  function safeFilenameBase(name) {
    const base = String(name || "lyrics")
      .replace(/\.(srt|ass|ssa|json)$/i, "")
      .replace(/[^\w\- .()[\]]+/g, "_")
      .replace(/\s+/g, " ")
      .trim();
    return base || "lyrics";
  }

  function downloadSrtText(text, filename) {
    const blob = new Blob([text], { type: "application/x-subrip;charset=utf-8" });
    downloadBlob(blob, filename);
  }

  function downloadCurrentSrt() {
    if (!state.cues.length) {
      toast("No lyrics loaded", true);
      return;
    }
    const base = safeFilenameBase(state.projectName);
    const dual =
      state.dual ||
      state.cues.some((c) => c.words && c.words.length > 1);

    const lineCues = LyricParsers.toLineCues(state.cues);
    const wordCues = dual
      ? LyricParsers.flattenWordCues(state.cues)
      : null;

    // Word-only project (no multi-word lines): single words file
    const looksWordsOnly =
      !dual &&
      LyricParsers.looksWordLevel(state.cues) &&
      lineCues.every((c) => !/\s/.test(c.text));

    if (dual && wordCues && wordCues.length) {
      downloadSrtText(LyricParsers.cuesToSrt(lineCues), `${base}-lines.srt`);
      // Small delay so browsers don't coalesce/cancel the second download
      setTimeout(() => {
        downloadSrtText(LyricParsers.cuesToSrt(wordCues), `${base}-words.srt`);
        toast(`Downloaded ${base}-lines.srt + ${base}-words.srt`);
      }, 120);
    } else if (looksWordsOnly) {
      downloadSrtText(LyricParsers.cuesToSrt(lineCues), `${base}-words.srt`);
      toast(`Downloaded ${base}-words.srt`);
    } else {
      downloadSrtText(LyricParsers.cuesToSrt(lineCues), `${base}.srt`);
      toast(`Downloaded ${base}.srt`);
    }
  }

  const downloadSrtBtn = $("downloadSrtBtn");
  if (downloadSrtBtn) {
    downloadSrtBtn.addEventListener("click", downloadCurrentSrt);
  }

  const saveVlsBtn = $("saveVlsBtn");
  if (saveVlsBtn) {
    saveVlsBtn.addEventListener("click", () => {
      exportVls().catch((err) => {
        console.error(err);
        toast(`Save failed: ${err.message || err}`, true);
      });
    });
  }

  const savePresetBtn = $("savePresetBtn");
  if (savePresetBtn) {
    savePresetBtn.addEventListener("click", () => saveCurrentAsPreset());
  }

  const exportPresetBtn = $("exportPresetBtn");
  if (exportPresetBtn) {
    exportPresetBtn.addEventListener("click", () => exportPresetFile());
  }

  const importPresetInput = $("importPresetInput");
  if (importPresetInput) {
    importPresetInput.addEventListener("change", () => {
      const file = importPresetInput.files && importPresetInput.files[0];
      importPresetFile(file).finally(() => {
        importPresetInput.value = "";
      });
    });
  }

  function bindOpenVlsInput(input) {
    if (!input) return;
    input.addEventListener("change", () => {
      const f = input.files?.[0];
      if (f) {
        loadVlsFile(f).catch((err) => {
          console.error(err);
          toast(`Open failed: ${err.message || err}`, true);
        });
      }
      input.value = "";
    });
  }
  bindOpenVlsInput($("openVlsInput"));
  bindOpenVlsInput($("openVlsInputLanding"));

  const negativeColorsBtn = $("negativeColorsBtn");
  if (negativeColorsBtn) {
    negativeColorsBtn.addEventListener("click", () => {
      state.style.negativeColors = !state.style.negativeColors;
      syncNegativeColorsBtn();
      renderFrame();
      toast(
        state.style.negativeColors
          ? "Negative colors on"
          : "Negative colors off"
      );
    });
  }

  // —— Fullscreen preview (stage + transport) ——
  function getFullscreenElement() {
    return (
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      null
    );
  }

  function isPreviewFullscreen() {
    const col = $("stageCol");
    const fs = getFullscreenElement();
    return !!(col && fs && (fs === col || col.contains(fs)));
  }

  function syncFullscreenUI() {
    const on = isPreviewFullscreen();
    const col = $("stageCol");
    if (col) col.classList.toggle("is-fullscreen", on);
    [$("fullscreenBtn"), $("fullscreenBtnTransport")].forEach((btn) => {
      if (!btn) return;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.title = on ? "Exit fullscreen (Esc or F)" : "Fullscreen preview (F)";
      const label = btn.querySelector(".fs-label");
      if (label) label.textContent = on ? "Exit" : "Fullscreen";
    });
  }

  async function togglePreviewFullscreen() {
    const col = $("stageCol");
    if (!col) {
      toast("Preview not ready", true);
      return;
    }
    try {
      if (isPreviewFullscreen()) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } else {
        if (col.requestFullscreen) await col.requestFullscreen();
        else if (col.webkitRequestFullscreen) col.webkitRequestFullscreen();
        else {
          toast("Fullscreen not supported in this browser", true);
          return;
        }
      }
    } catch (err) {
      console.warn(err);
      toast(`Fullscreen failed: ${err.message || err}`, true);
    }
    // Some browsers fire the event async; sync immediately too
    setTimeout(syncFullscreenUI, 50);
  }

  [$("fullscreenBtn"), $("fullscreenBtnTransport")].forEach((btn) => {
    if (btn) btn.addEventListener("click", (e) => {
      e.stopPropagation();
      togglePreviewFullscreen();
    });
  });
  document.addEventListener("fullscreenchange", syncFullscreenUI);
  document.addEventListener("webkitfullscreenchange", syncFullscreenUI);
  syncFullscreenUI();

  // —— Export ——
  $("exportBtn").addEventListener("click", () => {
    $("exportOverlay").classList.remove("hidden");
    $("exportProgress").classList.add("hidden");
    $("exportStart").classList.remove("hidden");
    $("exportStart").disabled = false;
    $("exportStart").textContent = "Start export";
  });

  $("exportCancel").addEventListener("click", () => {
    state.exportAbort = true;
    $("exportOverlay").classList.add("hidden");
  });

  $("exportStart").addEventListener("click", () => startExport());

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function setExportProgress(frac, label) {
    $("exportBar").style.width = Math.round(clamp(frac, 0, 1) * 100) + "%";
    if (label) $("exportStatus").textContent = label;
  }

  async function loadMuxerModule(kind) {
    // kind: "webm" | "mp4"
    const urls =
      kind === "mp4"
        ? [
            "https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.1/+esm",
            "https://esm.sh/mp4-muxer@5.2.1",
          ]
        : [
            "https://cdn.jsdelivr.net/npm/webm-muxer@5.1.4/+esm",
            "https://esm.sh/webm-muxer@5.1.4",
          ];
    let lastErr;
    for (const url of urls) {
      try {
        return await import(url);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error("Failed to load muxer");
  }

  async function pickVideoCodec(width, height, bitrate, fps) {
    if (typeof VideoEncoder === "undefined" || !VideoEncoder.isConfigSupported) {
      return null;
    }
    const candidates = [
      { codec: "vp09.00.10.08", container: "webm", muxVideoCodec: "V_VP9" },
      { codec: "vp8", container: "webm", muxVideoCodec: "V_VP8" },
      { codec: "avc1.4d001f", container: "mp4", muxVideoCodec: "avc" },
      { codec: "avc1.42001f", container: "mp4", muxVideoCodec: "avc" },
    ];
    for (const c of candidates) {
      try {
        const { supported } = await VideoEncoder.isConfigSupported({
          codec: c.codec,
          width,
          height,
          bitrate,
          framerate: fps,
          avc: c.container === "mp4" ? { format: "avc" } : undefined,
        });
        if (supported) return c;
      } catch (_) {}
    }
    return null;
  }

  async function pickAudioCodec(sampleRate, numberOfChannels, container) {
    if (typeof AudioEncoder === "undefined" || !AudioEncoder.isConfigSupported) {
      return null;
    }
    const candidates =
      container === "mp4"
        ? [
            { codec: "mp4a.40.2", muxCodec: "aac", bitrate: 160000 },
            { codec: "mp4a.40.02", muxCodec: "aac", bitrate: 160000 },
          ]
        : [
            { codec: "opus", muxCodec: "A_OPUS", bitrate: 128000 },
          ];
    for (const c of candidates) {
      try {
        const { supported } = await AudioEncoder.isConfigSupported({
          codec: c.codec,
          sampleRate,
          numberOfChannels,
          bitrate: c.bitrate,
        });
        if (supported) return c;
      } catch (_) {}
    }
    return null;
  }

  async function decodeExportAudioBuffer() {
    if (!state.audioUrl) return null;
    try {
      const res = await fetch(state.audioUrl);
      const buf = await res.arrayBuffer();
      const actx = new (window.AudioContext || window.webkitAudioContext)();
      const audioBuf = await actx.decodeAudioData(buf.slice(0));
      await actx.close().catch(() => {});
      return audioBuf;
    } catch (err) {
      console.warn("Audio decode for export failed", err);
      return null;
    }
  }

  /**
   * Offline WebCodecs encode — typically many× faster than realtime MediaRecorder.
   */
  async function exportWithWebCodecs(ew, eh, fps, duration, totalFrames) {
    const bitrate = ew >= 1920 ? 8_000_000 : 5_000_000;
    const videoPick = await pickVideoCodec(ew, eh, bitrate, fps);
    if (!videoPick) throw new Error("No WebCodecs video codec");

    const audioBuffer = await decodeExportAudioBuffer();
    const audioPick = audioBuffer
      ? await pickAudioCodec(
          audioBuffer.sampleRate,
          audioBuffer.numberOfChannels,
          videoPick.container
        )
      : null;

    const muxMod = await loadMuxerModule(videoPick.container);
    const Muxer = muxMod.Muxer;
    const ArrayBufferTarget = muxMod.ArrayBufferTarget;
    if (!Muxer || !ArrayBufferTarget) throw new Error("Muxer API missing");

    const target = new ArrayBufferTarget();
    const muxerOpts = {
      target,
      firstTimestampBehavior: "offset",
    };

    if (videoPick.container === "webm") {
      muxerOpts.video = {
        codec: videoPick.muxVideoCodec,
        width: ew,
        height: eh,
        frameRate: fps,
      };
      if (audioPick && audioBuffer) {
        muxerOpts.audio = {
          codec: audioPick.muxCodec,
          sampleRate: audioBuffer.sampleRate,
          numberOfChannels: audioBuffer.numberOfChannels,
        };
      }
    } else {
      muxerOpts.video = {
        codec: videoPick.muxVideoCodec,
        width: ew,
        height: eh,
      };
      muxerOpts.fastStart = "in-memory";
      if (audioPick && audioBuffer) {
        muxerOpts.audio = {
          codec: audioPick.muxCodec,
          sampleRate: audioBuffer.sampleRate,
          numberOfChannels: audioBuffer.numberOfChannels,
        };
      }
    }

    const muxer = new Muxer(muxerOpts);

    // Dedicated export canvas — don't thrash the preview stage size
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = ew;
    exportCanvas.height = eh;
    const exportRenderer = new LyricRenderer(exportCanvas);
    if (renderer.bgImage) exportRenderer.setBackgroundImage(renderer.bgImage);

    let videoEncoderError = null;
    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => {
        videoEncoderError = e;
        console.error(e);
      },
    });

    const videoConfig = {
      codec: videoPick.codec,
      width: ew,
      height: eh,
      bitrate,
      framerate: fps,
      latencyMode: "quality",
    };
    if (videoPick.container === "mp4") {
      videoConfig.avc = { format: "avc" };
    }
    videoEncoder.configure(videoConfig);

    let audioEncoder = null;
    let audioEncoderError = null;
    if (audioPick && audioBuffer) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (e) => {
          audioEncoderError = e;
          console.error(e);
        },
      });
      audioEncoder.configure({
        codec: audioPick.codec,
        sampleRate: audioBuffer.sampleRate,
        numberOfChannels: audioBuffer.numberOfChannels,
        bitrate: audioPick.bitrate,
      });

      // Encode audio first (usually fast)
      setExportProgress(0.02, "Encoding audio…");
      const channels = audioBuffer.numberOfChannels;
      const sampleRate = audioBuffer.sampleRate;
      const frameSize = 1024;
      const totalSamples = audioBuffer.length;
      const channelData = [];
      for (let ch = 0; ch < channels; ch++) {
        channelData.push(audioBuffer.getChannelData(ch));
      }

      for (let offset = 0; offset < totalSamples; offset += frameSize) {
        if (state.exportAbort) break;
        const count = Math.min(frameSize, totalSamples - offset);
        // f32-planar: all samples ch0, then ch1, …
        const buf = new Float32Array(count * channels);
        let o = 0;
        for (let ch = 0; ch < channels; ch++) {
          buf.set(channelData[ch].subarray(offset, offset + count), o);
          o += count;
        }
        const audioData = new AudioData({
          format: "f32-planar",
          sampleRate,
          numberOfFrames: count,
          numberOfChannels: channels,
          timestamp: Math.round((offset / sampleRate) * 1_000_000),
          data: buf,
        });
        audioEncoder.encode(audioData);
        audioData.close();
        if (audioEncoder.encodeQueueSize > 30) {
          await new Promise((resolve) => {
            const check = () => {
              if (audioEncoder.encodeQueueSize <= 10 || state.exportAbort) resolve();
              else setTimeout(check, 4);
            };
            check();
          });
        }
      }
      if (!state.exportAbort) await audioEncoder.flush();
      audioEncoder.close();
      if (audioEncoderError) throw audioEncoderError;
    }

    if (state.exportAbort) {
      videoEncoder.close();
      throw new Error("aborted");
    }

    const frameDurationUs = Math.round(1_000_000 / fps);
    const frameDuration = 1 / fps;
    setExportProgress(0.05, "Rendering frames…");

    for (let i = 0; i <= totalFrames; i++) {
      if (state.exportAbort) break;
      if (videoEncoderError) throw videoEncoderError;

      const t = Math.min(i * frameDuration, duration);
      exportRenderer.draw({
        time: t,
        duration,
        cues: state.cues,
        style: state.style,
        sections: state.sections,
        audio: sampleAudioAt(t),
      });

      const frame = new VideoFrame(exportCanvas, {
        timestamp: i * frameDurationUs,
        duration: frameDurationUs,
      });
      const keyFrame = i % Math.max(1, Math.round(fps * 2)) === 0;
      videoEncoder.encode(frame, { keyFrame });
      frame.close();

      // Backpressure — don't flood the encoder
      if (videoEncoder.encodeQueueSize > 8) {
        await new Promise((resolve) => {
          const check = () => {
            if (videoEncoder.encodeQueueSize <= 4 || state.exportAbort) resolve();
            else setTimeout(check, 4);
          };
          check();
        });
      }

      // Yield + UI every few frames (not every frame)
      if (i % 4 === 0 || i === totalFrames) {
        const frac = 0.05 + 0.9 * (i / Math.max(1, totalFrames));
        setExportProgress(
          frac,
          `Encoding ${i}/${totalFrames} · ${Math.round(frac * 100)}%`
        );
        await sleep(0);
      }
    }

    if (state.exportAbort) {
      try {
        videoEncoder.close();
      } catch (_) {}
      throw new Error("aborted");
    }

    setExportProgress(0.96, "Finalizing…");
    await videoEncoder.flush();
    videoEncoder.close();
    if (videoEncoderError) throw videoEncoderError;

    muxer.finalize();
    const buffer = target.buffer;
    const mime =
      videoPick.container === "mp4" ? "video/mp4" : "video/webm";
    const ext = videoPick.container === "mp4" ? "mp4" : "webm";
    const blob = new Blob([buffer], { type: mime });
    return { blob, ext };
  }

  /**
   * Fallback: MediaRecorder. Silent exports run as fast as possible;
   * with audio we're stuck near realtime (stream capture is wall-clock).
   */
  async function exportWithMediaRecorder(ew, eh, fps, duration, totalFrames) {
    const prevW = canvas.width;
    const prevH = canvas.height;
    canvas.width = ew;
    canvas.height = eh;

    const stream = canvas.captureStream(0);
    const vTrack = stream.getVideoTracks()[0];

    let audioCtx;
    let hasAudio = false;
    if (state.audio && state.audioUrl) {
      try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        await audioCtx.resume();
        const exportAudio = new Audio(state.audioUrl);
        exportAudio.crossOrigin = "anonymous";
        await new Promise((res, rej) => {
          exportAudio.oncanplaythrough = res;
          exportAudio.onerror = rej;
          exportAudio.load();
        });
        const source = audioCtx.createMediaElementSource(exportAudio);
        const dest = audioCtx.createMediaStreamDestination();
        source.connect(dest);
        dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
        exportAudio.currentTime = 0;
        state._exportAudio = exportAudio;
        hasAudio = true;
      } catch (err) {
        console.warn("Audio export unavailable", err);
        state._exportAudio = null;
      }
    }

    const chunks = [];
    let mime = "video/webm;codecs=vp9,opus";
    if (!MediaRecorder.isTypeSupported(mime)) mime = "video/webm;codecs=vp8,opus";
    if (!MediaRecorder.isTypeSupported(mime)) mime = "video/webm";
    if (!MediaRecorder.isTypeSupported(mime)) {
      canvas.width = prevW;
      canvas.height = prevH;
      throw new Error("MediaRecorder / WebM not supported in this browser.");
    }

    const recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: ew >= 1920 ? 8_000_000 : 5_000_000,
    });
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });

    recorder.start(100);
    if (state._exportAudio) {
      try {
        await state._exportAudio.play();
      } catch (_) {}
    }

    const frameDuration = 1 / fps;
    const startWall = performance.now();

    if (hasAudio) {
      setExportProgress(0, "Recording with audio (realtime)…");
    } else {
      setExportProgress(0, "Rendering frames…");
    }

    for (let i = 0; i <= totalFrames; i++) {
      if (state.exportAbort) break;
      const t = Math.min(i * frameDuration, duration);
      state.time = t;
      if (state._exportAudio && Math.abs(state._exportAudio.currentTime - t) > 0.25) {
        try {
          state._exportAudio.currentTime = t;
        } catch (_) {}
      }
      renderer.draw({
        time: t,
        duration,
        cues: state.cues,
        style: state.style,
        sections: state.sections,
        audio: sampleAudioAt(t),
      });
      if (vTrack && typeof vTrack.requestFrame === "function") {
        vTrack.requestFrame();
      }

      if (i % 3 === 0 || i === totalFrames) {
        setExportProgress(
          i / Math.max(1, totalFrames),
          `Rendering ${i}/${totalFrames} frames…`
        );
      }

      if (hasAudio) {
        // Must stay near realtime so audio stays in sync with captureStream
        const target = startWall + i * frameDuration * 1000;
        const wait = target - performance.now();
        if (wait > 2) await sleep(wait);
        else if (i % 2 === 0) await new Promise((r) => requestAnimationFrame(r));
      } else {
        // Silent: go as fast as the encoder allows
        if (i % 2 === 0) await sleep(0);
      }
    }

    if (state._exportAudio) {
      state._exportAudio.pause();
      state._exportAudio = null;
    }
    if (audioCtx) {
      try {
        await audioCtx.close();
      } catch (_) {}
    }

    recorder.stop();
    await stopped;

    canvas.width = prevW;
    canvas.height = prevH;

    if (state.exportAbort) throw new Error("aborted");

    const blob = new Blob(chunks, { type: mime.split(";")[0] });
    return { blob, ext: "webm" };
  }

  async function startExport() {
    state.exportAbort = false;
    const wasPlaying = state.playing;
    pause();

    const [ew, eh] = $("exportRes").value.split("x").map(Number);
    const fps = +$("exportFps").value;
    const duration = state.duration;
    if (!duration || duration <= 0) {
      toast("Nothing to export yet.", true);
      return;
    }
    const totalFrames = Math.ceil(duration * fps);

    $("exportProgress").classList.remove("hidden");
    $("exportStart").disabled = true;
    setExportProgress(0, "Preparing encoder…");

    // Pre-analyze audio so visualizers stay music-reactive during offline export
    if (state.audioUrl) {
      setExportProgress(0.02, "Analyzing audio for visualizers…");
      await buildOfflineAudioTimeline(state.audioUrl, duration);
    }

    const wall0 = performance.now();
    let result = null;
    let usedFast = false;

    try {
      try {
        result = await exportWithWebCodecs(ew, eh, fps, duration, totalFrames);
        usedFast = true;
      } catch (err) {
        if (err && err.message === "aborted") throw err;
        console.warn("Fast export unavailable, falling back:", err);
        setExportProgress(0, "Falling back to capture export…");
        result = await exportWithMediaRecorder(ew, eh, fps, duration, totalFrames);
      }
    } catch (err) {
      if (err && err.message === "aborted") {
        toast("Export cancelled");
      } else {
        console.error(err);
        toast(err && err.message ? err.message : "Export failed", true);
      }
      state.time = 0;
      updateTimeUI();
      renderFrame();
      $("exportOverlay").classList.add("hidden");
      $("exportStart").disabled = false;
      return;
    }

    state.time = 0;
    updateTimeUI();
    renderFrame();

    setExportProgress(1, "Saving…");
    const name = `${state.projectName || "lyric-video"}.${result.ext}`;
    downloadBlob(result.blob, name);

    const secs = ((performance.now() - wall0) / 1000).toFixed(1);
    $("exportOverlay").classList.add("hidden");
    $("exportStart").disabled = false;
    toast(
      usedFast
        ? `Exported ${result.ext.toUpperCase()} in ${secs}s (offline encode)`
        : `Exported ${result.ext.toUpperCase()} in ${secs}s`
    );
    if (wasPlaying) play();
  }

  /**
   * Programmatic dual-track open (used by AudioShake Lyrics host module).
   * Lines = display structure; nested words = karaoke timings; optional audio.
   * @param {{ lines: Array, projectName?: string, audioFile?: File, audioUrl?: string, dual?: boolean, sections?: Array }} opts
   */
  function openFromTranscript(opts) {
    const options = opts || {};
    const rawLines = Array.isArray(options.lines) ? options.lines : [];
    if (!rawLines.length) {
      toast("No lines to load into video editor.", true);
      return false;
    }

    // Embedded studio: skip drop landing, show canvas immediately
    document.body.classList.add("embed-ready");
    if (landing) landing.classList.add("hidden");
    if (editor) editor.classList.remove("hidden");

    state.sections = Array.isArray(options.sections)
      ? options.sections.map((s, i) => ({
          id: s.id || "sec-" + (i + 1),
          label: String(s.label || "verse").toLowerCase(),
          start: Number(s.start) || 0,
          end: Number(s.end) || 0,
          style: s.style || undefined,
        }))
      : [];

    const cues = rawLines.map((l, i) => {
      const words = (Array.isArray(l.words) ? l.words : [])
        .map((w) => ({
          text: String(w.text || "").trim(),
          start: Number(w.start) || 0,
          end: Number(w.end) || Number(w.start) || 0,
          effect: w.effect || null,
        }))
        .filter((w) => w.text);
      const text =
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
        text,
        words:
          words.length > 0
            ? words
            : [{ text, start, end: Math.max(end, start + 0.05) }],
      };
    });

    const dual =
      options.dual != null
        ? !!options.dual
        : cues.some((c) => c.words && c.words.length > 1);

    state.lineCues = cues.map((c) => ({
      start: c.start,
      end: c.end,
      text: c.text,
    }));
    state.wordCues = dual
      ? cues.flatMap((c) => (c.words || []).map((w) => ({ ...w })))
      : null;

    loadProject(cues, options.format || "dual", options.projectName || "Untitled", {
      dual,
    });

    // Prefer blob URL from host (reliable across iframe); File is fallback
    if (options.audioUrl) {
      attachAudioUrl(options.audioUrl, { revokeOnReplace: false });
    } else if (options.audioFile) {
      loadAudio(options.audioFile);
    }

    const nWords = LyricParsers.countWords(cues);
    const nSec = state.sections.length;
    toast(
      dual && nWords > cues.length
        ? `Preloaded · ${cues.length} lines · ${nWords} words` +
            (nSec ? ` · ${nSec} sections` : "")
        : `Preloaded · ${cues.length} lines` + (nSec ? ` · ${nSec} sections` : "")
    );

    // Default creative look (diagnostic presets stay under Diagnostic category)
    if (LyricPresets.some((p) => p.id === "scholar")) {
      applyPreset("scholar");
    } else if (LyricPresets[0]) {
      applyPreset(LyricPresets[0].id);
    }

    // Paint first frame after layout
    requestAnimationFrame(() => {
      renderSectionList();
      renderFrame();
      updateTimeUI();
    });
    return true;
  }

  async function attachAudioUrl(url, opts) {
    if (!url) return;
    const revoke = !opts || opts.revokeOnReplace !== false;
    const preferredMime = normalizeAudioMime(
      (opts && opts.mime) || state.audioMime || "audio/mpeg",
      (opts && opts.name) || state.audioName
    );

    // Convert data: → blob: with sniffed mime (keeps MP3/WAV/M4A valid)
    let playUrl = url;
    let resolvedMime = preferredMime;
    try {
      const converted = await toPlayableUrl(
        url,
        preferredMime,
        (opts && opts.name) || state.audioName
      );
      if (converted && converted.url) {
        playUrl = converted.url;
        if (converted.mime) resolvedMime = converted.mime;
      }
    } catch (err) {
      console.warn("toPlayableUrl failed", err);
      playUrl = url;
    }

    if (
      state.audioUrl &&
      revoke &&
      state.audioUrl !== playUrl &&
      state.audioUrl !== url &&
      /^blob:/i.test(state.audioUrl)
    ) {
      try {
        URL.revokeObjectURL(state.audioUrl);
      } catch (_) {}
    }
    state.audioUrl = playUrl;
    state.audioMime = resolvedMime || state.audioMime;
    audioViz.offline = null;
    audioViz.offlineUrl = null;
    if (state.audio) {
      try {
        state.audio.pause();
      } catch (_) {}
      try {
        delete state.audio._lyricSource;
      } catch (_) {}
      state.audio = null;
    }
    audioViz.source = null;

    // Real <audio> node — more reliable in Safari iframes than detached Audio()
    let audio = document.getElementById("previewAudio");
    if (!audio) {
      audio = document.createElement("audio");
      audio.id = "previewAudio";
      audio.setAttribute("playsinline", "true");
      audio.setAttribute("preload", "auto");
      audio.controls = false;
      audio.style.cssText =
        "position:fixed;width:0;height:0;opacity:0;pointer-events:none;left:-9999px";
      document.body.appendChild(audio);
    } else {
      try {
        audio.pause();
      } catch (_) {}
    }

    audio.preload = "auto";
    audio.muted = false;
    audio.defaultMuted = false;
    audio.volume = 1;
    audio.playsInline = true;
    // Only set CORS for remote http(s)
    if (/^https?:\/\//i.test(playUrl)) {
      audio.crossOrigin = "anonymous";
    } else {
      try {
        audio.removeAttribute("crossorigin");
      } catch (_) {}
    }

    // Assign source without a hard reset load() cycle (that can yield NotSupportedError)
    audio.src = playUrl;

    audio.onloadedmetadata = () => {
      if (isFinite(audio.duration) && audio.duration > 0) {
        if (audio.duration > state.duration) state.duration = audio.duration;
        updateTimeUI();
        buildCueMarks();
        renderWordTimeline();
      }
      hookAudioElement(audio);
    };
    audio.onended = () => {
      state.playing = false;
      updatePlayBtn();
    };
    audio.onerror = () => {
      const code = audio.error && audio.error.code;
      const map = {
        1: "aborted",
        2: "network",
        3: "decode",
        4: "format/src not supported",
      };
      console.warn(
        "previewAudio error",
        map[code] || code,
        audio.error,
        "src=",
        String(playUrl).slice(0, 48),
        "mime=",
        resolvedMime
      );
    };

    state.audio = audio;
    audio.addEventListener(
      "loadeddata",
      () => {
        try {
          if (state.time > 0) audio.currentTime = state.time;
        } catch (_) {}
      },
      { once: true }
    );
    hookAudioElement(audio);
  }

  // —— Boot ——
  function boot() {
    setupDropzone();
    setupGlobalDrop();
    bindStyleControls();
    setupInlineLyricEdit();
    buildPresetGrid();
    buildAnimGrid();
    buildBgGrid();
    syncStyleControls();
    const ready =
      document.fonts && document.fonts.ready
        ? document.fonts.ready
        : Promise.resolve();
    ready.then(() => renderFrame()).catch(() => renderFrame());

    // Unlock AudioContext on first pointer gesture (helps VLS play after import)
    const unlock = () => {
      resumeAudioCtx();
      document.removeEventListener("pointerdown", unlock, true);
      document.removeEventListener("keydown", unlock, true);
    };
    document.addEventListener("pointerdown", unlock, true);
    document.addEventListener("keydown", unlock, true);

    // Front page / deep link: /editor/?demo=1
    try {
      const params = new URLSearchParams(window.location.search || "");
      if (params.get("demo") === "1" || params.get("demo") === "true") {
        // Clean URL so refresh doesn't re-trigger if user navigates away mid-load
        if (window.history && window.history.replaceState) {
          const clean = window.location.pathname || "/editor/";
          window.history.replaceState({}, "", clean);
        }
        loadDemoMode().catch((err) => {
          console.error(err);
          toast(`Demo failed: ${err.message || err}`, true);
        });
      }
    } catch (err) {
      console.warn("[demo] auto-load skipped:", err);
    }
  }

  // Public module API (host can plug this in after transcription)
  window.LyricCanvas = {
    boot,
    openFromTranscript,
    loadProject,
    loadAudio,
    attachAudioUrl,
    loadDemoMode,
    loadVlsFile,
    handleSubtitleFiles,
    getState: () => ({
      cues: state.cues,
      dual: state.dual,
      projectName: state.projectName,
      duration: state.duration,
      time: state.time,
      wordCount: LyricParsers.countWords(state.cues),
    }),
    play,
    pause,
    seek,
    toast,
    ready: true,
  };

  // Signal host that the video module is ready to receive dual tracks
  function notifyHostReady() {
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({ type: "lyric-canvas:ready" }, "*");
      } catch (_) {}
    }
  }

  // Auto-boot unless host sets window.LYRIC_CANVAS_MANUAL_BOOT = true before this script
  if (!window.LYRIC_CANVAS_MANUAL_BOOT) {
    boot();
  }
  notifyHostReady();

  // Allow host (parent frame) to open a project via postMessage
  window.addEventListener("message", (ev) => {
    const data = ev.data;
    if (!data || typeof data !== "object") return;
    if (data.type === "lyric-canvas:open") {
      openFromTranscript(data.payload || {});
    }
  });
})();
