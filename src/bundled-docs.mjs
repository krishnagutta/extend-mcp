// Documents Workday ships inside the Developer CLI (the `workday://docs/...`
// resources its own MCP server serves to Developer Agent). They are
// Workday-authored and version-matched to the installed CLI, so they are the
// second source tier after the Developer Site. They are NOT vendored into this
// public repo: this module reads an extract kept in a local folder.

import { join, resolve, sep } from 'path';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';

const MAX_BYTES = 1024 * 1024;

/** Extract file name <-> resource name: docs__components__grid.md <-> docs/components/grid */
export function fileToName(file) {
  return file.replace(/\.md$/, '').split('__').join('/');
}

export function nameToFile(name) {
  const clean = String(name ?? '').trim().replace(/^workday:\/\//, '').replace(/\.md$/, '');
  if (!/^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/.test(clean)) return null;
  return `${clean.split('/').join('__')}.md`;
}

function frontMatterField(text, field) {
  const fm = text.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) return undefined;
  const m = fm[1].match(new RegExp(`^${field}:\\s*(.+)$`, 'm'));
  return m ? m[1].trim().replace(/^['"]|['"]$/g, '') : undefined;
}

/**
 * Where the extract lives: EXTEND_BUNDLED_DOCS_DIR, else
 * <workDir>/../knowledge/wdcli-bundled-docs (the layout this server's
 * per-engagement folders use).
 */
export function resolveBundledDocsDir(env, workDir) {
  const override = (env?.EXTEND_BUNDLED_DOCS_DIR ?? '').trim();
  return override ? resolve(override) : resolve(workDir, '..', 'knowledge', 'wdcli-bundled-docs');
}

/** @returns {Array<{ name, title?, description?, chars }>} sorted by name; [] when the folder is missing. */
export function listBundledDocs(dir) {
  if (!existsSync(dir)) return [];
  const docs = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
    const full = join(dir, file);
    const size = statSync(full).size;
    if (size > MAX_BYTES) continue;
    const text = readFileSync(full, 'utf8');
    docs.push({
      name: fileToName(file),
      ...(frontMatterField(text, 'title') ? { title: frontMatterField(text, 'title') } : {}),
      ...(frontMatterField(text, 'description') ? { description: frontMatterField(text, 'description') } : {}),
      chars: text.length,
    });
  }
  return docs;
}

/** @returns {{ name, text } | null} null for an invalid name, a path outside dir, or a missing file. */
export function readBundledDoc(dir, name) {
  const file = nameToFile(name);
  if (!file) return null;
  const base = resolve(dir);
  const full = resolve(join(base, file));
  if (!full.startsWith(base + sep) || !existsSync(full) || statSync(full).size > MAX_BYTES) return null;
  return { name: fileToName(file), text: readFileSync(full, 'utf8') };
}

/** Case-insensitive literal search; returns matching lines with their document. */
export function searchBundledDocs(dir, query, { limit = 20 } = {}) {
  const needle = String(query ?? '').trim().toLowerCase();
  if (!needle || !existsSync(dir)) return { matches: [], truncated: false };
  const matches = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
    const full = join(dir, file);
    if (statSync(full).size > MAX_BYTES) continue;
    const lines = readFileSync(full, 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].toLowerCase().includes(needle)) continue;
      matches.push({ doc: fileToName(file), line: i + 1, text: lines[i].trim().slice(0, 300) });
      if (matches.length >= limit) return { matches, truncated: true };
    }
  }
  return { matches, truncated: false };
}

/** The extract's own note (which CLI version it came from), when present. */
export function extractNote(dir) {
  const p = join(dir, '_EXTRACT-NOTE.txt');
  return existsSync(p) ? readFileSync(p, 'utf8').trim() : undefined;
}
