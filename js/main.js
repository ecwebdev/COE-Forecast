/**
 * Application entry point: coordinates environment detection, CSV loading,
 * 6-section rendering, Spline scene mounting, and motion/mobile fallbacks.
 */
(function () {
  let manualReduceMotion = null; // null = follow OS preference; true/false = user override

  function getEnvironment() {
    const bp = window.COE_CONFIG.MOBILE_BREAKPOINT_PX || 768;
    const isMobile = window.matchMedia("(max-width: " + (bp - 1) + "px)").matches;
    const osReduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reduceMotion = manualReduceMotion !== null ? manualReduceMotion : osReduce;
    return { isMobile, osReduce, reduceMotion };
  }

  function syncRuntimeBadges(env) {
    document.documentElement.classList.toggle("is-reduced-motion", env.reduceMotion);

    const toggleBtn = document.getElementById("motion-toggle-btn");
    const toggleLabel = document.getElementById("motion-toggle-label");
    const motionDot = document.getElementById("motion-status-dot");
    const runtimePill = document.getElementById("runtime-mode-pill");

    if (toggleBtn) {
      toggleBtn.setAttribute("aria-pressed", env.reduceMotion ? "true" : "false");
    }
    if (toggleLabel) {
      if (manualReduceMotion === null) {
        toggleLabel.textContent = env.reduceMotion ? "Motion: Reduced (OS)" : "Motion: Auto";
      } else {
        toggleLabel.textContent = env.reduceMotion ? "Motion: Reduced" : "Motion: Full";
      }
    }
    if (motionDot) {
      motionDot.classList.toggle("is-static", env.reduceMotion || env.isMobile);
    }

    if (runtimePill) {
      if (env.reduceMotion) {
        runtimePill.textContent = "FALLBACK: REDUCED MOTION";
      } else if (env.isMobile) {
        runtimePill.textContent = "FALLBACK: MOBILE STATIC";
      } else {
        runtimePill.textContent = "DESKTOP · GSAP + SPLINE READY";
      }
    }
  }

  function refreshAdaptiveSystems() {
    const env = getEnvironment();
    syncRuntimeBadges(env);

    const spline = window.COETracker.spline;
    const url = spline.getActiveUrl() || spline.resolveInitialSplineUrl();
    spline.mountSplineScene(url, env);
    window.COETracker.motion.initScrollMotion(env);
  }

  async function bootstrap() {
    const env = getEnvironment();
    syncRuntimeBadges(env);

    window.COETracker.spline.initSplineControls(getEnvironment);

    try {
      const data = await window.COETracker.csv.loadOfficialResults();
      window.COETracker.charts.renderHeroTicker(data);
      window.COETracker.charts.renderCategorySection(data);
      window.COETracker.charts.renderHistoryChart(data);
      window.COETracker.charts.renderQuotaSection(data);
      window.COETracker.charts.renderArchiveSection(data);
      window.COETracker.forecast.initForecast(data);
    } catch (err) {
      console.error("Failed to load data/coe_results.csv:", err);
    }

    refreshAdaptiveSystems();

    const mobileQuery = window.matchMedia("(max-width: " + ((window.COE_CONFIG.MOBILE_BREAKPOINT_PX || 768) - 1) + "px)");
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    if (mobileQuery.addEventListener) {
      mobileQuery.addEventListener("change", refreshAdaptiveSystems);
    }
    if (motionQuery.addEventListener) {
      motionQuery.addEventListener("change", refreshAdaptiveSystems);
    }

    const motionBtn = document.getElementById("motion-toggle-btn");
    if (motionBtn) {
      motionBtn.addEventListener("click", () => {
        const current = getEnvironment().reduceMotion;
        manualReduceMotion = !current;
        refreshAdaptiveSystems();
      });
    }
  }

  document.addEventListener("DOMContentLoaded", bootstrap);
})();
