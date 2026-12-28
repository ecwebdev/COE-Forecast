/**
 * Section 5: Next-Round Forecast (Categories A-E) and Causal Walk-Forward Backtest.
 * Compares:
 *   1. Original Damped Trend: prev + 0.20 * (prev - prev2)
 *   2. Bid-to-Quota Pressure (calibrated strictly on rounds before 2024)
 *   3. Baseline: "Same as last round"
 */
(function () {
  window.COETracker = window.COETracker || {};

  const ORIG_DAMPING = 0.2;
  const ERROR_WINDOW = 24;
  const SPLIT_MONTH = "2024-01";
  const RANGE_TARGET_PCT = 80;
  const RANGE_FLAG_THRESHOLD_PP = 8; // Flag if |hitRate - 80%| > 8 percentage points

  function percentile80(sortedAsc) {
    if (!sortedAsc.length) return 0;
    const idx = Math.min(sortedAsc.length - 1, Math.floor(0.8 * (sortedAsc.length - 1)));
    return sortedAsc[idx];
  }

  /**
   * Calibrates the Bid-to-Quota model hyperparameters strictly on rounds < 2024-01.
   * Model: prev * (1 + beta * (btq_prev - btq_ma_w)) + damp * (prev - prev2)
   */
  function calibrateBtqModelPre2024(byCategorySeries) {
    const categories = window.COE_CONFIG.CATEGORIES;
    const windows = [4, 8, 12];
    const betas = [0.02, 0.04, 0.06, 0.08, 0.10, 0.12];
    const damps = [0.0, 0.10, 0.20];

    let best = { window: 12, beta: 0.02, damp: 0.0, pre2024Mape: Infinity, pre2024Count: 0 };

    windows.forEach((w) => {
      betas.forEach((beta) => {
        damps.forEach((damp) => {
          let sumRelErr = 0;
          let count = 0;

          categories.forEach((cat) => {
            const s = byCategorySeries[cat];
            for (let i = w; i < s.length; i += 1) {
              if (s[i].month >= SPLIT_MONTH) break;
              const prev = s[i - 1].premium;
              const prev2 = s[i - 2].premium;
              let btqSum = 0;
              for (let k = i - w; k < i; k += 1) btqSum += s[k].bidToQuota;
              const btqMa = btqSum / w;
              const pred = Math.max(
                1,
                Math.round(prev * (1 + beta * (s[i - 1].bidToQuota - btqMa)) + damp * (prev - prev2))
              );
              sumRelErr += Math.abs(s[i].premium - pred) / Math.max(s[i].premium, 1);
              count += 1;
            }
          });

          if (count > 0) {
            const mape = (sumRelErr / count) * 100;
            if (mape < best.pre2024Mape) {
              best = { window: w, beta, damp, pre2024Mape: mape, pre2024Count: count };
            }
          }
        });
      });
    });

    return best;
  }

  function computeCategorySeriesBacktest(series, btqParams) {
    const records = [];
    const origPriorErrors = [];
    const btqPriorErrors = [];
    const startIdx = Math.max(2, btqParams.window);

    for (let i = startIdx; i < series.length; i += 1) {
      const prev = series[i - 1].premium;
      const prev2 = series[i - 2].premium;
      const actual = series[i].premium;
      const baseline = prev;

      // Model 1: Original Damped Trend
      const origForecast = Math.max(1, Math.round(prev + ORIG_DAMPING * (prev - prev2)));

      // Model 2: Bid-to-Quota Pressure (calibrated pre-2024)
      let btqSum = 0;
      for (let k = i - btqParams.window; k < i; k += 1) btqSum += series[k].bidToQuota;
      const btqMa = btqSum / btqParams.window;
      const btqForecast = Math.max(
        1,
        Math.round(
          prev * (1 + btqParams.beta * (series[i - 1].bidToQuota - btqMa)) +
            btqParams.damp * (prev - prev2)
        )
      );

      const origAbsErr = Math.abs(actual - origForecast);
      const btqAbsErr = Math.abs(actual - btqForecast);
      const baselineAbsErr = Math.abs(actual - baseline);

      let origBand = null;
      let btqBand = null;

      if (origPriorErrors.length >= ERROR_WINDOW) {
        const recentOrig = origPriorErrors.slice(-ERROR_WINDOW).sort((a, b) => a - b);
        const hwOrig = Math.round(percentile80(recentOrig));
        const lowOrig = Math.max(1, origForecast - hwOrig);
        const highOrig = origForecast + hwOrig;
        origBand = {
          halfWidth: hwOrig,
          low: lowOrig,
          high: highOrig,
          inRange: actual >= lowOrig && actual <= highOrig
        };

        const recentBtq = btqPriorErrors.slice(-ERROR_WINDOW).sort((a, b) => a - b);
        const hwBtq = Math.round(percentile80(recentBtq));
        const lowBtq = Math.max(1, btqForecast - hwBtq);
        const highBtq = btqForecast + hwBtq;
        btqBand = {
          halfWidth: hwBtq,
          low: lowBtq,
          high: highBtq,
          inRange: actual >= lowBtq && actual <= highBtq
        };
      }

      records.push({
        roundLabel: series[i].roundLabel,
        month: series[i].month,
        bidding_no: series[i].bidding_no,
        actual,
        baseline,
        baselineAbsErr,
        origForecast,
        origAbsErr,
        origBand,
        btqForecast,
        btqAbsErr,
        btqBand
      });

      origPriorErrors.push(origAbsErr);
      btqPriorErrors.push(btqAbsErr);
    }

    // Next-round forward forecasts
    const last = series[series.length - 1];
    const prev = series[series.length - 2];

    const origNextPoint = Math.max(1, Math.round(last.premium + ORIG_DAMPING * (last.premium - prev.premium)));
    const origHw = Math.round(percentile80(origPriorErrors.slice(-ERROR_WINDOW).sort((a, b) => a - b)));

    let lastBtqSum = 0;
    for (let k = series.length - btqParams.window; k < series.length; k += 1) {
      lastBtqSum += series[k].bidToQuota;
    }
    const lastBtqMa = lastBtqSum / btqParams.window;
    const btqNextPoint = Math.max(
      1,
      Math.round(
        last.premium * (1 + btqParams.beta * (last.bidToQuota - lastBtqMa)) +
          btqParams.damp * (last.premium - prev.premium)
      )
    );
    const btqHw = Math.round(percentile80(btqPriorErrors.slice(-ERROR_WINDOW).sort((a, b) => a - b)));

    return {
      latestPremium: last.premium,
      latestRoundLabel: last.roundLabel,
      latestBtq: last.bidToQuota,
      btqMa: lastBtqMa,
      origNext: {
        point: origNextPoint,
        delta: origNextPoint - last.premium,
        low: Math.max(1, origNextPoint - origHw),
        high: origNextPoint + origHw,
        halfWidth: origHw
      },
      btqNext: {
        point: btqNextPoint,
        delta: btqNextPoint - last.premium,
        low: Math.max(1, btqNextPoint - btqHw),
        high: btqNextPoint + btqHw,
        halfWidth: btqHw
      },
      records
    };
  }

  function summarizeSlice(records, windowKey) {
    const eligible = records.filter((r) => r.origBand !== null && r.btqBand !== null);
    let slice;
    if (windowKey === "POST2024") {
      slice = eligible.filter((r) => r.month >= SPLIT_MONTH);
    } else if (windowKey === "ALL") {
      slice = eligible;
    } else {
      slice = eligible.slice(-Number(windowKey));
    }

    const n = slice.length;
    if (!n) {
      return {
        n: 0,
        baselineMAE: 0,
        origMAE: 0,
        origHitRate: 0,
        origHits: 0,
        btqMAE: 0,
        btqHitRate: 0,
        btqHits: 0,
        slice: []
      };
    }

    const baseSum = slice.reduce((a, r) => a + r.baselineAbsErr, 0);
    const origSum = slice.reduce((a, r) => a + r.origAbsErr, 0);
    const btqSum = slice.reduce((a, r) => a + r.btqAbsErr, 0);
    const origHits = slice.reduce((a, r) => a + (r.origBand.inRange ? 1 : 0), 0);
    const btqHits = slice.reduce((a, r) => a + (r.btqBand.inRange ? 1 : 0), 0);

    return {
      n,
      baselineMAE: baseSum / n,
      origMAE: origSum / n,
      origHitRate: (origHits / n) * 100,
      origHits,
      btqMAE: btqSum / n,
      btqHitRate: (btqHits / n) * 100,
      btqHits,
      slice
    };
  }

  function formatRangeFlag(hitRate) {
    const diffPp = hitRate - RANGE_TARGET_PCT;
    const isFar = Math.abs(diffPp) > RANGE_FLAG_THRESHOLD_PP;
    const sign = diffPp >= 0 ? "+" : "";
    return {
      isFar,
      label: isFar
        ? "Far from 80% (" + sign + diffPp.toFixed(1) + "pp)"
        : "Near 80% (" + sign + diffPp.toFixed(1) + "pp)"
    };
  }

  function nextExpectedRoundLabel(latestRound) {
    if (!latestRound) return "Next Round";
    if (latestRound.bidding_no === 1) {
      return latestRound.month + " #2";
    }
    const parts = latestRound.month.split("-");
    let year = Number(parts[0]);
    let month = Number(parts[1]) + 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    return year + "-" + String(month).padStart(2, "0") + " #1";
  }

  function initForecast(data) {
    const forecastGrid = document.getElementById("forecast-grid");
    const targetBadge = document.getElementById("forecast-target-badge");
    const methodBadge = document.getElementById("forecast-method-badge");
    const backtestSummaryEl = document.getElementById("backtest-summary-grid");
    const backtestVerdictEl = document.getElementById("backtest-verdict-banner");
    const windowSelect = document.getElementById("backtest-window-select");
    const catSelect = document.getElementById("backtest-cat-select");
    const detailBody = document.getElementById("backtest-detail-body");

    if (!forecastGrid || !backtestSummaryEl || !data.latestRound) return;

    const formatSGD = window.COETracker.charts.formatSGD;
    const formatDelta = window.COETracker.charts.formatDelta;
    const categories = window.COE_CONFIG.CATEGORIES;

    // 1. Calibrate Bid-to-Quota model strictly on pre-2024 rounds
    const btqParams = calibrateBtqModelPre2024(data.byCategorySeries);

    const computedByCat = {};
    categories.forEach((cat) => {
      computedByCat[cat] = computeCategorySeriesBacktest(data.byCategorySeries[cat], btqParams);
    });

    // 2. Out-of-sample (2024+) results are used for reporting only; the active model is chosen on pre-2024 rounds below
    const post2024Summaries = categories.map((cat) => ({
      cat,
      summary: summarizeSlice(computedByCat[cat].records, "POST2024")
    }));
    const post2024OrigMean =
      post2024Summaries.reduce((a, s) => a + s.summary.origMAE, 0) / categories.length;
    const post2024BtqMean =
      post2024Summaries.reduce((a, s) => a + s.summary.btqMAE, 0) / categories.length;
    const post2024BaseMean =
      post2024Summaries.reduce((a, s) => a + s.summary.baselineMAE, 0) / categories.length;

    // Choose the active model using pre-2024 rounds only (relative error), so 2024+ stays a clean test.
    const preErr = { orig: 0, btq: 0 };
    categories.forEach((cat) => {
      computedByCat[cat].records.forEach((r) => {
        if (r.month >= SPLIT_MONTH) return;
        preErr.orig += r.origAbsErr / Math.max(r.actual, 1);
        preErr.btq += r.btqAbsErr / Math.max(r.actual, 1);
      });
    });
    const btqBetterOverall = preErr.btq < preErr.orig;
    const activeModelKey = btqBetterOverall ? "btq" : "orig";

    if (targetBadge) {
      targetBadge.textContent = "NEXT ROUND FORECAST: " + nextExpectedRoundLabel(data.latestRound);
    }
    if (methodBadge) {
      methodBadge.textContent = btqBetterOverall
        ? `Active: Bid-to-Quota Pressure (w=${btqParams.window}, β=${btqParams.beta}, damp=${btqParams.damp}; pre-2024 calibrated)`
        : "Active: Damped Trend (20% latest change)";
    }

    // 3. Render Categories A-E Next-Round Forecast Cards using the supported model + alt note
    forecastGrid.innerHTML = categories
      .map((cat) => {
        const item = computedByCat[cat];
        const meta = window.COE_CONFIG.CATEGORY_META[cat];
        const nf = activeModelKey === "btq" ? item.btqNext : item.origNext;
        const alt = activeModelKey === "btq" ? item.origNext : item.btqNext;
        const delta = formatDelta(nf.delta);
        return `
          <article class="forecast-card">
            <div class="forecast-card-head">
              <span class="mono text-xs" style="color:${meta.color}">CATEGORY ${cat}</span>
              <span class="mono text-xs muted">Last: ${formatSGD(item.latestPremium)}</span>
            </div>
            <div class="forecast-point">${formatSGD(nf.point)}</div>
            <div class="mono text-xs ${delta.cls}" style="margin-bottom:0.55rem">
              ${delta.text} vs ${item.latestRoundLabel}
            </div>
            <div class="mono text-xs muted" style="margin-bottom:0.7rem">
              ${activeModelKey === "btq" ? "Damped Trend alt" : "Bid-to-Quota alt"}: ${formatSGD(alt.point)}
            </div>
            <div class="forecast-range-box">
              <div class="metric-label">Likely Range (~80% empirical band)</div>
              <div class="mono text-sm" style="margin-top:0.2rem">
                ${formatSGD(nf.low)} – ${formatSGD(nf.high)}
              </div>
              <div class="mono text-xs muted" style="margin-top:0.15rem">±${formatSGD(nf.halfWidth)} · BTQ ${item.latestBtq.toFixed(2)}x</div>
            </div>
          </article>
        `;
      })
      .join("");

    function renderBacktest() {
      const windowKey = windowSelect ? windowSelect.value : "POST2024";
      const detailCat = catSelect ? catSelect.value : "A";

      const summaries = categories.map((cat) => ({
        cat,
        summary: summarizeSlice(computedByCat[cat].records, windowKey)
      }));

      const nRounds = summaries[0] ? summaries[0].summary.n : 0;
      const origMean = summaries.reduce((a, s) => a + s.summary.origMAE, 0) / categories.length;
      const btqMean = summaries.reduce((a, s) => a + s.summary.btqMAE, 0) / categories.length;
      const baseMean = summaries.reduce((a, s) => a + s.summary.baselineMAE, 0) / categories.length;

      const btqBeatsOrigCount = summaries.filter((s) => s.summary.btqMAE < s.summary.origMAE).length;
      const btqBeatsBaseCount = summaries.filter((s) => s.summary.btqMAE < s.summary.baselineMAE).length;
      const origBeatsBaseCount = summaries.filter((s) => s.summary.origMAE < s.summary.baselineMAE).length;

      if (backtestVerdictEl) {
        const chosenName = btqBetterOverall ? "Bid-to-Quota" : "Damped Trend";
        const otherName = btqBetterOverall ? "Damped Trend" : "Bid-to-Quota";
        const chosenMean = btqBetterOverall ? post2024BtqMean : post2024OrigMean;
        const otherMean = btqBetterOverall ? post2024OrigMean : post2024BtqMean;
        const beatsBaseline = chosenMean < post2024BaseMean;
        const honestNote =
          `Model chosen on pre-2024 rounds: ${chosenName} (Bid-to-Quota settings w=${btqParams.window}, \u03b2=${btqParams.beta}, damp=${btqParams.damp}). ` +
          `On 2024+ (${post2024Summaries[0].summary.n} rounds), mean MAE is ${formatSGD(chosenMean)} for ${chosenName}, ` +
          `${formatSGD(otherMean)} for ${otherName} and ${formatSGD(post2024BaseMean)} for "Same as last round". ` +
          (beatsBaseline
            ? `The chosen model beats the baseline on average, but check each category below. `
            : `The chosen model does not beat "Same as last round" on average, so treat the forecast as a rough guide. `) +
          `[Selected view (${nRounds} rounds): Bid-to-Quota beats Same-as-Last in ${btqBeatsBaseCount}/5 categories; Damped Trend in ${origBeatsBaseCount}/5; Bid-to-Quota beats Damped Trend in ${btqBeatsOrigCount}/5.]`;
        backtestVerdictEl.textContent = honestNote;
        backtestVerdictEl.className = "backtest-verdict " + (beatsBaseline ? "is-win" : "is-honest");
      }

      // Side-by-side comparison cards for Categories A-E
      backtestSummaryEl.innerHTML = summaries
        .map(({ cat, summary }) => {
          const meta = window.COE_CONFIG.CATEGORY_META[cat];
          const activeHit = activeModelKey === "btq" ? summary.btqHitRate : summary.origHitRate;
          const activeHits = activeModelKey === "btq" ? summary.btqHits : summary.origHits;
          const altHit = activeModelKey === "btq" ? summary.origHitRate : summary.btqHitRate;
          const rangeFlag = formatRangeFlag(activeHit);

          const bestVal = Math.min(summary.origMAE, summary.btqMAE, summary.baselineMAE);
          return `
            <div class="backtest-cat-row">
              <div class="backtest-cat-head">
                <strong style="color:${meta.color}">Cat ${cat}</strong>
                <span class="mono text-xs muted">${summary.n} rounds</span>
              </div>
              <div class="backtest-metrics mono text-xs">
                <span class="${summary.btqMAE === bestVal ? "is-best-metric" : ""}">
                  Bid-to-Quota MAE: <strong>${formatSGD(summary.btqMAE)}</strong>
                </span>
                <span class="${summary.origMAE === bestVal ? "is-best-metric" : ""}">
                  Orig Damped MAE: <strong>${formatSGD(summary.origMAE)}</strong>
                </span>
                <span class="${summary.baselineMAE === bestVal ? "is-best-metric" : ""}">
                  Same-as-Last MAE: <strong>${formatSGD(summary.baselineMAE)}</strong>
                </span>
              </div>
              <div class="range-check-box">
                <div class="mono text-xs">
                  <strong>Range check:</strong> ${activeHit.toFixed(1)}% (${activeHits}/${summary.n})
                  <span class="muted"> · alt ${altHit.toFixed(1)}%</span>
                </div>
                <span class="range-flag ${rangeFlag.isFar ? "is-flagged" : "is-ok"}">
                  ${rangeFlag.label}
                </span>
              </div>
            </div>
          `;
        })
        .join("");

      if (detailBody) {
        const chosen = summarizeSlice(computedByCat[detailCat].records, windowKey);
        const recent8 = chosen.slice.slice(-8).reverse();
        detailBody.innerHTML = recent8
          .map((r) => {
            const band = activeModelKey === "btq" ? r.btqBand : r.origBand;
            return `
              <tr>
                <td class="mono">${r.roundLabel}</td>
                <td class="num">${formatSGD(r.actual)}</td>
                <td class="num">${formatSGD(r.btqForecast)}</td>
                <td class="num muted">${formatSGD(r.origForecast)}</td>
                <td class="num muted">${formatSGD(r.baseline)}</td>
                <td class="num muted">${formatSGD(band.low)} – ${formatSGD(band.high)}</td>
                <td class="num ${band.inRange ? "delta-down" : "delta-up"}">${band.inRange ? "Inside" : "Outside"}</td>
              </tr>
            `;
          })
          .join("");
      }
    }

    if (windowSelect) windowSelect.addEventListener("change", renderBacktest);
    if (catSelect) catSelect.addEventListener("change", renderBacktest);
    renderBacktest();
  }

  window.COETracker.forecast = {
    initForecast
  };
})();
