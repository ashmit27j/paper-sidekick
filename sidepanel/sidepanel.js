import '../lib/doi.js';
import { getCrossref, getOpenAlexWork, getCiting, getRetractedReferences, getSettings } from '../lib/api.js';
import {
  metaFromCrossref, metaFromOpenAlex, formatAuthors, integrityFromCrossref, mergeIntegrity,
  oaFromOpenAlex, worksList, openAlexShortId, toBibtex, toRis, citeKey
} from '../lib/parse.js';
import { icon } from './icons.js';

const D = globalThis.DoiUtils;
const main = document.getElementById('main');
const footer = document.getElementById('footer');
const EXAMPLE_DOI = '10.1021/am300292v'; // a retracted paper, handy for demos

let currentDoi = null;
let renderToken = 0;
let manual = false; // a pasted DOI stays on screen until the tab changes
let opened = {}; // section id -> true when the user opened it (remembered). Sections start collapsed.

/* ---------------- DOM helpers (API data only ever goes in as text) ---------------- */

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'href') {
      const safe = safeUrl(v);
      if (safe) { node.href = safe; node.target = '_blank'; node.rel = 'noopener noreferrer'; }
    } else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

function safeUrl(u) {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch (_) {
    return null;
  }
}

const doiUrl = (doi) => `https://doi.org/${doi}`;
const compact = (n) => new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const skeleton = (n = 3) => Array.from({ length: n }, (_, i) => el('div', { class: 'skeleton', style: `width:${92 - i * 18}%` }));

function toast(text) {
  const t = el('div', { class: 'toast', role: 'status' }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), 1800);
}

/** Swap a button's icon + label to a "done" state briefly. */
function flashDone(btn, label) {
  const old = [...btn.childNodes];
  btn.classList.add('done');
  btn.replaceChildren(icon('check', btn.classList.contains('tile') ? 18 : 15), el('span', { class: btn.classList.contains('tile') ? 'tile-label' : '' }, label));
  setTimeout(() => { btn.classList.remove('done'); btn.replaceChildren(...old); }, 1500);
}

async function copyText(text, btn, label = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    if (btn) flashDone(btn, label); else toast(label);
  } catch (_) {
    toast('Couldn’t copy. Check clipboard permissions.');
  }
}

/* ---------------- collapsible section ---------------- */

function makeSection(id, title, iconName) {
  const bodyId = `sec-${id}`;
  const pill = el('span', { class: 'pill loading' }, 'Checking');
  const body = el('div', { class: 'sec-body', id: bodyId, hidden: !opened[id] }, ...skeleton(2));
  const head = el('button', {
    class: 'sec-head', type: 'button', 'aria-expanded': String(Boolean(opened[id])), 'aria-controls': bodyId,
    onclick: () => setOpen(body.hidden, true)
  },
    el('span', { class: 'sec-icon' }, icon(iconName, 16)),
    el('span', { class: 'sec-title' }, title),
    pill,
    icon('chevron', 16, 'chev'));

  function setOpen(open, remember) {
    body.hidden = !open;
    head.setAttribute('aria-expanded', String(open));
    if (!remember) return;
    opened[id] = open;
    chrome.storage.local.set({ 'ui:open': opened }).catch(() => {});
  }

  return {
    root: el('section', { class: 'card', 'aria-label': title }, head, body),
    body,
    setSummary(text, tone) {
      if (!text) { pill.hidden = true; return; }
      pill.hidden = false;
      pill.className = `pill ${tone ? 'tone-' + tone : 'plain'}`;
      pill.textContent = text;
    },
    fill(...nodes) { body.replaceChildren(...nodes.filter(Boolean)); },
    open() { setOpen(true, false); } // for this paper only; not remembered
  };
}

/* ---------------- empty state ---------------- */

function showEmpty() {
  currentDoi = null;
  renderToken++;
  main.replaceChildren(
    el('div', { class: 'card empty' },
      el('div', { class: 'empty-art' }, icon('file', 24)),
      el('h2', {}, 'No paper on this page'),
      el('p', {}, 'Open an article on a journal site, arXiv or PubMed, or paste a DOI above.'),
      el('button', { class: 'btn', type: 'button', onclick: () => lookup(EXAMPLE_DOI) },
        icon('arrowRight', 15), 'Try an example'))
  );
}

/* ---------------- main render ---------------- */

