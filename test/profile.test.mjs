import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  resolveProfile, isToolEnabled, planTools, evaluateAccountPin, PLATFORM_WRITE_TOOLS, READ_AND_LOCAL_TOOLS,
} from '../src/profile.mjs';
import { setProfileLabel, withProfile, ok, err } from '../src/respond.mjs';

// ── profile settings ──────────────────────────────────────────────

test('silent on good: no settings keeps today\'s behaviour (personal, read-write, no pin, no typed approval)', () => {
  assert.deepEqual(resolveProfile({}), { kind: 'personal', mode: 'read-write', confirmWrites: false });
  assert.deepEqual(resolveProfile(undefined), { kind: 'personal', mode: 'read-write', confirmWrites: false });
});

test('a client profile is read-only, pinned and approval-gated by default', () => {
  const p = resolveProfile({ EXTEND_PROFILE_KIND: 'client', EXTEND_EXPECTED_ACCOUNT: 'acmeco', EXTEND_PROFILE_LABEL: 'acme dev' });
  assert.deepEqual(p, { label: 'acme dev', kind: 'client', mode: 'read-only', expectedAccount: 'acmeco', confirmWrites: true });
});

test('a client profile can be opened for writes, and approvals stay on', () => {
  const p = resolveProfile({ EXTEND_PROFILE_KIND: 'client', EXTEND_EXPECTED_ACCOUNT: 'acmeco', EXTEND_PROFILE_LABEL: 'acme dev', EXTEND_MODE: 'read-write' });
  assert.equal(p.mode, 'read-write');
  assert.equal(p.confirmWrites, true);
});

test('fires on bad: unsafe or invalid client settings stop the server', () => {
  assert.throws(() => resolveProfile({ EXTEND_PROFILE_KIND: 'client', EXTEND_PROFILE_LABEL: 'acme dev' }), /EXTEND_EXPECTED_ACCOUNT/);
  assert.throws(() => resolveProfile({ EXTEND_PROFILE_KIND: 'client', EXTEND_EXPECTED_ACCOUNT: '   ', EXTEND_PROFILE_LABEL: 'acme dev' }), /EXTEND_EXPECTED_ACCOUNT/);
  assert.throws(() => resolveProfile({ EXTEND_PROFILE_KIND: 'client', EXTEND_EXPECTED_ACCOUNT: 'acmeco' }), /EXTEND_PROFILE_LABEL/);
  assert.throws(
    () => resolveProfile({ EXTEND_PROFILE_KIND: 'client', EXTEND_EXPECTED_ACCOUNT: 'acmeco', EXTEND_PROFILE_LABEL: 'x', EXTEND_WRITE_CONFIRMATION: 'off' }),
    /cannot be off for a client profile/
  );
  assert.throws(() => resolveProfile({ EXTEND_PROFILE_KIND: 'customer' }), /EXTEND_PROFILE_KIND/);
  assert.throws(() => resolveProfile({ EXTEND_MODE: 'readonly' }), /EXTEND_MODE/);
  assert.throws(() => resolveProfile({ EXTEND_WRITE_CONFIRMATION: 'yes' }), /EXTEND_WRITE_CONFIRMATION/);
});

test('a personal profile can opt in to read-only, a pin and typed approvals', () => {
  const p = resolveProfile({ EXTEND_MODE: 'READ-ONLY', EXTEND_EXPECTED_ACCOUNT: 'abcdef', EXTEND_WRITE_CONFIRMATION: 'required' });
  assert.deepEqual(p, { kind: 'personal', mode: 'read-only', expectedAccount: 'abcdef', confirmWrites: true });
});

// ── which tools a mode serves ─────────────────────────────────────

test('read-only mode serves no platform-writing tool; read-write serves all', () => {
  const ro = planTools('read-only');
  assert.deepEqual(ro.disabled.sort(), ['copy_extend_app', 'create_extend_app', 'deploy_extend_app', 'promote_extend_app', 'upload_extend_app']);
  for (const name of ['list_extend_apps', 'download_extend_app', 'validate_extend_app', 'get_extend_whoami', 'search_workday_docs', 'write_extend_app_file']) {
    assert.ok(ro.enabled.includes(name), name);
  }
  const rw = planTools('read-write');
  assert.deepEqual(rw.disabled, []);
  assert.equal(rw.enabled.length, 27);
});

