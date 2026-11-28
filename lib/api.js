// Network calls to Crossref and OpenAlex, with a small session cache.

const TIMEOUT_MS = 12000;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function getSettings() {
  return chrome.storage.sync.get({ email: '', openalexKey: '' });
}

// Keep "/" readable: both APIs route DOIs as path segments.
const encDoi = (doi) => encodeURIComponent(doi).replace(/%2F/gi, '/');

async function fetchJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (res.status === 404) return null;
    if (!res.ok) {
      const host = new URL(url).hostname;
      if (res.status === 429 && host.includes('openalex')) {
        throw new ApiError('OpenAlex daily limit reached. Add a free API key in Settings.', 429);
      }
      throw new ApiError(`${host} returned ${res.status}`, res.status);
    }
    return await res.json();
  } catch (e) {
    if (e.name === 'AbortError') throw new ApiError('Request timed out', 0);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function cached(key, loader) {
  const k = 'cache:' + key;
  try {
    const hit = (await chrome.storage.session.get(k))[k];
    if (hit && Date.now() - hit.t < CACHE_TTL_MS) return hit.v;
  } catch (_) { /* storage unavailable: just fetch */ }
  const v = await loader();
  try {
    await chrome.storage.session.set({ [k]: { t: Date.now(), v } });
  } catch (_) { /* quota: ignore */ }
  return v;
}

/** Crossref work record (the `message` object), or null if the DOI isn't in Crossref. */
export function getCrossref(doi) {
  return cached('cr:' + doi, async () => {
    const { email } = await getSettings();
    const q = email ? `?mailto=${encodeURIComponent(email)}` : '';
    const data = await fetchJson(`https://api.crossref.org/works/${encDoi(doi)}${q}`);
    return data ? data.message : null;
  });
}

async function openAlexUrl(path, params = {}) {
  const { openalexKey, email } = await getSettings();
  const u = new URL('https://api.openalex.org/' + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  if (openalexKey) u.searchParams.set('api_key', openalexKey);
  else if (email) u.searchParams.set('mailto', email);
  return u.toString();
}

const WORK_FIELDS =
  'id,doi,display_name,publication_year,type,cited_by_count,is_retracted,authorships,primary_location,best_oa_location,locations,open_access,biblio';
const LIST_FIELDS = 'id,doi,display_name,publication_year,cited_by_count,is_retracted';

/** OpenAlex work for a DOI (single-record lookup), or null. */
export function getOpenAlexWork(doi) {
  return cached('oa:' + doi, async () =>
    fetchJson(await openAlexUrl(`works/doi:${encDoi(doi)}`, { select: WORK_FIELDS }))
  );
}

/** Papers that cite `workId`. sort: 'cited_by_count:desc' | 'publication_date:desc' */
export function getCiting(workId, sort, perPage = 5) {
  return cached(`cites:${workId}:${sort}`, async () =>
    fetchJson(await openAlexUrl('works', { filter: `cites:${workId}`, sort, per_page: perPage, select: LIST_FIELDS }))
  );
}

/** Retracted papers in this work's reference list. */
export function getRetractedReferences(workId) {
  return cached(`retref:${workId}`, async () =>
    fetchJson(await openAlexUrl('works', { filter: `cited_by:${workId},is_retracted:true`, per_page: 25, select: LIST_FIELDS }))
  );
}