async function show(doi, source) {
  if (!doi) return showEmpty();
  if (doi === currentDoi) return;
  currentDoi = doi;
  const token = ++renderToken;
  const stale = () => token !== renderToken;

  const paper = el('article', { class: 'card paper' }, ...skeleton(3));
  const integ = makeSection('integrity', 'Integrity', 'shield');
  const access = makeSection('access', 'Free full text', 'book');
  const cites = makeSection('citations', 'Citations', 'network');
  const exp = makeSection('export', 'Cite & export', 'download');
  exp.setSummary(null);
  main.replaceChildren(paper, integ.root, access.root, cites.root, exp.root);

  const [cr, oa] = await Promise.allSettled([getCrossref(doi), getOpenAlexWork(doi)]);
  if (stale()) return;
  const crMsg = cr.status === 'fulfilled' ? cr.value : null;
  const work = oa.status === 'fulfilled' ? oa.value : null;
  const meta = metaFromCrossref(crMsg) || metaFromOpenAlex(work);

  if (!meta) {
    const errs = [cr, oa].filter((r) => r.status === 'rejected').map((r) => r.reason.message);
    main.replaceChildren(el('div', { class: 'card empty' },
      el('div', { class: 'empty-art' }, icon(errs.length ? 'alert' : 'search', 24)),
      el('h2', {}, errs.length ? 'Couldn’t reach the databases' : 'Paper not found'),
      el('p', {}, errs.length ? errs.join(' · ') : `${doi} isn’t in Crossref or OpenAlex.`),
      errs.length ? el('button', { class: 'btn', type: 'button', onclick: () => { currentDoi = null; show(doi, source); } }, icon('refresh', 15), 'Try again') : null));
    return;
  }
  meta.doi = meta.doi || doi;

  const doiLink = el('a', { href: doiUrl(meta.doi), title: 'Open on publisher site' }, meta.doi);
  const copyDoi = el('button', { class: 'icon-btn sm', type: 'button', title: 'Copy DOI link', 'aria-label': 'Copy DOI link' }, icon('copy', 14));
  copyDoi.addEventListener('click', () => copyText(doiUrl(meta.doi), null, 'DOI link copied'));
  paper.replaceChildren(...[
    el('h1', {}, meta.title),
    meta.authors.length ? el('div', { class: 'authors' }, formatAuthors(meta.authors)) : null,
    el('div', { class: 'venue' }, [meta.venue, meta.year].filter(Boolean).join(' · ')),
    el('div', { class: 'doi-row' }, doiLink, copyDoi,
      el('a', { class: 'icon-btn sm', href: doiUrl(meta.doi), title: 'Open', 'aria-label': 'Open on publisher site', style: 'flex:none' }, icon('external', 14))),
    source === 'link' ? el('div', { class: 'note' }, icon('info', 14), 'Found from a link on this page. Check it’s the right paper.') : null
  ].filter(Boolean));

  renderIntegrity(integ, crMsg, work, cr.status === 'rejected' ? cr.reason : null, stale);
  renderAccess(access, work, doi);
  renderCitations(cites, work, meta, stale);
  renderExport(exp, meta);
}

/* ---------------- integrity ---------------- */

const STATUS_VIEW = {
  retracted: { tone: 'red', pill: 'Retracted', icon: 'shieldAlert', title: 'This paper has been retracted', text: 'Read the notice before relying on or citing its findings.' },
  concern: { tone: 'amber', pill: 'Concern', icon: 'alert', title: 'Expression of concern', text: 'The journal has flagged possible problems with this paper.' },
  corrected: { tone: 'blue', pill: 'Corrected', icon: 'info', title: 'A correction was issued', text: 'Check the correction before citing specific results.' },
  none: { tone: 'green', pill: 'No issues', icon: 'shieldCheck', title: 'No notices found', text: 'Checked Crossref (incl. Retraction Watch) and OpenAlex. Not a guarantee.' }
};

