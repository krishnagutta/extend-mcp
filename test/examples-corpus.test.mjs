import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { isTextFile, listApps, searchCorpus, ensureCorpus, COLLECTION_PROVENANCE } from '../src/examples-corpus.mjs';

// Fixture corpus on real disk — the independent oracle is the literal files we
// planted, not the search implementation.
function makeFixture() {
  const root = mkdtempSync(join(tmpdir(), 'corpus-'));
  const app1 = join(root, 'catalog', 'demoApp');
  const app2 = join(root, 'catalog', 'otherApp');
  mkdirSync(join(app1, 'presentation'), { recursive: true });
  mkdirSync(app2, { recursive: true });
  writeFileSync(join(app1, 'presentation', 'home.pmd'), '{\n  "type": "fileUploader",\n  "label": "Upload"\n}\n');
  writeFileSync(join(app1, 'presentation', 'grid.pmd'), '{\n  "type": "grid"\n}\n');
  writeFileSync(join(app2, 'notes.md'), 'mentions FILEUPLOADER in caps\n');
  writeFileSync(join(app2, 'logo.png'), 'binary-ish');
  return root;
}

test('isTextFile: corpus formats in, binaries out', () => {
  for (const good of ['a.pmd', 'b.script', 'c.orchestration', 'd.businessobject', 'e.md']) {
    assert.equal(isTextFile(good), true, good);
  }
  for (const bad of ['x.png', 'y.jpeg', 'z.zip', 'noext']) {
    assert.equal(isTextFile(bad), false, bad);
  }
});

