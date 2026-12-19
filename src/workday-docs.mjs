// Workday Developer Site documentation, read from Workday's own public
// machine-readable surface: an index at /llms.txt and each page as markdown at
// /doc/{docId}.md (no sign-in). This is the top source tier — "Workday
// documentation decides" — so the server can check a claim instead of
// recalling it. Pure helpers plus two loaders that take an injected fetch.

import { join } from 'path';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'fs';

export const DOCS_HOST = 'developer.workday.com';
export const INDEX_URL = `https://${DOCS_HOST}/llms.txt`;
export const INDEX_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 20_000;
const MAX_DOC_BYTES = 2 * 1024 * 1024;

/** Doc ids as they appear in the index: GUID-…-enHYPHENus, relnotes_dl, dlh1653340161856. */
export function isValidDocId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{2,119}$/.test(id);
}

export function docUrl(id) {
  if (!isValidDocId(id)) throw new Error(`Invalid doc id: ${id}`);
  return `https://${DOCS_HOST}/doc/${id}.md`;
}

/**
 * Accept a bare id or a Developer Site URL and return the id, or null. Only
 * the Developer Site host is accepted: this tool must never become a general
 * URL fetcher.
 */
export function docIdFrom(input) {
  const raw = String(input ?? '').trim();
  if (isValidDocId(raw)) return raw;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.hostname !== DOCS_HOST) return null;
  const m = url.pathname.match(/^\/(?:doc|documentation|wcp_docs)\/([^/]+?)(?:\.md|\.html)?(?:\/[^/]*)?$/);
  return m && isValidDocId(m[1]) ? m[1] : null;
}

/** Parse llms.txt into [{ title, id }]. Lines that are not doc links are ignored. */
export function parseIndex(text) {
  const entries = [];
  const seen = new Set();
  const line = /^\s*-\s*\[(.+?)\]\(https:\/\/developer\.workday\.com\/doc\/([^)\s]+?)\.md\)\s*$/;
  for (const l of String(text ?? '').split('\n')) {
    const m = l.match(line);
    if (!m || !isValidDocId(m[2]) || seen.has(m[2])) continue;
    seen.add(m[2]);
    entries.push({ title: m[1].trim(), id: m[2] });
  }
  return entries;
}

/**
 * Rank index entries against a query. Every query word must occur in the
 * title (case-insensitive); an exact phrase match ranks first, then shorter
 * titles (the more specific page).
 */
export function searchIndex(entries, query, { limit = 15 } = {}) {
  const q = String(query ?? '').trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const hits = [];
  for (const e of entries) {
    const title = e.title.toLowerCase();
    if (!words.every((w) => title.includes(w))) continue;
    hits.push({ ...e, score: (title.includes(q) ? 1000 : 0) - title.length });
  }
  hits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  return hits.slice(0, limit).map(({ score, ...e }) => e);
}

/**
 * Developer Site markdown carries front matter and inline HTML (tables,
 * anchors, bold). Reduce it to readable text without inventing content.
 */
export function cleanDoc(markdown) {
  let s = String(markdown ?? '');
  let title;
  const fm = s.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fm) {
    const t = fm[1].match(/^title:\s*(?:>-\s*\n\s*)?(.+)$/m);
    if (t) title = t[1].trim().replace(/^['"]|['"]$/g, '');
    s = s.slice(fm[0].length);
  }
  s = s
    .replace(/<a id="[^"]*"><\/a>/g, '')
    .replace(/<\/?b>/g, '**')
    .replace(/<\/t[dh]>/g, ' | ')
    .replace(/<\/tr>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { title, text: s };
}

async function fetchText(fetchImpl, url) {
  const res = await fetchImpl(url, {
    headers: { Accept: 'text/markdown, text/plain', 'User-Agent': 'extend-mcp' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    redirect: 'error',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  const text = await res.text();
  if (text.length > MAX_DOC_BYTES) throw new Error(`Response from ${url} exceeds ${MAX_DOC_BYTES} bytes`);
  return text;
}

/**
 * Load the index, from cache when it is younger than maxAgeMs.
 * @returns {Promise<{ entries: Array<{title:string,id:string}>, fetchedAt: string, fromCache: boolean }>}
 */
export async function loadIndex({ fetchImpl, cacheDir, refresh = false, maxAgeMs = INDEX_MAX_AGE_MS, now = Date.now }) {
  const file = join(cacheDir, 'llms.txt');
  if (!refresh && existsSync(file)) {
    const mtime = statSync(file).mtimeMs;
    if (now() - mtime < maxAgeMs) {
      return { entries: parseIndex(readFileSync(file, 'utf8')), fetchedAt: new Date(mtime).toISOString(), fromCache: true };
    }
  }
  const text = await fetchText(fetchImpl, INDEX_URL);
  const entries = parseIndex(text);
  if (entries.length === 0) throw new Error('The documentation index parsed to zero entries; its format may have changed.');
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(file, text);
  return { entries, fetchedAt: new Date(now()).toISOString(), fromCache: false };
}

/**
 * Fetch one page. Pages are cached per id; `refresh` re-fetches.
 * @returns {Promise<{ id: string, url: string, title?: string, text: string, fetchedAt: string, fromCache: boolean }>}
 */
export async function loadDoc({ fetchImpl, cacheDir, id, refresh = false, now = Date.now }) {
  const url = docUrl(id);
  const dir = join(cacheDir, 'pages');
  const file = join(dir, `${id}.md`);
  let raw;
  let fromCache = false;
  let fetchedMs = now();
  if (!refresh && existsSync(file)) {
    raw = readFileSync(file, 'utf8');
    fetchedMs = statSync(file).mtimeMs;
    fromCache = true;
  } else {
    raw = await fetchText(fetchImpl, url);
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, raw);
  }
  const { title, text } = cleanDoc(raw);
  return { id, url, title, text, fetchedAt: new Date(fetchedMs).toISOString(), fromCache };
}
