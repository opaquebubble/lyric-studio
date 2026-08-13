/**
 * Studio host — plugs transcription module into video editor module.
 *
 * Drop MP3 → dual transcript (lines + words) → structure labels (LLM/heuristic)
 * → video editor opens preloaded with tracks, audio, and section effects.
 */
(function () {
  "use strict";

  const moduleTranscribe = document.getElementById("module-transcribe");
  const moduleVideo = document.getElementById("module-video");
  const videoFrame = document.getElementById("videoFrame");
  const backToTranscribe = document.getElementById("backToTranscribe");
  const openVideoBtn = document.getElementById("openVideoBtn");
  const reopenVideoBtn = document.getElementById("reopenVideoBtn");
  const structurePanel = document.getElementById("structurePanel");
  const structureList = document.getElementById("structureList");
  const structureStatus = document.getElementById("structureStatus");
  const structureSource = document.getElementById("structureSource");
  const structureContinueBtn = document.getElementById("structureContinueBtn");
  const structureHeuristicBtn = document.getElementById("structureHeuristicBtn");
  const structureRerunBtn = document.getElementById("structureRerunBtn");
  const structureSkipBtn = document.getElementById("structureSkipBtn");

  /** @type {{ lines: any[], projectName: string, audioFile: File|null, audioUrl: string|null, sections?: any[] } | null} */
  let pendingProject = null;
  let frameReady = false;
  let frameLoadPromise = null;
  let openInFlight = null;
  /** @type {any[]} */
  let draftSections = [];

  function showTranscribe() {
    moduleVideo.classList.add("hidden");
    moduleTranscribe.classList.remove("hidden");
    document.body.classList.remove("studio-video-active");
    hideStructurePanel();
  }

  function showVideo() {
    moduleTranscribe.classList.add("hidden");
    moduleVideo.classList.remove("hidden");
    document.body.classList.add("studio-video-active");
  }

  function getApi() {
    try {
      return (
        videoFrame.contentWindow &&
        videoFrame.contentWindow.LyricCanvas
      );
    } catch (_) {
      return null;
    }
  }

  function ensureEditorFrame() {
    if (frameLoadPromise) return frameLoadPromise;

    frameLoadPromise = new Promise((resolve) => {
      const existing = getApi();
      if (existing && existing.ready) {
        frameReady = true;
        resolve(existing);
        return;
      }

      const finish = () => {
        const api = getApi();
        if (api && (api.ready || typeof api.openFromTranscript === "function")) {
          frameReady = true;
          resolve(api);
          return true;
        }
        return false;
      };

      const onMessage = (ev) => {
        if (ev.data && ev.data.type === "lyric-canvas:ready") {
          if (finish()) {
            window.removeEventListener("message", onMessage);
          }
        }
      };
      window.addEventListener("message", onMessage);

      const onLoad = () => {
        // Poll briefly for LyricCanvas export
        let tries = 0;
        const tick = () => {
          if (finish()) {
            window.removeEventListener("message", onMessage);
            return;
          }
          tries += 1;
          if (tries > 50) {
            window.removeEventListener("message", onMessage);
            resolve(getApi());
            return;
          }
          setTimeout(tick, 50);
        };
        tick();
      };

      videoFrame.addEventListener("load", onLoad, { once: true });
      if (!videoFrame.getAttribute("src") || videoFrame.src === "about:blank") {
        videoFrame.src = "editor/index.html";
      } else if (videoFrame.contentDocument && videoFrame.contentDocument.readyState === "complete") {
        onLoad();
      }
    });

    return frameLoadPromise;
  }

  function snapshotLinesFromDom() {
    if (typeof window.readLinesFromDom === "function") {
      try {
        window.readLinesFromDom();
      } catch (_) {}
    }
    if (!Array.isArray(window.lines) || !window.lines.length) return null;
    return window.lines.map((l) => ({
      text: l.text || "",
      start: l.start,
      end: l.end,
      words: (l.words || []).map((w) => ({
        text: w.text,
        start: w.start,
        end: w.end,
      })),
    }));
  }

  function showStructurePanel() {
    if (structurePanel) structurePanel.classList.remove("hidden");
  }

  function hideStructurePanel() {
    if (structurePanel) structurePanel.classList.add("hidden");
  }

  function renderStructureList() {
    if (!structureList) return;
    structureList.innerHTML = "";
    const labels =
      (globalThis.LyricStructure && LyricStructure.LABELS) || [
        "intro",
        "verse",
        "prechorus",
        "chorus",
        "hook",
        "bridge",
        "outro",
      ];

    draftSections.forEach((sec, idx) => {
      const row = document.createElement("div");
      row.className = "structure-row";

      const labelSel = document.createElement("select");
      labels.forEach((lab) => {
        const opt = document.createElement("option");
        opt.value = lab;
        opt.textContent = lab;
        if (lab === sec.label) opt.selected = true;
        labelSel.appendChild(opt);
      });
      labelSel.addEventListener("change", () => {
        draftSections[idx].label = labelSel.value;
      });

      const startIn = document.createElement("input");
      startIn.type = "number";
      startIn.step = "0.1";
      startIn.min = "0";
      startIn.value = String(sec.start);
      startIn.title = "Start (seconds)";
      startIn.addEventListener("change", () => {
        draftSections[idx].start = Math.max(0, +startIn.value || 0);
      });

      const endIn = document.createElement("input");
      endIn.type = "number";
      endIn.step = "0.1";
      endIn.min = "0";
      endIn.value = String(sec.end);
      endIn.title = "End (seconds)";
      endIn.addEventListener("change", () => {
        draftSections[idx].end = Math.max(0, +endIn.value || 0);
      });

      const meta = document.createElement("span");
      meta.className = "sec-label-pill";
      meta.textContent =
        (LyricStructure && LyricStructure.formatTime
          ? LyricStructure.formatTime(sec.start) +
            "–" +
            LyricStructure.formatTime(sec.end)
          : sec.start + "–" + sec.end);

      row.appendChild(labelSel);
      row.appendChild(startIn);
      row.appendChild(endIn);
      row.appendChild(meta);
      structureList.appendChild(row);
    });

    if (structureContinueBtn) {
      structureContinueBtn.disabled = !draftSections.length;
    }
  }

  async function runStructureAnalysis(opts) {
    const options = opts || {};
    if (!pendingProject || !pendingProject.lines || !pendingProject.lines.length) {
      alert("No lyrics to analyze.");
      return;
    }
    showStructurePanel();
    if (structureStatus) {
      structureStatus.textContent = options.forceHeuristic
        ? "Running local structure analysis…"
        : "Labeling song sections (free LLM / local fallback)…";
    }
    if (structureContinueBtn) structureContinueBtn.disabled = true;
    if (structureSource) structureSource.textContent = "…";

    let result;
    if (globalThis.LyricStructure && LyricStructure.analyzeStructure) {
      result = await LyricStructure.analyzeStructure(pendingProject.lines, {
        title: pendingProject.projectName,
        forceHeuristic: !!options.forceHeuristic,
      });
    } else {
      result = { sections: [], source: "none", note: "Structure module missing" };
    }

    draftSections = (result.sections || []).map((s, i) => ({
      id: s.id || "sec-" + (i + 1),
      label: s.label || "verse",
      start: Number(s.start) || 0,
      end: Number(s.end) || 0,
      confidence: s.confidence,
    }));
    pendingProject.sections = draftSections;

    if (structureStatus) {
      structureStatus.textContent =
        (result.note || "Ready") +
        (draftSections.length
          ? ` · ${draftSections.length} section${draftSections.length === 1 ? "" : "s"}`
          : "");
    }
    if (structureSource) {
      structureSource.textContent = result.source || "heuristic";
    }
    renderStructureList();
  }

  async function openVideoEditor(fromDom) {
    if (openInFlight) return openInFlight;

    openInFlight = (async () => {
      let linesPayload = pendingProject && pendingProject.lines;
      let projectName =
        (pendingProject && pendingProject.projectName) || "Untitled";

      if (fromDom) {
        const fromEditor = snapshotLinesFromDom();
        if (fromEditor && fromEditor.length) linesPayload = fromEditor;
      }

      if (!linesPayload || !linesPayload.length) {
        alert("No lyrics to send to the video editor yet.");
        return;
      }

      // Ensure audio blob URL exists for the iframe
      if (pendingProject && pendingProject.audioFile && !pendingProject.audioUrl) {
        pendingProject.audioUrl = URL.createObjectURL(pendingProject.audioFile);
      }

      const sections =
        draftSections.length
          ? draftSections
          : (pendingProject && pendingProject.sections) || [];

      showVideo();
      const api = await ensureEditorFrame();
      if (!api || typeof api.openFromTranscript !== "function") {
        alert("Video editor module failed to load. Try refresh.");
        showTranscribe();
        return;
      }

      const payload = {
        lines: linesPayload,
        projectName,
        dual: true,
        format: "dual",
        audioUrl: (pendingProject && pendingProject.audioUrl) || null,
        sections,
      };

      try {
        api.openFromTranscript(payload);
      } catch (err) {
        console.warn("direct openFromTranscript failed, postMessage", err);
        videoFrame.contentWindow.postMessage(
          { type: "lyric-canvas:open", payload },
          "*"
        );
      }

      if (fromDom && linesPayload) {
        pendingProject = pendingProject || {
          projectName,
          audioFile: null,
          audioUrl: null,
        };
        pendingProject.lines = linesPayload;
        pendingProject.projectName = projectName;
        pendingProject.sections = sections;
      }
    })();

    try {
      await openInFlight;
    } finally {
      openInFlight = null;
    }
  }

  /**
   * Start structure labeling (does not open the editor yet).
   */
  async function beginStructureFlow(fromDom) {
    if (fromDom) {
      const fromEditor = snapshotLinesFromDom();
      if (fromEditor && fromEditor.length) {
        pendingProject = pendingProject || {
          projectName: "Untitled",
          audioFile: null,
          audioUrl: null,
        };
        pendingProject.lines = fromEditor;
      }
    }
    if (!pendingProject || !pendingProject.lines || !pendingProject.lines.length) {
      alert("No lyrics to send to the video editor yet.");
      return;
    }
    await runStructureAnalysis({ forceHeuristic: false });
  }

  /**
   * Called from transcription module when dual pipeline finishes.
   */
  window.Studio = {
    /**
     * @param {{ lines: any[], filename?: string, sourceName?: string, audioFile?: File|null }} data
     */
    onTranscriptReady(data) {
      const lines = (data.lines || []).map((l) => ({
        text: l.text || "",
        start: l.start,
        end: l.end,
        words: (l.words || []).map((w) => ({
          text: w.text,
          start: w.start,
          end: w.end,
        })),
      }));

      if (pendingProject && pendingProject.audioUrl) {
        try {
          URL.revokeObjectURL(pendingProject.audioUrl);
        } catch (_) {}
      }

      const audioFile = data.audioFile || null;
      const audioUrl = audioFile ? URL.createObjectURL(audioFile) : null;

      pendingProject = {
        lines,
        projectName:
          data.filename ||
          (data.sourceName || "track").replace(/\.[^.]+$/, "") ||
          "Untitled",
        audioFile,
        audioUrl,
        sections: [],
      };
      draftSections = [];

      // Warm editor in background; structure step first
      ensureEditorFrame().catch(() => {});
      runStructureAnalysis({ forceHeuristic: false });
    },

    openVideoEditor,
    beginStructureFlow,
    showTranscribe,
    getPending: () => pendingProject,

    /**
     * Open a saved Visual Lyric Studio project (.vls) in the video editor.
     * @param {File} file
     */
    async openVlsProject(file) {
      if (!file) return;
      showVideo();
      const api = await ensureEditorFrame();
      if (!api || typeof api.loadVlsFile !== "function") {
        alert("Video editor module failed to load. Try refresh.");
        showTranscribe();
        return;
      }
      try {
        await api.loadVlsFile(file);
      } catch (err) {
        console.error(err);
        alert(err.message || String(err) || "Could not open .vls project");
        showTranscribe();
      }
    },
  };

  // Structure UI actions
  if (structureContinueBtn) {
    structureContinueBtn.addEventListener("click", () => {
      if (pendingProject) pendingProject.sections = draftSections.slice();
      openVideoEditor(false);
    });
  }
  if (structureSkipBtn) {
    structureSkipBtn.addEventListener("click", () => {
      draftSections = [];
      if (pendingProject) pendingProject.sections = [];
      openVideoEditor(false);
    });
  }
  if (structureHeuristicBtn) {
    structureHeuristicBtn.addEventListener("click", () =>
      runStructureAnalysis({ forceHeuristic: true })
    );
  }
  if (structureRerunBtn) {
    structureRerunBtn.addEventListener("click", () =>
      runStructureAnalysis({ forceHeuristic: false })
    );
  }

  if (openVideoBtn) {
    openVideoBtn.addEventListener("click", () => beginStructureFlow(true));
  }
  if (reopenVideoBtn) {
    reopenVideoBtn.addEventListener("click", () => beginStructureFlow(true));
  }
  if (backToTranscribe) {
    backToTranscribe.addEventListener("click", () => showTranscribe());
  }

  // Preload video module so handoff after transcription is instant
  if (videoFrame) {
    videoFrame.src = "editor/index.html";
    ensureEditorFrame().catch(() => {});
  }
})();
