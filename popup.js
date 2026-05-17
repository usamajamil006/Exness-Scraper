// popup.js

let scrapedData = [];
let totalClicks = 0;
let busy = false;

// ── DOM refs ────────────────────────────────────────────────────────────────
const statusDot = document.getElementById("statusDot");
const statusText = document.getElementById("statusText");
const spinner = document.getElementById("spinner");
const log = document.getElementById("log");
const statTrades = document.getElementById("statTrades");
const statClicks = document.getElementById("statClicks");
const statProfit = document.getElementById("statProfit");
const progressWrap = document.getElementById("progressWrap");
const progressFill = document.getElementById("progressFill");
const progressLabel = document.getElementById("progressLabel");
const exportRow = document.getElementById("exportRow");

// ── Init ────────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", async () => {
  await checkPage();

  document.getElementById("btnScrapeAll").addEventListener("click", () => runScrapeAll());
  document.getElementById("btnShowMore").addEventListener("click", () => runShowMore());
  document.getElementById("btnScrapeVisible").addEventListener("click", () => runScrapeVisible());
  document.getElementById("btnExportCSV").addEventListener("click", exportCSV);
  document.getElementById("btnExportJSON").addEventListener("click", exportJSON);
  document.getElementById("btnClearLog").addEventListener("click", clearLog);
});

// ── Page check ──────────────────────────────────────────────────────────────
async function checkPage() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = tab?.url || "";
    const isExness = url.includes("exness") || url.includes("ex-markets");

    if (!isExness) {
      setStatus("error", "Not on Exness page");
      addLog("⚠ Navigate to Exness Social Trading closed trades tab.", "warn");
      disableButtons();
      return false;
    }

    // Ping content script
    try {
      const res = await sendMessage({ action: "ping" });
      if (res?.ok) {
        setStatus("connected", "Connected · " + shortenUrl(url));
        return true;
      }
    } catch {
      // Content script might not be injected yet — try injecting
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content.js"],
      });
      setStatus("connected", "Injected · Ready");
      return true;
    }
  } catch (e) {
    setStatus("error", "Error: " + e.message);
    return false;
  }
}

// ── Actions ─────────────────────────────────────────────────────────────────
async function runScrapeAll() {
  if (busy) return;
  setBusy(true);
  scrapedData = [];
  totalClicks = 0;
  setProgress(true, "Starting…", 0);
  addLog("⚡ Starting full scrape — auto-clicking Show More…", "info");

  try {
    const res = await sendMessage({ action: "scrapeAll", options: { maxClicks: 200 } });

    if (res?.success) {
      scrapedData = res.data || [];
      totalClicks = res.clicks || 0;
      updateStats();
      addLog(`✓ Done! Scraped ${scrapedData.length} trades after ${totalClicks} clicks.`, "success");
      showExport();
    } else {
      addLog("✗ Scrape failed: " + (res?.error || "unknown error"), "error");
    }
  } catch (e) {
    addLog("✗ Error: " + e.message, "error");
  }

  setProgress(false);
  setBusy(false);
}

async function runShowMore() {
  if (busy) return;
  setBusy(true);
  addLog("⬇ Clicking Show More…", "info");

  try {
    const res = await sendMessage({ action: "clickShowMore" });
    if (res?.success) {
      totalClicks++;
      statClicks.textContent = totalClicks;
      addLog(`✓ Loaded more rows. Total visible: ${res.newCount}`, "success");
    } else {
      addLog("✗ " + (res?.error || "Show More not found"), "warn");
    }
  } catch (e) {
    addLog("✗ " + e.message, "error");
  }

  setBusy(false);
}

async function runScrapeVisible() {
  if (busy) return;
  setBusy(true);
  addLog("👁 Scraping visible trades…", "info");

  try {
    const res = await sendMessage({ action: "scrape" });
    if (res?.success) {
      scrapedData = res.data || [];
      updateStats();
      addLog(`✓ Extracted ${scrapedData.length} trades from page.`, "success");
      showExport();
    } else {
      addLog("✗ " + (res?.error || "Scrape failed"), "error");
    }
  } catch (e) {
    addLog("✗ " + e.message, "error");
  }

  setBusy(false);
}