test('listApps returns sorted app dirs, empty for missing collection', () => {
  const root = makeFixture();
  try {
    assert.deepEqual(listApps(root, 'catalog'), ['demoApp', 'otherApp']);
    assert.deepEqual(listApps(root, 'examples'), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('search finds a literal match case-insensitively across apps', () => {
  const root = makeFixture();
  try {
    const r = searchCorpus(root, { query: 'fileuploader' });
    assert.equal(r.matches.length, 2);
    const apps = r.matches.map((m) => m.app).sort();
    assert.deepEqual(apps, ['demoApp', 'otherApp']);
    const hit = r.matches.find((m) => m.app === 'demoApp');
    assert.equal(hit.file, join('presentation', 'home.pmd'));
    assert.equal(hit.line, 2);
    assert.match(hit.snippet, /fileUploader/);
    assert.match(hit.url, /^https:\/\/github\.com\/Workday\/WorkdayDeveloperProgram\/blob\/main\/catalog\/demoApp\/presentation\/home\.pmd$/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('fires on bad: no match returns empty, binary files are never scanned', () => {
  const root = makeFixture();
  try {
    const r = searchCorpus(root, { query: 'binary-ish' });
    assert.deepEqual(r.matches, []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('app and extension filters restrict the scan', () => {
  const root = makeFixture();
  try {
    const byApp = searchCorpus(root, { query: 'fileuploader', app: 'demoApp' });
    assert.deepEqual(byApp.matches.map((m) => m.app), ['demoApp']);
    const byExt = searchCorpus(root, { query: 'fileuploader', extension: 'md' });
    assert.deepEqual(byExt.matches.map((m) => m.app), ['otherApp']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('limit truncates and reports it', () => {
  const root = makeFixture();
  try {
    const r = searchCorpus(root, { query: 'fileuploader', limit: 1 });
    assert.equal(r.matches.length, 1);
    assert.equal(r.truncated, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ensureCorpus: clones when absent, cached when present, fetches and moves on refresh', async () => {
  const calls = [];
  const fakeExec = async (bin, args) => { calls.push([bin, ...args]); return { stdout: '', stderr: '' }; };
  const root = mkdtempSync(join(tmpdir(), 'corpus-git-'));
  try {
    const missing = join(root, 'clone-target');
    assert.equal((await ensureCorpus(fakeExec, missing)).state, 'cloned');
    assert.equal(calls[0][1], 'clone');

    mkdirSync(join(root, 'existing', '.git'), { recursive: true });
    calls.length = 0;
    assert.equal((await ensureCorpus(fakeExec, join(root, 'existing'))).state, 'cached');
    assert.equal(calls.length, 0, 'cached path must not shell out');

    assert.equal((await ensureCorpus(fakeExec, join(root, 'existing'), { refresh: true })).state, 'updated');
    assert.deepEqual(calls.map((c) => c[3]), ['status', 'fetch', 'reset']);
    assert.ok(!calls.some((c) => c.includes('pull')), 'a shallow clone cannot fast-forward; refresh must not pull');
    assert.deepEqual(calls[2].slice(3), ['reset', '--hard', 'FETCH_HEAD']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('fires on bad: refresh refuses a cache with local changes and does not fetch', async () => {
  const calls = [];
  const fakeExec = async (bin, args) => {
    calls.push(args);
    return { stdout: args.includes('status') ? ' M catalog/demoApp/presentation/home.pmd\n' : '', stderr: '' };
  };
  const root = mkdtempSync(join(tmpdir(), 'corpus-git-'));
  try {
    mkdirSync(join(root, 'existing', '.git'), { recursive: true });
    await assert.rejects(ensureCorpus(fakeExec, join(root, 'existing'), { refresh: true }), /local changes/);
    assert.equal(calls.length, 1, 'only the status check may run');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Reproduces the real failure: a --depth 1 clone, then upstream moves. The old
// `pull --ff-only --depth 1` aborted with "Not possible to fast-forward".
test('refresh brings a shallow clone to the new upstream head (real git)', async (t) => {
  const exec = promisify(execFile);
  try {
    await exec('git', ['--version']);
  } catch {
    t.skip('git not available');
    return;
  }
  const root = mkdtempSync(join(tmpdir(), 'corpus-real-'));
  const git = (dir, ...args) => exec('git', ['-C', dir, '-c', 'user.name=test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...args]);
  try {
    const upstream = join(root, 'upstream');
    mkdirSync(join(upstream, 'catalog', 'demoApp'), { recursive: true });
    await exec('git', ['init', '-q', '-b', 'main', upstream]);
    writeFileSync(join(upstream, 'catalog', 'demoApp', 'a.pmd'), '{ "v": 1 }\n');
    await git(upstream, 'add', '.');
    await git(upstream, 'commit', '-q', '-m', 'one');

    const clone = join(root, 'clone');
    const repo = `file://${upstream}`;
    assert.equal((await ensureCorpus(exec, clone, { repo })).state, 'cloned');

    writeFileSync(join(upstream, 'catalog', 'demoApp', 'b.pmd'), '{ "v": 2 }\n');
    await git(upstream, 'add', '.');
    await git(upstream, 'commit', '-q', '-m', 'two');
    writeFileSync(join(upstream, 'catalog', 'demoApp', 'c.pmd'), '{ "v": 3 }\n');
    await git(upstream, 'add', '.');
    await git(upstream, 'commit', '-q', '-m', 'three');
    const want = (await git(upstream, 'rev-parse', 'HEAD')).stdout.trim();

    assert.equal((await ensureCorpus(exec, clone, { refresh: true, repo })).state, 'updated');
    assert.equal((await git(clone, 'rev-parse', 'HEAD')).stdout.trim(), want);
    assert.equal(searchCorpus(clone, { query: '"v": 3' }).matches.length, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('agent component files are searchable text', () => {
  for (const good of ['my-agent.agent', 'list-reports.agentskill', 'form.aui', 'Card.cardtenantsetting', 'x.mock_config']) {
    assert.equal(isTextFile(good), true, good);
  }
  assert.equal(isTextFile('photo.jpeg'), false);
});

test('collections are labelled by who wrote them', () => {
  assert.equal(COLLECTION_PROVENANCE.catalog.status, 'verified');
  assert.equal(COLLECTION_PROVENANCE.examples.status, 'public-unverified');
  assert.deepEqual(Object.keys(COLLECTION_PROVENANCE).sort(), ['catalog', 'examples']);
});
