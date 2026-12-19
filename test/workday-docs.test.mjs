import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  isValidDocId, docUrl, docIdFrom, parseIndex, searchIndex, cleanDoc, loadIndex, loadDoc, INDEX_URL,
} from '../src/workday-docs.mjs';

// Shape copied from the real index (developer.workday.com/llms.txt, read 2026-12-19).
const INDEX = `# Workday Developer Site

> Documentation and API specifications for building on the Workday Developer Site.

## Documentation
- [Documentation Release Notes](https://developer.workday.com/doc/relnotes_dl.md)
- [Reference: Limits on Presentation Components](https://developer.workday.com/doc/GUID-54854abf-9a2e-4788-8aa3-9a92ddf1e71e.md)
- [Reference: Limits on Model Components](https://developer.workday.com/doc/GUID-7d78b63a-766a-449c-839c-f7080e7e67aa.md)
- [AI Widgets Considerations](https://developer.workday.com/doc/GUID-e62464af-3646-4164-829a-6b0aa31befea-enHYPHENus.md)
- [Agent App Type](https://developer.workday.com/doc/GUID-d866c860-ad8c-44d9-8cab-b0fdb5ef5a19-enHYPHENus.md)
- [Not a doc link](https://example.com/doc/evil.md)
- [Agent App Type](https://developer.workday.com/doc/GUID-d866c860-ad8c-44d9-8cab-b0fdb5ef5a19-enHYPHENus.md)
`;

function fakeFetch(map, calls = []) {
  return async (url) => {
    calls.push(url);
    if (!(url in map)) return { ok: false, status: 404, text: async () => '' };
    return { ok: true, status: 200, text: async () => map[url] };
  };
}

test('doc ids: real shapes accepted, traversal and URLs refused', () => {
  for (const good of ['relnotes_dl', 'dlh1653340161856', 'GUID-54854abf-9a2e-4788-8aa3-9a92ddf1e71e', 'GUID-e62464af-3646-4164-829a-6b0aa31befea-enHYPHENus']) {
    assert.equal(isValidDocId(good), true, good);
  }
  for (const bad of ['', '..', '../etc/passwd', 'a/b', 'https://x', 'ab', 'id.md', 'id with space', null, undefined, 42]) {
    assert.equal(isValidDocId(bad), false, String(bad));
  }
  assert.equal(docUrl('relnotes_dl'), 'https://developer.workday.com/doc/relnotes_dl.md');
  assert.throws(() => docUrl('../x'));
});

test('docIdFrom: only the Developer Site host and documentation paths', () => {
  const id = 'GUID-79440bdf-bfe9-44c5-9dde-03ab6f0a6f9d-enHYPHENus';
  assert.equal(docIdFrom(id), id);
  assert.equal(docIdFrom(`https://developer.workday.com/doc/${id}.md`), id);
  assert.equal(docIdFrom(`https://developer.workday.com/documentation/${id}`), id);
  assert.equal(docIdFrom(`https://developer.workday.com/documentation/${id}/SomeTitle`), id);
  assert.equal(docIdFrom(`https://developer.workday.com/wcp_docs/${id}.html`), id);
  // silent on good above; fires on bad below
  assert.equal(docIdFrom(`https://evil.example/doc/${id}.md`), null);
  assert.equal(docIdFrom(`http://developer.workday.com/doc/${id}.md`), null);
  assert.equal(docIdFrom(`https://developer.workday.com.evil.example/doc/${id}.md`), null);
  assert.equal(docIdFrom('https://developer.workday.com/console/tenants'), null);
  assert.equal(docIdFrom('file:///etc/passwd'), null);
  assert.equal(docIdFrom('not a url'), null);
});

test('parseIndex keeps Developer Site doc links once each and nothing else', () => {
  const entries = parseIndex(INDEX);
  assert.deepEqual(entries.map((e) => e.id), [
    'relnotes_dl',
    'GUID-54854abf-9a2e-4788-8aa3-9a92ddf1e71e',
    'GUID-7d78b63a-766a-449c-839c-f7080e7e67aa',
    'GUID-e62464af-3646-4164-829a-6b0aa31befea-enHYPHENus',
    'GUID-d866c860-ad8c-44d9-8cab-b0fdb5ef5a19-enHYPHENus',
  ]);
  assert.equal(entries[1].title, 'Reference: Limits on Presentation Components');
  assert.deepEqual(parseIndex(''), []);
});

