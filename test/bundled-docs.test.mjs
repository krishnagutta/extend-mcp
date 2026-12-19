import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  fileToName, nameToFile, listBundledDocs, readBundledDoc, searchBundledDocs, resolveBundledDocsDir, extractNote,
} from '../src/bundled-docs.mjs';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'bundled-'));
  const dir = join(root, 'docs');
  mkdirSync(dir);
  writeFileSync(join(dir, 'docs__components__grid.md'), "---\nuri: workday://docs/components/grid\ntitle: 'Grid'\ndescription: 'Grid reference.'\nmimeType: text/markdown\n---\n\n# Grid\n\nUse paging with care.\n");
  writeFileSync(join(dir, 'extend-readme.md'), '---\nuri: workday://extend-readme\ntitle: Workday Extend README\n---\n\nRead this first. PAGING matters.\n');
  writeFileSync(join(dir, '_EXTRACT-NOTE.txt'), 'Extracted from CLI 9.9.9\n');
  writeFileSync(join(root, 'secret.md'), 'outside the folder\n');
  return { root, dir };
}

test('names map to extract files and back; unsafe names are refused', () => {
  assert.equal(fileToName('docs__components__grid.md'), 'docs/components/grid');
  assert.equal(nameToFile('docs/components/grid'), 'docs__components__grid.md');
  assert.equal(nameToFile('workday://docs/components/grid'), 'docs__components__grid.md');
  assert.equal(nameToFile('extend-readme'), 'extend-readme.md');
  for (const bad of ['../secret', 'docs/../../secret', '/etc/passwd', 'docs//grid', 'a b', '', null, 'docs\\grid']) {
    assert.equal(nameToFile(bad), null, String(bad));
  }
});

test('list returns documents with title and description, skipping non-markdown files', () => {
  const { root, dir } = fixture();
  try {
    const docs = listBundledDocs(dir);
    assert.deepEqual(docs.map((d) => d.name), ['docs/components/grid', 'extend-readme']);
    assert.equal(docs[0].title, 'Grid');
    assert.equal(docs[0].description, 'Grid reference.');
    assert.deepEqual(listBundledDocs(join(root, 'nope')), []);
    assert.equal(extractNote(dir), 'Extracted from CLI 9.9.9');
    assert.equal(extractNote(root), undefined);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('read returns a document by name and nothing outside the folder', () => {
  const { root, dir } = fixture();
  try {
    assert.ok(readBundledDoc(dir, 'docs/components/grid').text.includes('Use paging with care.'));
    assert.equal(readBundledDoc(dir, 'workday://extend-readme').name, 'extend-readme');
    // fires on bad
    assert.equal(readBundledDoc(dir, '../secret'), null);
    assert.equal(readBundledDoc(dir, 'docs/components/missing'), null);
    assert.equal(readBundledDoc(dir, '_EXTRACT-NOTE.txt'), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('search is case-insensitive, names the document and line, and honours the limit', () => {
  const { root, dir } = fixture();
  try {
    const found = searchBundledDocs(dir, 'paging');
    assert.deepEqual(found.matches.map((m) => m.doc), ['docs/components/grid', 'extend-readme']);
    assert.equal(found.matches[0].line, 10);
    assert.equal(found.truncated, false);
    assert.equal(searchBundledDocs(dir, 'paging', { limit: 1 }).truncated, true);
    assert.deepEqual(searchBundledDocs(dir, 'nothing-like-this').matches, []);
    assert.deepEqual(searchBundledDocs(dir, '   ').matches, []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('folder resolution: override wins, default sits beside the work folder', () => {
  assert.equal(resolveBundledDocsDir({ EXTEND_BUNDLED_DOCS_DIR: '/x/y' }, '/a/work'), resolve('/x/y'));
  assert.equal(resolveBundledDocsDir({ EXTEND_BUNDLED_DOCS_DIR: '  ' }, '/a/work'), resolve('/a/knowledge/wdcli-bundled-docs'));
  assert.equal(resolveBundledDocsDir({}, '/a/work'), resolve('/a/knowledge/wdcli-bundled-docs'));
});
