/*
 * DOI detection helpers.
 *
 * Written as a classic script so the same file works in:
 *   - content scripts (listed before content.js in the manifest)
 *   - the module service worker and side panel (via a side-effect import)
 *   - Node tests (reads globalThis.DoiUtils)
 */
(function (root) {
  'use strict';

  const DOI_RE = /10\.\d{4,9}\/[^\s"'<>]+/i;
  const DOI_RE_G = /10\.\d{4,9}\/[^\s"'<>]+/gi;
  const TRAILING_JUNK = /[.,;:)\]}>'"]$/;
  // Path segments publishers append after the DOI in their URLs.
  const URL_SUFFIXES =
    /\/(full|abstract|pdf|epdf|pdfdirect|pdfft|html|fulltext|references|figures|tables|suppl_file|meta|citedby|info|metrics|reader)(\/.*)?$/i;

  // Meta tag names that carry the article's own DOI, in priority order.
  const META_NAMES = [
    'citation_doi',
    'prism.doi',
    'bepress_citation_doi',
    'dc.identifier',
    'dcterms.identifier',
    'eprints.doi',
    'wkhealth_doi',
    'doi'
  ];

  function stripTrailing(doi) {
    while (TRAILING_JUNK.test(doi)) {
      const last = doi[doi.length - 1];
      if (last === ')') {
        const opens = (doi.match(/\(/g) || []).length;
        const closes = (doi.match(/\)/g) || []).length;
        if (opens >= closes) break; // balanced paren is part of the DOI
      }
      doi = doi.slice(0, -1);
    }
    return doi;
  }

  /** Turn "https://doi.org/10.1/ABC.", "doi:10.1/abc" etc. into "10.1/abc", or null. */
  function normalizeDoi(raw) {
    if (!raw || typeof raw !== 'string') return null;
    let s = raw.trim();
    try { s = decodeURIComponent(s); } catch (_) { /* keep as is */ }
    s = s.replace(/^(https?:\/\/)?(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
    const m = s.match(DOI_RE);
    if (!m) return null;
    const doi = stripTrailing(m[0]);
    return doi.length > 8 ? doi.toLowerCase() : null;
  }

  const ARXIV_NEW = /^(\d{4}\.\d{4,5})(v\d+)?$/;
  const ARXIV_OLD = /^([a-z-]+(?:\.[a-z]{2})?\/\d{7})(v\d+)?$/i;

  /** arXiv IDs have DataCite DOIs: 2301.12345v2 -> 10.48550/arxiv.2301.12345 */
  function arxivIdToDoi(id) {
    if (!id || typeof id !== 'string') return null;
    const clean = id.trim().replace(/^arxiv:/i, '').replace(/\.pdf$/i, '');
    const m = clean.match(ARXIV_NEW) || clean.match(ARXIV_OLD);
    return m ? ('10.48550/arxiv.' + m[1]).toLowerCase() : null;
  }

  function arxivFromUrl(u) {
    if (!/(^|\.)arxiv\.org$/i.test(u.hostname)) return null;
    const m = u.pathname.match(/^\/(?:abs|pdf|html)\/(.+?)\/?$/);
    return m ? arxivIdToDoi(m[1]) : null;
  }

  /** DOI from a page URL (works for PDFs, where content scripts can't run). */
  function fromUrl(url) {
    if (!url) return null;
    let u;
    try { u = new URL(url); } catch (_) { return null; }
    if (!/^https?:$/.test(u.protocol)) return null;

    const arxiv = arxivFromUrl(u);
    if (arxiv) return arxiv;

    const param = u.searchParams.get('doi') || u.searchParams.get('DOI');
    let candidate = param || u.pathname;
    try { candidate = decodeURIComponent(candidate); } catch (_) { /* keep */ }
    const m = candidate.match(DOI_RE);
    if (!m) return null;
    const doi = m[0].replace(URL_SUFFIXES, '').replace(/\.pdf$/i, '');
    return normalizeDoi(doi);
  }

  /** DOI from <meta> tags: [{ name, content }] */
  function fromMeta(metas) {
    if (!Array.isArray(metas)) return null;
    const lower = metas.map((m) => ({
      name: String(m.name || '').toLowerCase(),
      content: String(m.content || '')
    }));
    for (const want of META_NAMES) {
      for (const m of lower) {
        if (m.name === want) {
          const d = normalizeDoi(m.content);
          if (d) return d;
        }
      }
    }
    for (const m of lower) {
      if (m.name === 'citation_arxiv_id') {
        const d = arxivIdToDoi(m.content);
        if (d) return d;
      }
    }
    return null;
  }

  /** All distinct DOIs in a block of text, in order of appearance. */
  function allFromText(text) {
    if (!text) return [];
    const seen = new Set();
    for (const m of String(text).matchAll(DOI_RE_G)) {
      const d = normalizeDoi(m[0]);
      if (d) seen.add(d);
    }
    return [...seen];
  }

  const api = { normalizeDoi, fromUrl, fromMeta, allFromText, arxivIdToDoi };
  root.DoiUtils = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