function renderIntegrity(sec, crMsg, work, crError, stale) {
  if (crError && !work) {
    sec.setSummary('Unknown', 'grey');
    sec.fill(el('div', { class: 'status tone-grey' }, icon('info', 18),
      el('div', {}, el('div', { class: 'status-title' }, 'Couldn’t check'), el('div', { class: 'status-text' }, crError.message))));
    return;
  }
  const merged = mergeIntegrity(integrityFromCrossref(crMsg), work);
  const v = STATUS_VIEW[merged.status];
  sec.setSummary(v.pill, v.tone);
  if (merged.status === 'retracted' || merged.status === 'concern') sec.open(); // a warning is worth showing unasked

  const parts = [
    el('div', { class: `status tone-${v.tone}` }, icon(v.icon, 18),
      el('div', {}, el('div', { class: 'status-title' }, v.title), el('div', { class: 'status-text' }, v.text)))
  ];

  if (merged.notices.length) {
    parts.push(el('div', { class: 'subhead' }, 'Notices'),
      el('ul', { class: 'rows' }, merged.notices.map((n) => {
        const inner = [icon('file', 15), el('div', { class: 'row-main' },
          el('div', { class: 'row-title' }, n.label),
          el('div', { class: 'row-meta' }, [n.date, n.source].filter(Boolean).join(' · ')))];
        return el('li', { class: `row ${n.kind === 'retracted' ? 'bad' : ''}` },
          n.doi ? el('a', { class: 'row-link', href: doiUrl(n.doi) }, ...inner, icon('external', 14)) : inner);
      })));
  }
  if (merged.isNotice) {
    parts.push(el('div', { class: 'note' }, icon('info', 14), 'This record is itself a retraction or correction notice.'));
  }

  const refs = el('div');
  parts.push(refs);
  sec.fill(...parts);

  const id = openAlexShortId(work);
  if (!id) return;
  getRetractedReferences(id).then((resp) => {
    const list = worksList(resp);
    if (stale() || !list.length) return;
    if (merged.status === 'none') sec.setSummary(`${list.length} retracted ref${list.length > 1 ? 's' : ''}`, 'amber');
    refs.replaceChildren(
      el('div', { class: 'subhead' }, `Retracted papers it cites (${list.length})`),
      el('ul', { class: 'rows' }, list.map((w) => el('li', { class: 'row warn' },
        el('a', { class: 'row-link', href: w.url }, icon('alert', 15),
          el('div', { class: 'row-main' }, el('div', { class: 'row-title' }, w.title),
            el('div', { class: 'row-meta' }, w.year ? String(w.year) : '')))))));
  }).catch(() => {});
}

/* ---------------- access ---------------- */

function renderAccess(sec, work, doi) {
  const oa = oaFromOpenAlex(work, doi);
  if (oa && oa.best) {
    const b = oa.best;
    sec.setSummary(b.isPdf ? 'Free PDF' : 'Free', 'green');
    const parts = [
      el('a', { class: 'btn primary block', href: b.url },
        icon(b.isPdf ? 'download' : 'book', 16),
        el('span', { class: 'grow' }, b.isPdf ? 'Open free PDF' : 'Read free version'),
        icon('external', 14)),
      el('div', { class: 'oa-meta' }, [b.where, b.version, b.license].filter(Boolean).map((t) => el('span', {}, t)))
    ];
    if (oa.others.length) {
      parts.push(el('div', { class: 'subhead' }, 'Other free copies'),
        el('ul', { class: 'rows' }, oa.others.map((o) => el('li', { class: 'row' },
          el('a', { class: 'row-link', href: o.url }, icon('file', 15),
            el('div', { class: 'row-main' }, el('div', { class: 'row-title' }, o.where),
              el('div', { class: 'row-meta' }, [o.version, o.license].filter(Boolean).join(' · ') || 'Free copy')),
            icon('external', 14))))));
    }
    sec.fill(...parts);
    return;
  }

  sec.setSummary('Paywalled', 'grey');
  const title = work && work.display_name;
  sec.fill(
    el('div', { class: 'closed' }, icon('lock', 16),
      el('div', {}, el('div', { style: 'font-weight:600;color:var(--text)' }, 'No legal free copy found'),
        el('div', { class: 'muted', style: 'margin-top:2px' }, 'Try your library or interlibrary loan, or email the author. Most are happy to share.'))),
    title ? el('div', { class: 'btn-row' },
      el('a', { class: 'btn', href: `https://scholar.google.com/scholar?q=${encodeURIComponent(title)}` }, icon('search', 15), 'Find other versions')) : null
  );
}

/* ---------------- citations ---------------- */

function renderCitations(sec, work, meta, stale) {
  const id = openAlexShortId(work);
  const count = work ? work.cited_by_count : meta.citedBy;
  sec.setSummary(count != null ? compact(count) : '—', null);
  if (!id || !count) {
    sec.fill(el('div', { class: 'muted' }, id ? 'No citing papers yet.' : 'Citation data isn’t available for this paper.'));
    return;
  }

  const listHolder = el('div', {}, ...skeleton(3));
  const modes = [['Most cited', 'cited_by_count:desc'], ['Newest', 'publication_date:desc']];
  const buttons = modes.map(([label, sort], i) =>
    el('button', { type: 'button', 'aria-pressed': i === 0 ? 'true' : 'false', onclick: () => load(sort, i) }, label));

  async function load(sort, idx) {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === idx ? 'true' : 'false'));
    listHolder.replaceChildren(...skeleton(3));
    try {
      const list = worksList(await getCiting(id, sort));
      if (stale()) return;
      listHolder.replaceChildren(el('ul', { class: 'rows' }, list.map((w) => el('li', { class: 'row' },
        el('a', { class: 'row-link', href: w.url },
          el('div', { class: 'row-main' },
            el('div', { class: 'row-title' }, w.title),
            el('div', { class: 'row-meta' },
              el('span', {}, [w.year, `${compact(w.citedBy)} citations`].filter(Boolean).join(' · ')),
              w.isRetracted ? el('span', { class: 'tag' }, 'Retracted') : null)))))));
    } catch (e) {
      if (!stale()) listHolder.replaceChildren(el('div', { class: 'muted' }, e.message));
    }
  }

  sec.fill(
    el('div', { class: 'seg', role: 'group', 'aria-label': 'Sort citing papers' }, buttons),
    listHolder,
    el('a', { class: 'more', href: `https://openalex.org/works?filter=cites:${id}` },
      `View all ${count.toLocaleString()} on OpenAlex`, icon('arrowRight', 14))
  );
  load(modes[0][1], 0);
}

