/**
 * Manages the Section 1 Spline 3D scene embed with automatic mobile,
 * reduced-motion, sample-visual, and WebGL fallback behavior.
 */
(function () {
  window.COETracker = window.COETracker || {};

  let viewerScriptPromise = null;
  let activeUrl = "";

  function loadSplineViewerScript() {
    if (window.customElements && window.customElements.get("spline-viewer")) {
      return Promise.resolve();
    }
    if (viewerScriptPromise) {
      return viewerScriptPromise;
    }

    viewerScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.type = "module";
      script.src = window.COE_CONFIG.SPLINE_VIEWER_CDN;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Failed to load @splinetool/viewer"));
      document.head.appendChild(script);
    });

    return viewerScriptPromise;
  }

  function supportsWebGL() {
    try {
      const canvas = document.createElement("canvas");
      return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
    } catch (_) {
      return false;
    }
  }

  function resolveInitialSplineUrl() {
    const params = new URLSearchParams(window.location.search);
    const paramUrl = params.get("spline");
    if (paramUrl && paramUrl.trim()) {
      return paramUrl.trim();
    }
    return (window.COE_CONFIG.SPLINE_SCENE_URL || "").trim();
  }

  function setFallbackUI(reasonText, modeTag, isStaticWarning) {
    const stage = document.getElementById("spline-stage");
    const mount = document.getElementById("spline-mount");
    const fallback = document.getElementById("spline-fallback");
    const statusText = document.getElementById("spline-status-text");
    const modeTagEl = document.getElementById("spline-mode-tag");
    const captionEl = document.getElementById("spline-fallback-caption");
    const dot = stage ? stage.querySelector(".status-dot") : null;

    if (!stage || !mount || !fallback) return;

    stage.dataset.mode = "fallback";
    mount.innerHTML = "";
    mount.classList.add("spline-stage-hidden");
    fallback.classList.remove("spline-stage-hidden");

    if (statusText) statusText.textContent = reasonText;
    if (modeTagEl) modeTagEl.textContent = modeTag;
    if (dot) dot.classList.toggle("is-static", Boolean(isStaticWarning));

    if (captionEl) {
      if (!activeUrl) {
        captionEl.innerHTML =
          'Sample data / visual for the 3D slot. Set <code>SPLINE_SCENE_URL</code> in <code>js/config.js</code> or use <strong>Configure Spline Scene</strong>.';
      } else {
        captionEl.textContent = reasonText + " — showing static SVG fallback.";
      }
    }
  }

  async function mountSplineScene(url, env) {
    const stage = document.getElementById("spline-stage");
    const mount = document.getElementById("spline-mount");
    const fallback = document.getElementById("spline-fallback");
    const statusText = document.getElementById("spline-status-text");
    const modeTagEl = document.getElementById("spline-mode-tag");
    const dot = stage ? stage.querySelector(".status-dot") : null;

    if (!stage || !mount || !fallback) return;

    activeUrl = (url || "").trim();

    if (env.reduceMotion) {
      setFallbackUI("Reduced Motion Active", "REDUCED MOTION FALLBACK", true);
      return;
    }

    if (env.isMobile) {
      setFallbackUI("Mobile Viewport (<768px)", "MOBILE FALLBACK", true);
      return;
    }

    if (!activeUrl) {
      setFallbackUI("Sample 3D Stage", "SAMPLE DATA · STATIC", true);
      return;
    }

    if (!supportsWebGL()) {
      setFallbackUI("WebGL Unavailable", "WEBGL FALLBACK", true);
      return;
    }

    try {
      if (statusText) statusText.textContent = "Loading Spline 3D Scene...";
      if (modeTagEl) modeTagEl.textContent = "SPLINE WEBGL";
      if (dot) dot.classList.remove("is-static");

      await loadSplineViewerScript();

      mount.innerHTML = "";
      const viewer = document.createElement("spline-viewer");
      viewer.setAttribute("url", activeUrl);
      viewer.setAttribute("loading-anim-type", "spinner-small-dark");

      let settled = false;
      const loadTimeout = window.setTimeout(() => {
        if (!settled) {
          setFallbackUI("Spline Scene Timed Out", "TIMEOUT FALLBACK", true);
        }
      }, 12000);

      viewer.addEventListener("load-complete", () => {
        settled = true;
        window.clearTimeout(loadTimeout);
        stage.dataset.mode = "spline";
        fallback.classList.add("spline-stage-hidden");
        mount.classList.remove("spline-stage-hidden");
        if (statusText) statusText.textContent = "Spline 3D Live";
        if (modeTagEl) modeTagEl.textContent = "INTERACTIVE 3D";
      });

      viewer.addEventListener("error", () => {
        settled = true;
        window.clearTimeout(loadTimeout);
        setFallbackUI("Spline Scene Failed to Load", "ERROR FALLBACK", true);
      });

      mount.classList.remove("spline-stage-hidden");
      mount.appendChild(viewer);
    } catch (_) {
      setFallbackUI("Spline Viewer Offline", "OFFLINE FALLBACK", true);
    }
  }

  function initSplineControls(getEnv) {
    const toggleBtn = document.getElementById("toggle-spline-config-btn");
    const drawer = document.getElementById("spline-config-drawer");
    const urlInput = document.getElementById("spline-url-input");
    const applyBtn = document.getElementById("apply-spline-url-btn");
    const clearBtn = document.getElementById("clear-spline-url-btn");

    const initial = resolveInitialSplineUrl();
    activeUrl = initial;
    if (urlInput && initial) {
      urlInput.value = initial;
    }

    if (toggleBtn && drawer) {
      toggleBtn.addEventListener("click", () => {
        const isHidden = drawer.hasAttribute("hidden");
        if (isHidden) {
          drawer.removeAttribute("hidden");
          toggleBtn.setAttribute("aria-expanded", "true");
        } else {
          drawer.setAttribute("hidden", "");
          toggleBtn.setAttribute("aria-expanded", "false");
        }
      });
    }

    if (applyBtn && urlInput) {
      applyBtn.addEventListener("click", () => {
        mountSplineScene(urlInput.value, getEnv());
      });
    }

    if (clearBtn && urlInput) {
      clearBtn.addEventListener("click", () => {
        urlInput.value = "";
        mountSplineScene(window.COE_CONFIG.SPLINE_SCENE_URL || "", getEnv());
      });
    }
  }

  window.COETracker.spline = {
    resolveInitialSplineUrl,
    mountSplineScene,
    initSplineControls,
    getActiveUrl: () => activeUrl
  };
})();
