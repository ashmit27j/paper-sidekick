// Detects the DOI of the paper on the current page and tells the background worker.
(function () {
  'use strict';
  const D = globalThis.DoiUtils;
  if (!D || window.top !== window) return; // top frame only

  function collectMeta() {
    return Array.from(document.querySelectorAll('meta[name], meta[property]')).map((m) => ({
      name: m.getAttribute('name') || m.getAttribute('property') || '',
      content: m.getAttribute('content') || ''
    }));
  }

  function detect() {
    const meta = D.fromMeta(collectMeta());
    if (meta) return { doi: meta, source: 'meta' };

    const url = D.fromUrl(location.href);
    if (url) return { doi: url, source: 'url' };

    // Last resort: a page that links to exactly one DOI is probably about that paper.
    // Pages with many DOI links (reference lists, search results) are skipped.
    const links = Array.from(document.querySelectorAll('a[href*="doi.org/10."]'))
      .map((a) => D.normalizeDoi(a.getAttribute('href')))
      .filter(Boolean);
    const distinct = [...new Set(links)];
    if (distinct.length === 1) return { doi: distinct[0], source: 'link' };

    return null;
  }

  let lastKey = null;
  function report() {
    const found = detect();
    const key = location.href + '|' + (found ? found.doi : '');
    if (key === lastKey) return;
    lastKey = key;
    chrome.runtime
      .sendMessage({ type: 'PAGE_DOI', doi: found ? found.doi : null, source: found ? found.source : null })
      .catch(() => { /* worker asleep or extension reloaded */ });
  }

  report();

  // Single-page apps (e.g. some journal readers) change the URL without reloading.
  let lastHref = location.href;
  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (location.href !== lastHref) {
      lastHref = location.href;
      setTimeout(report, 800); // let the new page's meta tags render
    }
  }, 1500);

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === 'DETECT') {
      sendResponse(detect());
    }
  });
})();
