import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../lib/doi.js';

const D = globalThis.DoiUtils;

test('normalizeDoi handles prefixes, case and trailing punctuation', () => {
  assert.equal(D.normalizeDoi('https://doi.org/10.1038/S41586-020-2649-2'), '10.1038/s41586-020-2649-2');
  assert.equal(D.normalizeDoi('doi: 10.1000/xyz123.'), '10.1000/xyz123');
  assert.equal(D.normalizeDoi('(see 10.1000/abc)'), '10.1000/abc');
  assert.equal(D.normalizeDoi('https://dx.doi.org/10.1002%2Fanie.201915678'), '10.1002/anie.201915678');
  assert.equal(D.normalizeDoi('not a doi'), null);
  assert.equal(D.normalizeDoi(''), null);
});

test('normalizeDoi keeps balanced parentheses inside DOIs', () => {
  assert.equal(D.normalizeDoi('10.1016/S0140-6736(97)11096-0'), '10.1016/s0140-6736(97)11096-0');
});

test('fromUrl reads publisher URLs and strips view suffixes', () => {
  assert.equal(D.fromUrl('https://onlinelibrary.wiley.com/doi/full/10.1002/anie.201915678'), '10.1002/anie.201915678');
  assert.equal(D.fromUrl('https://onlinelibrary.wiley.com/doi/pdf/10.1002/anie.201915678'), '10.1002/anie.201915678');
  assert.equal(D.fromUrl('https://pubs.acs.org/doi/10.1021/am300292v'), '10.1021/am300292v');
  assert.equal(D.fromUrl('https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0000001'), null);
  assert.equal(D.fromUrl('https://example.org/view?doi=10.1371/journal.pone.0000001'), '10.1371/journal.pone.0000001');
  assert.equal(D.fromUrl('https://www.nature.com/articles/s41586-020-2649-2'), null);
  assert.equal(D.fromUrl('chrome://extensions'), null);
});

test('fromUrl maps arXiv pages to DataCite DOIs', () => {
  assert.equal(D.fromUrl('https://arxiv.org/abs/2301.12345v2'), '10.48550/arxiv.2301.12345');
  assert.equal(D.fromUrl('https://arxiv.org/pdf/2301.12345'), '10.48550/arxiv.2301.12345');
  assert.equal(D.fromUrl('https://arxiv.org/abs/hep-th/9901001'), '10.48550/arxiv.hep-th/9901001');
});

test('fromMeta prefers citation_doi and ignores non-DOI identifiers', () => {
  const metas = [
    { name: 'dc.identifier', content: 'ISBN 978-3-16-148410-0' },
    { name: 'citation_doi', content: '10.1126/science.169.3946.635' }
  ];
  assert.equal(D.fromMeta(metas), '10.1126/science.169.3946.635');
  assert.equal(D.fromMeta([{ name: 'DC.Identifier', content: 'doi:10.5555/12345678' }]), '10.5555/12345678');
  assert.equal(D.fromMeta([{ name: 'citation_arxiv_id', content: '1706.03762' }]), '10.48550/arxiv.1706.03762');
  assert.equal(D.fromMeta([{ name: 'description', content: 'nothing here' }]), null);
});

test('allFromText dedupes', () => {
  assert.deepEqual(D.allFromText('x 10.1234/abcd y 10.1234/ABCD z 10.5678/efgh.'), ['10.1234/abcd', '10.5678/efgh']);
});