// ── Export ───────────────────────────────────────────────────────────────────
function exportCSV() {
  if (!scrapedData.length) return addLog("No data to export.", "warn");
  const headers = ["Symbol", "Type", "Open Time", "Close Time", "Lots", "Open Price", "Close Price", "Profit"];
  const rows = scrapedData.map((t) => [
    t.symbol, t.type, t.openTime, t.closeTime, t.lots, t.openPrice, t.closePrice, t.profit,
  ].map(csvEscape).join(","));
  const csv = [headers.join(","), ...rows].join("\n");
  downloadFile("exness_trades_" + dateStr() + ".csv", csv, "text/csv");
  addLog(`📄 CSV exported — ${scrapedData.length} rows.`, "success");
}

function exportJSON() {
  if (!scrapedData.length) return addLog("No data to export.", "warn");
  const json = JSON.stringify({ exportedAt: new Date().toISOString(), count: scrapedData.length, trades: scrapedData }, null, 2);
  downloadFile("exness_trades_" + dateStr() + ".json", json, "application/json");
  addLog(`🗂 JSON exported — ${scrapedData.length} records.`, "success");
}

function downloadFile(name, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename: name, saveAs: true });
}

// ── UI helpers ───────────────────────────────────────────────────────────────
function setStatus(state, text) {
  statusDot.className = "status-dot " + (state === "connected" ? "connected" : state === "error" ? "error" : "");
  statusText.textContent = text;
}

function setBusy(b) {
  busy = b;
  spinner.className = "spinner" + (b ? " visible" : "");
  document.querySelectorAll(".btn").forEach((el) => (el.disabled = b));
}

function setProgress(visible, label = "", pct = 0) {
  progressWrap.className = "progress-wrap" + (visible ? " visible" : "");
  progressFill.style.width = pct + "%";
  progressLabel.textContent = label;
}

function addLog(msg, type = "") {
  const line = document.createElement("div");
  line.className = "log-line " + type;
  const t = new Date().toLocaleTimeString("en-GB", { hour12: false });
  line.textContent = `[${t}] ${msg}`;
  log.appendChild(line);
  log.scrollTop = log.scrollHeight;
}

function clearLog() {
  log.innerHTML = '<div class="log-line">Log cleared.</div>';
}

function showExport() {
  exportRow.style.display = "flex";
}

function disableButtons() {
  document.querySelectorAll(".btn").forEach((el) => (el.disabled = true));
}

function updateStats() {
  statTrades.textContent = scrapedData.length;
  statClicks.textContent = totalClicks;

  // Calculate total profit
  let total = 0;
  let hasProfit = false;
  for (const t of scrapedData) {
    const m = (t.profit || "").match(/([+-]?\d+\.?\d*)/);
    if (m) {
      total += parseFloat(m[1]);
      hasProfit = true;
    }
  }
  if (hasProfit) {
    statProfit.textContent = (total >= 0 ? "+" : "") + total.toFixed(2);
    statProfit.style.color = total >= 0 ? "var(--green)" : "var(--red)";
  }
}

// ── Messaging ────────────────────────────────────────────────────────────────
async function sendMessage(msg) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return chrome.tabs.sendMessage(tab.id, msg);
}

// ── Utils ────────────────────────────────────────────────────────────────────
function csvEscape(val) {
  val = String(val || "");
  if (val.includes(",") || val.includes('"') || val.includes("\n")) {
    return '"' + val.replace(/"/g, '""') + '"';
  }
  return val;
}

function dateStr() {
  return new Date().toISOString().slice(0, 10);
}

function shortenUrl(url) {
  try {
    const u = new URL(url);
    return u.hostname + u.pathname.slice(0, 20);
  } catch {
    return url.slice(0, 30);
  }
}
