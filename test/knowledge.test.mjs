import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync } from 'fs';
import { parseSections, findSections } from '../src/knowledge.mjs';

const DOC = `# Title

Preamble text.

## Alpha Section

Alpha body about buttons.

## Beta Section

Beta body about grids.
More beta.

## Gamma

Gamma body.
`;

test('parseSections splits on ## and keeps preamble as _intro', () => {
  const s = parseSections(DOC);
  assert.deepEqual(
    s.map((x) => x.title),
    ['_intro', 'Alpha Section', 'Beta Section', 'Gamma']
  );
  assert.match(s[0].body, /Preamble/);
  assert.equal(s[2].body, 'Beta body about grids.\nMore beta.');
});

test('exact section lookup is case-insensitive and wins over keyword', () => {
  const s = parseSections(DOC);
  const found = findSections(s, { section: 'beta section', keyword: 'buttons' });
  assert.equal(found.length, 1);
  assert.equal(found[0].title, 'Beta Section');
});

test('fires on bad: unknown section returns empty', () => {
  const found = findSections(parseSections(DOC), { section: 'Delta' });
  assert.deepEqual(found, []);
});

test('keyword matches in title OR body', () => {
  const s = parseSections(DOC);
  assert.deepEqual(findSections(s, { keyword: 'grids' }).map((x) => x.title), ['Beta Section']);
  assert.deepEqual(findSections(s, { keyword: 'gamma' }).map((x) => x.title), ['Gamma']);
});

test('silent on good: no query returns all sections', () => {
  assert.equal(findSections(parseSections(DOC), {}).length, 4);
});

test('empty and whitespace inputs do not throw', () => {
  assert.deepEqual(parseSections(''), []);
  assert.deepEqual(parseSections(undefined), []);
  assert.deepEqual(findSections(parseSections(DOC), { keyword: '   ' }), []);
});

// The shipped doc itself must stay parseable and complete.
test('shipped extend-patterns.md parses with the expected core sections', () => {
  const docPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'knowledge', 'extend-patterns.md');
  const sections = parseSections(readFileSync(docPath, 'utf8'));
  const titles = sections.map((s) => s.title);
  for (const required of [
    'App anatomy',
    'PMD page structure',
    'PMD scripting essentials',
    'Widget quick reference',
    'Orchestration patterns',
    'Prism + Extend patterns',
    'Working with this MCP',
    'Grounding workflow',
    'Platform limits',
    'Business object schema',
    'Grids, paging and endpoint safety',
    'Orchestration vocabulary',
    'WDCLI operations',
    'Source status labels',
    'Custom agents',
    'Custom Agent Actions',
    'Workday MCP endpoint and Agent-Ready Tools',
    'Extend AI in pages and orchestrations',
    'Business process patterns',
    'Orchestration patterns from the catalog',
    'Page and data patterns from the catalog',
    'Community examples and page lint'
  ]) {
    assert.ok(titles.includes(required), `missing section: ${required}`);
  }
  for (const s of sections) {
    assert.ok(s.body.length > 50, `section '${s.title}' is suspiciously thin`);
  }
});

// Sections added from 2026-12 carry a source status on every item, so a reader
// can tell what still needs checking. Oracle: the three labels, hand-listed.
const STATUS_TAGGED_SECTIONS = [
  'Source status labels', 'Custom agents', 'Custom Agent Actions', 'Workday MCP endpoint and Agent-Ready Tools',
  'Extend AI in pages and orchestrations', 'Business process patterns', 'Orchestration patterns from the catalog',
  'Page and data patterns from the catalog', 'Community examples and page lint',
];
const STATUS_TAG = /\[status: (verified|public-unverified|inference) · source: .{5,} · read: \d{4}-\d{2}-\d{2}\]$/;

test('every item in the status-tagged sections ends with a status, source and read date', () => {
  const docPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'knowledge', 'extend-patterns.md');
  const sections = parseSections(readFileSync(docPath, 'utf8'));
  for (const title of STATUS_TAGGED_SECTIONS) {
    const section = sections.find((s) => s.title === title);
    assert.ok(section, `missing section: ${title}`);
    const items = section.body.split('\n').filter((l) => l.startsWith('- '));
    assert.ok(items.length >= 3, `section '${title}' has too few items`);
    for (const item of items) {
      assert.match(item, STATUS_TAG, `untagged item in '${title}': ${item.slice(0, 80)}`);
    }
  }
});

test('fires on bad: the status tag pattern rejects a missing or invented label', () => {
  assert.doesNotMatch('- A claim with no tag.', STATUS_TAG);
  assert.doesNotMatch('- A claim. [status: probably · source: somewhere good · read: 2026-12-19]', STATUS_TAG);
  assert.doesNotMatch('- A claim. [status: verified · read: 2026-12-19]', STATUS_TAG);
  assert.match('- A claim. [status: inference · source: catalog sample app · read: 2026-12-19]', STATUS_TAG);
});

test('the shipped doc does not teach the practices flagged as bad', () => {
  const docPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'knowledge', 'extend-patterns.md');
  const text = readFileSync(docPath, 'utf8');
  assert.match(text, /Do not copy from the capital planning sample/);
});