/* ---------------- export ---------------- */

function renderExport(sec, meta) {
  const tile = (iconName, label, sub, onclick) => {
    const b = el('button', { class: 'tile', type: 'button', title: `${label}: ${sub}` },
      icon(iconName, 18), el('span', { class: 'tile-label' }, label), el('span', { class: 'tile-sub' }, sub));
    b.addEventListener('click', () => onclick(b));
    return b;
  };
  const download = (text, name, type) => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  sec.fill(
    el('div', { class: 'tiles' },
      tile('braces', 'BibTeX', 'Copy', (b) => copyText(toBibtex(meta), b)),
      tile('download', 'RIS file', 'Download', (b) => { download(toRis(meta), `${citeKey(meta)}.ris`, 'application/x-research-info-systems'); flashDone(b, 'Saved'); }),
      tile('link', 'DOI link', 'Copy', (b) => copyText(doiUrl(meta.doi), b))),
    el('div', { class: 'muted', style: 'margin-top:10px' }, 'RIS imports into Zotero, Mendeley and EndNote.')
  );
}

/* ---------------- tab tracking ---------------- */

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function refresh() {
  if (manual) return;
  const tab = await activeTab();
  if (!tab) return showEmpty();
  let state = await chrome.runtime.sendMessage({ type: 'GET_TAB_STATE', tabId: tab.id }).catch(() => null);
  if (!state) {
    // The content script may have loaded before the worker woke up; ask it directly.
    const found = await chrome.tabs.sendMessage(tab.id, { type: 'DETECT' }).catch(() => null);
    if (found) state = found;
  }
  if (manual) return; // the user pasted a DOI while we were waiting
  if (state && state.doi) show(state.doi, state.source);
  else showEmpty();
}

function lookup(raw) {
  const doi = D.normalizeDoi(raw) || D.fromUrl(raw) || D.arxivIdToDoi(raw);
  if (!doi) return toast('That doesn’t look like a DOI, article link or arXiv ID');
  manual = true;
  currentDoi = null;
  show(doi, 'manual');
}

chrome.tabs.onActivated.addListener(() => { manual = false; currentDoi = null; refresh(); });
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'session') return;
  const tab = await activeTab();
  if (tab && ('tab:' + tab.id) in changes) { manual = false; refresh(); }
});

document.getElementById('lookup').addEventListener('submit', (e) => {
  e.preventDefault();
  lookup(document.getElementById('lookup-input').value.trim());
});
document.getElementById('settings').append(icon('settings', 17));
document.getElementById('settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
document.getElementById('lookup-icon').append(icon('search', 15));
document.getElementById('lookup-go').append(icon('arrowRight', 16));

async function renderTip() {
  const { email, openalexKey } = await getSettings();
  const { 'ui:tipDismissed': dismissed } = await chrome.storage.local.get('ui:tipDismissed');
  if (email || openalexKey || dismissed) return footer.replaceChildren();
  footer.replaceChildren(el('div', { class: 'tip' }, icon('info', 15),
    el('span', {}, 'Add a free OpenAlex key for reliable citation lists. ',
      el('button', { class: 'linklike', type: 'button', onclick: () => chrome.runtime.openOptionsPage() }, 'Settings')),
    el('button', {
      class: 'icon-btn sm', type: 'button', 'aria-label': 'Dismiss tip', title: 'Dismiss',
      onclick: () => { chrome.storage.local.set({ 'ui:tipDismissed': true }); footer.replaceChildren(); }
    }, icon('x', 14))));
}

(async () => {
  opened = (await chrome.storage.local.get('ui:open'))['ui:open'] || {};
  renderTip();
  refresh();
})();
