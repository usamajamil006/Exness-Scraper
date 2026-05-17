// content.js — targets exact data-auto attributes from Exness ST iframe

(function () {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "ping")        { sendResponse({ ok: true }); return false; }
    if (message.action === "scrape")      { handleScrape().then(sendResponse); return true; }
    if (message.action === "clickShowMore") { clickShowMore().then(sendResponse); return true; }
    if (message.action === "scrapeAll")   { scrapeAll(message.options).then(sendResponse); return true; }
  });

  // ── Get the iframe document ────────────────────────────────────────────────
  function getDoc() {
    for (const f of document.querySelectorAll("iframe")) {
      try {
        const doc = f.contentDocument || f.contentWindow.document;
        if (doc && doc.querySelector('[data-auto="button_show_more"], [data-auto="row"]')) {
          return doc;
        }
      } catch (e) { /* cross-origin, skip */ }
    }
    // fallback: maybe we're already inside the iframe context
    if (document.querySelector('[data-auto="button_show_more"], [data-auto="row"]')) {
      return document;
    }
    return null;
  }

  // ── Show More button ───────────────────────────────────────────────────────
  function findShowMoreButton(doc) {
    // Exact selector from the HTML
    const btn = doc.querySelector('[data-auto="button_show_more"]');
    if (btn) return btn;
    // Fallback: any button whose text is "Show more"
    for (const el of doc.querySelectorAll("button, span")) {
      if (el.textContent.trim().toLowerCase() === "show more") return el;
    }
    return null;
  }

  // ── Count loaded rows ──────────────────────────────────────────────────────
  function countRows(doc) {
    return doc.querySelectorAll('[data-auto="row"]').length;
  }

  // ── Scrape all visible rows ────────────────────────────────────────────────
  function extractTrades(doc) {
    const trades = [];
    const rows = doc.querySelectorAll('[data-auto="row"]');

    for (const row of rows) {
      try {
        // Symbol: first div inside [data-auto="trade_symbol"] that contains the pair name
        const symbolEl  = row.querySelector('[data-auto="trade_symbol"] .fXFc_lWy > div:first-child');
        // Type: chip badge text
        const typeEl    = row.querySelector('[data-auto="trade_type_badge"] span');
        // Times
        const openEl    = row.querySelector('[data-auto="open_date"]');
        const closeEl   = row.querySelector('[data-auto="close_date"]');
        // Lots
        const lotsEl    = row.querySelector('[data-auto="size"]');
        // Prices
        const openPrEl  = row.querySelector('[data-auto="open_price"]');
        const closePrEl = row.querySelector('[data-auto="close_price"]');
        // Profit: first span inside [data-auto="profit"]
        const profitEl  = row.querySelector('[data-auto="profit"] span[dir="ltr"] span:first-child');
        const profitCur = row.querySelector('[data-auto="profit"] span[dir="ltr"] span:last-child');

        const symbol    = symbolEl  ? symbolEl.textContent.trim()  : "";
        const type      = typeEl    ? typeEl.textContent.trim()     : "";
        const openTime  = openEl    ? openEl.textContent.trim()     : "";
        const closeTime = closeEl   ? closeEl.textContent.trim()    : "";
        const lots      = lotsEl    ? lotsEl.textContent.trim()     : "";
        const openPrice = openPrEl  ? openPrEl.textContent.trim()   : "";
        const closePrice= closePrEl ? closePrEl.textContent.trim()  : "";
        const profitVal = profitEl  ? profitEl.textContent.trim()   : "";
        const currency  = profitCur ? profitCur.textContent.trim()  : "USD";
        const profit    = profitVal ? `${profitVal} ${currency}`.trim() : "";

        if (symbol && type) {
          trades.push({ symbol, type, openTime, closeTime, lots, openPrice, closePrice, profit });
        }
      } catch (e) { /* skip bad row */ }
    }
    return trades;
  }

  // ── Actions ────────────────────────────────────────────────────────────────
  async function handleScrape() {
    const doc = getDoc();
    if (!doc) return { success: false, error: "Could not find trade table. Make sure Closed tab is selected." };
    const data = extractTrades(doc);
    return { success: true, data, count: data.length };
  }

  async function clickShowMore() {
    const doc = getDoc();
    if (!doc) return { success: false, error: "Trade table not found" };
    const btn = findShowMoreButton(doc);
    if (!btn) return { success: false, error: "Show More button not found — all trades may be loaded already" };

    const before = countRows(doc);
    btn.click();
    const ok = await waitFor(() => countRows(doc) > before, 10000, 300);
    return { success: ok, newCount: countRows(doc), error: ok ? null : "Timeout — no new rows appeared" };
  }

  async function scrapeAll(options = {}) {
    const doc = getDoc();
    if (!doc) return { success: false, error: "Trade table not found" };

    let clicks = 0;
    const maxClicks = (options && options.maxClicks) || 300;

    while (clicks < maxClicks) {
      const btn = findShowMoreButton(doc);
      if (!btn) break;                          // no button = all loaded

      const before = countRows(doc);
      btn.click();
      clicks++;

      // Scroll the button into view so it remains clickable
      try { btn.scrollIntoView({ behavior: "smooth", block: "center" }); } catch(e) {}

      const ok = await waitFor(() => countRows(doc) > before, 12000, 400);
      if (!ok) break;                           // timeout = stop
      await sleep(600);
    }

    const data = extractTrades(doc);
    return { success: true, data, count: data.length, clicks };
  }

  // ── Helpers ────────────────────────────────────────────────────────────────
  function waitFor(fn, timeout = 8000, interval = 300) {
    return new Promise(resolve => {
      const start = Date.now();
      const id = setInterval(() => {
        if (fn()) { clearInterval(id); resolve(true); }
        else if (Date.now() - start >= timeout) { clearInterval(id); resolve(false); }
      }, interval);
    });
  }

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
})();
