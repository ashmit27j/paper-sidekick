// Pure functions that turn Crossref / OpenAlex JSON into what the UI needs.
// No chrome.* calls here, so everything is unit-testable in Node.

const RETRACT = new Set(['retraction', 'partial_retraction', 'withdrawal', 'removal']);
const CONCERN = new Set(['expression_of_concern']);
const CORRECT = new Set(['correction', 'erratum', 'corrigendum', 'addendum', 'clarification']);

const STATUS_RANK = { none: 0, corrected: 1, concern: 2, retracted: 3 };

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

// Crossref titles and journal names often carry HTML entities (e.g. "Materials &amp; Interfaces").
// Decoded text is only ever rendered with textContent, so this is safe.
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const cp = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export function stripTags(s) {
  return decodeEntities(String(s || '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

function shortDoi(doi) {
  return doi ? String(doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').toLowerCase() : null;
}

function firstYear(...dateObjs) {
  for (const d of dateObjs) {
    const y = d && d['date-parts'] && d['date-parts'][0] && d['date-parts'][0][0];
    if (y) return y;
  }
  return null;
}

/* ---------------- metadata ---------------- */

export function metaFromCrossref(msg) {
  if (!msg) return null;
  return {
    doi: shortDoi(msg.DOI),
    title: stripTags((msg.title || [])[0]) || '(untitled)',
    authors: (msg.author || [])
      .map((a) => (a.family ? { given: a.given || '', family: a.family } : a.name ? { given: '', family: a.name } : null))
      .filter(Boolean),
    venue: stripTags((msg['container-title'] || [])[0]) || msg.publisher || '',
    publisher: msg.publisher || '',
    year: firstYear(msg['published-print'], msg['published-online'], msg.issued, msg.published, msg.created),
    volume: msg.volume || '',
    issue: msg.issue || '',
    pages: msg.page || '',
    type: msg.type || '',
    citedBy: typeof msg['is-referenced-by-count'] === 'number' ? msg['is-referenced-by-count'] : null,
    source: 'Crossref'
  };
}

function splitName(display) {
  const parts = String(display || '').trim().split(/\s+/);
  if (parts.length < 2) return { given: '', family: parts[0] || '' };
  return { given: parts.slice(0, -1).join(' '), family: parts[parts.length - 1] };
}

export function metaFromOpenAlex(w) {
  if (!w) return null;
  const b = w.biblio || {};
  const pages = b.first_page ? (b.last_page ? `${b.first_page}-${b.last_page}` : b.first_page) : '';
  return {
    doi: shortDoi(w.doi),
    title: stripTags(w.display_name || w.title) || '(untitled)',
    authors: (w.authorships || []).map((a) => splitName(a.author && a.author.display_name)).filter((a) => a.family),
    venue: (w.primary_location && w.primary_location.source && w.primary_location.source.display_name) || '',
    publisher: '',
    year: w.publication_year || null,
    volume: b.volume || '',
    issue: b.issue || '',
    pages,
    type: w.type || '',
    citedBy: typeof w.cited_by_count === 'number' ? w.cited_by_count : null,
    source: 'OpenAlex'
  };
}

export function formatAuthors(authors, max = 3) {
  if (!authors || !authors.length) return '';
  const names = authors.map((a) => (a.given ? `${a.given} ${a.family}` : a.family));
  return names.length > max ? `${names.slice(0, max).join(', ')} et al.` : names.join(', ');
}

/* ---------------- integrity (retractions etc.) ---------------- */

function classify(type) {
  const t = String(type || '').toLowerCase();
  if (RETRACT.has(t)) return 'retracted';
  if (CONCERN.has(t)) return 'concern';
  if (CORRECT.has(t)) return 'corrected';
  return null;
}

export function integrityFromCrossref(msg) {
  if (!msg) return null;
  const notices = (msg['updated-by'] || [])
    .map((n) => ({
      kind: classify(n.type),
      type: n.type,
      label: n.label || n.type,
      doi: shortDoi(n.DOI),
      date: (n.updated && n.updated['date-time'] && n.updated['date-time'].slice(0, 10)) || null,
      source: n.source === 'retraction-watch' ? 'Retraction Watch' : 'Publisher'
    }))
    .filter((n) => n.kind);

  let status = 'none';
  for (const n of notices) if (STATUS_RANK[n.kind] > STATUS_RANK[status]) status = n.kind;

  return {
    status,
    notices,
    // This record is itself a retraction/correction notice for another paper.
    isNotice: Array.isArray(msg['update-to']) && msg['update-to'].length > 0
  };
}

/** Combine Crossref notices with OpenAlex's is_retracted flag. */
export function mergeIntegrity(crossref, openalexWork) {
  const base = crossref || { status: 'none', notices: [], isNotice: false };
  if (openalexWork && openalexWork.is_retracted && base.status !== 'retracted') {
    return {
      ...base,
      status: 'retracted',
      notices: [...base.notices, { kind: 'retracted', type: 'retraction', label: 'Flagged as retracted', doi: null, date: null, source: 'OpenAlex' }]
    };
  }
  return base;
}

/* ---------------- open access ---------------- */

const VERSION_LABELS = {
  publishedVersion: 'Published version',
  acceptedVersion: 'Accepted manuscript',
  submittedVersion: 'Preprint'
};

function location(l) {
  if (!l) return null;
  const url = l.pdf_url || l.landing_page_url;
  if (!url) return null;
  return {
    url,
    isPdf: Boolean(l.pdf_url),
    where: (l.source && l.source.display_name) || 'Unknown source',
    version: VERSION_LABELS[l.version] || '',
    license: l.license ? String(l.license).toUpperCase().replace(/^CC-/, 'CC ') : ''
  };
}

export function oaFromOpenAlex(w, doi) {
  // arXiv works are always free; build the link even if OpenAlex has no record.
  const arxiv = doi && /^10\.48550\/arxiv\.(.+)$/i.exec(doi);
  if (!w) {
    return arxiv
      ? { isOa: true, status: 'green', best: { url: `https://arxiv.org/pdf/${arxiv[1]}`, isPdf: true, where: 'arXiv', version: 'Preprint', license: '' }, others: [] }
      : null;
  }
  const oa = w.open_access || {};
  const best = w.best_oa_location && w.best_oa_location.is_oa ? location(w.best_oa_location) : null;
  const seen = new Set(best ? [best.url] : []);
  const others = [];
  for (const l of w.locations || []) {
    if (!l.is_oa) continue;
    const loc = location(l);
    if (loc && !seen.has(loc.url)) {
      seen.add(loc.url);
      others.push(loc);
    }
  }
  const fallback = !best && oa.oa_url ? { url: oa.oa_url, isPdf: /\.pdf($|\?)/i.test(oa.oa_url), where: 'Open access copy', version: '', license: '' } : null;
  return {
    isOa: Boolean(oa.is_oa || best || fallback),
    status: oa.oa_status || (best ? 'green' : 'closed'),
    best: best || fallback || (others.length ? others.shift() : null),
    others: others.slice(0, 4)
  };
}

/* ---------------- citations ---------------- */

export function worksList(resp) {
  return ((resp && resp.results) || []).map((w) => ({
    title: stripTags(w.display_name) || '(untitled)',
    year: w.publication_year || null,
    citedBy: w.cited_by_count || 0,
    isRetracted: Boolean(w.is_retracted),
    url: w.doi || w.id
  }));
}

export function openAlexShortId(w) {
  return w && w.id ? String(w.id).split('/').pop() : null;
}

/* ---------------- export formats ---------------- */

function bibEscape(s) {
  return String(s || '').replace(/([&%$#_])/g, '\\$1');
}

export function citeKey(meta) {
  const fam = (meta.authors[0] && meta.authors[0].family) || 'anon';
  const word = (meta.title.match(/[A-Za-z]{4,}/) || ['paper'])[0];
  return `${fam}${meta.year || ''}${word}`.normalize('NFKD').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
}

const BIB_TYPES = {
  'journal-article': 'article',
  'proceedings-article': 'inproceedings',
  'book-chapter': 'incollection',
  book: 'book',
  'posted-content': 'misc',
  preprint: 'misc',
  article: 'article'
};

export function toBibtex(meta) {
  const type = BIB_TYPES[meta.type] || 'misc';
  const venueField = type === 'inproceedings' || type === 'incollection' ? 'booktitle' : 'journal';
  const fields = [
    ['title', `{${bibEscape(meta.title)}}`],
    ['author', meta.authors.map((a) => (a.given ? `${a.family}, ${a.given}` : a.family)).join(' and ')],
    [venueField, bibEscape(meta.venue)],
    ['year', meta.year],
    ['volume', meta.volume],
    ['number', meta.issue],
    ['pages', String(meta.pages || '').replace(/-+/, '--')],
    ['publisher', bibEscape(meta.publisher)],
    ['doi', meta.doi],
    ['url', meta.doi ? `https://doi.org/${meta.doi}` : '']
  ].filter(([, v]) => v !== null && v !== undefined && String(v) !== '');
  const body = fields.map(([k, v]) => `  ${k} = {${v}}`).join(',\n');
  return `@${type}{${citeKey(meta)},\n${body}\n}\n`;
}

const RIS_TYPES = {
  'journal-article': 'JOUR',
  'proceedings-article': 'CPAPER',
  'book-chapter': 'CHAP',
  book: 'BOOK',
  'posted-content': 'UNPB',
  preprint: 'UNPB',
  article: 'JOUR'
};

export function toRis(meta) {
  const lines = [`TY  - ${RIS_TYPES[meta.type] || 'GEN'}`, `TI  - ${meta.title}`];
  for (const a of meta.authors) lines.push(`AU  - ${a.given ? `${a.family}, ${a.given}` : a.family}`);
  if (meta.venue) lines.push(`T2  - ${meta.venue}`);
  if (meta.year) lines.push(`PY  - ${meta.year}`);
  if (meta.volume) lines.push(`VL  - ${meta.volume}`);
  if (meta.issue) lines.push(`IS  - ${meta.issue}`);
  if (meta.pages) {
    const [sp, ep] = String(meta.pages).split(/-+/);
    lines.push(`SP  - ${sp}`);
    if (ep) lines.push(`EP  - ${ep}`);
  }
  if (meta.publisher) lines.push(`PB  - ${meta.publisher}`);
  if (meta.doi) {
    lines.push(`DO  - ${meta.doi}`);
    lines.push(`UR  - https://doi.org/${meta.doi}`);
  }
  lines.push('ER  - ');
  return lines.join('\r\n') + '\r\n';
}