test('fires on bad: an unclassified tool name is never enabled', () => {
  assert.equal(isToolEnabled('delete_extend_app', 'read-write'), false);
  assert.equal(isToolEnabled('upload_extend_app', 'bogus-mode'), false);
  assert.equal(isToolEnabled('upload_extend_app', 'read-only'), false);
  assert.equal(isToolEnabled('upload_extend_app', 'read-write'), true);
});

// Independent oracle: the names actually registered in the tool files.
test('every tool file registers a name that is classified exactly once', () => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'tools');
  const registered = readdirSync(dir)
    .filter((f) => f.endsWith('.mjs'))
    .map((f) => readFileSync(join(dir, f), 'utf8').match(/server\.tool\(\s*'([a-z_]+)'/)?.[1])
    .filter(Boolean)
    .sort();
  const classified = [...READ_AND_LOCAL_TOOLS, ...PLATFORM_WRITE_TOOLS].sort();
  assert.deepEqual(registered, classified);
  assert.equal(new Set(classified).size, classified.length, 'a tool is classified twice');
});

test('every tool that runs a platform-writing wdcli command is classified as a writer', () => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'tools');
  const writers = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.mjs'))) {
    const text = readFileSync(join(dir, f), 'utf8');
    const name = text.match(/server\.tool\(\s*'([a-z_]+)'/)?.[1];
    if (/\['app', '(upload|deploy)'/.test(text) || /buildCreateArgs|buildCopyArgs|buildPromoteArgs/.test(text)) writers.push(name);
  }
  assert.deepEqual(writers.sort(), [...PLATFORM_WRITE_TOOLS].sort());
});

// ── account pin ───────────────────────────────────────────────────

// Shape per the wdcli 1.9.86 whoami command source: user / account / configuration.
const WHOAMI = {
  user: { firstName: 'Pat', lastName: 'Example', email: 'pat@example.invalid' },
  account: { organizationName: 'Acme Co', organizationShortId: 'acmeco', organizationUuid: '00000000-0000-0000-0000-000000000000', hasCliAccess: true },
  configuration: { apiGateway: 'https://api.example.invalid', environment: 'enterprise' },
};

test('silent on good: the pinned account matches, or no pin is set', () => {
  assert.deepEqual(evaluateAccountPin(WHOAMI, 'acmeco'), { ok: true, actual: 'acmeco' });
  assert.deepEqual(evaluateAccountPin(WHOAMI, undefined), { ok: true });
  assert.deepEqual(evaluateAccountPin(undefined, ''), { ok: true });
  assert.equal(evaluateAccountPin({ data: [WHOAMI] }, 'acmeco').ok, true, 'a wrapped shape is still found');
});

test('fires on bad: another account, or an unreadable answer, is refused', () => {
  const other = evaluateAccountPin(WHOAMI, 'otherco');
  assert.equal(other.ok, false);
  assert.equal(other.actual, 'acmeco');
  assert.match(other.reason, /may only talk to account 'otherco'.*signed in to 'acmeco'/);
  for (const unreadable of [undefined, null, {}, 'Not logged in', { account: {} }, { account: { organizationShortId: 42 } }]) {
    const r = evaluateAccountPin(unreadable, 'acmeco');
    assert.equal(r.ok, false, JSON.stringify(unreadable));
    assert.match(r.reason, /could not be read/);
  }
  assert.equal(evaluateAccountPin(WHOAMI, 'ACMECO').ok, false, 'comparison is exact');
});

// ── profile label on results ──────────────────────────────────────

test('results carry the profile label when one is set, and are unchanged when not', () => {
  try {
    setProfileLabel(undefined);
    assert.deepEqual(withProfile({ a: 1 }), { a: 1 });
    assert.deepEqual(JSON.parse(ok({ a: 1 }).content[0].text), { a: 1 });

    setProfileLabel('acme dev');
    assert.deepEqual(JSON.parse(ok({ a: 1 }).content[0].text), { profile: 'acme dev', a: 1 });
    assert.deepEqual(JSON.parse(err('X', 'm', 's').content[0].text), { profile: 'acme dev', error: true, code: 'X', message: 'm', suggestion: 's' });
    assert.deepEqual(withProfile([1, 2]), { profile: 'acme dev', result: [1, 2] });
    assert.equal(Object.keys(withProfile({ z: 1 }))[0], 'profile');
  } finally {
    setProfileLabel(undefined);
  }
});
