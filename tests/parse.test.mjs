import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  metaFromCrossref, metaFromOpenAlex, integrityFromCrossref, mergeIntegrity,
  oaFromOpenAlex, worksList, openAlexShortId, toBibtex, toRis, formatAuthors
} from '../lib/parse.js';

// Shaped like a real Crossref /works/{doi} `message` (see the 10.1021/am300292v example in Crossref's docs).
const crossrefRetracted = {
  DOI: '10.1021/AM300292V',
  title: ['A <i>study</i> of something important'],
  author: [{ given: 'Ada', family: 'Lovelace' }, { given: 'Alan', family: 'Turing' }, { name: 'The Consortium' }],
  'container-title': ['ACS Applied Materials & Interfaces'],
  publisher: 'American Chemical Society',
  'published-print': { 'date-parts': [[2012, 5]] },
  volume: '4', issue: '5', page: '2385-2392',
  type: 'journal-article',
  'is-referenced-by-count': 57,
  'updated-by': [
    { DOI: '10.1021/acsami.9b11759', type: 'retraction', label: 'Retraction', source: 'retraction-watch',
      updated: { 'date-time': '2019-08-01T00:00:00Z' } },
    { DOI: '10.1021/acsami.0b00001', type: 'correction', label: 'Correction', source: 'publisher' }
  ]
};

test('metaFromCrossref extracts fields and strips HTML from titles', () => {
  const m = metaFromCrossref(crossrefRetracted);
  assert.equal(m.doi, '10.1021/am300292v');
  assert.equal(m.title, 'A study of something important');
  assert.equal(m.year, 2012);
  assert.equal(m.authors.length, 3);
  assert.equal(m.authors[2].family, 'The Consortium');
  assert.equal(formatAuthors(m.authors, 2), 'Ada Lovelace, Alan Turing et al.');
});

test('integrityFromCrossref ranks retraction above correction', () => {
  const i = integrityFromCrossref(crossrefRetracted);
  assert.equal(i.status, 'retracted');
  assert.equal(i.notices.length, 2);
  assert.equal(i.notices[0].source, 'Retraction Watch');
  assert.equal(i.notices[0].date, '2019-08-01');
  assert.equal(i.isNotice, false);
});

test('integrity: clean paper, concern, and notice records', () => {
  assert.equal(integrityFromCrossref({ DOI: '10.1/x' }).status, 'none');
  assert.equal(integrityFromCrossref({ 'updated-by': [{ type: 'expression_of_concern' }] }).status, 'concern');
  assert.equal(integrityFromCrossref({ 'update-to': [{ type: 'retraction', DOI: '10.1/y' }] }).isNotice, true);
});

test('mergeIntegrity uses OpenAlex is_retracted when Crossref has nothing', () => {
  const merged = mergeIntegrity(integrityFromCrossref({}), { is_retracted: true });
  assert.equal(merged.status, 'retracted');
  assert.equal(merged.notices[0].source, 'OpenAlex');
  assert.equal(mergeIntegrity(null, null).status, 'none');
});

const openalexWork = {
  id: 'https://openalex.org/W2741809807',
  doi: 'https://doi.org/10.7717/peerj.4375',
  display_name: 'The state of OA',
  publication_year: 2018,
  type: 'article',
  cited_by_count: 1200,
  is_retracted: false,
  authorships: [{ author: { display_name: 'Heather Piwowar' } }, { author: { display_name: 'Jason Priem' } }],
  primary_location: { source: { display_name: 'PeerJ' } },
  biblio: { volume: '6', first_page: 'e4375', last_page: null },
  open_access: { is_oa: true, oa_status: 'gold', oa_url: 'https://peerj.com/articles/4375.pdf' },
  best_oa_location: { is_oa: true, pdf_url: 'https://peerj.com/articles/4375.pdf', landing_page_url: 'https://peerj.com/articles/4375', version: 'publishedVersion', license: 'cc-by', source: { display_name: 'PeerJ' } },
  locations: [
    { is_oa: true, pdf_url: 'https://peerj.com/articles/4375.pdf', source: { display_name: 'PeerJ' } },
    { is_oa: true, pdf_url: null, landing_page_url: 'https://europepmc.org/abstract/MED/29456894', version: 'publishedVersion', source: { display_name: 'Europe PMC' } },
    { is_oa: false, landing_page_url: 'https://paywalled.example/x' }
  ]
};