test('searchIndex: all words must match the title; exact phrase and specific titles first', () => {
  const entries = parseIndex(INDEX);
  assert.deepEqual(searchIndex(entries, 'limits').map((e) => e.title), [
    'Reference: Limits on Model Components',
    'Reference: Limits on Presentation Components',
  ]);
  assert.deepEqual(searchIndex(entries, 'LIMITS presentation').map((e) => e.id), ['GUID-54854abf-9a2e-4788-8aa3-9a92ddf1e71e']);
  assert.deepEqual(searchIndex(entries, 'agent app').map((e) => e.title), ['Agent App Type']);
  assert.deepEqual(searchIndex(entries, 'limits nonexistentword'), []);
  assert.deepEqual(searchIndex(entries, '   '), []);
  assert.equal(searchIndex(entries, 'limits', { limit: 1 }).length, 1);
});

test('cleanDoc strips front matter and inline HTML, keeps the text', () => {
  const raw = `---
nav: wcp_docs
title: >-
  Concept: Workday AI Gateway
layout: subsection
---

## <a id="section_1"></a>Overview

<b>Note:</b> select <b>WCP</b> &gt; <b>Workday AI Gateway</b>.

<table><tr><th>Limit</th><th>Maximum Value</th></tr><tr><td>Number of widgets per app.</td><td>5</td></tr></table>
`;
  const { title, text } = cleanDoc(raw);
  assert.equal(title, 'Concept: Workday AI Gateway');
  assert.ok(!text.includes('nav: wcp_docs'));
  assert.ok(!/<[a-z/]/i.test(text), text);
  assert.ok(text.includes('## Overview'));
  assert.ok(text.includes('**Note:** select **WCP** > **Workday AI Gateway**.'));
  assert.ok(text.includes('Number of widgets per app. | 5 |'));
});

test('loadIndex fetches once, then serves the cache until it is stale or refresh is asked', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wddocs-'));
  const calls = [];
  const f = fakeFetch({ [INDEX_URL]: INDEX }, calls);

  const first = await loadIndex({ fetchImpl: f, cacheDir: dir });
  assert.equal(first.fromCache, false);
  assert.equal(first.entries.length, 5);
  assert.ok(existsSync(join(dir, 'llms.txt')));

  const second = await loadIndex({ fetchImpl: f, cacheDir: dir });
  assert.equal(second.fromCache, true);
  assert.equal(calls.length, 1);

  await loadIndex({ fetchImpl: f, cacheDir: dir, refresh: true });
  assert.equal(calls.length, 2);

  const old = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
  utimesSync(join(dir, 'llms.txt'), old, old);
  const stale = await loadIndex({ fetchImpl: f, cacheDir: dir });
  assert.equal(stale.fromCache, false);
  assert.equal(calls.length, 3);
});

test('loadIndex fails loudly on HTTP errors and on an index that parses to nothing', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wddocs-'));
  await assert.rejects(loadIndex({ fetchImpl: fakeFetch({}), cacheDir: dir }), /HTTP 404/);
  await assert.rejects(loadIndex({ fetchImpl: fakeFetch({ [INDEX_URL]: '<html>shell</html>' }), cacheDir: dir }), /zero entries/);
  assert.equal(existsSync(join(dir, 'llms.txt')), false);
});

test('loadDoc fetches the page url for the id, caches it, and refuses bad ids before any fetch', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wddocs-'));
  const calls = [];
  const url = 'https://developer.workday.com/doc/relnotes_dl.md';
  const f = fakeFetch({ [url]: '---\ntitle: Documentation Release Notes\n---\n\nBody <b>text</b>.\n' }, calls);

  const page = await loadDoc({ fetchImpl: f, cacheDir: dir, id: 'relnotes_dl' });
  assert.equal(page.url, url);
  assert.equal(page.title, 'Documentation Release Notes');
  assert.equal(page.text, 'Body **text**.');
  assert.equal(page.fromCache, false);

  const again = await loadDoc({ fetchImpl: f, cacheDir: dir, id: 'relnotes_dl' });
  assert.equal(again.fromCache, true);
  assert.deepEqual(calls, [url]);

  await assert.rejects(loadDoc({ fetchImpl: f, cacheDir: dir, id: '../../etc/passwd' }), /Invalid doc id/);
  assert.deepEqual(calls, [url]);
  await assert.rejects(loadDoc({ fetchImpl: f, cacheDir: dir, id: 'missing_page' }), /HTTP 404/);
});
