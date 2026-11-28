<p align="center"><img src="icons/logo.svg" width="72" alt="Paper Sidekick logo"></p>

# Paper Sidekick

A Chrome side panel that appears on any paper page (journal, arXiv, PubMed, publisher PDF) and answers three questions in seconds:

1. **Can I trust it?** Retractions, expressions of concern and corrections (Crossref + Retraction Watch, OpenAlex). The toolbar badge turns red **!** on retracted papers without you opening anything. It also flags **retracted papers in the reference list**.
2. **Can I read it for free, legally?** Best open-access copy (publisher, repository or preprint) with version and licence.
3. **What came next?** Citation count, the most-cited and newest citing papers (citing papers that were retracted are tagged).

Plus one-click **BibTeX**, **RIS** (Zotero/Mendeley/EndNote) and DOI link.

Each section starts collapsed and shows its result in the header (e.g. *No issues*, *Free PDF*, *1.2K*), so you only open what you need. A retraction or expression of concern opens automatically.

## Install

> A Chrome Web Store listing is on the way. Until then, install it manually. It takes about a minute.

1. **Download** `paper-sidekick-vX.Y.Z.zip` from the [latest release](https://github.com/ashmit27j/paper-sidekick/releases/latest) (under *Assets*).
2. **Unzip it** into a folder you'll keep (e.g. `Documents/paper-sidekick`). Chrome loads the extension from that folder, so don't delete it afterwards.
3. Open **`chrome://extensions`** in the address bar.
4. Turn on **Developer mode** (toggle, top right).
5. Click **Load unpacked** and select the unzipped folder, the one that contains `manifest.json`.
6. Click the puzzle-piece icon in the toolbar and **pin** Paper Sidekick so the badge is always visible.

Works in Chrome 116+ and other Chromium browsers with side panel support (Edge, Brave, Arc).

### Use it

- Open any paper, for example this retracted one: https://pubs.acs.org/doi/10.1021/am300292v
- Click the toolbar icon to open the side panel. The badge shows the status at a glance: red **!** retracted, **?** expression of concern, **C** corrected.
- No paper detected? Paste a DOI, doi.org link, publisher URL or arXiv ID into the box at the top of the panel.
- Click a section header (Integrity, Free full text, Citations, Cite & export) to expand it.

### Optional settings

Open the panel's settings icon (top right), or right-click the toolbar icon → **Options**:

- **Email**: sent to Crossref and OpenAlex for their faster "polite" service.
- **OpenAlex API key**: free at https://openalex.org/settings/api. Recommended: without it, citation lists can hit the daily limit.

### Update

Download the newer zip, replace the contents of your folder with it, then press the reload icon on the Paper Sidekick card in `chrome://extensions`.

### Uninstall

`chrome://extensions` → Paper Sidekick → **Remove**, then delete the folder.

### Privacy

Only the DOI of the paper you're viewing (plus your email/key if you set them) is sent to Crossref and OpenAlex. Nothing else about your browsing leaves your browser.

## How it works

```
content.js ──DOI from <meta>, URL, or a single DOI link──▶ background.js
                                                            │ stores DOI per tab (storage.session)
                                                            │ Crossref check → badge (! ? C •)
sidepanel.js ◀──── reads tab DOI ───────────────────────────┘
   │ Crossref  /works/{doi}             → metadata + updated-by notices
   │ OpenAlex  /works/doi:{doi}         → OA locations, is_retracted, citation count
   │ OpenAlex  /works?filter=cites:W…   → citing papers (most cited / newest)
   └ OpenAlex  /works?filter=cited_by:W…,is_retracted:true → retracted references
```

| File | Role |
|---|---|
| `manifest.json` | MV3 manifest: side panel, module service worker, content script |
| `lib/doi.js` | DOI detection and normalisation (meta tags, publisher URLs, arXiv → DataCite DOI) |
| `lib/parse.js` | Pure functions: API JSON → UI data, BibTeX/RIS export (unit-tested) |
| `lib/api.js` | Fetch with timeout + 6-hour session cache |
| `background.js` | Tracks DOI per tab, sets warning badge, handles PDFs via URL |
| `sidepanel/` | The UI. All API data is rendered with `textContent`, never `innerHTML` |
| `options/` | Email + OpenAlex key (chrome.storage.sync) |

## Develop

Clone the repo and use **Load unpacked** on the repo folder directly.

```bash
npm test          # unit tests (node:test, no dependencies)
npm run check     # manifest files exist, all JS parses
npm run icons     # regenerate the PNG icons (needs Python + Pillow)
npm run zip       # tests + checks, then dist/paper-sidekick-v<version>.zip (release / Web Store upload)
```

After editing, hit the reload icon on the extension card in `chrome://extensions`.

## Notes and limits

- **OpenAlex needs an API key since Feb 2026.** Keys are free and come with a daily allowance. Single-paper lookups are cheap, citation lists cost more. Without a key the panel still works but citation lists may hit the limit. The panel shows a clear message when that happens.
- **"No notices found" isn't proof a paper is sound.** The UI says so.
- Content scripts don't run inside Chrome's PDF viewer, so PDFs are only detected when the DOI is in the URL (Wiley, ACS, arXiv and many others do this).
- Some sites (e.g. ScienceDirect) load metadata late. The SPA watcher re-checks after URL changes. If a site is missed, add a site-specific rule in `content.js`.

## Before publishing to the Chrome Web Store

- [ ] Add 1280×800 screenshots and a 440×280 promo tile.
- [ ] Write a privacy policy page. The extension sends DOIs of viewed papers to Crossref and OpenAlex, which counts as handling browsing-related data. The text in `options.html` is a starting point.
- [ ] Permission justifications: `storage` (settings, cache), `sidePanel` (UI), http/https host access + content script (detect the paper’s DOI from page metadata or the URL, including PDFs; call Crossref/OpenAlex; nothing else is read or sent).
- [ ] Single-purpose statement: "Shows integrity, access and citation information for the scholarly article on the current page."
- [ ] Consider narrowing the content script to an allow-list of scholarly domains plus `activeTab` for the rest. It makes review faster and the install warning milder, at the cost of automatic badges on unlisted sites.
- [ ] Never link to shadow libraries.

## Roadmap

See the end of `docs/PAIN_POINTS.md`. The highest-value next step is probably the **manuscript reference scanner**: paste a bibliography, get every retracted or corrected reference flagged before submission.

## Releasing

1. Bump `version` in `manifest.json` and `package.json`.
2. `npm run zip`
3. `gh release create vX.Y.Z dist/paper-sidekick-vX.Y.Z.zip --title "vX.Y.Z" --notes "..."`

The same zip is what you upload to the Chrome Web Store developer dashboard.
