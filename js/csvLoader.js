/**
 * Lightweight CSV parser and data normalizer for official data/coe_results.csv.
 * Computes derived metrics strictly from CSV columns:
 * month, bidding_no, category, quota, bids_success, bids_received, premium.
 */
(function () {
  window.COETracker = window.COETracker || {};

  function parseCSVLine(line) {
    const cells = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        cells.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  }

  function coerceValue(raw) {
    if (raw === "") return "";
    if (/^-?\d+(\.\d+)?$/.test(raw)) {
      return Number(raw);
    }
    return raw;
  }

  function parseCSV(text) {
    const lines = text
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0);

    if (lines.length < 2) return [];

    const headers = parseCSVLine(lines[0]);
    const rows = [];

    for (let i = 1; i < lines.length; i += 1) {
      const values = parseCSVLine(lines[i]);
      const row = {};
      headers.forEach((header, idx) => {
        row[header] = coerceValue(values[idx] !== undefined ? values[idx] : "");
      });
      rows.push(row);
    }

    return rows;
  }

  async function fetchCSV(path) {
    const response = await fetch(path, { cache: "no-store" });
    if (!response.ok) {
      throw new Error("HTTP " + response.status + " loading " + path);
    }
    const text = await response.text();
    return parseCSV(text);
  }

  function buildStructuredData(rawRows) {
    const roundMap = new Map();

    rawRows.forEach((row) => {
      const month = String(row.month || "").trim();
      const biddingNo = Number(row.bidding_no);
      const category = String(row.category || "").trim();
      if (!month || !biddingNo || !category) return;

      const key = month + "-" + biddingNo;
      if (!roundMap.has(key)) {
        roundMap.set(key, {
          roundKey: key,
          month,
          bidding_no: biddingNo,
          label: month + " #" + biddingNo,
          byCategory: {},
          totalQuota: 0,
          totalBids: 0
        });
      }

      const round = roundMap.get(key);
      const quota = Number(row.quota) || 0;
      const bidsSuccess = Number(row.bids_success) || 0;
      const bidsReceived = Number(row.bids_received) || 0;
      const premium = Number(row.premium) || 0;

      round.byCategory[category] = {
        month,
        bidding_no: biddingNo,
        roundKey: key,
        roundLabel: month + " #" + biddingNo,
        category,
        quota,
        bids_success: bidsSuccess,
        bids_received: bidsReceived,
        premium,
        bidToQuota: quota > 0 ? bidsReceived / quota : 0,
        fillRate: quota > 0 ? (bidsSuccess / quota) * 100 : 0
      };

      round.totalQuota += quota;
      round.totalBids += bidsReceived;
    });

    const rounds = Array.from(roundMap.values()).sort((a, b) => {
      if (a.month !== b.month) return a.month.localeCompare(b.month);
      return a.bidding_no - b.bidding_no;
    });

    const categories = window.COE_CONFIG.CATEGORIES;
    const byCategorySeries = {};
    categories.forEach((cat) => {
      byCategorySeries[cat] = [];
    });

    rounds.forEach((round, idx) => {
      const prevRound = idx > 0 ? rounds[idx - 1] : null;
      categories.forEach((cat) => {
        const entry = round.byCategory[cat];
        if (!entry) return;
        const prevEntry = prevRound ? prevRound.byCategory[cat] : null;
        entry.prevPremium = prevEntry ? prevEntry.premium : null;
        entry.change = prevEntry ? entry.premium - prevEntry.premium : null;
        byCategorySeries[cat].push(entry);
      });
    });

    // Aggregate by COE quota period (Nov-Jan, Feb-Apr, May-Jul, Aug-Oct) strictly from coe_results.csv.
    // Quota is set per period, so calendar quarters would mix two quota periods.
    const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    function quotaPeriodOf(month) {
      const parts = month.split("-");
      const year = Number(parts[0]);
      const m = Number(parts[1]);
      let startYear = year;
      let startMonth;
      if (m >= 11) {
        startMonth = 11;
      } else if (m === 1) {
        startMonth = 11;
        startYear = year - 1;
      } else if (m <= 4) {
        startMonth = 2;
      } else if (m <= 7) {
        startMonth = 5;
      } else {
        startMonth = 8;
      }
      const endYear = startMonth === 11 ? startYear + 1 : startYear;
      return {
        key: startYear + "-" + String(startMonth).padStart(2, "0"),
        label:
          MONTH_NAMES[startMonth - 1] + " " + startYear + " \u2013 " +
          MONTH_NAMES[(startMonth + 1) % 12] + " " + endYear
      };
    }

    const quarterMap = new Map();
    rounds.forEach((round) => {
      const period = quotaPeriodOf(round.month);
      const quarter = period.key;

      if (!quarterMap.has(quarter)) {
        quarterMap.set(quarter, {
          quarter,
          label: period.label,
          roundCount: 0,
          totalQuota: 0,
          totalBids: 0,
          catAQuota: 0,
          catBQuota: 0,
          firstMonth: round.month,
          lastMonth: round.month
        });
      }

      const q = quarterMap.get(quarter);
      q.roundCount += 1;
      q.totalQuota += round.totalQuota;
      q.totalBids += round.totalBids;
      q.catAQuota += round.byCategory.A ? round.byCategory.A.quota : 0;
      q.catBQuota += round.byCategory.B ? round.byCategory.B.quota : 0;
      q.lastMonth = round.month;
    });

    const quarters = Array.from(quarterMap.values()).map((q) => ({
      quarter: q.label,
      periodLabel: q.firstMonth === q.lastMonth ? q.firstMonth : q.firstMonth + " to " + q.lastMonth,
      roundCount: q.roundCount,
      avgQuotaPerRound: Math.round(q.totalQuota / Math.max(q.roundCount, 1)),
      avgBidsPerRound: Math.round(q.totalBids / Math.max(q.roundCount, 1)),
      avgCatABPerRound: Math.round((q.catAQuota + q.catBQuota) / Math.max(q.roundCount, 1)),
      bidToQuota: q.totalQuota > 0 ? q.totalBids / q.totalQuota : 0
    }));

    return {
      rawRows,
      rounds,
      latestRound: rounds[rounds.length - 1] || null,
      prevRound: rounds.length >= 2 ? rounds[rounds.length - 2] : null,
      byCategorySeries,
      quarters
    };
  }

  async function loadOfficialResults() {
    const path = window.COE_CONFIG.CSV_PATHS.results;
    try {
      const rawRows = await fetchCSV(path);
      return buildStructuredData(rawRows);
    } catch (err) {
      const notice = document.getElementById("protocol-notice");
      if (notice) {
        notice.hidden = false;
        notice.textContent =
          window.location.protocol === "file:"
            ? "Opened via file:// — browser security blocks fetch() for local CSV files. Serve this folder over HTTP (e.g., localhost) to load data/coe_results.csv."
            : "Could not fetch " + path + " (" + err.message + "). Verify data/coe_results.csv is served alongside index.html.";
      }
      throw err;
    }
  }

  window.COETracker.csv = {
    parseCSV,
    fetchCSV,
    buildStructuredData,
    loadOfficialResults
  };
})();
