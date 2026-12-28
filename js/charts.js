/**
 * Renders official data/coe_results.csv across Sections 1, 2, 3, 4, and 6.
 */
(function () {
  window.COETracker = window.COETracker || {};

  function formatSGD(value) {
    return "S$" + Math.round(Number(value || 0)).toLocaleString("en-SG");
  }

  function formatDelta(diff) {
    if (diff === null || diff === undefined || Number.isNaN(diff)) {
      return { text: "—", cls: "muted" };
    }
    if (diff === 0) {
      return { text: "S$0", cls: "muted" };
    }
    const sign = diff > 0 ? "+" : "-";
    return {
      text: sign + formatSGD(Math.abs(diff)),
      cls: diff > 0 ? "delta-up" : "delta-down"
    };
  }

  function renderHeroTicker(data) {
    const grid = document.getElementById("hero-ticker-grid");
    const pill = document.getElementById("hero-exercise-pill");
    const dateEl = document.getElementById("hero-exercise-date");
    const statusBadge = document.getElementById("data-status-badge");

    const latest = data.latestRound;
    if (!latest) return;

    if (pill) {
      pill.textContent = "LATEST ROUND: " + latest.month + " · BIDDING " + latest.bidding_no + " · OFFICIAL DATA";
    }
    if (dateEl) {
      dateEl.textContent = latest.month + " (Round " + latest.bidding_no + ")";
    }
    if (statusBadge) {
      statusBadge.textContent = "OFFICIAL CSV";
      statusBadge.classList.remove("badge-placeholder");
      statusBadge.classList.add("badge-official");
    }

    const catA = latest.byCategory.A;
    const catB = latest.byCategory.B;
    const catE = latest.byCategory.E;
    const fallbackA = document.getElementById("fallback-cat-a");
    const fallbackB = document.getElementById("fallback-cat-b");
    const fallbackE = document.getElementById("fallback-cat-e");
    if (fallbackA && catA) fallbackA.textContent = formatSGD(catA.premium);
    if (fallbackB && catB) fallbackB.textContent = formatSGD(catB.premium);
    if (fallbackE && catE) fallbackE.textContent = formatSGD(catE.premium);

    if (!grid) return;
    grid.innerHTML = window.COE_CONFIG.CATEGORIES.map((cat) => {
      const row = latest.byCategory[cat];
      if (!row) return "";
      const delta = formatDelta(row.change);
      return `
        <div class="ticker-item">
          <div class="ticker-cat">
            <span>CAT ${cat}</span>
            <span title="Bids received / Quota">${row.bidToQuota.toFixed(2)}x</span>
          </div>
          <div class="ticker-price">${formatSGD(row.premium)}</div>
          <div class="ticker-delta ${delta.cls}">${delta.text}</div>
        </div>
      `;
    }).join("");
  }

  function renderCategorySection(data) {
    const tabsEl = document.getElementById("category-tabs");
    const spotlightEl = document.getElementById("category-spotlight");
    const barsEl = document.getElementById("category-bars");
    const latest = data.latestRound;
    if (!tabsEl || !spotlightEl || !barsEl || !latest) return;

    const categories = window.COE_CONFIG.CATEGORIES;
    let selectedCat = categories[0];

    const maxRatio = Math.max(
      ...categories.map((cat) => (latest.byCategory[cat] ? latest.byCategory[cat].bidToQuota : 0)),
      1
    );

    function updateSpotlight(cat) {
      selectedCat = cat;
      const row = latest.byCategory[cat] || latest.byCategory.A;
      const meta = window.COE_CONFIG.CATEGORY_META[cat] || { label: "Category " + cat, description: "", color: "#38BDF8" };
      const delta = formatDelta(row.change);

      tabsEl.querySelectorAll(".cat-tab").forEach((btn) => {
        const active = btn.dataset.cat === selectedCat;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", active ? "true" : "false");
      });

      spotlightEl.innerHTML = `
        <div class="spotlight-top">
          <div>
            <span class="mono text-xs" style="color:${meta.color}">CATEGORY ${cat}</span>
            <h3 style="margin:0.2rem 0 0.25rem">${meta.label}</h3>
            <p class="muted text-sm" style="margin:0">${meta.description}</p>
          </div>
          <span class="badge badge-official">${latest.month} #${latest.bidding_no}</span>
        </div>

        <div class="spotlight-price">${formatSGD(row.premium)}</div>
        <p class="mono text-sm ${delta.cls}" style="margin:0 0 1.1rem">
          ${delta.text} vs previous round (${row.prevPremium !== null ? formatSGD(row.prevPremium) : "—"})
        </p>

        <div class="spotlight-metrics">
          <div class="metric-box">
            <div class="metric-label">Quota Available</div>
            <div class="metric-value">${row.quota.toLocaleString("en-SG")}</div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Bid-to-Quota Ratio</div>
            <div class="metric-value">${row.bidToQuota.toFixed(2)}x</div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Bids Received</div>
            <div class="metric-value">${row.bids_received.toLocaleString("en-SG")}</div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Successful Bids</div>
            <div class="metric-value">${row.bids_success.toLocaleString("en-SG")} (${row.fillRate.toFixed(1)}%)</div>
          </div>
        </div>
      `;
    }

    tabsEl.innerHTML = categories
      .map((cat) => {
        const row = latest.byCategory[cat];
        return `
          <button type="button" class="cat-tab" role="tab" data-cat="${cat}">
            Cat ${cat} · ${row ? formatSGD(row.premium) : "—"}
          </button>
        `;
      })
      .join("");

    tabsEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".cat-tab");
      if (btn) updateSpotlight(btn.dataset.cat);
    });

    barsEl.innerHTML = `
      <h3 style="margin:0 0 1rem">Bid-to-Quota Pressure (${latest.month} · Bidding ${latest.bidding_no})</h3>
      <div class="bar-list">
        ${categories
          .map((cat) => {
            const row = latest.byCategory[cat];
            if (!row) return "";
            const meta = window.COE_CONFIG.CATEGORY_META[cat] || { color: "#38BDF8" };
            const pct = Math.round((row.bidToQuota / maxRatio) * 100);
            return `
              <div class="bar-item">
                <div class="bar-row-head">
                  <span><strong>Cat ${cat}</strong> · ${row.bids_received.toLocaleString("en-SG")} bids / ${row.quota.toLocaleString("en-SG")} quota</span>
                  <span class="mono" style="color:${meta.color}">${row.bidToQuota.toFixed(2)}x</span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" data-target-width="${pct}%" style="width:${pct}%;background:${meta.color}"></div>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    `;

    updateSpotlight(selectedCat);
  }

  function renderHistoryChart(data) {
    const svg = document.getElementById("history-chart-svg");
    const togglesEl = document.getElementById("chart-category-toggles");
    const rangeEl = document.getElementById("chart-range-toggles");
    const readoutEl = document.getElementById("chart-hover-readout");
    const rounds = data.rounds || [];
    if (!svg || !togglesEl || !rounds.length) return;

    const seriesDefs = [
      { key: "A", label: "Cat A", color: "#38BDF8", on: true },
      { key: "B", label: "Cat B", color: "#F59E0B", on: true },
      { key: "C", label: "Cat C", color: "#A78BFA", on: false },
      { key: "D", label: "Cat D", color: "#34D399", on: false },
      { key: "E", label: "Cat E", color: "#FB7185", on: true }
    ];

    const ranges = [
      { id: "24", label: "1Y (24)", count: 24 },
      { id: "48", label: "2Y (48)", count: 48 },
      { id: "120", label: "5Y (120)", count: 120 },
      { id: "ALL", label: "All (" + rounds.length + ")", count: rounds.length }
    ];
    let selectedRange = "48";

    function drawChart() {
      const rangeObj = ranges.find((r) => r.id === selectedRange) || ranges[1];
      const slice = rounds.slice(-rangeObj.count);
      const active = seriesDefs.filter((s) => s.on);

      const W = 920;
      const H = 380;
      const pad = { top: 24, right: 54, bottom: 44, left: 78 };
      const plotW = W - pad.left - pad.right;
      const plotH = H - pad.top - pad.bottom;

      const values = [];
      active.forEach((s) => {
        slice.forEach((r) => {
          if (r.byCategory[s.key]) values.push(r.byCategory[s.key].premium);
        });
      });

      const minVal = values.length ? Math.floor((Math.min(...values) * 0.92) / 5000) * 5000 : 0;
      const maxVal = values.length ? Math.ceil((Math.max(...values) * 1.04) / 5000) * 5000 : 150000;
      const span = Math.max(maxVal - minVal, 10000);

      const xAt = (idx) => pad.left + (idx / Math.max(slice.length - 1, 1)) * plotW;
      const yAt = (val) => pad.top + plotH - ((val - minVal) / span) * plotH;

      let markup = "";

      const ticks = 4;
      for (let t = 0; t <= ticks; t += 1) {
        const val = minVal + (span * t) / ticks;
        const y = yAt(val);
        markup += `
          <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="rgba(148,163,184,0.14)" />
          <text x="${pad.left - 10}" y="${y + 4}" text-anchor="end" fill="#94A3B8" font-family="JetBrains Mono, monospace" font-size="11">${formatSGD(Math.round(val))}</text>
        `;
      }

      const step = Math.max(1, Math.floor(slice.length / 7));
      let lastTickIdx = -Infinity;
      slice.forEach((r, idx) => {
        const isRegularTick = idx % step === 0;
        const isFinalTick = idx === slice.length - 1 && idx - lastTickIdx >= Math.ceil(step * 0.5);
        if (isRegularTick || isFinalTick) {
          lastTickIdx = idx;
          const x = xAt(idx);
          markup += `
            <text x="${x}" y="${H - 14}" text-anchor="middle" fill="#94A3B8" font-family="JetBrains Mono, monospace" font-size="10">${r.month} #${r.bidding_no}</text>
          `;
        }
      });

      const showDots = slice.length <= 60;
      active.forEach((s) => {
        const d = slice
          .map((r, idx) => {
            const entry = r.byCategory[s.key];
            if (!entry) return "";
            return `${idx === 0 ? "M" : "L"}${xAt(idx).toFixed(1)},${yAt(entry.premium).toFixed(1)}`;
          })
          .filter(Boolean)
          .join(" ");

        markup += `
          <path class="history-line-path" d="${d}" fill="none" stroke="${s.color}" stroke-width="${showDots ? 2.5 : 2.0}" stroke-linecap="round" stroke-linejoin="round" />
        `;

        if (showDots) {
          slice.forEach((r, idx) => {
            const entry = r.byCategory[s.key];
            if (!entry) return;
            markup += `
              <circle class="chart-dot" cx="${xAt(idx).toFixed(1)}" cy="${yAt(entry.premium).toFixed(1)}" r="4" fill="#0B0F14" stroke="${s.color}" stroke-width="2" data-round-idx="${idx}" data-series="${s.key}" />
            `;
          });
        }
      });

      // Invisible vertical hover columns so inspection works smoothly across all zoom ranges (including All 401)
      const colW = Math.max(4, plotW / Math.max(slice.length, 1));
      slice.forEach((r, idx) => {
        const x = xAt(idx) - colW / 2;
        markup += `<rect class="chart-hover-band" x="${x.toFixed(1)}" y="${pad.top}" width="${colW.toFixed(1)}" height="${plotH}" fill="transparent" data-round-idx="${idx}" />`;
      });

      svg._activeSlice = slice;
      svg.innerHTML = markup;
    }

    function renderToggles() {
      togglesEl.innerHTML = seriesDefs
        .map(
          (s) => `
            <button type="button" class="chart-toggle ${s.on ? "is-on" : ""}" data-key="${s.key}" aria-pressed="${s.on}">
              <span class="toggle-swatch" style="background:${s.color}"></span>
              <span>${s.label}</span>
            </button>
          `
        )
        .join("");

      if (rangeEl) {
        rangeEl.innerHTML = ranges
          .map(
            (r) => `
              <button type="button" class="range-btn ${r.id === selectedRange ? "is-active" : ""}" data-range="${r.id}">
                ${r.label}
              </button>
            `
          )
          .join("");
      }
    }

    togglesEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".chart-toggle");
      if (!btn) return;
      const target = seriesDefs.find((s) => s.key === btn.dataset.key);
      if (!target) return;
      if (target.on && seriesDefs.filter((s) => s.on).length === 1) return;
      target.on = !target.on;
      renderToggles();
      drawChart();
    });

    if (rangeEl) {
      rangeEl.addEventListener("click", (e) => {
        const btn = e.target.closest(".range-btn");
        if (!btn) return;
        selectedRange = btn.dataset.range;
        renderToggles();
        drawChart();
      });
    }

    svg.addEventListener("mouseover", (e) => {
      const target = e.target.closest("[data-round-idx]");
      if (!target || !readoutEl || !svg._activeSlice) return;
      const round = svg._activeSlice[Number(target.dataset.roundIdx)];
      if (!round) return;
      const activeParts = seriesDefs
        .filter((s) => s.on && round.byCategory[s.key])
        .map((s) => `${s.key}: ${formatSGD(round.byCategory[s.key].premium)}`);
      readoutEl.textContent = `${round.month} (Round ${round.bidding_no}) · ${activeParts.join(" · ")}`;
    });

    renderToggles();
    drawChart();
  }

  function renderQuotaSection(data) {
    const highlightEl = document.getElementById("quota-highlight-box");
    const cardsEl = document.getElementById("quota-cards");
    const quarters = data.quarters || [];
    if (!highlightEl || !cardsEl || !quarters.length) return;

    const latestQ = quarters[quarters.length - 1];
    const prevQ = quarters.length >= 2 ? quarters[quarters.length - 2] : latestQ;
    const quotaDeltaPct = (
      ((latestQ.avgQuotaPerRound - prevQ.avgQuotaPerRound) / Math.max(prevQ.avgQuotaPerRound, 1)) *
      100
    ).toFixed(1);
    const deltaSign = Number(quotaDeltaPct) > 0 ? "+" : "";

    highlightEl.innerHTML = `
      <div class="mono text-xs muted">LATEST QUOTA PERIOD (${latestQ.quarter} · ${latestQ.roundCount} rounds so far)</div>
      <div style="font-family:var(--font-mono);font-size:1.55rem;font-weight:700;margin:0.35rem 0">
        ${latestQ.avgQuotaPerRound.toLocaleString("en-SG")} avg quota / round
      </div>
      <div class="text-sm muted">
        ${deltaSign}${quotaDeltaPct}% vs ${prevQ.quarter} (${prevQ.avgQuotaPerRound.toLocaleString("en-SG")}), with
        <strong style="color:var(--text)">${latestQ.avgBidsPerRound.toLocaleString("en-SG")}</strong> avg bids/round (${latestQ.bidToQuota.toFixed(2)}x).
      </div>
    `;

    const recentQuarters = quarters.slice(-6).reverse();
    cardsEl.innerHTML = recentQuarters
      .map(
        (q) => `
          <article class="quota-card reveal-quota">
            <div class="quota-card-head">
              <strong>${q.quarter} · ${q.periodLabel}</strong>
              <span class="badge badge-official">${q.bidToQuota.toFixed(2)}x bids/quota</span>
            </div>
            <div class="quota-stats">
              <div class="metric-box">
                <div class="metric-label">Avg Quota / Round</div>
                <div class="metric-value">${q.avgQuotaPerRound.toLocaleString("en-SG")}</div>
              </div>
              <div class="metric-box">
                <div class="metric-label">Avg Bids / Round</div>
                <div class="metric-value">${q.avgBidsPerRound.toLocaleString("en-SG")}</div>
              </div>
              <div class="metric-box">
                <div class="metric-label">Cat A+B / Round</div>
                <div class="metric-value">${q.avgCatABPerRound.toLocaleString("en-SG")}</div>
              </div>
            </div>
            <p class="muted text-xs mono" style="margin:0">Aggregated from ${q.roundCount} bidding round(s) in data/coe_results.csv</p>
          </article>
        `
      )
      .join("");
  }

  function renderArchiveSection(data) {
    const tbody = document.getElementById("archive-table-body");
    const searchInput = document.getElementById("archive-search");
    const roundSelect = document.getElementById("archive-round-filter");
    const limitSelect = document.getElementById("archive-limit-filter");
    const countEl = document.getElementById("archive-count");
    const rounds = data.rounds || [];
    if (!tbody || !rounds.length) return;

    const descending = rounds.slice().reverse();

    function applyFilter() {
      const q = (searchInput ? searchInput.value : "").trim().toLowerCase();
      const bidFilter = roundSelect ? roundSelect.value : "ALL";
      const limitVal = limitSelect ? limitSelect.value : "50";

      const filtered = descending.filter((r) => {
        const matchesBid = bidFilter === "ALL" || String(r.bidding_no) === bidFilter;
        const matchesQuery = !q || r.month.toLowerCase().includes(q) || r.label.toLowerCase().includes(q);
        return matchesBid && matchesQuery;
      });

      const visible = limitVal === "ALL" ? filtered : filtered.slice(0, Number(limitVal));
      if (countEl) {
        countEl.textContent = `Showing ${visible.length} of ${filtered.length} matching rounds (${rounds.length} total)`;
      }

      tbody.innerHTML = visible
        .map((r) => {
          const a = r.byCategory.A;
          const b = r.byCategory.B;
          const c = r.byCategory.C;
          const d = r.byCategory.D;
          const e = r.byCategory.E;
          const ratio = r.totalQuota > 0 ? (r.totalBids / r.totalQuota).toFixed(2) + "x" : "—";
          return `
            <tr>
              <td class="mono">${r.month}</td>
              <td class="mono">#${r.bidding_no}</td>
              <td class="num">${a ? formatSGD(a.premium) : "—"}</td>
              <td class="num">${b ? formatSGD(b.premium) : "—"}</td>
              <td class="num">${c ? formatSGD(c.premium) : "—"}</td>
              <td class="num">${d ? formatSGD(d.premium) : "—"}</td>
              <td class="num">${e ? formatSGD(e.premium) : "—"}</td>
              <td class="num muted">${r.totalQuota.toLocaleString("en-SG")}</td>
              <td class="num">${r.totalBids.toLocaleString("en-SG")}</td>
              <td class="num muted">${ratio}</td>
            </tr>
          `;
        })
        .join("");
    }

    if (searchInput) searchInput.addEventListener("input", applyFilter);
    if (roundSelect) roundSelect.addEventListener("change", applyFilter);
    if (limitSelect) limitSelect.addEventListener("change", applyFilter);
    applyFilter();
  }

  window.COETracker.charts = {
    formatSGD,
    formatDelta,
    renderHeroTicker,
    renderCategorySection,
    renderHistoryChart,
    renderQuotaSection,
    renderArchiveSection
  };
})();
