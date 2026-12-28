/**
 * GSAP ScrollTrigger choreography with responsive mobile (<768px)
 * and prefers-reduced-motion / manual static-mode fallbacks.
 */
(function () {
  window.COETracker = window.COETracker || {};

  let activeMatchMedia = null;
  let nativeScrollBound = false;

  function setActiveSectionNav(sectionId) {
    document.querySelectorAll("[data-nav]").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.nav === sectionId);
    });
    document.querySelectorAll("[data-rail]").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.rail === sectionId);
    });
  }

  function updateNativeScrollState() {
    const fill = document.getElementById("scroll-progress-fill");
    const doc = document.documentElement;
    const maxScroll = Math.max(doc.scrollHeight - window.innerHeight, 1);
    const pct = Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100));
    if (fill) {
      fill.style.width = pct.toFixed(2) + "%";
    }

    const sections = Array.from(document.querySelectorAll("main section[id]"));
    const midpoint = window.innerHeight * 0.42;
    let currentId = sections[0] ? sections[0].id : "section-hero";
    for (const sec of sections) {
      const rect = sec.getBoundingClientRect();
      if (rect.top <= midpoint) {
        currentId = sec.id;
      }
    }
    setActiveSectionNav(currentId);
  }

  function bindNativeScrollFallback() {
    if (nativeScrollBound) return;
    nativeScrollBound = true;
    window.addEventListener("scroll", updateNativeScrollState, { passive: true });
    updateNativeScrollState();
  }

  function resetAllAnimatedProps() {
    if (window.gsap) {
      window.gsap.set(
        ".reveal-hero, .reveal-up, .reveal-quota, #spline-stage, .bar-fill, .history-line-path",
        { clearProps: "all" }
      );
    }
  }

  function teardown() {
    if (activeMatchMedia) {
      activeMatchMedia.revert();
      activeMatchMedia = null;
    }
    if (window.ScrollTrigger) {
      window.ScrollTrigger.getAll().forEach((st) => st.kill());
    }
    resetAllAnimatedProps();
  }

  function initScrollMotion(env) {
    teardown();
    bindNativeScrollFallback();

    if (env.reduceMotion || !window.gsap || !window.ScrollTrigger) {
      updateNativeScrollState();
      return;
    }

    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;
    gsap.registerPlugin(ScrollTrigger);

    activeMatchMedia = gsap.matchMedia();

    activeMatchMedia.add(
      {
        isDesktop: "(min-width: 768px)",
        isMobile: "(max-width: 767px)",
        osReduce: "(prefers-reduced-motion: reduce)"
      },
      (context) => {
        const { isDesktop, osReduce } = context.conditions;

        if (osReduce || env.reduceMotion) {
          resetAllAnimatedProps();
          return;
        }

        // Section nav + rail synchronization across all viewports
        document.querySelectorAll("main section[id]").forEach((section) => {
          ScrollTrigger.create({
            trigger: section,
            start: "top 45%",
            end: "bottom 45%",
            onEnter: () => setActiveSectionNav(section.id),
            onEnterBack: () => setActiveSectionNav(section.id)
          });
        });

        // Mobile fallback: skip pinning, parallax, and heavy scroll-scrubbing
        if (!isDesktop) {
          resetAllAnimatedProps();
          return;
        }

        // Desktop: Section 1 Hero entrance & subtle Spline card scroll drift
        gsap.from(".reveal-hero", {
          y: 24,
          opacity: 0,
          duration: 0.72,
          stagger: 0.08,
          ease: "power3.out",
          clearProps: "transform,opacity"
        });

        gsap.to("#spline-stage", {
          y: -26,
          ease: "none",
          scrollTrigger: {
            trigger: "#section-hero",
            start: "top top",
            end: "bottom top",
            scrub: 0.6
          }
        });

        // Desktop: Staggered section reveal blocks
        gsap.utils.toArray(".reveal-up").forEach((el) => {
          gsap.from(el, {
            y: 28,
            opacity: 0,
            duration: 0.65,
            ease: "power2.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: el,
              start: "top 86%",
              once: true
            }
          });
        });

        // Desktop: Section 2 horizontal bid-competition bar reveal
        gsap.utils.toArray("#category-bars .bar-fill").forEach((bar) => {
          const targetWidth = bar.dataset.targetWidth || "0%";
          gsap.fromTo(
            bar,
            { width: "0%" },
            {
              width: targetWidth,
              duration: 0.85,
              ease: "power3.out",
              scrollTrigger: {
                trigger: "#category-bars",
                start: "top 82%",
                once: true
              }
            }
          );
        });

        // Desktop: Section 3 SVG trajectory draw
        gsap.utils.toArray(".history-line-path").forEach((path) => {
          if (typeof path.getTotalLength !== "function") return;
          const length = path.getTotalLength();
          gsap.set(path, { strokeDasharray: length, strokeDashoffset: length });
          gsap.to(path, {
            strokeDashoffset: 0,
            duration: 1.15,
            ease: "power2.out",
            clearProps: "strokeDasharray,strokeDashoffset",
            scrollTrigger: {
              trigger: "#section-history",
              start: "top 72%",
              once: true
            }
          });
        });

        // Desktop: Section 4 pinned narrative alongside quarterly cards
        const quotaSticky = document.getElementById("quota-sticky");
        const quotaCards = document.getElementById("quota-cards");
        if (quotaSticky && quotaCards && quotaCards.offsetHeight > quotaSticky.offsetHeight) {
          ScrollTrigger.create({
            trigger: "#section-quota",
            start: "top 92px",
            end: () => "+=" + Math.max(0, quotaCards.offsetHeight - quotaSticky.offsetHeight),
            pin: quotaSticky,
            pinSpacing: false
          });
        }

        gsap.from(".reveal-quota", {
          y: 24,
          opacity: 0,
          duration: 0.55,
          stagger: 0.1,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: "#quota-cards",
            start: "top 82%",
            once: true
          }
        });
      }
    );

    ScrollTrigger.refresh();
  }

  window.COETracker.motion = {
    initScrollMotion,
    teardown
  };
})();
