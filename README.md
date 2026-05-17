# Exness Trade Scraper — Chrome Extension

## Installation

1. Open Chrome and go to: `chrome://extensions/`
2. Enable **Developer Mode** (toggle in top-right)
3. Click **"Load unpacked"**
4. Select the `exness-scraper` folder
5. The extension icon appears in your toolbar ✓

## Usage

1. Log in to Exness Social Trading
2. Navigate to the **Closed** trades tab
3. Click the extension icon in Chrome toolbar
4. Choose an action:

| Button | What it does |
|--------|-------------|
| ⚡ Scrape All Trades | Auto-clicks "Show More" repeatedly until all trades are loaded, then extracts everything |
| ⬇ Click "Show More" | Manually clicks Show More once |
| 👁 Scrape Visible Only | Extracts only currently visible rows |

5. After scraping, **Export CSV** or **Export JSON**

## Files

```
exness-scraper/
├── manifest.json      # Extension config
├── popup.html         # UI
├── popup.js           # UI logic + export
├── content.js         # Page scraper + Show More clicker
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

## Notes

- Works on `my.ex-markets.pro` and `*.exness.com`
- "Scrape All" will keep clicking Show More up to 200 times
- Exports include: Symbol, Type, Open/Close Time, Lots, Prices, Profit
