/**
 * Canvas lyric video renderer for Lyric Canvas.
 * Auto-generates styled graphics from cue text + style state.
 */

(function (global) {
  "use strict";

  const PRESETS = [
    {
      // Cloud 9: Edo SZ, pure white type, sunset sky photo
      id: "cloud-9",
      name: "Cloud 9",
      desc: "Heavenly Lyrics",
      style: {
        fontFamily: "Edo SZ",
        fontSize: 127,
        fontWeight: 400,
        letterSpacing: 1,
        textTransform: "none",
        lineHeight: 1.15,
        textColor: "#ffffff",
        accentColor: "#ffffff",
        shadowStrength: 22,
        textOutline: 0.22,
        dropShadow: true,
        shadowOffsetX: 5,
        shadowOffsetY: 7,
        shadowColor: "rgba(0,0,0,0.75)",
        vignette: 0,
        align: "center",
        vPos: 50,
        maxWidth: 89,
        animation: "fade",
        // Fade in before start; solid until end; dissolve in the gap after
        fadeInSec: 0.35,
        fadeOutSec: 0.4,
        bg: "solid",
        bgColor1: "#1a0e18",
        bgColor2: "#3a2040",
        bgColor3: "#0a0610",
        bgImageUrl: "assets/cloud9-sky.jpg",
        bgImageDim: 0,
        bgSpeed: 0.35,
        bgIntensity: 0.4,
        bgGrain: 0.03,
        textBackdrop: "none",
        particles: false,
        pulse: false,
        progress: false,
        shakeMaster: 0,
        shakeLyrics: 0,
        gradStopA: 0,
        gradStopB: 0.5,
        gradStopC: 1,
        gradSoftness: 0.3,
        gradAngle: 135,
      },
    },
    {
      id: "karaoke",
      name: "Karaoke",
      desc: "Bold · progressive fill",
      style: {
        fontFamily: "Bebas Neue",
        fontSize: 92,
        textColor: "#ffffff",
        accentColor: "#f472b6",
        shadowStrength: 16,
        align: "center",
        vPos: 72,
        maxWidth: 85,
        animation: "karaoke",
        bg: "gradient",
        bgColor1: "#111827",
        bgColor2: "#4c1d95",
        particles: true,
        pulse: true,
        progress: true,
      },
    },
    {
      id: "minimal",
      name: "Minimal",
      desc: "Clean type · quiet focus",
      style: {
        fontFamily: "DM Sans",
        fontSize: 56,
        textColor: "#a3a3a3",
        accentColor: "#f5f5f5",
        shadowStrength: 4,
        align: "center",
        vPos: 50,
        maxWidth: 70,
        animation: "karaoke",
        bg: "solid",
        bgColor1: "#0a0a0a",
        bgColor2: "#0a0a0a",
        particles: false,
        pulse: false,
        progress: false,
      },
    },
    {
      id: "black-label",
      name: "Black Label",
      desc: "Refined & Mature Lyric Video",
      style: {
        fontFamily: "Inter",
        fontSize: 45,
        fontWeight: 500,
        letterSpacing: 13.5,
        textTransform: "uppercase",
        lineHeight: 1.45,
        textColor: "#f5f5f4",
        accentColor: "#a8a29e",
        shadowStrength: 0,
        textOutline: 0.1,
        vignette: 0.62,
        align: "center",
        vPos: 50,
        maxWidth: 64,
        animation: "typewriter",
        bg: "silk",
        bgColor1: "#000000",
        bgColor2: "#606060",
        bgColor3: "#929292",
        bgSpeed: 1.15,
        bgIntensity: 0.22,
        bgGrain: 0.2,
        textBackdrop: "none",
        textBackdropOpacity: 0.32,
        particles: false,
        pulse: false,
        progress: false,
        gradStopA: 0,
        gradStopB: 0.5,
        gradStopC: 1,
        gradSoftness: 0,
        gradAngle: 179,
      },
    },
    {
      id: "band-test",
      name: "Band Test",
      desc: "Debug · Bass / Mid / Treble meters",
      category: "diagnostic",
      style: {
        fontFamily: "Inter",
        fontSize: 48,
        fontWeight: 500,
        letterSpacing: 2,
        textTransform: "none",
        lineHeight: 1.3,
        textColor: "#e7e5e4",
        accentColor: "#a78bfa",
        shadowStrength: 4,
        textOutline: 0.1,
        vignette: 0,
        align: "center",
        vPos: 78,
        maxWidth: 70,
        animation: "fade",
        bg: "bandtest",
        bgColor1: "#0a0a0c",
        bgColor2: "#18181b",
        bgSpeed: 1,
        bgIntensity: 1,
        bgGrain: 0,
        textBackdrop: "none",
        particles: false,
        pulse: false,
        progress: false,
      },
    },
    {
      id: "trace",
      name: "Trace",
      desc: "Classic EQ bars · bass → treble",
      category: "diagnostic",
      style: {
        fontFamily: "DM Sans",
        fontSize: 50,
        fontWeight: 500,
        letterSpacing: 1,
        textTransform: "none",
        lineHeight: 1.35,
        textColor: "#f8fafc",
        accentColor: "#7dd3fc",
        shadowStrength: 8,
        textOutline: 0.06,
        vignette: 0.35,
        align: "center",
        vPos: 32,
        maxWidth: 74,
        animation: "cascade",
        bg: "trace",
        bgColor1: "#020617",
        bgColor2: "#0c1929",
        bgSpeed: 1,
        bgIntensity: 1,
        bgGrain: 0.03,
        textBackdrop: "none",
        particles: false,
        pulse: false,
        progress: false,
      },
    },
    {
      id: "scholar",
      name: "Scholar",
      desc: "Lyrics + Hand-drawn EQ visualizer",
      style: {
        fontFamily: "Cormorant Garamond",
        fontSize: 112,
        fontWeight: 400,
        letterSpacing: 8,
        textTransform: "none",
        lineHeight: 1.1,
        textColor: "#2a2926",
        accentColor: "#3a3935",
        shadowStrength: 1,
        textOutline: 0,
        vignette: 0,
        align: "left",
        vPos: 20,
        maxWidth: 80,
        animation: "cascade",
        bg: "schematic",
        bgColor1: "#ffffff",
        bgColor2: "#7a7a7a",
        bgColor3: "#7a7a7a",
        bgSpeed: 0.45,
        bgIntensity: 1,
        bgGrain: 0,
        textBackdrop: "none",
        particles: false,
        pulse: false,
        progress: false,
        letterbox: true,
        letterboxSize: 0.08,
        shakeMaster: 1.05,
        shakeLyrics: 0.75,
        shakeFrame: 1,
        shakeGrid: 1,
        shakeNumbers: 0.7,
        shakePlot: 1,
        shakeLabels: 1,
        gradStopA: 0,
        gradStopB: 0.667,
        gradStopC: 1,
        gradSoftness: 1,
        gradAngle: 208,
      },
    },
    {
      id: "marker-on-chrome",
      name: "Marker on Chrome",
      desc: "Lyrics for Modern Worship or Kareoke",
      style: {
        fontFamily: "Reenie Beanie",
        fontSize: 110,
        textColor: "#000000",
        accentColor: "#000000",
        shadowStrength: 0,
        align: "center",
        vPos: 50,
        maxWidth: 72,
        animation: "karaoke",
        bg: "film",
        bgColor1: "#7a7a7a",
        bgColor2: "#d6d6d6",
        bgColor3: "#7a7a7a",
        particles: false,
        pulse: false,
        progress: false,
        letterbox: true,
        letterboxSize: 0.08,
        bgSpeed: 0.4,
        bgGrain: 0.81,
        vignette: 0,
        letterSpacing: 18,
        gradStopA: 0,
        gradStopB: 0.5,
        gradStopC: 1,
        gradSoftness: 0.3,
        gradAngle: 135,
      },
    },
    {
      id: "off-white",
      name: "Off-white",
      desc: "Lyrics with cool shoes",
      style: {
        fontFamily: "Londrina Sketch",
        fontSize: 140,
        fontWeight: 700,
        textColor: "#000000",
        accentColor: "#000000",
        shadowStrength: 0,
        align: "center",
        vPos: 50,
        maxWidth: 72,
        animation: "cascade",
        bg: "spotlight",
        bgColor1: "#ebebeb",
        bgColor2: "#aaaaaa",
        particles: false,
        pulse: false,
        progress: false,
        bgSpeed: 0.4,
        bgGrain: 0.81,
        vignette: 0,
        letterSpacing: 15,
        shakeMaster: 0,
        shakeLyrics: 0,
        shakeFrame: 1,
        // Per-word stop-motion shuffle (bass-triggered)
        wordShuffle: 0.75,
        wordShuffleFps: 10,
        gradStopA: 0,
        gradStopB: 0.5,
        gradStopC: 1,
        gradSoftness: 0.3,
        gradAngle: 135,
        // Stay on screen after sung end
        lineHoldSec: 0.8,
      },
    },
    {
      id: "nursery",
      name: "Nursery Rhyme",
      desc: "Sing-along bouncing ball",
      style: {
        fontFamily: "Fredoka",
        fontSize: 92,
        fontWeight: 600,
        letterSpacing: 1,
        textTransform: "none",
        lineHeight: 1.35,
        textColor: "#1e3a5f",
        accentColor: "#e11d48",
        shadowStrength: 6,
        textOutline: 0.08,
        vignette: 0.12,
        align: "center",
        vPos: 85,
        maxWidth: 82,
        animation: "karaoke",
        bg: "solid",
        bgColor1: "#dbeafe",
        bgColor2: "#fce7f3",
        bgColor3: "#fef9c3",
        bgImageUrl: "assets/nursery-bg.jpg",
        bgImageDim: 0,
        bgSpeed: 0.35,
        bgIntensity: 0.5,
        bgGrain: 0,
        textBackdrop: "none",
        particles: false,
        pulse: false,
        progress: false,
        letterbox: false,
        // Classic sing-along ball hopping across word tops
        bounceBall: true,
        bounceBallColor: "#ef4444",
        lineHoldSec: 0.8,
        gradStopA: 0,
        gradStopB: 0.5,
        gradStopC: 1,
        gradSoftness: 0.45,
        gradAngle: 160,
      },
    },
  ];

  const ANIMATIONS = [
    { id: "dissolve", name: "Dissolve" },
    { id: "drift", name: "Drift" },
    { id: "settle", name: "Settle" },
    { id: "cascade", name: "Cascade" },
    { id: "tracking", name: "Tracking" },
    { id: "fade", name: "Fade" },
    { id: "rise", name: "Rise" },
    { id: "pop", name: "Pop" },
    { id: "glow", name: "Glow" },
    { id: "karaoke", name: "Karaoke fill" },
    { id: "typewriter", name: "Typewriter" },
    { id: "slide", name: "Slide" },
  ];

  const BACKGROUNDS = [
    { id: "studio", name: "Studio black", classy: true },
    { id: "spotlight", name: "Spotlight", classy: true },
    { id: "silk", name: "Silk drift", classy: true },
    { id: "moonlight", name: "Moonlight", classy: true },
    { id: "ember", name: "Ember", classy: true },
    { id: "ink", name: "Ink wash", classy: true },
    { id: "horizon", name: "Horizon", classy: true },
    { id: "bokeh", name: "Soft bokeh", classy: true },
    { id: "noir", name: "Noir sweep", classy: true },
    { id: "pearl", name: "Pearl", classy: true },
    // Music visualizers
    { id: "bandtest", name: "Band test meters", classy: true, visualizer: true },
    { id: "trace", name: "Trace", classy: true, visualizer: true },
    { id: "schematic", name: "Schematic", classy: true, visualizer: true },
    { id: "aurora", name: "Aurora" },
    { id: "gradient", name: "Gradient" },
    { id: "squiggle", name: "Squiggle" },
    { id: "solid", name: "Solid" },
    { id: "film", name: "Film grain" },
    { id: "grid", name: "Grid" },
    { id: "sunburst", name: "Sunburst" },
    { id: "waves", name: "Waves" },
  ];

  /**
   * Section-timed look tweaks (verse/chorus intensity, etc.).
   * Data + SECTION_LOOKS stay available for later features, but looks are
   * OFF by default — set APPLY_SECTION_LOOKS true (or pass applySectionLooks)
   * to re-enable visual overrides from song structure.
   */
  const APPLY_SECTION_LOOKS = false;

  const SECTION_LOOKS = {
    intro: {
      vignette: 0.72,
      letterSpacing: 8,
      bgIntensity: 0.32,
      shadowStrength: 6,
    },
    verse: {
      bgIntensity: 0.45,
    },
    prechorus: {
      letterSpacing: 3,
      bgIntensity: 0.5,
    },
    chorus: {
      shadowStrength: 14,
      fontSize: null, // filled relative at resolve time
      bgIntensity: 0.62,
      letterSpacing: 2,
    },
    hook: {
      shadowStrength: 16,
      bgIntensity: 0.65,
    },
    bridge: {
      animation: "dissolve",
      bgIntensity: 0.4,
      vignette: 0.55,
    },
    outro: {
      vignette: 0.78,
      bgIntensity: 0.28,
      letterSpacing: 6,
    },
    instrumental: {
      vignette: 0.5,
      bgIntensity: 0.35,
    },
    breakdown: {
      bgIntensity: 0.38,
    },
  };

  /** Per-word effects fired while that word's timestamp is active */
  const WORD_EFFECTS = [
    { id: "none", name: "None", desc: "No special effect" },
    { id: "highlight", name: "Highlight", desc: "Accent color while sung" },
    { id: "pop", name: "Pop", desc: "Scale punch on hit" },
    { id: "bounce", name: "Bounce", desc: "Vertical bounce" },
    { id: "glow", name: "Glow", desc: "Bright glow pulse" },
    { id: "shake", name: "Shake", desc: "Horizontal shake" },
    { id: "flash", name: "Flash", desc: "Opacity flash" },
    { id: "rise", name: "Rise", desc: "Rise into place" },
    { id: "spin", name: "Spin", desc: "Slight spin" },
    { id: "stretch", name: "Stretch", desc: "Horizontal stretch" },
    { id: "underline", name: "Underline", desc: "Accent underline" },
    { id: "stamp", name: "Stamp", desc: "Hard drop stamp" },
  ];

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function easeOutQuart(t) {
    return 1 - Math.pow(1 - t, 4);
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  /** Evenly timed words from a line when no word-track SRT is available. */
  function synthesizeWordTimes(text, start, end) {
    const parts = String(text || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!parts.length) return [];
    const t0 = Number(start) || 0;
    const t1 = Math.max(Number(end) || t0 + 1, t0 + 0.05);
    const dur = t1 - t0;
    return parts.map((w, i) => ({
      text: w,
      start: t0 + (i / parts.length) * dur,
      end: t0 + ((i + 1) / parts.length) * dur,
    }));
  }

  /** Darken/lighten a hex color by amt (−1…1). */
  function shadeHex(hex, amt) {
    const h = String(hex || "#ef4444").replace("#", "");
    const full =
      h.length === 3
        ? h
            .split("")
            .map((c) => c + c)
            .join("")
        : h.padEnd(6, "0").slice(0, 6);
    const n = parseInt(full, 16);
    if (!Number.isFinite(n)) return hex || "#ef4444";
    let r = (n >> 16) & 255;
    let g = (n >> 8) & 255;
    let b = n & 255;
    const f = (c) =>
      clamp(Math.round(c + (amt >= 0 ? (255 - c) * amt : c * amt)), 0, 255);
    r = f(r);
    g = f(g);
    b = f(b);
    return (
      "#" +
      [r, g, b]
        .map((c) => c.toString(16).padStart(2, "0"))
        .join("")
    );
  }

  /**
   * Clean line fade opacity (0..1).
   *
   * - Fade IN a bit BEFORE start (pre-roll), over min(fadeIn, gap after previous)
   *   · if no gap before, fade in at the start of the body instead
   * - Full opacity from start → end (solid for the whole lyric)
   * - Fade OUT only AFTER end, over min(fadeOut, gap until next)
   * - If next line starts immediately, this line is shoved out at end
   *
   * @param {number} nextStart  start of following cue (Infinity if none)
   * @param {number} prevEnd    end of previous cue (-Infinity if first)
   */
  function lineFadeOpacity(
    time,
    start,
    end,
    fadeIn,
    fadeOut,
    nextStart,
    prevEnd,
    holdSec
  ) {
    const t0 = Number(start) || 0;
    const t1 = Number(end) || 0;
    if (!(t1 > t0)) return 0;

    const next = Number.isFinite(Number(nextStart)) ? Number(nextStart) : Infinity;
    const prev = Number.isFinite(Number(prevEnd)) ? Number(prevEnd) : -Infinity;
    const hold = Math.max(0, Number(holdSec) || 0);
    // Solid through sung end + hold (clamped by next line)
    const solidUntil = Math.min(t1 + hold, next);

    // Next line owns the screen from its start
    if (time >= next) return 0;

    const wantIn = Math.max(0.05, Number(fadeIn) || 0.35);
    const wantOut = Math.max(0.05, Number(fadeOut) || 0.4);
    const gapBefore = Math.max(0, t0 - prev);
    const gapAfterHold = Math.max(0, next - solidUntil);
    const preDur = Math.min(wantIn, gapBefore);
    const outDur = Math.min(wantOut, gapAfterHold);
    const enterStart = t0 - preDur;

    if (time < enterStart) return 0;

    const smooth = (u) => {
      const x = clamp(u, 0, 1);
      return x * x * (3 - 2 * x);
    };

    let a = 1;

    // Pre-roll fade in (before lyric start)
    if (preDur >= 0.02 && time < t0) {
      a = smooth((time - enterStart) / preDur);
    } else if (preDur < 0.02 && time < t0) {
      return 0;
    } else if (preDur < 0.02 && time >= t0 && time < t1) {
      // No room before — soft fade in at the top of the body
      const dur = t1 - t0;
      const fin = Math.min(wantIn, dur * 0.35);
      if (time < t0 + fin) a = smooth((time - t0) / fin);
      else a = 1;
    } else if (time >= t0 && time < solidUntil) {
      // Solid for entire lyric body + hold after sung end
      a = 1;
    }

    // Fade out only AFTER body + hold
    if (time >= solidUntil) {
      if (outDur < 0.02) return 0; // no room — shoved out by next line
      a = 1 - smooth((time - solidUntil) / outDur);
    }

    return clamp(a, 0, 1);
  }

  /**
   * Letterbox → widescreen picture aperture (full canvas width × shorter height).
   *
   * Composition is scaled uniformly by s = contentH/H on both X and Y, then
   * laid out in a logical size (W/s × H) so after scale it fills the full
   * aperture width — cinema letterbox, not a shrink-centered "smallscreen".
   */
  function letterboxLayout(W, H, style) {
    if (!style || !style.letterbox) {
      return {
        active: false,
        top: 0,
        bottom: 0,
        contentY: 0,
        contentH: H,
        scale: 1,
        logW: W,
        logH: H,
      };
    }
    const sizeRaw =
      style.letterboxSize != null ? Number(style.letterboxSize) : 0.08;
    const size = clamp(Number.isFinite(sizeRaw) ? sizeRaw : 0.08, 0.01, 0.28);
    const top = H * size;
    const bottom = H * size;
    const contentH = Math.max(1, H - top - bottom);
    const scale = contentH / H;
    return {
      active: true,
      top,
      bottom,
      contentY: top,
      contentH,
      scale,
      // After ctx.scale(s,s), logW*s = W and logH*s = contentH
      logW: W / scale,
      logH: H,
    };
  }

  /**
   * Read shake multipliers from style (0 = off, 1 = default, 2 = double).
   * Master multiplies every channel. Works for every preset / project —
   * not demo-only. Graph channels apply whenever the schematic visualizer
   * is drawn; lyrics apply for any look when shakeLyrics > 0.
   *
   * Defaults: lyrics = 1 for schematic bg (Schematic, Scholar, …), else 0
   * so non-graph looks stay still until you raise the Lyrics slider.
   */
  function shakeParams(style) {
    const s = style || {};
    const isSchematicViz = String(s.bg || "") === "schematic";
    const ch = (key, fallback = 1) => {
      const v = s[key];
      if (v == null || Number.isNaN(Number(v))) return fallback;
      return clamp(Number(v), 0, 2);
    };
    const master = ch("shakeMaster", 1);
    return {
      master,
      lyrics: master * ch("shakeLyrics", isSchematicViz ? 1 : 0),
      frame: master * ch("shakeFrame", 1),
      grid: master * ch("shakeGrid", 1),
      numbers: master * ch("shakeNumbers", 1),
      plot: master * ch("shakePlot", 1), // fill + curve
      labels: master * ch("shakeLabels", 1), // axis titles, meta, construction
    };
  }

  /**
   * Tight high-frequency bass vibration (Schematic lyrics / plot).
   * @param {number} time
   * @param {number} bass
   * @param {number} kick
   * @param {number} minDim
   * @param {number} ampScale 1 = default lyrics intensity
   * @param {number} [phase=0] per-layer phase so directions diversify
   */
  function schematicTightVibe(time, bass, kick, minDim, ampScale, phase = 0) {
    const b = clamp(Number(bass) || 0, 0, 1);
    const k = clamp(Number(kick) || 0, 0, 1);
    const drive = Math.pow(clamp(b * 1.05 + k * 0.35, 0, 1), 0.75);
    const amp = drive * minDim * 0.0038 * ampScale;
    if (amp < 0.001) return { x: 0, y: 0 };
    const ph = phase;
    const vx =
      Math.sin(time * 210 + ph) * 0.5 +
      Math.sin(time * 340 + 1.3 + ph * 1.7) * 0.32 +
      Math.sin(time * 520 + 0.4 + ph * 0.9) * 0.18;
    const vy =
      Math.cos(time * 245 + 0.7 + ph * 1.1) * 0.48 +
      Math.sin(time * 390 + 2.1 + ph * 1.4) * 0.34 +
      Math.cos(time * 560 + 1.1 + ph * 0.6) * 0.18;
    return { x: vx * amp, y: vy * amp * 0.8 };
  }

  /** Deterministic 0…1 from a seed (stable across frames). */
  function hash01(n) {
    const x = Math.sin(n * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  }

  /**
   * Per-word stop-motion shuffle — independent pose held at low fps keyframes.
   * Bass/kick drive amplitude (same trigger language as lyric shake).
   * @returns {{ x: number, y: number, r: number }} translation + rotation (rad)
   */
  function wordShufflePose(wordIndex, time, bass, kick, fontSize, intensity, fps) {
    const ampScale = clamp(Number(intensity) || 0, 0, 2);
    if (ampScale < 0.001) return { x: 0, y: 0, r: 0 };
    const b = clamp(Number(bass) || 0, 0, 1);
    const k = clamp(Number(kick) || 0, 0, 1);
    // Need real bass energy — quiet passages stay still
    const drive = Math.pow(clamp(b * 1.15 + k * 0.28, 0, 1), 0.72);
    if (drive < 0.02) return { x: 0, y: 0, r: 0 };

    // Quantize time to low frame-rate keyframes (stop-motion cut feel)
    const rate = Number.isFinite(Number(fps)) && Number(fps) > 0 ? Number(fps) : 10;
    const frame = Math.floor(Math.max(0, time) * rate);
    const seed = (wordIndex + 1) * 19.17 + frame * 47.31 + wordIndex * 0.37;
    const r1 = hash01(seed);
    const r2 = hash01(seed + 1.91);
    const r3 = hash01(seed + 3.37);
    const px = fontSize || 64;
    const move = drive * ampScale * px;
    return {
      x: (r1 * 2 - 1) * move * 0.048,
      y: (r2 * 2 - 1) * move * 0.04,
      // Slight tilt only — ~±1.7° at full drive × intensity 1 (was ~±5°)
      r: (r3 * 2 - 1) * drive * ampScale * 0.03,
    };
  }

  function hexToRgb(hex) {
    const h = String(hex || "#ffffff").replace("#", "");
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) return { r: 255, g: 255, b: 255 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function withAlpha(hex, a) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  function lerpHex(a, b, t) {
    const A = hexToRgb(a);
    const B = hexToRgb(b);
    const u = clamp(t, 0, 1);
    const r = Math.round(A.r + (B.r - A.r) * u);
    const g = Math.round(A.g + (B.g - A.g) * u);
    const bl = Math.round(A.b + (B.b - A.b) * u);
    return (
      "#" +
      [r, g, bl]
        .map((n) => n.toString(16).padStart(2, "0"))
        .join("")
    );
  }

  /** Ken Perlin smootherstep — soft ends, no hard joint at midpoints */
  function smootherstep(t) {
    const u = clamp(t, 0, 1);
    return u * u * u * (u * (u * 6 - 15) + 10);
  }

  /**
   * Soft cubic ease (same shape as CSS ease / approximate bezier).
   * Zero slope at 0 and 1 — soft landings into each endpoint.
   */
  function easeInOutCubic(t) {
    const u = clamp(t, 0, 1);
    return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  }

  /**
   * Extra-soft landing into the end of a segment (for fading into black / C).
   * Double smootherstep ≈ long ease-out before reaching pure end color.
   */
  function easeOutSoft(t) {
    return smootherstep(smootherstep(clamp(t, 0, 1)));
  }

  /**
   * Gradient editor opts from style (stop positions, softness, angle).
   * Defaults: A@0 · B@50% · C@100% · soft ease · 135° cinematic diagonal.
   */
  function resolveGradOpts(style) {
    const s = style || {};
    let stopA = clamp(s.gradStopA != null ? Number(s.gradStopA) : 0, 0, 1);
    let stopB = clamp(s.gradStopB != null ? Number(s.gradStopB) : 0.5, 0, 1);
    let stopC = clamp(s.gradStopC != null ? Number(s.gradStopC) : 1, 0, 1);
    // Keep A ≤ B ≤ C
    if (stopB < stopA) {
      const t = stopA;
      stopA = stopB;
      stopB = t;
    }
    if (stopC < stopB) {
      const t = stopB;
      stopB = stopC;
      stopC = t;
    }
    if (stopB < stopA) {
      const t = stopA;
      stopA = stopB;
      stopB = t;
    }
    return {
      stopA,
      stopB,
      stopC,
      softness: clamp(s.gradSoftness != null ? Number(s.gradSoftness) : 0.3, 0, 1),
      angle: s.gradAngle != null ? Number(s.gradAngle) : 135,
    };
  }

  /**
   * Blend linear → smootherstep → double-smootherstep by softness (0..1).
   * Higher softness = longer, more bezier-like landings into each stop.
   */
  function easeForSoftness(t, softness) {
    const u = clamp(t, 0, 1);
    const s = clamp(softness, 0, 1);
    if (s <= 0.001) return u;
    const sm = smootherstep(u);
    const soft = smootherstep(sm);
    if (s <= 0.5) {
      const k = s / 0.5;
      return u * (1 - k) + sm * k;
    }
    const k = (s - 0.5) / 0.5;
    return sm * (1 - k) + soft * k;
  }

  /**
   * Sample A → B → C along t (0..1) with movable stop positions + softness.
   * C¹-smooth joins when softness > 0 (no hard mid ridge).
   */
  function sampleTripleGradient(c1, c2, c3, t, opts) {
    const o = opts || {};
    const sA = clamp(o.stopA != null ? o.stopA : 0, 0, 1);
    const sB = clamp(o.stopB != null ? o.stopB : 0.5, 0, 1);
    const sC = clamp(o.stopC != null ? o.stopC : 1, 0, 1);
    const soft = o.softness != null ? o.softness : 0.3;
    const u = clamp(Number(t) || 0, 0, 1);
    const a = c1 || "#000000";
    const b = c2 || a;
    const c = c3 || b;

    if (u <= sA) return a;
    if (u >= sC) return c;
    if (u <= sB) {
      const span = Math.max(1e-6, sB - sA);
      return lerpHex(a, b, easeForSoftness((u - sA) / span, soft));
    }
    const span = Math.max(1e-6, sC - sB);
    // Slightly softer on B→C so landing into C (often black) stays gradual
    return lerpHex(
      b,
      c,
      easeForSoftness((u - sB) / span, Math.min(1, soft * 1.12 + 0.04))
    );
  }

  /**
   * Dense eased stops so the canvas never re-linearizes a kink.
   */
  function addSmoothTripleStops(grad, c1, c2, c3, n = 48, opts) {
    const a = c1 || "#000000";
    const b = c2 || a;
    const c = c3 || b;
    const steps = Math.max(32, n | 0);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      grad.addColorStop(t, sampleTripleGradient(a, b, c, t, opts));
    }
    return grad;
  }

  /**
   * Gradient line through frame center.
   * Angle: 0° left→right, 90° top→bottom, 135° TL→BR (cinematic default).
   */
  function gradientLine(W, H, angleDeg) {
    const deg = (((Number(angleDeg) || 135) % 360) + 360) % 360;
    const rad = (deg * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const cx = W * 0.5;
    const cy = H * 0.5;
    const half = 0.5 * (Math.abs(W * dx) + Math.abs(H * dy));
    return {
      x0: cx - dx * half,
      y0: cy - dy * half,
      x1: cx + dx * half,
      y1: cy + dy * half,
    };
  }

  /**
   * Fill the full frame with a smooth A→B→C linear gradient.
   * Pass opts.useAngle + opts.angle for rotatable diagonal; else (0,0)→(x2,y2).
   */
  function fillTripleLinear(ctx, W, H, c1, c2, c3, x2, y2, opts) {
    let x0 = 0;
    let y0 = 0;
    let x1 = x2 == null ? 0 : x2;
    let y1 = y2 == null ? H : y2;
    if (opts && opts.useAngle) {
      const line = gradientLine(W, H, opts.angle);
      x0 = line.x0;
      y0 = line.y0;
      x1 = line.x1;
      y1 = line.y1;
    }
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    addSmoothTripleStops(g, c1, c2, c3, 48, opts);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function applyTextTransform(text, transform) {
    if (transform === "uppercase") return String(text || "").toUpperCase();
    if (transform === "lowercase") return String(text || "").toLowerCase();
    return String(text || "");
  }

  /**
   * Inter-word gap. Tracking opens glyphs inside words; without a matching
   * word gap, lines look fused. Scales with font size + letter-spacing.
   */
  function wordGap(ctx, letterSpacing, fontSize) {
    const base = ctx.measureText(" ").width;
    const ls = Number(letterSpacing) || 0;
    const em = fontSize || 52;
    // Floor ~0.26em, open further with tracking (was only ~1× space before)
    return Math.max(base * 1.35, base + ls * 1.6, em * 0.26 + ls * 0.85);
  }

  /** Measured width with letter-spacing on letters + expanded word gaps. */
  function measureSpaced(ctx, text, letterSpacing, fontSize) {
    const t = String(text || "");
    if (!t) return 0;
    const ls = Number(letterSpacing) || 0;
    if (!ls) {
      // Still slightly open pure space runs for readability at display sizes
      if (!/\s/.test(t)) return ctx.measureText(t).width;
    }
    let w = 0;
    const parts = t.split(/(\s+)/);
    for (let p = 0; p < parts.length; p++) {
      const part = parts[p];
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        const gap = wordGap(ctx, ls, fontSize);
        // Multiple spaces: one enhanced gap per space character
        w += gap * part.length;
      } else {
        for (let i = 0; i < part.length; i++) {
          w += ctx.measureText(part[i]).width;
          if (i < part.length - 1) w += ls;
        }
      }
    }
    return w;
  }

  /**
   * Draw text with letter-spacing + expanded word gaps.
   * Anchor matches ctx.textAlign at (x,y).
   */
  function drawSpacedText(ctx, text, x, y, letterSpacing, mode, fontSize) {
    const t = String(text || "");
    if (!t) return;
    const ls = Number(letterSpacing) || 0;
    if (!ls && !/\s/.test(t)) {
      if (mode === "stroke") ctx.strokeText(t, x, y);
      else ctx.fillText(t, x, y);
      return;
    }
    const total = measureSpaced(ctx, t, ls, fontSize);
    const align = ctx.textAlign;
    let cursor = x;
    if (align === "center") cursor = x - total / 2;
    else if (align === "right" || align === "end") cursor = x - total;
    const prev = ctx.textAlign;
    ctx.textAlign = "left";
    const parts = t.split(/(\s+)/);
    for (let p = 0; p < parts.length; p++) {
      const part = parts[p];
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        cursor += wordGap(ctx, ls, fontSize) * part.length;
        continue;
      }
      for (let i = 0; i < part.length; i++) {
        const ch = part[i];
        if (mode === "stroke") ctx.strokeText(ch, cursor, y);
        else ctx.fillText(ch, cursor, y);
        cursor += ctx.measureText(ch).width + (i < part.length - 1 ? ls : 0);
      }
    }
    ctx.textAlign = prev;
  }

  /** Ambient pseudo-audio so visualizers still breathe without a track */
  function ambientAudio(time) {
    const bass = 0.22 + 0.18 * (0.5 + 0.5 * Math.sin(time * 1.15));
    const mid = 0.18 + 0.14 * (0.5 + 0.5 * Math.sin(time * 2.05 + 1.2));
    const treble = 0.14 + 0.16 * (0.5 + 0.5 * Math.sin(time * 3.4 + 0.4));
    const energy = (bass * 0.45 + mid * 0.35 + treble * 0.2);
    return { bass, mid, treble, energy, beat: 0, spectrum: null };
  }

  function resolveAudio(time, audio) {
    if (audio && typeof audio.energy === "number") {
      return {
        bass: clamp(audio.bass || 0, 0, 1),
        mid: clamp(audio.mid || 0, 0, 1),
        treble: clamp(audio.treble || 0, 0, 1),
        energy: clamp(audio.energy || 0, 0, 1),
        beat: clamp(audio.beat || 0, 0, 1),
        wave: Array.isArray(audio.wave) ? audio.wave : null,
        waveHi: Array.isArray(audio.waveHi) ? audio.waveHi : null,
        spectrum: Array.isArray(audio.spectrum) ? audio.spectrum : null,
        spectrumEdges: audio.spectrumEdges || null,
      };
    }
    return ambientAudio(time);
  }

  class LyricRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.particles = [];
      this.pulseFlash = 0;
      this.lastCueId = null;
      this.bgImage = null;
      this._noiseCanvas = null;
      this._fieldParticles = null;
      this._morphAngles = null;
      this._traceKick = 0;
      this._tracePrevBass = 0;
      this.initParticles(48);
    }

    initParticles(n) {
      this.particles = [];
      for (let i = 0; i < n; i++) {
        this.particles.push({
          x: Math.random(),
          y: Math.random(),
          r: 0.6 + Math.random() * 2.2,
          sp: 0.02 + Math.random() * 0.08,
          ph: Math.random() * Math.PI * 2,
          a: 0.15 + Math.random() * 0.45,
        });
      }
    }

    setBackgroundImage(img) {
      this.bgImage = img;
    }

    clearBackgroundImage() {
      this.bgImage = null;
    }

    /**
     * Resolve style for the current time.
     * Section data is always tagged (_sectionLabel / _sectionKey) when present.
     * Visual overrides from SECTION_LOOKS / per-section style only apply when
     * APPLY_SECTION_LOOKS is true or opts/baseStyle.applySectionLooks is set.
     */
    resolveStyle(baseStyle, sections, time, opts) {
      const style = { ...(baseStyle || {}) };
      if (!Array.isArray(sections) || !sections.length) return style;
      const active = sections.find(
        (s) => time >= Number(s.start) && time < Number(s.end)
      );
      if (!active) return style;

      const key = String(active.label || active.type || "")
        .toLowerCase()
        .replace(/[^a-z]/g, "");

      // Always expose which section is active (for future features / debug)
      style._sectionLabel = active.label || key || "";
      style._sectionKey = key;
      style._sectionId = active.id || null;

      const applyLooks =
        (opts && opts.applySectionLooks === true) ||
        style.applySectionLooks === true ||
        APPLY_SECTION_LOOKS === true;
      if (!applyLooks) return style;

      const look = SECTION_LOOKS[key] || SECTION_LOOKS[active.label] || null;
      const override = { ...(look || {}), ...(active.style || {}) };

      // Chorus gets a quiet size lift if none specified
      if ((key === "chorus" || key === "hook") && override.fontSize == null) {
        override.fontSize = Math.round((style.fontSize || 52) * 1.08);
      }

      Object.keys(override).forEach((k) => {
        if (override[k] != null) style[k] = override[k];
      });
      return style;
    }

    /**
     * @param {object} opts
     * @param {number} opts.time - current time seconds
     * @param {number} opts.duration
     * @param {Array} opts.cues
     * @param {object} opts.style
     * @param {Array} [opts.sections]
     * @param {number} [opts.exportW]
     * @param {number} [opts.exportH]
     */
    draw(opts) {
      const { time, duration, cues } = opts;
      const style = this.resolveStyle(opts.style, opts.sections, time, opts);
      const audio = resolveAudio(time, opts.audio);
      const canvas = this.canvas;
      const ctx = this.ctx;
      const W = canvas.width;
      const H = canvas.height;
      // Letterbox: full-width widescreen aperture; composition scales X+Y equally
      const lb = letterboxLayout(W, H, style);
      const cW = lb.logW;
      const cH = lb.logH;

      ctx.save();
      ctx.clearRect(0, 0, W, H);

      ctx.save();
      if (lb.active) {
        // Uniform scale into picture band — fills full width, no side "smallscreen"
        // logW * s = W, logH * s = contentH
        ctx.translate(0, lb.contentY);
        ctx.scale(lb.scale, lb.scale);
      }

      this.drawBackground(ctx, cW, cH, time, style, audio);

      if (style.particles) {
        this.drawParticles(ctx, cW, cH, time, style);
      }

      if (this.pulseFlash > 0.01 && style.pulse) {
        ctx.fillStyle = withAlpha(style.accentColor, this.pulseFlash * 0.18);
        ctx.fillRect(0, 0, cW, cH);
        this.pulseFlash *= 0.9;
      }

      // Skip drawing lyrics while the user is editing them on-canvas
      if (!opts.hideLyrics) {
        // Karaoke: 1s pre-roll. Fade: pre-roll in + solid body + hold + post-roll out.
        // lineHoldSec: keep line on screen after sung end (clamped by next line).
        const anim = style.animation || "fade";
        let cue = null;
        const fadeInSec =
          Number.isFinite(Number(style.fadeInSec)) && Number(style.fadeInSec) > 0
            ? Number(style.fadeInSec)
            : 0.35;
        const fadeOutSec =
          Number.isFinite(Number(style.fadeOutSec)) && Number(style.fadeOutSec) > 0
            ? Number(style.fadeOutSec)
            : 0.4;
        const lineHoldSec =
          style.lineHoldSec != null && Number.isFinite(Number(style.lineHoldSec))
            ? Math.max(0, Number(style.lineHoldSec))
            : 0.8;
        if (anim === "karaoke" && global.LyricParsers.findActiveCueKaraoke) {
          cue = global.LyricParsers.findActiveCueKaraoke(
            cues,
            time,
            1,
            lineHoldSec
          );
        } else if (anim === "fade" && global.LyricParsers.findActiveCueFade) {
          cue = global.LyricParsers.findActiveCueFade(
            cues,
            time,
            fadeInSec,
            fadeOutSec,
            lineHoldSec
          );
        } else if (
          lineHoldSec > 0 &&
          global.LyricParsers.findActiveCueHeld
        ) {
          cue = global.LyricParsers.findActiveCueHeld(cues, time, lineHoldSec);
        } else {
          cue = global.LyricParsers.findActiveCue(cues, time);
        }
        if (cue) {
          if (cue.id !== this.lastCueId) {
            this.lastCueId = cue.id;
            if (style.pulse) this.pulseFlash = 1;
          }
          const progress = clamp(
            (time - cue.start) / Math.max(0.001, cue.end - cue.start),
            0,
            1
          );
          // Word-level fill when line has nested word timestamps
          // (stays 0 during karaoke preroll until real start times)
          const fill =
            global.LyricParsers.cueFillProgress != null
              ? global.LyricParsers.cueFillProgress(cue, time)
              : progress;
          const nextStart =
            global.LyricParsers.nextCueStart != null
              ? global.LyricParsers.nextCueStart(cues, cue)
              : Infinity;
          const prevEnd =
            global.LyricParsers.prevCueEnd != null
              ? global.LyricParsers.prevCueEnd(cues, cue)
              : -Infinity;
          // Display end = sung end + hold (never past next line)
          const displayEnd = Math.min(
            Number(cue.end) + lineHoldSec,
            Number.isFinite(nextStart) ? nextStart : Infinity
          );
          // Bass lyric shake for any preset (shakeLyrics × shakeMaster).
          // Default on for schematic visualizer; raise Lyrics slider to enable elsewhere.
          const shk = shakeParams(style);
          const lyricVibe = shk.lyrics > 0.001;
          if (lyricVibe) {
            const b = clamp(Number(audio?.bass) || 0, 0, 1);
            const k = clamp(Number(audio?.kick) || Number(audio?.beat) || 0, 0, 1);
            const off = schematicTightVibe(
              time,
              b,
              k,
              Math.min(cW, cH),
              shk.lyrics,
              0
            );
            ctx.save();
            ctx.translate(off.x, off.y);
          }
          this.drawLyrics(
            ctx,
            cW,
            cH,
            cue,
            progress,
            style,
            time,
            fill,
            nextStart,
            prevEnd,
            audio,
            displayEnd
          );
          if (lyricVibe) ctx.restore();
        } else {
          this.lastCueId = null;
        }
      }

      // Vignette sits above lyrics for that polished release grade
      if ((style.vignette || 0) > 0.01) {
        this.drawVignette(ctx, cW, cH, style.vignette);
      }

      if (style.progress && duration > 0) {
        this.drawProgress(ctx, cW, cH, time / duration, style);
      }

      // Schematic: extremely light paper grain over the full master (incl. lyrics)
      if (style.bg === "schematic") {
        this.drawPaperGrainOverlay(ctx, cW, cH, time);
      }

      ctx.restore(); // end letterbox composition transform

      // Black mattes top & bottom only (full canvas width)
      if (style.letterbox) {
        this.drawLetterbox(ctx, W, H, style);
      }

      // Master output: invert all colors (preview + export)
      if (style.negativeColors) {
        ctx.save();
        ctx.globalCompositeOperation = "difference";
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }

      ctx.restore();
    }

    drawVignette(ctx, W, H, strength) {
      const s = clamp(Number(strength) || 0, 0, 1);
      if (s <= 0) return;
      ctx.save();
      const rg = ctx.createRadialGradient(
        W * 0.5,
        H * 0.48,
        Math.min(W, H) * 0.18,
        W * 0.5,
        H * 0.5,
        Math.max(W, H) * 0.72
      );
      rg.addColorStop(0, "rgba(0,0,0,0)");
      rg.addColorStop(0.55, `rgba(0,0,0,${0.12 * s})`);
      rg.addColorStop(1, `rgba(0,0,0,${0.78 * s})`);
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    /**
     * Letterbox bars (cinematic mattes) — solid black strips top & bottom.
     * size: fraction of frame height per bar (default 0.08 = 8%).
     */
    drawLetterbox(ctx, W, H, style) {
      const lb = letterboxLayout(W, H, style);
      if (!lb.active || lb.top < 1) return;
      ctx.save();
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, W, lb.top);
      ctx.fillRect(0, H - lb.bottom, W, lb.bottom);
      ctx.restore();
    }

    drawBackground(ctx, W, H, time, style, audioIn) {
      const c1 = style.bgColor1 || "#0a0614";
      const c2 = style.bgColor2 || "#2a1458";
      // Third stop for multi-color gradients (falls back to B so older presets look the same)
      const c3 = style.bgColor3 || c2;
      const bg = style.bg || "aurora";
      const speed = Number(style.bgSpeed) > 0 ? Number(style.bgSpeed) : 1;
      const intensity =
        style.bgIntensity != null ? clamp(Number(style.bgIntensity), 0, 1) : 0.55;
      const t = time * speed;
      const grain =
        style.bgGrain != null ? clamp(Number(style.bgGrain), 0, 1) : null;
      const audio = audioIn || resolveAudio(time, null);
      // Gradient editor: stop positions, softness, angle (exported with style / presets)
      const gOpts = resolveGradOpts(style);
      const gOptsAngle = { ...gOpts, useAngle: true };

      if (this.bgImage) {
        // cover fit
        const img = this.bgImage;
        const ir = img.width / img.height;
        const cr = W / H;
        let dw, dh, dx, dy;
        if (ir > cr) {
          dh = H;
          dw = H * ir;
          dx = (W - dw) / 2;
          dy = 0;
        } else {
          dw = W;
          dh = W / ir;
          dx = 0;
          dy = (H - dh) / 2;
        }
        ctx.drawImage(img, dx, dy, dw, dh);
        // Optional dim for lyric readability (0 = full-bright photo, 1 = heavy)
        const dim =
          style.bgImageDim != null
            ? clamp(Number(style.bgImageDim), 0, 1)
            : 0.5;
        if (dim > 0.001) {
          const g = ctx.createLinearGradient(0, 0, 0, H);
          g.addColorStop(0, `rgba(0,0,0,${0.55 * dim})`);
          g.addColorStop(0.5, `rgba(0,0,0,${0.4 * dim})`);
          g.addColorStop(1, `rgba(0,0,0,${0.65 * dim})`);
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, W, H);
        }
        return;
      }

      if (bg === "studio") {
        // Clean radial: B (core) → C → A (rim) — respects stop/softness editor
        const g = ctx.createRadialGradient(
          W * 0.5,
          H * 0.42,
          0,
          W * 0.5,
          H * 0.5,
          Math.max(W, H) * 0.72
        );
        addSmoothTripleStops(
          g,
          c2 || "#0c0b0a",
          c3 || c2 || "#050505",
          c1 || "#000000",
          48,
          gOpts
        );
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        this.drawFilmGrain(ctx, W, H, t, grain != null ? grain * 0.06 : 0.028);
        return;
      }

      if (bg === "spotlight") {
        ctx.fillStyle = c1 || "#000";
        ctx.fillRect(0, 0, W, H);
        const cx = W * (0.5 + Math.sin(t * 0.07) * 0.03);
        const cy = H * (0.38 + Math.cos(t * 0.05) * 0.02);
        const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.62);
        const hot = c2 || "#2a241c";
        const softCol = c3 || c2 || "#2a241c";
        // Hot core → soft mid → fade out — stop positions + softness apply
        const n = 28;
        for (let i = 0; i <= n; i++) {
          const tStop = i / n;
          const col = sampleTripleGradient(hot, softCol, c1 || "#000000", tStop, gOpts);
          const fade = 1 - tStop;
          rg.addColorStop(tStop, withAlpha(col, 0.55 * intensity * fade * fade));
        }
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, W, H);
        this.drawFilmGrain(ctx, W, H, t, grain != null ? grain * 0.06 : 0.03);
        return;
      }

      if (bg === "silk") {
        this.drawBgSilk(ctx, W, H, t, c1, c2, style, intensity);
        if (grain) this.drawFilmGrain(ctx, W, H, t, grain * 0.05);
        return;
      }
      if (bg === "moonlight") {
        this.drawBgMoonlight(ctx, W, H, t, c1, c2, style, intensity);
        if (grain != null ? grain > 0 : true)
          this.drawFilmGrain(ctx, W, H, t, grain != null ? grain * 0.05 : 0.025);
        return;
      }
      if (bg === "ember") {
        this.drawBgEmber(ctx, W, H, t, c1, c2, style, intensity);
        return;
      }
      if (bg === "ink") {
        this.drawBgInk(ctx, W, H, t, c1, c2, style, intensity);
        if (grain) this.drawFilmGrain(ctx, W, H, t, grain * 0.04);
        return;
      }
      if (bg === "horizon") {
        this.drawBgHorizon(ctx, W, H, t, c1, c2, style, intensity);
        if (grain != null ? grain > 0 : true)
          this.drawFilmGrain(ctx, W, H, t, grain != null ? grain * 0.04 : 0.02);
        return;
      }
      if (bg === "bokeh") {
        this.drawBgBokeh(ctx, W, H, t, c1, c2, style, intensity);
        return;
      }
      if (bg === "noir") {
        this.drawBgNoir(ctx, W, H, t, c1, c2, style, intensity);
        this.drawFilmGrain(ctx, W, H, t, grain != null ? grain * 0.08 : 0.05);
        return;
      }
      if (bg === "pearl") {
        this.drawBgPearl(ctx, W, H, t, c1, c2, style, intensity);
        return;
      }

      // —— Music visualizers ——
      if (bg === "bandtest") {
        this.drawBgBandTest(ctx, W, H, t, c1, c2, style, intensity, audio);
        return;
      }
      if (bg === "trace") {
        this.drawBgTrace(ctx, W, H, t, c1, c2, style, intensity, audio);
        return;
      }
      if (bg === "schematic") {
        this.drawBgSchematic(ctx, W, H, t, c1, c2, style, intensity, audio);
        return;
      }

      if (bg === "solid") {
        ctx.fillStyle = c1;
        ctx.fillRect(0, 0, W, H);
        return;
      }

      if (bg === "gradient" || bg === "film") {
        // Rotatable diagonal A → B → C (stop bar + softness + angle)
        fillTripleLinear(ctx, W, H, c1, c2, c3, W, H, gOptsAngle);
        if (bg === "film") {
          this.drawFilmGrain(ctx, W, H, t, grain != null ? grain * 0.1 : 0.06);
        }
        return;
      }

      if (bg === "squiggle") {
        this.drawBgSquiggle(ctx, W, H, t, c1, c2, c3, style, intensity, speed);
        if (grain != null && grain > 0.01)
          this.drawFilmGrain(ctx, W, H, t, grain * 0.06);
        return;
      }

      if (bg === "grid") {
        fillTripleLinear(ctx, W, H, c1, c2, c3, 0, H, gOpts);
        ctx.strokeStyle = "rgba(255,255,255,0.04)";
        ctx.lineWidth = 1;
        const step = Math.max(40, W / 32);
        for (let x = 0; x < W; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, H);
          ctx.stroke();
        }
        for (let y = 0; y < H; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(W, y);
          ctx.stroke();
        }
        return;
      }

      if (bg === "sunburst") {
        ctx.fillStyle = c1;
        ctx.fillRect(0, 0, W, H);
        const cx = W * 0.5;
        const cy = H * 0.45;
        const rays = 24;
        const rot = t * 0.08;
        for (let i = 0; i < rays; i++) {
          const a0 = rot + (i / rays) * Math.PI * 2;
          const a1 = rot + ((i + 0.45) / rays) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, Math.max(W, H), a0, a1);
          ctx.closePath();
          const rayCol = i % 3 === 0 ? c2 : i % 3 === 1 ? c3 : c2;
          ctx.fillStyle = withAlpha(
            rayCol,
            (i % 2 === 0 ? 0.35 : 0.12) * intensity
          );
          ctx.fill();
        }
        const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, H * 0.7);
        rg.addColorStop(0, withAlpha(style.accentColor || c3, 0.15 * intensity));
        rg.addColorStop(1, "transparent");
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, W, H);
        return;
      }

      if (bg === "waves") {
        fillTripleLinear(ctx, W, H, c1, c2, c3, 0, H, gOpts);
        for (let layer = 0; layer < 3; layer++) {
          ctx.beginPath();
          const yBase = H * (0.55 + layer * 0.12);
          const amp = 18 + layer * 12;
          const freq = 0.004 + layer * 0.0015;
          const phase = t * (0.6 + layer * 0.2) + layer;
          ctx.moveTo(0, H);
          for (let x = 0; x <= W; x += 8) {
            const y = yBase + Math.sin(x * freq + phase) * amp;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(W, H);
          ctx.closePath();
          const waveCol =
            layer === 0 ? c2 : layer === 1 ? c3 : style.accentColor || c3;
          ctx.fillStyle = withAlpha(waveCol, (0.06 + layer * 0.04) * intensity);
          ctx.fill();
        }
        return;
      }

      // aurora (default)
      fillTripleLinear(ctx, W, H, c1, c2, c3, W, H, gOptsAngle);

      const orbs = [
        { x: 0.2 + Math.sin(t * 0.15) * 0.05, y: 0.3, r: 0.35, color: style.accentColor, a: 0.22 },
        { x: 0.75 + Math.cos(t * 0.12) * 0.04, y: 0.55, r: 0.4, color: c2, a: 0.35 },
        { x: 0.5, y: 0.8 + Math.sin(t * 0.2) * 0.03, r: 0.3, color: c3, a: 0.18 },
      ];
      for (const o of orbs) {
        const rg = ctx.createRadialGradient(o.x * W, o.y * H, 0, o.x * W, o.y * H, o.r * Math.max(W, H));
        rg.addColorStop(0, withAlpha(o.color, o.a * intensity));
        rg.addColorStop(1, "transparent");
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, W, H);
      }
    }

    /**
     * Playful squiggle / doodle field — pastel base + looping marker strokes.
     * Used by Nursery Rhyme; available as Scene background “Squiggle”.
     */
    drawBgSquiggle(ctx, W, H, t, c1, c2, c3, style, intensity, speed) {
      const i = intensity != null ? intensity : 0.7;
      const sp = speed != null ? speed : 1;
      // Soft pastel paper wash
      fillTripleLinear(ctx, W, H, c1 || "#dbeafe", c2 || "#fce7f3", c3 || "#fef9c3", W, H, {
        stopA: style.gradStopA != null ? style.gradStopA : 0,
        stopB: style.gradStopB != null ? style.gradStopB : 0.5,
        stopC: style.gradStopC != null ? style.gradStopC : 1,
        softness: style.gradSoftness != null ? style.gradSoftness : 0.5,
        angle: style.gradAngle != null ? style.gradAngle : 155,
        useAngle: true,
      });

      const accent = style.accentColor || "#e11d48";
      const palette = [
        withAlpha(accent, 0.38 * i),
        withAlpha(c2 || "#f9a8d4", 0.42 * i),
        withAlpha("#38bdf8", 0.36 * i),
        withAlpha("#a78bfa", 0.34 * i),
        withAlpha("#fbbf24", 0.4 * i),
        withAlpha("#34d399", 0.32 * i),
        withAlpha(c3 || "#fde68a", 0.35 * i),
      ];

      // Deterministic doodle strokes (stable across frames, drift with time)
      const strokes = 14;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (let s = 0; s < strokes; s++) {
        const seed = s * 17.13 + 3.7;
        const n1 = Math.sin(seed * 12.9898) * 43758.5453;
        const r0 = n1 - Math.floor(n1);
        const n2 = Math.sin(seed * 78.233) * 43758.5453;
        const r1 = n2 - Math.floor(n2);
        const n3 = Math.sin(seed * 45.164) * 43758.5453;
        const r2 = n3 - Math.floor(n3);

        // Anchor each squiggle in a different region (edges + mid field)
        const ax = W * (0.08 + r0 * 0.84);
        const ay = H * (0.1 + r1 * 0.78);
        const len = W * (0.22 + r2 * 0.38);
        const ang = r0 * Math.PI * 2 + t * (0.05 + r1 * 0.04) * sp;
        const amp = H * (0.03 + r2 * 0.06);
        const freq = 2.2 + r0 * 3.5;
        const phase = t * (0.7 + r1 * 1.1) * sp + seed;
        const thick = Math.max(2.5, Math.min(W, H) * (0.004 + r2 * 0.008));

        ctx.strokeStyle = palette[s % palette.length];
        ctx.lineWidth = thick;
        ctx.globalAlpha = 0.55 + r1 * 0.35;

        ctx.beginPath();
        const steps = 28;
        for (let k = 0; k <= steps; k++) {
          const u = k / steps;
          // Forward along a wobbling axis + perpendicular squiggle
          const along = (u - 0.5) * len;
          const wob =
            Math.sin(u * Math.PI * freq + phase) * amp +
            Math.sin(u * Math.PI * freq * 1.7 - phase * 0.6) * amp * 0.45;
          const px =
            ax +
            Math.cos(ang) * along -
            Math.sin(ang) * wob +
            Math.sin(phase * 0.3 + u * 4) * amp * 0.15;
          const py =
            ay +
            Math.sin(ang) * along +
            Math.cos(ang) * wob +
            Math.cos(phase * 0.25 + u * 3) * amp * 0.12;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Occasional little loop / spiral flourishes
        if (s % 3 === 0) {
          const lx = ax + Math.cos(ang + 1.2) * len * 0.2;
          const ly = ay + Math.sin(ang + 1.2) * len * 0.2;
          const rad = Math.min(W, H) * (0.018 + r0 * 0.02);
          ctx.beginPath();
          for (let k = 0; k <= 20; k++) {
            const u = k / 20;
            const a = phase + u * Math.PI * 2.4;
            const rr = rad * (0.35 + u * 0.9);
            const px = lx + Math.cos(a) * rr;
            const py = ly + Math.sin(a) * rr;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }

      // Soft confetti dots
      ctx.globalAlpha = 0.5 * i;
      for (let d = 0; d < 22; d++) {
        const sd = d * 9.17 + 1.3;
        const rn = Math.sin(sd * 12.9898) * 43758.5453;
        const u = rn - Math.floor(rn);
        const rn2 = Math.sin(sd * 78.233) * 43758.5453;
        const v = rn2 - Math.floor(rn2);
        const dx = W * ((u + Math.sin(t * 0.15 * sp + d) * 0.02 + 1) % 1);
        const dy = H * ((v + Math.cos(t * 0.12 * sp + d * 0.7) * 0.02 + 1) % 1);
        const rad = Math.max(2, Math.min(W, H) * (0.003 + u * 0.006));
        ctx.fillStyle = palette[d % palette.length];
        ctx.beginPath();
        ctx.arc(dx, dy, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // Gentle center lift so lyrics stay readable near the lower third
      const rg = ctx.createRadialGradient(
        W * 0.5,
        H * 0.72,
        0,
        W * 0.5,
        H * 0.7,
        Math.max(W, H) * 0.55
      );
      rg.addColorStop(0, withAlpha(c1 || "#ffffff", 0.28 * i));
      rg.addColorStop(1, "transparent");
      ctx.globalAlpha = 1;
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    /** Flowing silk ribbons — slow, fashion-video energy */
    drawBgSilk(ctx, W, H, t, c1, c2, style, intensity) {
      const c3 = style.bgColor3 || c2;
      ctx.fillStyle = c1 || "#08070a";
      ctx.fillRect(0, 0, W, H);
      for (let layer = 0; layer < 5; layer++) {
        const y0 = H * (0.15 + layer * 0.16);
        const amp = H * (0.04 + layer * 0.012) * (0.6 + intensity);
        const phase = t * (0.12 + layer * 0.03) + layer * 1.7;
        ctx.beginPath();
        ctx.moveTo(0, y0);
        for (let x = 0; x <= W; x += 12) {
          const y =
            y0 +
            Math.sin(x * 0.0035 + phase) * amp +
            Math.sin(x * 0.0012 - phase * 0.6) * amp * 0.45;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(W, H);
        ctx.lineTo(0, H);
        ctx.closePath();
        const col =
          layer % 3 === 0 ? c2 : layer % 3 === 1 ? c3 : style.accentColor || c2;
        ctx.fillStyle = withAlpha(col, (0.04 + layer * 0.025) * intensity);
        ctx.fill();
      }
      // soft center lift
      const rg = ctx.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.5, H * 0.7);
      rg.addColorStop(0, withAlpha(c3 || c2, 0.12 * intensity));
      rg.addColorStop(1, "transparent");
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
    }

    drawBgMoonlight(ctx, W, H, t, c1, c2, style, intensity) {
      const c3 = style.bgColor3 || c2;
      fillTripleLinear(
        ctx,
        W,
        H,
        c1 || "#06080f",
        c2 || "#12182a",
        c3 || c2 || "#0a1020",
        0,
        H,
        resolveGradOpts(style)
      );
      // moon glow
      const mx = W * (0.72 + Math.sin(t * 0.04) * 0.02);
      const my = H * 0.22;
      const moon = ctx.createRadialGradient(mx, my, 0, mx, my, Math.min(W, H) * 0.45);
      moon.addColorStop(0, withAlpha("#f0f4ff", 0.22 * intensity));
      moon.addColorStop(0.35, withAlpha(c2 || "#a8b4d0", 0.12 * intensity));
      moon.addColorStop(1, "transparent");
      ctx.fillStyle = moon;
      ctx.fillRect(0, 0, W, H);
      // slow cloud veils
      for (let i = 0; i < 3; i++) {
        const cx = ((t * (8 + i * 3) + i * 200) % (W + 400)) - 200;
        const cy = H * (0.28 + i * 0.12);
        const veil = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * 0.35);
        veil.addColorStop(0, withAlpha("#9aa8c4", 0.06 * intensity));
        veil.addColorStop(1, "transparent");
        ctx.fillStyle = veil;
        ctx.fillRect(0, 0, W, H);
      }
    }

    drawBgEmber(ctx, W, H, t, c1, c2, style, intensity) {
      ctx.fillStyle = c1 || "#0a0604";
      ctx.fillRect(0, 0, W, H);
      const base = ctx.createRadialGradient(W * 0.5, H * 0.85, 0, W * 0.5, H, H * 0.7);
      base.addColorStop(0, withAlpha(c2 || "#4a2010", 0.45 * intensity));
      base.addColorStop(1, "transparent");
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, W, H);
      // slow rising embers
      const n = 18;
      for (let i = 0; i < n; i++) {
        const seed = i * 17.13;
        const x = ((Math.sin(seed) * 0.5 + 0.5) * W + Math.sin(t * 0.15 + seed) * 20) % W;
        const y = H - (((t * (12 + (i % 5)) + seed * 40) % (H + 80)) );
        const r = 1.5 + (i % 4) * 1.2;
        const a = (0.08 + (i % 3) * 0.04) * intensity;
        const rg = ctx.createRadialGradient(x, y, 0, x, y, r * 8);
        rg.addColorStop(0, withAlpha(style.accentColor || "#f0a060", a));
        rg.addColorStop(1, "transparent");
        ctx.fillStyle = rg;
        ctx.fillRect(x - r * 8, y - r * 8, r * 16, r * 16);
      }
    }

    drawBgInk(ctx, W, H, t, c1, c2, style, intensity) {
      const c3 = style.bgColor3 || c2;
      ctx.fillStyle = c1 || "#050508";
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 4; i++) {
        const cx = W * (0.3 + i * 0.15 + Math.sin(t * 0.08 + i) * 0.04);
        const cy = H * (0.4 + Math.cos(t * 0.06 + i * 1.3) * 0.08);
        const r = Math.max(W, H) * (0.18 + i * 0.05) * (0.7 + intensity * 0.5);
        const bloom = Math.sin(t * 0.2 + i) * 0.5 + 0.5;
        const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        const col = i % 2 === 0 ? c2 || "#2a2438" : c3 || c2 || "#2a2438";
        rg.addColorStop(0, withAlpha(col, (0.18 + bloom * 0.1) * intensity));
        rg.addColorStop(0.55, withAlpha(style.accentColor || c3 || c2, 0.06 * intensity));
        rg.addColorStop(1, "transparent");
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, W, H);
      }
    }

    drawBgHorizon(ctx, W, H, t, c1, c2, style, intensity) {
      const c3 = style.bgColor3 || c2;
      const a = c1 || "#0a0c12";
      const b = c2 || "#1a1520";
      const c = c3 || c2 || "#121018";
      // Clean vertical triple gradient (same A→B→C model as Gradient bg)
      fillTripleLinear(ctx, W, H, a, b, c, 0, H, resolveGradOpts(style));
      // Soft mid haze
      const hy = H * 0.5;
      const hazeH = H * 0.2;
      const haze = ctx.createLinearGradient(0, hy - hazeH, 0, hy + hazeH);
      haze.addColorStop(0, "rgba(255,255,255,0)");
      haze.addColorStop(0.5, withAlpha("#ffffff", 0.04 * intensity));
      haze.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = haze;
      ctx.fillRect(0, hy - hazeH, W, hazeH * 2);
    }

    drawBgBokeh(ctx, W, H, t, c1, c2, style, intensity) {
      ctx.fillStyle = c1 || "#0a0a0c";
      ctx.fillRect(0, 0, W, H);
      const n = 14;
      for (let i = 0; i < n; i++) {
        const seed = i * 12.9898;
        const bx = ((Math.sin(seed * 1.7) * 0.5 + 0.5) * W + Math.sin(t * 0.05 + seed) * 30);
        const by = ((Math.cos(seed * 2.1) * 0.5 + 0.5) * H + Math.cos(t * 0.04 + seed) * 20);
        const r = (40 + (i % 5) * 28) * (0.7 + intensity * 0.5);
        const col = i % 3 === 0 ? style.accentColor || c2 : c2;
        const rg = ctx.createRadialGradient(bx, by, 0, bx, by, r);
        rg.addColorStop(0, withAlpha(col, 0.1 * intensity));
        rg.addColorStop(0.5, withAlpha(col, 0.04 * intensity));
        rg.addColorStop(1, "transparent");
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawBgNoir(ctx, W, H, t, c1, c2, style, intensity) {
      ctx.fillStyle = c1 || "#050505";
      ctx.fillRect(0, 0, W, H);
      // slow diagonal light sweep
      const sweep = ((t * 0.04) % 2) - 0.5;
      const x0 = W * (0.2 + sweep * 0.6);
      const g = ctx.createLinearGradient(x0 - W * 0.2, 0, x0 + W * 0.2, H);
      g.addColorStop(0, "transparent");
      g.addColorStop(0.45, withAlpha(c2 || "#3a3a40", 0.2 * intensity));
      g.addColorStop(0.5, withAlpha("#ffffff", 0.06 * intensity));
      g.addColorStop(0.55, withAlpha(c2 || "#3a3a40", 0.2 * intensity));
      g.addColorStop(1, "transparent");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // floor light
      const floor = ctx.createLinearGradient(0, H * 0.65, 0, H);
      floor.addColorStop(0, "transparent");
      floor.addColorStop(1, withAlpha(c2 || "#1a1a1e", 0.35 * intensity));
      ctx.fillStyle = floor;
      ctx.fillRect(0, 0, W, H);
    }

    drawBgPearl(ctx, W, H, t, c1, c2, style, intensity) {
      const g = ctx.createRadialGradient(
        W * (0.5 + Math.sin(t * 0.06) * 0.05),
        H * (0.4 + Math.cos(t * 0.05) * 0.04),
        0,
        W * 0.5,
        H * 0.5,
        Math.max(W, H) * 0.7
      );
      g.addColorStop(0, withAlpha(c2 || "#e8e0d4", 0.14 * intensity));
      g.addColorStop(0.4, c1 || "#12100e");
      g.addColorStop(1, "#050504");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // iridescent rings
      for (let i = 0; i < 3; i++) {
        const cx = W * (0.35 + i * 0.15);
        const cy = H * (0.4 + Math.sin(t * 0.1 + i) * 0.05);
        const r = Math.min(W, H) * (0.25 + i * 0.08);
        const ring = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r);
        const hueCol = i === 0 ? style.accentColor || "#c4b5a0" : c2;
        ring.addColorStop(0, "transparent");
        ring.addColorStop(0.7, withAlpha(hueCol, 0.05 * intensity));
        ring.addColorStop(1, "transparent");
        ctx.fillStyle = ring;
        ctx.fillRect(0, 0, W, H);
      }
    }

    /**
     * Debug meters — three labeled bars for Bass / Mid / Treble levels (0..1).
     */
    drawBgBandTest(ctx, W, H, t, c1, c2, style, intensity, audio) {
      ctx.fillStyle = c1 || "#0a0a0c";
      ctx.fillRect(0, 0, W, H);

      const bass = clamp(audio.bass || 0, 0, 1);
      const mid = clamp(audio.mid || 0, 0, 1);
      const treble = clamp(audio.treble || 0, 0, 1);
      const beat = clamp(audio.beat || 0, 0, 1);
      const accent = style.accentColor || "#a78bfa";

      const levels = [
        { label: "Bass", v: bass, color: "#60a5fa" },
        { label: "Mid", v: mid, color: "#a78bfa" },
        { label: "Treble", v: treble, color: "#f472b6" },
      ];

      // Layout — keep clear of typical lyric lower-third
      const areaTop = H * 0.14;
      const areaBot = H * 0.62;
      const areaH = areaBot - areaTop;
      const areaW = Math.min(W * 0.62, H * 0.85);
      const areaLeft = (W - areaW) / 2;
      const gap = areaW * 0.08;
      const barW = (areaW - gap * 2) / 3;
      const trackPad = barW * 0.18;

      // Title
      ctx.save();
      ctx.font = `600 ${Math.round(H * 0.028)}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("BAND TEST", W / 2, areaTop - H * 0.04);

      // 0 / 1 scale marks
      ctx.font = `500 ${Math.round(H * 0.016)}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.textAlign = "right";
      ctx.fillText("1.0", areaLeft - 12, areaTop);
      ctx.fillText("0.5", areaLeft - 12, areaTop + areaH * 0.5);
      ctx.fillText("0.0", areaLeft - 12, areaBot);

      // Horizontal guide lines
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1;
      for (let g = 0; g <= 4; g++) {
        const y = areaTop + (areaH * g) / 4;
        ctx.beginPath();
        ctx.moveTo(areaLeft, y);
        ctx.lineTo(areaLeft + areaW, y);
        ctx.stroke();
      }

      levels.forEach((band, i) => {
        const x = areaLeft + i * (barW + gap);
        const trackX = x + trackPad;
        const trackW = barW - trackPad * 2;

        // Track
        ctx.fillStyle = "rgba(255,255,255,0.06)";
        ctx.beginPath();
        roundRect(ctx, trackX, areaTop, trackW, areaH, Math.min(12, trackW / 2));
        ctx.fill();

        // Fill from bottom
        const fillH = Math.max(2, areaH * band.v);
        const fillY = areaBot - fillH;
        const grad = ctx.createLinearGradient(0, areaBot, 0, areaTop);
        grad.addColorStop(0, withAlpha(band.color, 0.55));
        grad.addColorStop(1, withAlpha(band.color, 0.95));
        ctx.fillStyle = grad;
        ctx.beginPath();
        roundRect(ctx, trackX, fillY, trackW, fillH, Math.min(12, trackW / 2));
        ctx.fill();

        // Peak cap line
        ctx.fillStyle = withAlpha(band.color, 0.9);
        ctx.fillRect(trackX - 2, fillY - 2, trackW + 4, 3);

        // Numeric value
        ctx.font = `600 ${Math.round(H * 0.022)}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillStyle = withAlpha(band.color, 0.95);
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText(band.v.toFixed(2), x + barW / 2, areaTop - 8);

        // Label
        ctx.font = `600 ${Math.round(H * 0.026)}px Inter, system-ui, sans-serif`;
        ctx.fillStyle = "rgba(255,255,255,0.82)";
        ctx.textBaseline = "top";
        ctx.fillText(band.label, x + barW / 2, areaBot + H * 0.025);
      });

      // Beat indicator
      if (beat > 0.05) {
        ctx.font = `600 ${Math.round(H * 0.02)}px Inter, system-ui, sans-serif`;
        ctx.fillStyle = withAlpha(accent, beat);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("BEAT", W / 2, areaBot + H * 0.09);
      }

      ctx.restore();
    }

    /**
     * Trace — classic EQ bars driven by true multi-band analysis.
     * Each bar = real log-spaced frequency band (not 3 rounded lumps).
     * Left = low Hz → right = high Hz.
     */
    drawBgTrace(ctx, W, H, t, c1, c2, style, intensity, audio) {
      const voidC = c1 || "#020617";
      ctx.fillStyle = voidC;
      ctx.fillRect(0, 0, W, H);

      const bass = clamp(audio.bass || 0, 0, 1);
      const energy = clamp(audio.energy || 0, 0, 1);
      const beat = clamp(audio.beat || 0, 0, 1);
      const I = clamp(intensity, 0, 1);
      const accent = style.accentColor || "#7dd3fc";
      const deep = c2 || "#0c1929";

      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, voidC);
      sky.addColorStop(0.55, deep);
      sky.addColorStop(1, "#000");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      if (bass > this._tracePrevBass + 0.09 || beat > 0.4) {
        this._traceKick = Math.max(this._traceKick, 0.75 + bass * 0.25);
      }
      this._traceKick *= 0.9;
      this._tracePrevBass = bass * 0.5 + this._tracePrevBass * 0.5;
      const kick = this._traceKick;

      // Prefer real spectrum; fallback only if analysis not ready
      let spectrum = Array.isArray(audio.spectrum) ? audio.spectrum : null;
      const edges = audio.spectrumEdges || null;
      const barCount = spectrum && spectrum.length ? spectrum.length : 32;

      if (!spectrum) {
        // Temporary flat-zero until PCM analysis finishes
        spectrum = new Array(barCount).fill(0);
      }

      // dB meter face: bottom = −30 dB, top = 0 dB (spectrum already mapped)
      const DB_RANGE = 30; // 0 … −30
      const areaTop = H * 0.4;
      const areaBot = H * 0.78;
      const areaH = areaBot - areaTop;
      const padX = W * 0.12;
      const areaW = W - padX * 2;
      const gap = Math.max(2, areaW * 0.01);
      const barW = (areaW - gap * (barCount - 1)) / barCount;

      // dB scale marks
      ctx.font = `500 ${Math.round(H * 0.014)}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      const dbMarks = [
        { db: 0, label: "0" },
        { db: -10, label: "−10" },
        { db: -20, label: "−20" },
        { db: -30, label: "−30" },
      ];
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1;
      for (const m of dbMarks) {
        // 0 dB at top, −30 at bottom
        const y = areaTop + areaH * ((0 - m.db) / DB_RANGE);
        ctx.beginPath();
        ctx.moveTo(padX, y);
        ctx.lineTo(padX + areaW, y);
        ctx.stroke();
        ctx.fillText(m.label, padX - 10, y);
      }

      // Floor
      ctx.strokeStyle = withAlpha(accent, 0.12 * I);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, areaBot);
      ctx.lineTo(padX + areaW, areaBot);
      ctx.stroke();

      if (energy > 0.02 || kick > 0.04) {
        const g = ctx.createRadialGradient(
          W * 0.5,
          areaBot,
          0,
          W * 0.5,
          areaBot,
          areaW * 0.5
        );
        g.addColorStop(0, withAlpha(accent, (0.05 + energy * 0.12 + kick * 0.08) * I));
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.fillRect(0, areaTop, W, H - areaTop);
      }

      // Color by true frequency position (low→high)
      const barColor = (u) => {
        if (u < 0.33) return lerpHex("#38bdf8", "#818cf8", u / 0.33);
        if (u < 0.66) return lerpHex("#818cf8", "#c084fc", (u - 0.33) / 0.33);
        return lerpHex("#c084fc", "#f9a8d4", (u - 0.66) / 0.34);
      };

      for (let i = 0; i < barCount; i++) {
        const u = barCount === 1 ? 0 : i / (barCount - 1);
        // spectrum[i] is already 0..1 on a −30 dB … 0 dB scale
        const level = clamp(Number(spectrum[i]) || 0, 0, 1);
        const x = padX + i * (barW + gap);
        // Full height uses intensity only as overall opacity scale, not as a gate
        const h = areaH * level;
        const y = areaBot - h;
        const col = barColor(u);
        const radius = Math.min(barW * 0.4, 5);

        ctx.fillStyle = "rgba(255,255,255,0.045)";
        ctx.beginPath();
        roundRect(ctx, x, areaTop, barW, areaH, radius);
        ctx.fill();

        // Draw any non-zero energy — includes quiet −25…−30 dB tails
        if (h > 0.4) {
          // Quieter bars stay visible but softer (alpha scales with level)
          const bodyA = (0.35 + level * 0.6) * I;
          const tipA = (0.55 + level * 0.4) * I;
          const grad = ctx.createLinearGradient(x, areaBot, x, y);
          grad.addColorStop(0, withAlpha(col, bodyA * 0.55));
          grad.addColorStop(1, withAlpha(col, tipA));
          ctx.fillStyle = grad;
          ctx.beginPath();
          roundRect(ctx, x, y, barW, h, radius);
          ctx.fill();

          // Cap only when meaningfully above the noise floor
          if (level > 0.08) {
            ctx.fillStyle = withAlpha("#ffffff", (0.2 + level * 0.5) * I);
            ctx.fillRect(x + 0.5, y, Math.max(1, barW - 1), Math.max(1, 2));
          }

          // Mirror
          const mh = h * 0.28;
          const mGrad = ctx.createLinearGradient(x, areaBot, x, areaBot + mh);
          mGrad.addColorStop(0, withAlpha(col, 0.22 * level * I));
          mGrad.addColorStop(1, "transparent");
          ctx.fillStyle = mGrad;
          ctx.beginPath();
          roundRect(ctx, x, areaBot + 2, barW, mh, radius * 0.5);
          ctx.fill();
        }
      }

      // Frequency labels from true band edges
      ctx.font = `500 ${Math.round(H * 0.015)}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textBaseline = "top";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(255,255,255,0.3)";
      const labelAt = (barIndex, text) => {
        const x = padX + barIndex * (barW + gap) + barW / 2;
        ctx.fillText(text, x, areaBot + H * 0.022);
      };
      if (edges && edges.length >= 2) {
        const fmt = (hz) =>
          hz >= 1000 ? (hz / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(Math.round(hz));
        labelAt(0, fmt(edges[0]));
        labelAt(Math.floor(barCount / 2), fmt(edges[Math.floor(edges.length / 2)]));
        labelAt(barCount - 1, fmt(edges[edges.length - 1]));
      } else {
        labelAt(Math.floor(barCount * 0.1), "Bass");
        labelAt(Math.floor(barCount * 0.5), "Mid");
        labelAt(Math.floor(barCount * 0.9), "Treble");
      }

      if ((style.bgGrain || 0) > 0.01) {
        this.drawFilmGrain(ctx, W, H, t, style.bgGrain * 0.04);
      }

      const top = ctx.createLinearGradient(0, 0, 0, H * 0.38);
      top.addColorStop(0, withAlpha(voidC, 0.55));
      top.addColorStop(1, "transparent");
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, W, H * 0.38);
    }

    /**
     * Schematic — graphite sketchbook EQ.
     * Hand-drafted 32-band spectrum on paper: wobbly pencil frame,
     * dual-pass stems, envelope trace, construction marks, dB/Hz callouts.
     */
    drawBgSchematic(ctx, W, H, t, c1, c2, style, intensity, audio) {
      const paper = c1 || "#ffffff";
      const paperDeep = c2 || "#ffffff";
      const ink = style.accentColor || "#2e2d29";
      const I = clamp(intensity, 0, 1);
      const bass = clamp(audio?.bass || 0, 0, 1);
      const mid = clamp(audio?.mid || 0, 0, 1);
      const energy = clamp(audio?.energy || 0, 0, 1);
      const beat = clamp(audio?.beat || 0, 0, 1);
      const minDim = Math.min(W, H);

      if (this._schKick == null) {
        this._schKick = 0;
        this._schPrevB = 0;
        this._schSmooth = null;
      }
      if (bass > this._schPrevB + 0.1 || beat > 0.45) {
        this._schKick = Math.max(this._schKick, 0.55 + bass * 0.3);
      }
      this._schKick *= 0.9;
      this._schPrevB = bass * 0.4 + this._schPrevB * 0.6;
      const kick = this._schKick;

      const rnd = (s) => {
        const x = Math.sin(s * 127.1 + 311.7) * 43758.5453;
        return x - Math.floor(x);
      };
      // Pencil-line with multi-segment jitter (sketch hand)
      const pencilLine = (x0, y0, x1, y1, a, lw, seed, segs) => {
        const n = segs || 6;
        ctx.strokeStyle = withAlpha(ink, a * I);
        ctx.lineWidth = lw;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        for (let s = 0; s <= n; s++) {
          const u = s / n;
          const jx = (rnd(seed + s * 1.7) - 0.5) * lw * 0.9;
          const jy = (rnd(seed + s * 2.3 + 9) - 0.5) * lw * 0.9;
          const x = x0 + (x1 - x0) * u + jx;
          const y = y0 + (y1 - y0) * u + jy;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };
      const pencilRect = (x, y, w, h, a, lw, seed) => {
        pencilLine(x, y, x + w, y, a, lw, seed, 8);
        pencilLine(x + w, y, x + w, y + h, a, lw, seed + 11, 8);
        pencilLine(x + w, y + h, x, y + h, a, lw, seed + 22, 8);
        pencilLine(x, y + h, x, y, a, lw, seed + 33, 8);
      };
      const pencilCircle = (cx, cy, r, a, lw, seed) => {
        const n = 28;
        ctx.strokeStyle = withAlpha(ink, a * I);
        ctx.lineWidth = lw;
        ctx.lineCap = "round";
        ctx.beginPath();
        for (let s = 0; s <= n; s++) {
          const ang = (s / n) * Math.PI * 2;
          const j = (rnd(seed + s) - 0.5) * lw * 1.2;
          const x = cx + Math.cos(ang) * (r + j);
          const y = cy + Math.sin(ang) * (r + j);
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };

      // Paper field — pure white (no wash / cream tint)
      ctx.fillStyle = paper === "#ffffff" || paper === "#fff" || paper === "white"
        ? "#ffffff"
        : paper;
      ctx.fillRect(0, 0, W, H);
      // Only add subtle wash when not pure white
      if (paper !== "#ffffff" && paper !== "#fff" && paper !== "white") {
        const wash = ctx.createLinearGradient(0, 0, W * 0.15, H);
        wash.addColorStop(0, withAlpha("#fffdf8", 0.55 * I));
        wash.addColorStop(0.5, withAlpha(paperDeep, 0.2 * I));
        wash.addColorStop(1, withAlpha("#d4cec0", 0.28 * I));
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, W, H);
      }

      if ((style.bgGrain || 0) > 0.01) {
        this.drawFilmGrain(ctx, W, H, t * 0.15, style.bgGrain * 0.11);
      }

      // Plot frame — tall chart under lyrics (open title area, no box)
      const frameX = W * 0.1;
      const frameY = H * 0.3;
      const frameW = W * 0.8;
      const frameH = H * 0.52;
      const DB_RANGE = 30;
      const titleLeft = frameX;
      const titleRight = frameX + frameW;

      let spectrum = Array.isArray(audio?.spectrum) ? audio.spectrum : null;
      const edges = audio?.spectrumEdges || null;
      const barCount = spectrum && spectrum.length ? spectrum.length : 32;
      if (!spectrum) spectrum = new Array(barCount).fill(0);

      if (!this._schSmooth || this._schSmooth.length !== barCount) {
        this._schSmooth = new Float32Array(barCount);
      }
      for (let i = 0; i < barCount; i++) {
        const v = clamp(Number(spectrum[i]) || 0, 0, 1);
        // Asymmetric: decent attack, snappy (not instant) release
        const rate = v < this._schSmooth[i] ? 0.55 : 0.35;
        this._schSmooth[i] += (v - this._schSmooth[i]) * rate;
      }

      // Spatial blur (two passes) so the curve silhouette is rounded, not spiked
      const blurred = new Float32Array(barCount);
      const pass = new Float32Array(barCount);
      for (let i = 0; i < barCount; i++) {
        const a = this._schSmooth[Math.max(0, i - 1)];
        const b = this._schSmooth[i];
        const c = this._schSmooth[Math.min(barCount - 1, i + 1)];
        pass[i] = a * 0.2 + b * 0.6 + c * 0.2;
      }
      for (let i = 0; i < barCount; i++) {
        const a = pass[Math.max(0, i - 2)];
        const b = pass[Math.max(0, i - 1)];
        const c = pass[i];
        const d = pass[Math.min(barCount - 1, i + 1)];
        const e = pass[Math.min(barCount - 1, i + 2)];
        blurred[i] = a * 0.08 + b * 0.2 + c * 0.44 + d * 0.2 + e * 0.08;
      }

      // Hatched sketch fonts (match graph fill texture language)
      const sketchFont = `"Cabin Sketch", "Londrina Sketch", cursive`;
      const sketchNote = `"Cabin Sketch", "Architects Daughter", cursive`;
      const sketchLoose = `"Londrina Sketch", "Cabin Sketch", cursive`;

      // Frame / grid keep standard margins; fill + curve get a wider horizontal span
      const sideMargin = Math.max(2, frameW * 0.006);
      const bottomMargin = Math.max(6, frameH * 0.02);
      // Grid/tick geometry (inside frame)
      const gridLeft = frameX + sideMargin;
      const gridRight = frameX + frameW - sideMargin;
      const gridW = gridRight - gridLeft;
      // Fill + curve only: barely wider than the frame (tiny side bleed)
      const plotExpand = frameW * 0.004;
      const plotLeft = frameX - plotExpand;
      const plotRight = frameX + frameW + plotExpand;
      const plotW = plotRight - plotLeft;
      const fillFloor = frameY + frameH - bottomMargin;
      const plotH = frameH - bottomMargin;

      // Layered bass scale + shake (per-object amounts via style.shake*)
      const shk = shakeParams(style);
      const gcx = frameX + frameW * 0.5;
      const gcy = frameY + frameH * 0.5;
      // Shared bass pulse; amount multiplies how hard each layer jumps
      const bassPulse = bass * 0.07 + kick * 0.028 + energy * 0.01;
      // Shake driven by bass (kick adds a little snap); master already in channel amounts
      const shakeDrive = clamp(bass * 0.85 + kick * 0.45, 0, 1.2);
      const shakeBase = shakeDrive * minDim * 0.0055;
      /**
       * Slight offset in a unique direction for this seed (randomized + time jitter).
       * @param {number} amount relative layer amount × channel multiplier
       * @param {number} seed
       */
      const bassShake = (amount, seed) => {
        const mag = shakeBase * amount;
        if (mag < 0.01) return { x: 0, y: 0 };
        // Stable base heading per layer + fast noise so directions stay diverse
        const ang = rnd(seed * 1.17 + 3.1) * Math.PI * 2;
        const angB = rnd(seed * 2.41 + 7.7) * Math.PI * 2;
        const n1 =
          Math.sin(t * 51 + seed * 13.7) * 0.55 +
          Math.sin(t * 89 + seed * 4.2) * 0.45;
        const n2 =
          Math.cos(t * 63 + seed * 9.1) * 0.5 +
          Math.sin(t * 97 + seed * 2.8) * 0.5;
        return {
          x: Math.cos(ang) * mag * n1 + Math.cos(angB) * mag * 0.4 * n2,
          y: Math.sin(ang) * mag * n2 + Math.sin(angB) * mag * 0.4 * n1,
        };
      };
      /**
       * @param {number} amount 0 = frozen, 1 = default jump/shake for that layer
       * @param {number} seed unique layer id for direction diversity
       * @param {() => void} draw
       */
      /**
       * @param {number} amount 0 = frozen, 1 = default jump/shake for that layer
       * @param {number} seed unique layer id for direction diversity
       * @param {() => void} draw
       */
      const withBassScale = (amount, seed, draw) => {
        const s = 1 + 0.004 * amount + bassPulse * amount;
        const sh = bassShake(amount, seed);
        ctx.save();
        ctx.translate(gcx + sh.x, gcy + sh.y);
        ctx.scale(s, s);
        ctx.translate(-gcx, -gcy);
        draw();
        ctx.restore();
      };
      /** Shake only (no scale) — for fixed labels etc. */
      const withBassShake = (amount, seed, draw) => {
        const sh = bassShake(amount, seed);
        ctx.save();
        ctx.translate(sh.x, sh.y);
        draw();
        ctx.restore();
      };

      // Base relative amounts (design defaults) × user channel multipliers
      const A_FRAME = 0.06 * shk.frame;
      const A_GRID = 0.22 * shk.grid;
      const A_NUMBERS = 0.34 * shk.numbers;
      const A_PLOT = 0.22 * shk.plot;
      const A_LABELS = 0.28 * shk.labels;
      const A_META = 0.25 * shk.labels;
      const A_CONST = shk.labels;

      // Faint construction geometry — each mark shakes on its own heading
      const yShift = 0.06;
      const constShapes = [
        { kind: "circle", x: 0.1, y: 0.14, s: 0.045, a: 0.12 },
        { kind: "tri", x: 0.9, y: 0.12, s: 0.05, a: 0.1 },
        { kind: "cross", x: 0.08, y: 0.88, s: 0.03, a: 0.14 },
        { kind: "rect", x: 0.92, y: 0.86, s: 0.04, a: 0.1 },
        { kind: "circle", x: 0.5, y: 0.94, s: 0.025, a: 0.08 },
        { kind: "line", x: 0.15, y: 0.08, x2: 0.32, y2: 0.11, a: 0.1 },
        { kind: "line", x: 0.7, y: 0.09, x2: 0.86, y2: 0.07, a: 0.09 },
      ];
      for (let i = 0; i < constShapes.length; i++) {
        const sh = constShapes[i];
        const j = bassShake((0.4 + (i % 3) * 0.15) * A_CONST, 100 + i * 17);
        const px = sh.x * W + j.x;
        const py = (sh.y + yShift) * H + j.y;
        const sc = (sh.s || 0.04) * minDim * (1 + bass * 0.04 * (i % 3 === 0 ? 1 : 0.2));
        if (sh.kind === "circle") {
          pencilCircle(px, py, sc, sh.a, 1, i * 17);
        } else if (sh.kind === "tri") {
          pencilLine(px, py - sc, px + sc, py + sc * 0.8, sh.a, 1, i * 19, 4);
          pencilLine(px + sc, py + sc * 0.8, px - sc, py + sc * 0.8, sh.a, 1, i * 19 + 3, 4);
          pencilLine(px - sc, py + sc * 0.8, px, py - sc, sh.a, 1, i * 19 + 6, 4);
        } else if (sh.kind === "cross") {
          pencilLine(px - sc, py, px + sc, py, sh.a, 1.1, i * 13, 3);
          pencilLine(px, py - sc, px, py + sc, sh.a, 1.1, i * 13 + 2, 3);
        } else if (sh.kind === "rect") {
          pencilRect(px - sc, py - sc * 0.7, sc * 2, sc * 1.4, sh.a, 1, i * 23);
        } else if (sh.kind === "line") {
          pencilLine(px, py, sh.x2 * W + j.x, (sh.y2 + yShift) * H + j.y, sh.a, 0.9, i * 29, 5);
        }
      }

      // Title meta strip — slight independent shake
      withBassShake(A_META, 88, () => {
        const titleRuleY = frameY - H * 0.02;
        pencilLine(titleLeft, titleRuleY, titleRight, titleRuleY, 0.32, 1.15, 60, 10);
        ctx.font = `400 ${Math.round(H * 0.016)}px ${sketchNote}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.fillStyle = withAlpha(ink, 0.3 * I);
        ctx.fillText("32-band  ·  log 40 Hz – 12 kHz", titleLeft + 2, titleRuleY - 4);
        ctx.textAlign = "right";
        ctx.fillText("f(x) = vision = reality", titleRight - 2, titleRuleY - 4);
      });

      // Grid uses frame-width spacing; fill/curve use wider plot spacing
      const gapGrid = Math.max(1.5, gridW * 0.006);
      const barWGrid = (gridW - gapGrid * (barCount - 1)) / barCount;
      const gap = Math.max(1.5, plotW * 0.006);
      const barW = (plotW - gap * (barCount - 1)) / barCount;

      // Precompute smooth envelope once (shared by fill + stroke layers only)
      const envelope = [];
      for (let i = 0; i < barCount; i++) {
        const level = clamp(blurred[i], 0, 1);
        const x = plotLeft + i * (barW + gap) + barW * 0.5;
        const y = fillFloor - plotH * level;
        envelope.push({ x, y, level });
      }

      // Catmull-Rom → cubic bezier path (smooth, continuous curve)
      const strokeSmoothCurve = (pts, ox, oy) => {
        if (pts.length < 2) return;
        const p = (i) => {
          const j = Math.max(0, Math.min(pts.length - 1, i));
          return { x: pts[j].x + ox, y: pts[j].y + oy };
        };
        ctx.beginPath();
        const p0 = p(0);
        ctx.moveTo(p0.x, p0.y);
        for (let i = 0; i < pts.length - 1; i++) {
          const a = p(i - 1);
          const b = p(i);
          const c = p(i + 1);
          const d = p(i + 2);
          const cp1x = b.x + (c.x - a.x) / 6;
          const cp1y = b.y + (c.y - a.y) / 6;
          const cp2x = c.x - (d.x - b.x) / 6;
          const cp2y = c.y - (d.y - b.y) / 6;
          ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, c.x, c.y);
        }
      };

      // Layer 1 — frame + registration
      withBassScale(A_FRAME, 11, () => {
        pencilRect(frameX - 10, frameY - 10, frameW + 20, frameH + 20, 0.28, 1, 101);
        pencilRect(frameX, frameY, frameW, frameH, 0.52, 1.5, 202);
        pencilRect(frameX + 1.5, frameY + 1, frameW - 2, frameH - 1.5, 0.14, 0.7, 303);

        const reg = (x, y, s, seed) => {
          pencilLine(x - s, y, x + s, y, 0.5, 1.2, seed, 3);
          pencilLine(x, y - s, x, y + s, 0.5, 1.2, seed + 2, 3);
          pencilCircle(x, y, s * 0.32, 0.4, 1, seed + 5);
        };
        const rm = minDim * 0.013;
        reg(frameX, frameY, rm, 10);
        reg(frameX + frameW, frameY, rm, 20);
        reg(frameX, frameY + frameH, rm, 30);
        reg(frameX + frameW, frameY + frameH, rm, 40);
      });

      // Layer 2 — vertical guides / baseline only (no horizontal dB rails)
      withBassScale(A_GRID, 22, () => {
        for (let i = 0; i < barCount; i += 4) {
          const x = gridLeft + i * (barWGrid + gapGrid) + barWGrid * 0.5;
          pencilLine(x, frameY, x, fillFloor, 0.05, 0.5, i + 90, 7);
        }

        pencilLine(frameX, frameY + frameH, frameX + frameW, frameY + frameH, 0.45, 1.4, 400, 12);
        pencilLine(frameX, frameY + frameH + 1.5, frameX + frameW, frameY + frameH + 1.2, 0.14, 0.6, 401, 10);

        // Tick marks only (not the number text)
        const tickAt = (barIndex) => {
          const x = gridLeft + barIndex * (barWGrid + gapGrid) + barWGrid / 2;
          pencilLine(x, frameY + frameH, x, frameY + frameH + 10, 0.4, 1.2, barIndex + 1000, 2);
        };
        if (edges && edges.length >= 2) {
          tickAt(0);
          tickAt(Math.floor(barCount / 4));
          tickAt(Math.floor(barCount / 2));
          tickAt(Math.floor((barCount * 3) / 4));
          tickAt(barCount - 1);
        } else {
          tickAt(0);
          tickAt(Math.floor(barCount / 2));
          tickAt(barCount - 1);
        }
      });

      // Layer 2b — numbers only
      withBassScale(A_NUMBERS, 33, () => {
        ctx.font = `400 ${Math.round(H * 0.03)}px ${sketchFont}`;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillStyle = withAlpha(ink, 0.5 * I);
        const dbMarks = [0, -10, -20, -30];
        for (const db of dbMarks) {
          const y = frameY + plotH * ((0 - db) / DB_RANGE);
          ctx.fillText(db === 0 ? "0 dB" : `${db}`, frameX - 14, y);
        }

        ctx.font = `400 ${Math.round(H * 0.032)}px ${sketchFont}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = withAlpha(ink, 0.5 * I);
        const labelAt = (barIndex, text) => {
          const x = gridLeft + barIndex * (barWGrid + gapGrid) + barWGrid / 2;
          ctx.fillText(text, x, frameY + frameH + H * 0.012);
        };
        if (edges && edges.length >= 2) {
          const fmt = (hz) =>
            hz >= 1000
              ? (hz / 1000).toFixed(1).replace(/\.0$/, "") + "k"
              : String(Math.round(hz));
          labelAt(0, fmt(edges[0]));
          labelAt(Math.floor(barCount / 4), fmt(edges[Math.floor(edges.length / 4)]));
          labelAt(Math.floor(barCount / 2), fmt(edges[Math.floor(edges.length / 2)]));
          labelAt(Math.floor((barCount * 3) / 4), fmt(edges[Math.floor((edges.length * 3) / 4)]));
          labelAt(barCount - 1, fmt(edges[edges.length - 1]));
        } else {
          labelAt(0, "40");
          labelAt(Math.floor(barCount / 2), "1k");
          labelAt(barCount - 1, "12k");
        }
      });

      // Axis titles — no scale, independent bass shake (shakeLabels)
      withBassShake(A_LABELS, 66, () => {
        const axisHand = `"Architects Daughter", "Reenie Beanie", "Cabin Sketch", cursive`;
        const axisAlpha = 0.32 * I;
        // Y-axis title on the LEFT (rotated, outside dB tick numbers)
        ctx.save();
        ctx.translate(frameX - H * 0.095, frameY + frameH * 0.5);
        ctx.rotate(-Math.PI / 2);
        ctx.font = `300 ${Math.round(H * 0.034)}px ${axisHand}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = withAlpha(ink, axisAlpha);
        ctx.fillText("decibels", 0, 0);
        ctx.restore();
      });
      withBassShake(A_LABELS, 77, () => {
        const axisHand = `"Architects Daughter", "Reenie Beanie", "Cabin Sketch", cursive`;
        const axisAlpha = 0.32 * I;
        // X-axis title — "hertz" under tick labels
        ctx.font = `300 ${Math.round(H * 0.034)}px ${axisHand}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = withAlpha(ink, axisAlpha);
        ctx.fillText("hertz", frameX + frameW * 0.5, frameY + frameH + H * 0.055);
      });

      // Layer 3 — hatch fill (shakePlot; locked with curve)
      if (envelope.length > 1) {
        withBassScale(A_PLOT, 44, () => {
          const hatch = this.ensureHatchFill();
          ctx.save();
          strokeSmoothCurve(envelope, 0, 0);
          ctx.lineTo(envelope[envelope.length - 1].x, fillFloor);
          ctx.lineTo(envelope[0].x, fillFloor);
          ctx.closePath();
          ctx.clip();

          if (hatch && hatch.complete && hatch.naturalWidth > 0) {
            // Slightly crop into the source image (zoom to center of hatch)
            const iw = hatch.naturalWidth;
            const ih = hatch.naturalHeight;
            const cropFrac = 0.07;
            const sx = iw * cropFrac;
            const sy = ih * cropFrac;
            const sw = iw * (1 - cropFrac * 2);
            const sh = ih * (1 - cropFrac * 2);
            const pad = 1;
            const dx = plotLeft - pad;
            const dy = frameY - pad;
            const dw = plotW + pad * 2;
            const dh = plotH + pad * 2;

            const alpha =
              (0.42 + energy * 0.12 + kick * 0.06 + mid * 0.04) * I;
            ctx.globalAlpha = clamp(alpha, 0.2, 0.72);
            ctx.drawImage(hatch, sx, sy, sw, sh, dx, dy, dw, dh);
            // Light multiply pass (kept subtle so it stays graphite, not black)
            ctx.globalCompositeOperation = "multiply";
            ctx.globalAlpha = 0.12 * I;
            ctx.drawImage(hatch, sx, sy, sw, sh, dx, dy, dw, dh);
            ctx.globalCompositeOperation = "source-over";
            ctx.globalAlpha = 1;

            // Soft edge crop: paper wash so hatch opacity is 0% at the very edges
            const edgeL = envelope[0].x;
            const edgeR = envelope[envelope.length - 1].x;
            const edgeW = Math.max(1, edgeR - edgeL);
            const featherX = Math.max(22, edgeW * 0.12);
            const featherY = Math.max(16, plotH * 0.09);
            const featherB = Math.max(18, plotH * 0.12);
            // Solid paper at edge (hatch fully hidden = 0% opacity), then ease in
            // Left
            const gL = ctx.createLinearGradient(edgeL, 0, edgeL + featherX, 0);
            gL.addColorStop(0, paper); // 0% hatch
            gL.addColorStop(0.2, withAlpha(paper, 0.85));
            gL.addColorStop(0.45, withAlpha(paper, 0.5));
            gL.addColorStop(0.7, withAlpha(paper, 0.2));
            gL.addColorStop(1, withAlpha(paper, 0));
            ctx.fillStyle = gL;
            ctx.fillRect(edgeL - 2, frameY - 2, featherX + 4, plotH + 4);
            // Right
            const gR = ctx.createLinearGradient(edgeR - featherX, 0, edgeR, 0);
            gR.addColorStop(0, withAlpha(paper, 0));
            gR.addColorStop(0.3, withAlpha(paper, 0.2));
            gR.addColorStop(0.55, withAlpha(paper, 0.5));
            gR.addColorStop(0.8, withAlpha(paper, 0.85));
            gR.addColorStop(1, paper); // 0% hatch
            ctx.fillStyle = gR;
            ctx.fillRect(edgeR - featherX - 2, frameY - 2, featherX + 4, plotH + 4);
            // Top of plot area
            const gT = ctx.createLinearGradient(0, frameY, 0, frameY + featherY);
            gT.addColorStop(0, paper);
            gT.addColorStop(0.25, withAlpha(paper, 0.7));
            gT.addColorStop(0.55, withAlpha(paper, 0.3));
            gT.addColorStop(1, withAlpha(paper, 0));
            ctx.fillStyle = gT;
            ctx.fillRect(edgeL - 2, frameY - 2, edgeW + 4, featherY + 4);
            // Bottom — 0% hatch at fill floor, soft rise inward
            const gB = ctx.createLinearGradient(0, fillFloor - featherB, 0, fillFloor);
            gB.addColorStop(0, withAlpha(paper, 0));
            gB.addColorStop(0.3, withAlpha(paper, 0.2));
            gB.addColorStop(0.55, withAlpha(paper, 0.5));
            gB.addColorStop(0.8, withAlpha(paper, 0.85));
            gB.addColorStop(1, paper); // 0% hatch at very bottom edge
            ctx.fillStyle = gB;
            ctx.fillRect(edgeL - 2, fillFloor - featherB - 2, edgeW + 4, featherB + 4);
          } else {
            ctx.fillStyle = withAlpha(ink, 0.08 * I);
            ctx.fillRect(plotLeft, frameY, plotW, plotH);
          }
          ctx.restore();
        });

        // Layer 4 — curve stroke: same scale + shake seed as fill so they stay locked
        withBassScale(A_PLOT, 44, () => {
          ctx.strokeStyle = withAlpha(ink, (0.24 + energy * 0.08 + kick * 0.05) * I);
          ctx.lineWidth = 1.35;
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          strokeSmoothCurve(envelope, 0, 0);
          ctx.stroke();

          ctx.strokeStyle = withAlpha(ink, 0.08 * I);
          ctx.lineWidth = 0.7;
          strokeSmoothCurve(envelope, 1.2, 1.4);
          ctx.stroke();
        });
      }

      
      // Optional extra film grain from style control (paper overlay is always on)
      if ((style.bgGrain || 0) > 0.01) {
        this.drawFilmGrain(ctx, W, H, t + 55, style.bgGrain * 0.055);
      }
    }

    /**
     * Extremely transparent paper tooth over the full frame.
     * Drawn after lyrics so texture sits on the master output.
     */
    drawPaperGrainOverlay(ctx, W, H, time) {
      const tile = this.ensureNoiseTile();
      const ox = Math.floor((time * 11) % 256);
      const oy = Math.floor((time * 17) % 256);
      ctx.save();
      const pattern = ctx.createPattern(tile, "repeat");
      if (pattern && typeof pattern.setTransform === "function") {
        try {
          pattern.setTransform(new DOMMatrix().translateSelf(-ox, -oy));
        } catch (_) {}
      }
      // Soft multiply — reads as paper fiber, not heavy film noise
      ctx.globalCompositeOperation = "multiply";
      ctx.globalAlpha = 0.035;
      ctx.fillStyle = pattern || "#c8c4bc";
      ctx.fillRect(0, 0, W, H);
      // Tiny soft-light lift so it doesn’t just muddy whites
      ctx.globalCompositeOperation = "soft-light";
      ctx.globalAlpha = 0.028;
      ctx.fillStyle = pattern || "#ddd8ce";
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    /** Pencil hatch photo used as schematic EQ fill under the spectrum curve. */
    ensureHatchFill() {
      if (this._hatchImg) return this._hatchImg;
      const img = new Image();
      img.decoding = "async";
      // Relative to /editor/ so it works on the static server
      img.src = "assets/hatch-fill.jpg";
      this._hatchImg = img;
      return img;
    }

    ensureNoiseTile() {
      if (this._noiseCanvas) return this._noiseCanvas;
      const size = 256;
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const nctx = c.getContext("2d");
      const img = nctx.createImageData(size, size);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = (Math.random() * 255) | 0;
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
      }
      nctx.putImageData(img, 0, 0);
      this._noiseCanvas = c;
      return c;
    }

    drawFilmGrain(ctx, W, H, time, alpha) {
      // Cached noise tile + slight scroll — far cheaper than per-dot loops each frame
      const tile = this.ensureNoiseTile();
      const a = alpha != null ? alpha : 0.06;
      const ox = Math.floor((time * 37) % 256);
      const oy = Math.floor((time * 53) % 256);
      ctx.save();
      ctx.globalAlpha = a;
      const pattern = ctx.createPattern(tile, "repeat");
      if (pattern && typeof pattern.setTransform === "function") {
        try {
          pattern.setTransform(new DOMMatrix().translateSelf(-ox, -oy));
        } catch (_) {}
      }
      ctx.fillStyle = pattern || "#888";
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    drawParticles(ctx, W, H, time, style) {
      ctx.save();
      for (const p of this.particles) {
        const y = (p.y + time * p.sp * 0.15) % 1.1;
        const x = p.x + Math.sin(time * 0.5 + p.ph) * 0.02;
        const px = ((x % 1) + 1) % 1 * W;
        const py = y * H;
        ctx.beginPath();
        ctx.arc(px, py, p.r * (W / 900), 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(style.accentColor || "#fff", p.a * 0.5);
        ctx.fill();
      }
      ctx.restore();
    }

    wrapText(ctx, text, maxWidth, letterSpacing, fontSize) {
      const ls = letterSpacing || 0;
      const paragraphs = String(text).split("\n");
      const lines = [];
      for (const para of paragraphs) {
        const words = para.split(/\s+/).filter(Boolean);
        if (!words.length) {
          lines.push("");
          continue;
        }
        let line = words[0];
        for (let i = 1; i < words.length; i++) {
          const test = line + " " + words[i];
          if (measureSpaced(ctx, test, ls, fontSize) <= maxWidth) {
            line = test;
          } else {
            lines.push(line);
            line = words[i];
          }
        }
        lines.push(line);
      }
      return lines;
    }

    setTypeface(ctx, style, fontSize) {
      const weight = style.fontWeight || 600;
      const family = style.fontFamily || "Outfit";
      // Edo SZ with web fallbacks
      const stack =
        family === "Edo SZ"
          ? `"Edo SZ", "Titan One", "Fredoka", system-ui, sans-serif`
          : `"${family}", system-ui, -apple-system, sans-serif`;
      ctx.font = `${weight} ${fontSize}px ${stack}`;
    }

    /**
     * Clean fade path — whole line, opacity only.
     * Whole line as one block. Opacity only. No word-track, no motion.
     * Opacity baked into fill/stroke rgba + globalAlpha (belt & suspenders).
     */
    drawLyricsFade(ctx, W, H, cue, style, time, displayText, nextStart, prevEnd) {
      const fontSize = style.fontSize || 72;
      const maxW = (W * (style.maxWidth || 78)) / 100;
      const vPos = (style.vPos != null ? style.vPos : 50) / 100;
      const align = style.align || "center";
      const textColor = style.textColor || "#ffffff";
      const glow = style.shadowStrength || 0;
      const textOutline = style.textOutline != null ? style.textOutline : 0.22;
      const lineHeightMul = style.lineHeight || 1.15;
      const letterSpacing = Number(style.letterSpacing) || 0;

      const fadeIn =
        Number.isFinite(Number(style.fadeInSec)) && Number(style.fadeInSec) > 0
          ? Number(style.fadeInSec)
          : 0.35;
      const fadeOut =
        Number.isFinite(Number(style.fadeOutSec)) && Number(style.fadeOutSec) > 0
          ? Number(style.fadeOutSec)
          : 0.4;
      const holdSec =
        style.lineHoldSec != null && Number.isFinite(Number(style.lineHoldSec))
          ? Math.max(0, Number(style.lineHoldSec))
          : 0.8;

      const opacity = lineFadeOpacity(
        time,
        cue.start,
        cue.end,
        fadeIn,
        fadeOut,
        nextStart,
        prevEnd,
        holdSec
      );
      if (opacity <= 0.001) return;

      this.setTypeface(ctx, style, fontSize);
      ctx.textBaseline = "middle";
      ctx.textAlign =
        align === "left" ? "left" : align === "right" ? "right" : "center";

      const lines = this.wrapText(ctx, displayText, maxW, letterSpacing, fontSize);
      const lineHeight = fontSize * lineHeightMul;
      const blockH = Math.max(lineHeight, lines.length * lineHeight);
      const baseY = H * vPos - blockH / 2 + lineHeight / 2;

      let originX = W / 2;
      if (align === "left") originX = (W - maxW) / 2;
      if (align === "right") originX = (W + maxW) / 2;

      let blockW = maxW * 0.7;
      if (lines.length) {
        blockW = Math.max(
          ...lines.map((ln) => measureSpaced(ctx, ln, letterSpacing, fontSize)),
          fontSize * 2
        );
      }

      // Color with baked-in opacity (doesn’t rely only on globalAlpha)
      const fillCol = withAlpha(textColor, opacity);
      const strokeCol = withAlpha(textColor, opacity * 0.55);

      ctx.save();
      ctx.translate(originX, baseY);
      ctx.globalAlpha = opacity;

      this.drawTextBackdrop(
        ctx,
        style,
        align,
        blockW,
        blockH,
        lineHeight,
        fontSize
      );

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const y = i * lineHeight;

        // Drop shadow / outline — scaled by opacity via globalAlpha
        if (style.dropShadow) {
          const strength = Math.max(8, glow || 18);
          const ox =
            style.shadowOffsetX != null
              ? Number(style.shadowOffsetX)
              : Math.max(3, fontSize * 0.045);
          const oy =
            style.shadowOffsetY != null
              ? Number(style.shadowOffsetY)
              : Math.max(4, fontSize * 0.07);
          ctx.shadowColor = style.shadowColor || "rgba(0,0,0,0.75)";
          ctx.shadowBlur = Math.max(6, strength * 0.65);
          ctx.shadowOffsetX = ox;
          ctx.shadowOffsetY = oy;
        } else if (glow > 0.5) {
          ctx.shadowColor = "rgba(0,0,0,0.5)";
          ctx.shadowBlur = Math.max(2, glow * 0.4);
          ctx.shadowOffsetY = 1;
        }

        if (textOutline > 0.01) {
          ctx.lineWidth = Math.max(1, fontSize * 0.04 * textOutline);
          ctx.strokeStyle = strokeCol;
          ctx.lineJoin = "round";
          drawSpacedText(ctx, line, 0, y, letterSpacing, "stroke", fontSize);
        }

        ctx.fillStyle = fillCol;
        drawSpacedText(ctx, line, 0, y, letterSpacing, "fill", fontSize);

        // Clear shadow so it doesn’t stack on next line
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      }

      ctx.restore();
    }

    drawLyrics(
      ctx,
      W,
      H,
      cue,
      progress,
      style,
      time,
      fillProgress,
      nextStart,
      prevEnd,
      audioIn,
      displayEndIn
    ) {
      const fontSize = style.fontSize || 72;
      const maxW = (W * (style.maxWidth || 78)) / 100;
      const vPos = (style.vPos != null ? style.vPos : 72) / 100;
      const align = style.align || "center";
      const anim = style.animation || "fade";
      const textColor = style.textColor || "#ffffff";
      const accent = style.accentColor || "#a78bfa";
      const glow = style.shadowStrength || 0;
      const textOutline = style.textOutline != null ? style.textOutline : 0.45;
      const lineHeightMul = style.lineHeight || 1.2;
      const baseLetterSpacing = Number(style.letterSpacing) || 0;
      const textTransform = style.textTransform || "none";
      const fill = fillProgress != null ? fillProgress : progress;
      const rawWords = Array.isArray(cue.words) ? cue.words : null;
      const hasWordTrack = rawWords && rawWords.length > 0;
      const words = hasWordTrack
        ? rawWords.map((w) => ({
            ...w,
            text: applyTextTransform(w.text, textTransform),
          }))
        : null;
      const displayText = applyTextTransform(cue.text, textTransform);
      const audio = audioIn || resolveAudio(time, null);
      const wordShuffle = clamp(Number(style.wordShuffle) || 0, 0, 2);
      const wordShuffleFps =
        Number.isFinite(Number(style.wordShuffleFps)) && Number(style.wordShuffleFps) > 0
          ? Number(style.wordShuffleFps)
          : 10;
      const shuffleBass = clamp(Number(audio?.bass) || 0, 0, 1);
      const shuffleKick = clamp(
        Number(audio?.kick) || Number(audio?.beat) || 0,
        0,
        1
      );
      // Effective on-screen end (sung end + hold, never past next cue)
      const holdSec =
        style.lineHoldSec != null && Number.isFinite(Number(style.lineHoldSec))
          ? Math.max(0, Number(style.lineHoldSec))
          : 0.8;
      const nextCap = Number.isFinite(Number(nextStart))
        ? Number(nextStart)
        : Infinity;
      const displayEnd =
        displayEndIn != null && Number.isFinite(Number(displayEndIn))
          ? Number(displayEndIn)
          : Math.min(Number(cue.end) + holdSec, nextCap);

      this.setTypeface(ctx, style, fontSize);
      ctx.textBaseline = "middle";
      ctx.textAlign = align === "left" ? "left" : align === "right" ? "right" : "center";

      // ── Clean fade path: whole line, opacity only ───────────────────────
      // Pre-roll in → solid body → post-roll out (next line can shove out).
      if (anim === "fade") {
        this.drawLyricsFade(
          ctx,
          W,
          H,
          cue,
          style,
          time,
          displayText,
          nextStart,
          prevEnd
        );
        return;
      }

      // Pro motions use longer, quieter enter/exit windows.
      // Exit is timed against displayEnd (sung end + hold), not raw cue.end.
      const lineDur = Math.max(0.001, cue.end - cue.start);
      const isProMotion =
        anim === "dissolve" ||
        anim === "drift" ||
        anim === "settle" ||
        anim === "tracking" ||
        anim === "cascade";
      const enterWindow = isProMotion
        ? Math.min(0.55, Math.max(0.28, lineDur * 0.28))
        : Math.min(0.35, lineDur * 0.35);
      const exitWindow = isProMotion
        ? Math.min(0.42, Math.max(0.22, lineDur * 0.22))
        : Math.min(0.28, lineDur * 0.2);

      const ageSec = time - cue.start;
      const remainSec = displayEnd - time;
      const enterT = clamp(ageSec / Math.max(0.05, enterWindow), 0, 1);
      const exitT =
        remainSec < exitWindow
          ? clamp(1 - remainSec / Math.max(0.05, exitWindow), 0, 1)
          : 0;
      const easeIn = isProMotion ? easeInOutCubic(enterT) : easeOutCubic(enterT);
      const easeOut = isProMotion ? easeInOutCubic(exitT) : exitT;

      let alpha = 1;
      let scale = 1;
      let dy = 0;
      let dx = 0;
      let blurGlow = glow;
      let letterSpacing = baseLetterSpacing;

      if (anim === "dissolve") {
        alpha = easeIn * (1 - easeOut);
        // tiny breathe so it doesn't feel static
        scale = 0.992 + 0.008 * easeIn;
      } else if (anim === "drift") {
        alpha = easeIn * (1 - easeOut);
        dy = (1 - easeOutQuart(enterT)) * fontSize * 0.18 + easeOut * fontSize * 0.08;
      } else if (anim === "settle") {
        alpha = easeIn * (1 - easeOut);
        scale = 1.045 - 0.045 * easeOutQuart(enterT);
        if (exitT > 0) scale *= 1 - easeOut * 0.02;
      } else if (anim === "tracking") {
        alpha = easeIn * (1 - easeOut);
        letterSpacing = baseLetterSpacing + (1 - easeOutQuart(enterT)) * Math.max(10, fontSize * 0.22);
      } else if (anim === "cascade") {
        // line-level fade on exit only; words handle their own entrance
        alpha = 1 - easeOut;
      } else if (anim === "rise") {
        alpha = easeOutCubic(enterT) * (1 - exitT);
        dy = (1 - easeOutCubic(enterT)) * fontSize * 0.55 + exitT * fontSize * 0.2;
      } else if (anim === "pop") {
        alpha = easeOutCubic(Math.min(1, enterT * 1.2));
        scale = 0.7 + 0.3 * easeOutBack(Math.min(1, enterT));
        if (exitT > 0) {
          alpha *= 1 - exitT;
          scale *= 1 - exitT * 0.1;
        }
      } else if (anim === "glow") {
        alpha = easeOutCubic(enterT) * (1 - exitT * 0.8);
        blurGlow = glow * (0.6 + 0.6 * Math.sin(time * 4) * 0.5 + 0.5);
        blurGlow *= 0.7 + enterT * 0.5;
      } else if (anim === "slide") {
        alpha = easeOutCubic(enterT) * (1 - exitT);
        dx = (1 - easeOutCubic(enterT)) * (align === "right" ? -80 : 80);
      } else if (anim === "karaoke" || anim === "typewriter") {
        alpha = 1;
      }

      const paintOpts = {
        lineHeight: fontSize * lineHeightMul,
        fontSize,
        textColor,
        accent,
        glow: blurGlow,
        textOutline,
        letterSpacing,
        align,
        anim,
        time,
        fill,
        cueStart: cue.start,
        enterWindow,
        dropShadow: !!style.dropShadow,
        shadowOffsetX: style.shadowOffsetX,
        shadowOffsetY: style.shadowOffsetY,
        shadowColor: style.shadowColor,
        wordShuffle,
        wordShuffleFps,
        bass: shuffleBass,
        kick: shuffleKick,
      };

      // Word-track path: layout per word so effects / cascade / karaoke can use timestamps
      // Bounce ball can also synthesize a word track from plain line text.
      const bounceOn = !!style.bounceBall;
      const ballWords =
        hasWordTrack
          ? words
          : bounceOn
            ? synthesizeWordTimes(displayText, cue.start, cue.end)
            : null;

      if (hasWordTrack || (bounceOn && ballWords && ballWords.length)) {
        const layoutWordsSrc = hasWordTrack ? words : ballWords;
        const layout = this.layoutWords(
          ctx,
          layoutWordsSrc,
          maxW,
          letterSpacing,
          fontSize
        );
        const lineHeight = paintOpts.lineHeight;
        const blockH = Math.max(1, layout.lineCount) * lineHeight;
        const baseY = H * vPos - blockH / 2 + lineHeight / 2;
        let originX = W / 2;
        if (align === "left") originX = (W - maxW) / 2;
        if (align === "right") originX = (W + maxW) / 2;
        let blockW = maxW * 0.85;
        if (layout.placed && layout.placed.length) {
          blockW = Math.max(...layout.placed.map((p) => p.rowWidth), fontSize * 2);
        }

        ctx.save();
        ctx.translate(originX + dx, baseY + dy);
        ctx.scale(scale, scale);
        ctx.globalAlpha = clamp(alpha, 0, 1);
        this.drawTextBackdrop(ctx, style, align, blockW, blockH, lineHeight, fontSize);
        this.paintWords(ctx, layout, layoutWordsSrc, paintOpts);
        if (bounceOn) {
          this.drawBounceBall(ctx, layout, layoutWordsSrc, time, {
            fontSize,
            lineHeight,
            align,
            color: style.bounceBallColor || style.accentColor || "#ef4444",
            alpha: clamp(alpha, 0, 1),
            // Local coords: screen left/right relative to text origin
            stageW: W,
            originX: originX + dx,
          });
        }
        ctx.restore();
        return;
      }

      let lines = this.wrapText(ctx, displayText, maxW, letterSpacing, fontSize);
      const lineHeight = paintOpts.lineHeight;
      const blockH = Math.max(lineHeight, lines.length * lineHeight);
      const baseY = H * vPos - blockH / 2 + lineHeight / 2;

      let originX = W / 2;
      if (align === "left") originX = (W - maxW) / 2;
      if (align === "right") originX = (W + maxW) / 2;
      let blockW = maxW * 0.7;
      if (lines.length) {
        blockW = Math.max(
          ...lines.map((ln) => measureSpaced(ctx, ln, letterSpacing, fontSize)),
          fontSize * 2
        );
      }

      ctx.save();
      ctx.translate(originX + dx, baseY + dy);
      ctx.scale(scale, scale);
      ctx.globalAlpha = clamp(alpha, 0, 1);
      this.drawTextBackdrop(ctx, style, align, blockW, blockH, lineHeight, fontSize);

      if (anim === "typewriter") {
        const full = lines.join("\n");
        const reveal = clamp(fill, 0, 1);
        const n = Math.floor(full.length * reveal);
        const shown = full.slice(0, n);
        const shownLines = shown.split("\n");
        this.paintLines(ctx, shownLines, paintOpts, null, 1);
        if (reveal < 1) {
          const last = shownLines[shownLines.length - 1] || "";
          const metricsW = measureSpaced(ctx, last, letterSpacing, fontSize);
          let caretX = 0;
          if (align === "center") caretX = metricsW / 2 + 4;
          else if (align === "right") caretX = 4;
          else caretX = metricsW + 4;
          const caretY = (shownLines.length - 1) * lineHeight;
          if (Math.floor(time * 2) % 2 === 0) {
            ctx.fillStyle = accent;
            ctx.fillRect(caretX, caretY - fontSize * 0.4, 3, fontSize * 0.8);
          }
        }
      } else if (anim === "karaoke") {
        this.paintLines(ctx, lines, paintOpts, fill, 1);
      } else if (anim === "cascade") {
        // No word timestamps: stagger by word index within the line block
        this.paintCascadePlain(ctx, lines, paintOpts, ageSec, enterWindow);
      } else if (wordShuffle > 0.001) {
        // Shuffle needs per-word draws even without cascade / word track
        this.paintCascadePlain(ctx, lines, paintOpts, ageSec, 0.001);
      } else {
        this.paintLines(ctx, lines, paintOpts, null, 1);
      }

      ctx.restore();
    }

    /**
     * Soft plate behind lyrics — section-driven (soft / pill / bar / frame).
     * Local space: y=0 is first line middle; x=0 is align anchor.
     */
    drawTextBackdrop(ctx, style, align, blockW, blockH, lineHeight, fontSize) {
      const mode = String(style.textBackdrop || "none").toLowerCase();
      // Only draw when explicitly requested — never default-on
      if (mode === "none" || mode === "" || mode === "false" || mode === "off") return;
      const op =
        style.textBackdropOpacity != null
          ? clamp(Number(style.textBackdropOpacity), 0, 1)
          : 0.32;
      const col = style.textBackdropColor || "#000000";
      const padX = fontSize * 0.55;
      const padY = fontSize * 0.4;
      const w = blockW + padX * 2;
      const h = blockH + padY * 2 - lineHeight * 0.15;
      let x = -w / 2;
      if (align === "left") x = -padX;
      else if (align === "right") x = -w + padX;
      const y = -lineHeight * 0.45 - padY * 0.35;

      ctx.save();
      ctx.globalAlpha *= op;
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 18;
      ctx.fillStyle = col;

      if (mode === "pill") {
        const r = Math.min(h / 2, 48);
        ctx.beginPath();
        roundRect(ctx, x, y, w, h, r);
        ctx.fill();
      } else if (mode === "bar") {
        ctx.fillRect(x, y + h * 0.15, w, h * 0.7);
      } else if (mode === "frame") {
        ctx.lineWidth = Math.max(1.5, fontSize * 0.03);
        ctx.strokeStyle = withAlpha(style.accentColor || "#fff", 0.55);
        ctx.shadowBlur = 0;
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = withAlpha(col, 0.35);
        ctx.fillRect(x, y, w, h);
      } else {
        // soft rounded plate
        const r = Math.min(18, h * 0.2);
        ctx.beginPath();
        roundRect(ctx, x, y, w, h, r);
        ctx.fill();
      }
      ctx.restore();
    }

    /**
     * Nursery sing-along ball — hops along word tops with a parabolic bounce.
     * Coordinates are in the same space as paintWords (origin = text block anchor).
     */
    drawBounceBall(ctx, layout, words, time, opts) {
      const fontSize = opts.fontSize || 72;
      const lineHeight = opts.lineHeight || fontSize * 1.3;
      const align = opts.align || "center";
      const color = opts.color || "#ef4444";
      const placed = layout && layout.placed;
      if (!placed || !placed.length) return;

      const r = Math.max(7, fontSize * 0.16);
      const stageW = opts.stageW != null ? opts.stageW : 1920;
      const originX = opts.originX != null ? opts.originX : stageW * 0.5;
      // Off-screen in local text space (past the canvas edges)
      const leftOff = -originX - r * 2.5;
      const rightOff = stageW - originX + r * 2.5;

      const wordTargets = placed.map((item) => {
        let rowLeft = 0;
        if (align === "center") rowLeft = -item.rowWidth / 2;
        else if (align === "right") rowLeft = -item.rowWidth;
        const cx = rowLeft + item.x + item.width * 0.5;
        // Sit just above the word top (textBaseline is middle)
        const y = item.lineIndex * lineHeight - fontSize * 0.58;
        const w = words[item.index] || {};
        const start = Number(w.start);
        const end = Number(w.end);
        return {
          x: cx,
          y,
          start: Number.isFinite(start) ? start : 0,
          end: Number.isFinite(end) ? end : 0,
        };
      });

      const first = wordTargets[0];
      const last = wordTargets[wordTargets.length - 1];
      const enterDur = 0.55;
      const exitDur = 0.6;
      // Landing times: off-left → each word start → off-right after last end
      const path = [
        {
          x: leftOff,
          y: first.y,
          t: first.start - enterDur,
        },
        ...wordTargets.map((w) => ({ x: w.x, y: w.y, t: w.start })),
        {
          x: rightOff,
          y: last.y,
          t: Math.max(last.end, last.start + 0.08) + exitDur,
        },
      ];
      // Ensure strictly increasing times for stable hops
      for (let i = 1; i < path.length; i++) {
        if (path[i].t <= path[i - 1].t) {
          path[i].t = path[i - 1].t + 0.06;
        }
      }

      // Before entrance / after exit: park off-screen
      if (time < path[0].t) {
        return; // not yet entered
      }
      if (time >= path[path.length - 1].t) {
        // already exited — don't draw (or freeze off-right briefly)
        return;
      }

      // Current hop segment: path[i] → path[i+1]
      let i = 0;
      for (let j = 0; j < path.length - 1; j++) {
        if (time >= path[j].t) i = j;
      }
      const a = path[i];
      const b = path[Math.min(i + 1, path.length - 1)];
      const hopStart = a.t;
      const hopEnd = Math.max(b.t, hopStart + 0.04);
      const u = clamp((time - hopStart) / Math.max(0.001, hopEnd - hopStart), 0, 1);

      const x = a.x + (b.x - a.x) * u;
      const baseY = a.y + (b.y - a.y) * u;
      const span = Math.hypot(b.x - a.x, b.y - a.y);
      // Bigger arc for entrance / exit spans
      const isEdge = i === 0 || i === path.length - 2;
      const bounceH = Math.max(
        fontSize * (isEdge ? 0.55 : 0.42),
        Math.min(fontSize * (isEdge ? 1.15 : 0.95), span * 0.28 + fontSize * 0.3)
      );
      const y = baseY - Math.sin(u * Math.PI) * bounceH;
      const land = Math.min(u, 1 - u);
      const squash = land < 0.12 ? 0.72 + land * 2.3 : 1;

      const ry = r * squash;
      const rx = r * (2 - squash);
      // Shadow sits near the “floor” (word-top line of the nearer landing)
      const shadowY = baseY + fontSize * 0.12;

      ctx.save();
      ctx.globalAlpha = opts.alpha != null ? opts.alpha : 1;
      // Soft shadow under the ball
      ctx.beginPath();
      ctx.ellipse(x, shadowY, rx * 0.85, ry * 0.35, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.fill();
      // Ball body
      const g = ctx.createRadialGradient(
        x - rx * 0.35,
        y - ry * 0.4,
        r * 0.1,
        x,
        y,
        r * 1.15
      );
      g.addColorStop(0, "#fff7ed");
      g.addColorStop(0.35, color);
      g.addColorStop(1, shadeHex(color, -0.28));
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, fontSize * 0.02);
      ctx.strokeStyle = "rgba(0,0,0,0.2)";
      ctx.stroke();
      // Specular highlight
      ctx.beginPath();
      ctx.ellipse(
        x - rx * 0.28,
        y - ry * 0.32,
        rx * 0.28,
        ry * 0.22,
        -0.4,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fill();
      ctx.restore();
    }

    /**
     * Pack words into wrapped rows. Returns items with local x (left edge) + lineIndex.
     */
    layoutWords(ctx, words, maxW, letterSpacing, fontSize) {
      const ls = letterSpacing || 0;
      const space = wordGap(ctx, ls, fontSize);
      const rows = [];
      let row = [];
      let rowW = 0;

      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        const text = String(w.text || "");
        const ww = measureSpaced(ctx, text, ls, fontSize);
        const need = row.length ? space + ww : ww;
        if (row.length && rowW + need > maxW) {
          rows.push({ items: row, width: rowW });
          row = [{ index: i, text, width: ww }];
          rowW = ww;
        } else {
          row.push({ index: i, text, width: ww });
          rowW += need;
        }
      }
      if (row.length) rows.push({ items: row, width: rowW });

      const placed = [];
      rows.forEach((r, li) => {
        let x = 0;
        r.items.forEach((it, j) => {
          if (j > 0) x += space;
          placed.push({
            index: it.index,
            text: it.text,
            width: it.width,
            lineIndex: li,
            x, // left edge within row
            rowWidth: r.width,
          });
          x += it.width;
        });
      });

      return { placed, lineCount: rows.length, space };
    }

    /**
     * Soft shadow + restrained outline (pro), not neon club glow.
     * decorOpts.dropShadow → true offset drop shadow (Cloud 9 style).
     */
    applyTextDecor(ctx, textColor, accent, glow, textOutline, fontSize, pro, decorOpts) {
      const px = fontSize || 64;
      const o = decorOpts || {};
      const drop = !!o.dropShadow;
      if (drop) {
        // Classic lyric drop shadow — soft black cast below-right
        const strength = Math.max(8, glow || 18);
        const ox =
          o.shadowOffsetX != null ? Number(o.shadowOffsetX) : Math.max(3, px * 0.045);
        const oy =
          o.shadowOffsetY != null ? Number(o.shadowOffsetY) : Math.max(4, px * 0.07);
        ctx.shadowColor = o.shadowColor || "rgba(0,0,0,0.72)";
        ctx.shadowBlur = Math.max(6, strength * 0.65);
        ctx.shadowOffsetX = ox;
        ctx.shadowOffsetY = oy;
      } else if (pro) {
        // soft depth shadow, muted
        ctx.shadowColor = "rgba(0,0,0,0.55)";
        ctx.shadowBlur = Math.max(4, glow * 0.85);
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = Math.max(1, px * 0.02);
      } else if (glow > 0) {
        ctx.shadowColor = withAlpha(accent, 0.85);
        ctx.shadowBlur = glow;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      } else {
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      }
      const outline = textOutline != null ? textOutline : 0.45;
      if (outline > 0.01) {
        ctx.lineWidth = Math.max(1, px * 0.035 * outline);
        ctx.strokeStyle = `rgba(0,0,0,${0.55 * outline})`;
        ctx.lineJoin = "round";
      }
      return outline;
    }

    /**
     * Draw each word. Karaoke/glow change color; pro modes keep uniform type.
     * Explicit per-word effects still fire when set.
     */
    paintWords(ctx, layout, words, opts) {
      const {
        lineHeight,
        fontSize,
        textColor,
        accent,
        glow,
        textOutline,
        letterSpacing,
        align,
        anim,
        time,
        cueStart,
        enterWindow,
      } = opts;

      const proUniform =
        anim === "dissolve" ||
        anim === "drift" ||
        anim === "settle" ||
        anim === "tracking" ||
        anim === "fade" ||
        anim === "rise" ||
        anim === "slide" ||
        anim === "cascade" ||
        anim === "typewriter";
      const nWords = Math.max(1, layout.placed.length);

      for (const item of layout.placed) {
        const word = words[item.index];
        if (!word) continue;

        const wStart = Number(word.start) || 0;
        const wEnd = Math.max(Number(word.end) || wStart + 0.05, wStart + 0.02);
        const active = time >= wStart && time < wEnd;
        const past = time >= wEnd;
        const future = time < wStart;
        const localT = active
          ? clamp((time - wStart) / Math.max(0.001, wEnd - wStart), 0, 1)
          : past
            ? 1
            : 0;

        // Typewriter: hide future words
        if (anim === "typewriter" && future) continue;

        // Position: row centered/left/right around origin (0 is align anchor)
        let rowLeft = 0;
        if (align === "center") rowLeft = -item.rowWidth / 2;
        else if (align === "right") rowLeft = -item.rowWidth;
        const left = rowLeft + item.x;
        const cx = left + item.width / 2;
        const y = item.lineIndex * lineHeight;

        let fillCol = textColor;
        let wordAlpha = 1;
        let wordGlow = proUniform ? glow * 0.5 : glow * 0.35;

        if (anim === "karaoke" || anim === "glow") {
          if (future) {
            fillCol = withAlpha(textColor, 0.32);
            wordGlow = 0;
          } else if (active) {
            fillCol = accent;
            wordGlow = glow;
          } else {
            fillCol = textColor;
            wordGlow = glow * 0.4;
          }
        } else if (anim === "cascade") {
          // Staggered opacity by word start (or index fallback) — same color
          const staggerStart =
            Number.isFinite(wStart) && wStart > 0
              ? wStart
              : (cueStart || 0) + (item.index / nWords) * (enterWindow || 0.4);
          const fadeDur = 0.28;
          wordAlpha = clamp((time - staggerStart) / fadeDur, 0, 1);
          wordAlpha = easeOutCubic(wordAlpha);
          fillCol = textColor;
          wordGlow = glow * 0.45;
        }
        // Pro uniform modes: NEVER auto-recolor the active word (was forcing karaoke look)

        // Effect transforms (only while this word's timestamp is active)
        let ex = 0;
        let ey = 0;
        let es = 1;
        let er = 0;
        let esx = 1;
        let esy = 1;
        const effect = word.effect || "none";

        if (active && effect && effect !== "none") {
          const hit = easeOutCubic(Math.min(1, localT / 0.25)); // attack
          if (effect === "highlight") {
            fillCol = accent;
            wordGlow = Math.max(glow, 16);
          } else if (effect === "pop") {
            es = 0.75 + 0.35 * easeOutBack(Math.min(1, localT / 0.35));
            fillCol = accent;
            wordGlow = glow + 10;
          } else if (effect === "bounce") {
            ey = -Math.sin(localT * Math.PI) * fontSize * 0.28;
            fillCol = accent;
          } else if (effect === "glow") {
            wordGlow = glow * (1.2 + Math.sin(time * 14) * 0.5 + 0.5);
            fillCol = accent;
          } else if (effect === "shake") {
            ex = Math.sin(time * 48) * fontSize * 0.06;
            fillCol = accent;
          } else if (effect === "flash") {
            wordAlpha = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time * 30));
            fillCol = accent;
          } else if (effect === "rise") {
            ey = (1 - hit) * fontSize * 0.45;
            wordAlpha = 0.4 + 0.6 * hit;
            fillCol = accent;
          } else if (effect === "spin") {
            er = (1 - hit) * 0.45 * (localT < 0.5 ? 1 : -0.2);
            es = 0.9 + 0.15 * hit;
            fillCol = accent;
          } else if (effect === "stretch") {
            esx = 1 + Math.sin(localT * Math.PI) * 0.35;
            esy = 1 - Math.sin(localT * Math.PI) * 0.12;
            fillCol = accent;
          } else if (effect === "stamp") {
            es = 1.35 - 0.35 * easeOutCubic(Math.min(1, localT / 0.2));
            ey = (1 - hit) * fontSize * 0.2;
            fillCol = accent;
            wordGlow = glow + 8;
          } else if (effect === "underline") {
            fillCol = accent;
            wordGlow = glow;
          }
        }

        // Bass-triggered stop-motion word shuffle (independent pose per word)
        const shuf = wordShufflePose(
          item.index,
          time,
          opts.bass,
          opts.kick,
          fontSize,
          opts.wordShuffle,
          opts.wordShuffleFps
        );
        ex += shuf.x;
        ey += shuf.y;
        er += shuf.r;

        if (wordAlpha <= 0.001) continue;

        ctx.save();
        ctx.translate(cx + ex, y + ey);
        ctx.rotate(er);
        ctx.scale(es * esx, es * esy);
        ctx.globalAlpha *= wordAlpha;
        ctx.textAlign = "center";

        const decorOpts = {
          dropShadow: !!opts.dropShadow,
          shadowOffsetX: opts.shadowOffsetX,
          shadowOffsetY: opts.shadowOffsetY,
          shadowColor: opts.shadowColor,
        };
        const outline = this.applyTextDecor(
          ctx,
          textColor,
          accent,
          wordGlow,
          textOutline,
          fontSize,
          proUniform,
          decorOpts
        );
        if (outline > 0.01) {
          drawSpacedText(ctx, item.text, 0, 0, letterSpacing, "stroke", fontSize);
        }
        // Soften glow bleed on fill core for pro — keep full drop shadow when enabled
        if (proUniform && !opts.dropShadow) {
          ctx.shadowBlur = Math.max(2, wordGlow * 0.35);
          ctx.shadowColor = "rgba(0,0,0,0.4)";
        }
        ctx.fillStyle = fillCol;
        drawSpacedText(ctx, item.text, 0, 0, letterSpacing, "fill", fontSize);

        if (active && effect === "underline") {
          ctx.shadowBlur = 0;
          ctx.fillStyle = accent;
          const uw = item.width * 0.95;
          ctx.fillRect(-uw / 2, fontSize * 0.42, uw, Math.max(3, fontSize * 0.06));
        }

        ctx.restore();
      }
    }

    /** Cascade without word timestamps: stagger by word tokens on each line. */
    paintCascadePlain(ctx, lines, opts, ageSec, enterWindow) {
      const { lineHeight, textColor, accent, glow, textOutline, letterSpacing, align, fontSize } =
        opts;
      const tokens = [];
      lines.forEach((line, li) => {
        const parts = String(line).split(/(\s+)/);
        let built = "";
        parts.forEach((p) => {
          if (!p) return;
          if (/^\s+$/.test(p)) {
            built += p;
            return;
          }
          tokens.push({ text: p, lineIndex: li, before: built });
          built += p;
        });
      });
      const n = Math.max(1, tokens.length);
      const window = Math.max(0.2, enterWindow || 0.4);

      tokens.forEach((tok, i) => {
        const t0 = (i / n) * window * 0.85;
        // enterWindow ~0 → all words fully visible (shuffle-only path)
        const a =
          window <= 0.01
            ? 1
            : easeOutCubic(clamp((ageSec - t0) / 0.22, 0, 1));
        if (a <= 0.001) return;
        const y = tok.lineIndex * lineHeight;
        const line = lines[tok.lineIndex] || "";
        const fullW = measureSpaced(ctx, line, letterSpacing, fontSize);
        const beforeW = measureSpaced(ctx, tok.before, letterSpacing, fontSize);
        const wordW = measureSpaced(ctx, tok.text, letterSpacing, fontSize);
        let left = 0;
        if (align === "center") left = -fullW / 2;
        else if (align === "right") left = -fullW;
        const cx = left + beforeW + wordW / 2;

        // Independent stop-motion pose per word (bass-driven)
        const shuf = wordShufflePose(
          i,
          opts.time || 0,
          opts.bass,
          opts.kick,
          fontSize,
          opts.wordShuffle,
          opts.wordShuffleFps
        );

        ctx.save();
        ctx.translate(cx + shuf.x, y + shuf.y);
        ctx.rotate(shuf.r);
        ctx.globalAlpha *= a;
        ctx.textAlign = "center";
        const decorOpts = {
          dropShadow: !!opts.dropShadow,
          shadowOffsetX: opts.shadowOffsetX,
          shadowOffsetY: opts.shadowOffsetY,
          shadowColor: opts.shadowColor,
        };
        const outline = this.applyTextDecor(
          ctx,
          textColor,
          accent,
          glow * 0.5,
          textOutline,
          fontSize,
          true,
          decorOpts
        );
        if (outline > 0.01) {
          drawSpacedText(ctx, tok.text, 0, 0, letterSpacing, "stroke", fontSize);
        }
        if (!opts.dropShadow) {
          ctx.shadowBlur = Math.max(2, glow * 0.3);
        }
        ctx.fillStyle = textColor;
        drawSpacedText(ctx, tok.text, 0, 0, letterSpacing, "fill", fontSize);
        ctx.restore();
      });
    }

    paintLines(ctx, lines, opts, karaokeProgress, alphaMul) {
      const {
        lineHeight,
        textColor,
        accent,
        glow,
        textOutline,
        letterSpacing,
        align,
        fontSize,
        anim,
      } = opts;
      const proUniform =
        anim === "dissolve" ||
        anim === "drift" ||
        anim === "settle" ||
        anim === "tracking" ||
        anim === "fade" ||
        anim === "rise" ||
        anim === "slide" ||
        anim === "cascade" ||
        anim === "typewriter";

      ctx.save();
      ctx.globalAlpha *= alphaMul;

      let totalChars = 0;
      if (karaokeProgress != null) {
        totalChars = lines.reduce((s, l) => s + l.length, 0) || 1;
      }
      let charCursor = 0;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const y = i * lineHeight;

        if (karaokeProgress == null) {
          const decorOpts = {
            dropShadow: !!opts.dropShadow,
            shadowOffsetX: opts.shadowOffsetX,
            shadowOffsetY: opts.shadowOffsetY,
            shadowColor: opts.shadowColor,
          };
          const outline = this.applyTextDecor(
            ctx,
            textColor,
            accent,
            glow,
            textOutline,
            fontSize,
            proUniform,
            decorOpts
          );
          if (outline > 0.01) {
            drawSpacedText(ctx, line, 0, y, letterSpacing, "stroke", fontSize);
          }
          if (proUniform && !opts.dropShadow) {
            ctx.shadowBlur = Math.max(2, glow * 0.35);
            ctx.shadowColor = "rgba(0,0,0,0.4)";
            ctx.shadowOffsetY = 1;
          }
          ctx.fillStyle = textColor;
          drawSpacedText(ctx, line, 0, y, letterSpacing, "fill", fontSize);
        } else {
          // Karaoke progressive fill
          ctx.shadowBlur = glow * 0.3;
          ctx.shadowColor = withAlpha(accent, 0.4);
          ctx.fillStyle = withAlpha(textColor, 0.35);
          drawSpacedText(ctx, line, 0, y, letterSpacing, "fill", fontSize);

          const filledChars = karaokeProgress * totalChars;
          const lineStart = charCursor;
          const lineEnd = charCursor + line.length;
          charCursor = lineEnd;

          if (filledChars <= lineStart) continue;

          const localFill = clamp(filledChars - lineStart, 0, line.length);
          const partial = line.slice(0, Math.ceil(localFill));
          const fullW = measureSpaced(ctx, line, letterSpacing, fontSize);
          const partW = measureSpaced(ctx, partial, letterSpacing, fontSize);

          let left = 0;
          if (align === "center") left = -fullW / 2;
          else if (align === "right") left = -fullW;

          ctx.save();
          ctx.beginPath();
          ctx.rect(left - 2, y - lineHeight * 0.55, partW + 4, lineHeight * 1.1);
          ctx.clip();
          ctx.shadowColor = withAlpha(accent, 0.9);
          ctx.shadowBlur = glow;
          ctx.fillStyle = accent;
          drawSpacedText(ctx, line, 0, y, letterSpacing, "fill", fontSize);
          ctx.shadowBlur = 0;
          ctx.fillStyle = textColor;
          ctx.globalAlpha *= 0.95;
          drawSpacedText(ctx, line, 0, y, letterSpacing, "fill", fontSize);
          ctx.restore();
        }
      }
      ctx.restore();
    }

    drawProgress(ctx, W, H, p, style) {
      const h = Math.max(4, H * 0.006);
      const y = H - h - H * 0.02;
      const pad = W * 0.04;
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      roundRect(ctx, pad, y, W - pad * 2, h, h / 2);
      ctx.fill();
      const w = (W - pad * 2) * clamp(p, 0, 1);
      const g = ctx.createLinearGradient(pad, 0, pad + w, 0);
      g.addColorStop(0, style.accentColor || "#a78bfa");
      g.addColorStop(1, style.textColor || "#fff");
      ctx.fillStyle = g;
      ctx.beginPath();
      roundRect(ctx, pad, y, Math.max(h, w), h, h / 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  global.LyricRenderer = LyricRenderer;
  global.LyricPresets = PRESETS;
  global.LyricAnimations = ANIMATIONS;
  global.LyricBackgrounds = BACKGROUNDS;
  global.LyricWordEffects = WORD_EFFECTS;
  global.LyricSectionLooks = SECTION_LOOKS;
  global.LyricApplySectionLooks = APPLY_SECTION_LOOKS;
})(typeof window !== "undefined" ? window : globalThis);