test('metaFromOpenAlex and short id', () => {
  const m = metaFromOpenAlex(openalexWork);
  assert.equal(m.doi, '10.7717/peerj.4375');
  assert.equal(m.authors[0].family, 'Piwowar');
  assert.equal(m.pages, 'e4375');
  assert.equal(openAlexShortId(openalexWork), 'W2741809807');
});

test('oaFromOpenAlex picks best location, dedupes others, skips closed', () => {
  const oa = oaFromOpenAlex(openalexWork, '10.7717/peerj.4375');
  assert.equal(oa.isOa, true);
  assert.equal(oa.best.url, 'https://peerj.com/articles/4375.pdf');
  assert.equal(oa.best.version, 'Published version');
  assert.equal(oa.best.license, 'CC BY');
  assert.deepEqual(oa.others.map((o) => o.where), ['Europe PMC']);
});

test('oaFromOpenAlex: arXiv fallback and closed papers', () => {
  const ax = oaFromOpenAlex(null, '10.48550/arxiv.1706.03762');
  assert.equal(ax.best.url, 'https://arxiv.org/pdf/1706.03762');
  assert.equal(oaFromOpenAlex(null, '10.1/closed'), null);
  const closed = oaFromOpenAlex({ open_access: { is_oa: false }, locations: [] }, '10.1/closed');
  assert.equal(closed.isOa, false);
  assert.equal(closed.best, null);
});

test('worksList maps citing works', () => {
  const list = worksList({ results: [{ id: 'https://openalex.org/W1', display_name: 'X', publication_year: 2024, cited_by_count: 3, is_retracted: true }] });
  assert.deepEqual(list[0], { title: 'X', year: 2024, citedBy: 3, isRetracted: true, url: 'https://openalex.org/W1' });
  assert.deepEqual(worksList(null), []);
});

test('toBibtex produces a valid-looking entry with escaped characters', () => {
  const bib = toBibtex(metaFromCrossref(crossrefRetracted));
  assert.match(bib, /^@article\{lovelace2012study,\n/);
  assert.match(bib, /author = \{Lovelace, Ada and Turing, Alan and The Consortium\}/);
  assert.match(bib, /journal = \{ACS Applied Materials \\& Interfaces\}/);
  assert.match(bib, /pages = \{2385--2392\}/);
  assert.match(bib, /doi = \{10\.1021\/am300292v\}/);
  assert.ok(bib.trim().endsWith('}'));
});

test('toRis produces Zotero-importable records', () => {
  const ris = toRis(metaFromCrossref(crossrefRetracted));
  const lines = ris.split('\r\n');
  assert.equal(lines[0], 'TY  - JOUR');
  assert.ok(lines.includes('AU  - Lovelace, Ada'));
  assert.ok(lines.includes('SP  - 2385'));
  assert.ok(lines.includes('EP  - 2392'));
  assert.ok(lines.includes('DO  - 10.1021/am300292v'));
  assert.equal(lines.at(-2), 'ER  - ');
});

test('metaFromCrossref decodes HTML entities in title and venue (BibTeX gets \& not \&amp;)', () => {
  const m = metaFromCrossref({
    DOI: '10.1021/x', title: ['Cells &amp; <i>Genes</i> &#8211; a &lt;review&gt;'],
    'container-title': ['ACS Applied Materials &amp; Interfaces'], type: 'journal-article'
  });
  assert.equal(m.title, 'Cells & Genes – a <review>');
  assert.equal(m.venue, 'ACS Applied Materials & Interfaces');
  assert.ok(toBibtex(m).includes('journal = {ACS Applied Materials \\& Interfaces}'));
  assert.match(toRis(m), /T2  - ACS Applied Materials & Interfaces/);
});
