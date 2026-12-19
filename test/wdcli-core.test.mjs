import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWdcliClient, BROWSER_LOGIN_FIX } from '../src/wdcli-core.mjs';

// Fake execFile: scripted per-call behaviour, records every invocation.
function makeExec(script) {
  const calls = [];
  const impl = async (bin, args, opts) => {
    calls.push({ bin, args, opts });
    const step = script.shift() ?? { stdout: '{}', stderr: '' };
    if (step.fail) {
      const e = new Error(step.message ?? 'exec failed');
      e.stdout = step.stdout ?? '';
      e.stderr = step.stderr ?? '';
      e.code = step.code ?? 1;
      throw e;
    }
    return { stdout: step.stdout ?? '', stderr: step.stderr ?? '' };
  };
  return { impl, calls };
}

const isAuthCall = (c) => c.args[0] === 'auth';

test('auth race: N concurrent first calls trigger exactly one auth login', async () => {
  const { impl, calls } = makeExec([
    {}, // auth login
    { stdout: '[]' },
    { stdout: '[]' },
    { stdout: '[]' },
  ]);
  const client = createWdcliClient({ execFileImpl: impl, clientId: 'id', clientSecret: 'sec' });

  await Promise.all([
    client.wdcli(['app', 'list']),
    client.wdcli(['tenant', 'list']),
    client.wdcli(['app', 'info', 'x']),
  ]);

  assert.equal(calls.filter(isAuthCall).length, 1, 'exactly one auth call expected');
});

test('credentials are passed to auth via env, never as argv', async () => {
  const { impl, calls } = makeExec([{}, { stdout: '[]' }]);
  const client = createWdcliClient({ execFileImpl: impl, clientId: 'my-id', clientSecret: 'my-secret' });
  await client.wdcli(['app', 'list']);

  const auth = calls.find(isAuthCall);
  assert.equal(auth.opts.env.WDCLI_CLIENT_ID, 'my-id');
  assert.equal(auth.opts.env.WDCLI_CLIENT_SECRET, 'my-secret');
  for (const c of calls) {
    assert.ok(!c.args.includes('my-secret'), 'secret must never appear in argv');
  }
});

test('expired token: 401 failure re-auths and retries the SAME call once', async () => {
  const { impl, calls } = makeExec([
    {}, // initial auth
    { fail: true, stderr: 'HTTP 401 Unauthorized' }, // command fails: expired
    {}, // re-auth
    { stdout: '{"apps":[]}' }, // retried command succeeds
  ]);
  const client = createWdcliClient({ execFileImpl: impl, clientId: 'id', clientSecret: 'sec' });

  const result = await client.wdcli(['app', 'list']);
  assert.equal(result.ok, true);
  assert.deepEqual(result.data, { apps: [] });
  assert.equal(calls.filter(isAuthCall).length, 2, 'one initial auth + one re-auth');
  assert.equal(calls.filter((c) => !isAuthCall(c)).length, 2, 'command attempted twice');
});

test('no infinite retry: persistent 401 fails after exactly one retry', async () => {
  const { impl, calls } = makeExec([
    {},
    { fail: true, stderr: 'Authentication required' },
    {},
    { fail: true, stderr: 'Authentication required' },
  ]);
  const client = createWdcliClient({ execFileImpl: impl, clientId: 'id', clientSecret: 'sec' });

  const result = await client.wdcli(['app', 'list']);
  assert.equal(result.ok, false);
  assert.match(result.error, /Authentication required/);
  assert.equal(calls.length, 4, 'auth, attempt, re-auth, retry — then stop');
});

test('non-auth failure is NOT retried', async () => {
  const { impl, calls } = makeExec([
    {},
    { fail: true, stderr: 'unknown app referenceId' },
  ]);
  const client = createWdcliClient({ execFileImpl: impl, clientId: 'id', clientSecret: 'sec' });

  const result = await client.wdcli(['app', 'info', 'nope']);
  assert.equal(result.ok, false);
  assert.equal(calls.length, 2, 'no retry for a non-auth error');
});

test('failed auth does not poison the next attempt', async () => {
  const { impl, calls } = makeExec([
    { fail: true, stderr: 'network down' }, // auth fails
    {}, // next call: auth retried
    { stdout: '[]' },
  ]);
  const client = createWdcliClient({ execFileImpl: impl, clientId: 'id', clientSecret: 'sec' });

  await assert.rejects(() => client.wdcli(['app', 'list']));
  const second = await client.wdcli(['app', 'list']);
  assert.equal(second.ok, true);
  assert.equal(calls.filter(isAuthCall).length, 2);
});

test('wdcli appends -f json; wdcliRaw does not', async () => {
  const { impl, calls } = makeExec([{}, { stdout: '[]' }, { stdout: 'progress text' }]);
  const client = createWdcliClient({ execFileImpl: impl, clientId: 'id', clientSecret: 'sec' });

  await client.wdcli(['app', 'list']);
  await client.wdcliRaw(['app', 'upload', '/dir']);

  const cmds = calls.filter((c) => !isAuthCall(c));
  assert.deepEqual(cmds[0].args, ['app', 'list', '-f', 'json', '--ci']);
  assert.deepEqual(cmds[1].args, ['app', 'upload', '/dir', '--ci']);
});

// ── browser (OAuth) mode: no system user configured ────────────────

test('browser mode: never invokes auth login', async () => {
  const calls = [];
  const impl = async (bin, args) => { calls.push(args.join(' ')); return { stdout: '{}', stderr: '' }; };
  const client = createWdcliClient({ execFileImpl: impl });
  await Promise.all([client.wdcliRaw(['whoami']), client.wdcliRaw(['tenant', 'list'])]);
  assert.equal(calls.filter((c) => c.startsWith('auth login')).length, 0);
  assert.equal(calls.length, 2);
});

test('browser mode: account 401 is not retried and names the human fix', async () => {
  let n = 0;
  const impl = async (bin, args) => {
    n += 1;
    const e = new Error('401 Unauthorized'); e.stderr = '401 Unauthorized: not logged in'; e.stdout = '';
    throw e;
  };
  const client = createWdcliClient({ execFileImpl: impl });
  const r = await client.wdcliRaw(['whoami']);
  assert.equal(r.ok, false);
  assert.equal(n, 1);
  assert.equal(r.auth?.kind, 'account');
  assert.equal(r.auth?.fix, BROWSER_LOGIN_FIX);
});

test('system-user mode still re-auths (regression guard for browser-mode change)', async () => {
  const calls = [];
  let first = true;
  const impl = async (bin, args) => {
    calls.push(args.join(' '));
    if (args[0] === 'auth') return { stdout: '', stderr: '' };
    if (first) { first = false; const e = new Error('401'); e.stderr = '401 unauthorized'; e.stdout = ''; throw e; }
    return { stdout: '{}', stderr: '' };
  };
  const client = createWdcliClient({ execFileImpl: impl, clientId: 'id', clientSecret: 'sec' });
  const r = await client.wdcliRaw(['whoami']);
  assert.equal(r.ok, true);
  assert.equal(calls.filter((c) => c.startsWith('auth login')).length, 2);
});

// ── account pin ───────────────────────────────────────────────────

import { isWriteCommand, PIN_TTL_MS } from '../src/wdcli-core.mjs';

const WHO = (shortId) => ({ stdout: JSON.stringify({ account: { organizationShortId: shortId } }) });
const isWhoami = (c) => c.args[0] === 'whoami';

test('account pin, silent on good: the right account lets the command run, and reads reuse the check', async () => {
  let clock = 1_000_000;
  const { impl, calls } = makeExec([WHO('acmeco'), { stdout: '[]' }, { stdout: '[]' }, WHO('acmeco'), { stdout: '[]' }]);
  const client = createWdcliClient({ execFileImpl: impl, expectedAccount: 'acmeco', now: () => clock });

  assert.equal((await client.wdcli(['app', 'list'])).ok, true);
  assert.equal((await client.wdcli(['tenant', 'list'])).ok, true);
  assert.deepEqual(calls.map((c) => c.args[0]), ['whoami', 'app', 'tenant'], 'second read inside the TTL must not re-check');

  clock += PIN_TTL_MS + 1;
  assert.equal((await client.wdcli(['app', 'list'])).ok, true);
  assert.equal(calls.filter(isWhoami).length, 2, 'a stale check is repeated');
});

test('account pin, fires on bad: a different account stops the command before it is sent', async () => {
  const { impl, calls } = makeExec([WHO('otherco')]);
  const client = createWdcliClient({ execFileImpl: impl, expectedAccount: 'acmeco' });
  const r = await client.wdcliRaw(['app', 'upload', '/work/myApp_abcdef']);
  assert.equal(r.ok, false);
  assert.match(r.error, /may only talk to account 'acmeco'.*signed in to 'otherco'/);
  assert.equal(r.code, 'ACCOUNT_PIN');
  assert.deepEqual(calls.map((c) => c.args[0]), ['whoami'], 'the upload must never be executed');
});

test('account pin, fires on bad: an expired session or unreadable whoami is refused, with the login fix', async () => {
  const { impl, calls } = makeExec([{ fail: true, stderr: 'Not logged in. Run "wdcli auth login" to start a new session.\nToken expired' }]);
  const client = createWdcliClient({ execFileImpl: impl, expectedAccount: 'acmeco' });
  const r = await client.wdcli(['app', 'list']);
  assert.equal(r.ok, false);
  assert.match(r.error, /could not be read/);
  assert.equal(r.auth.fix, BROWSER_LOGIN_FIX);
  assert.equal(calls.length, 1);

  const garbled = makeExec([{ stdout: 'not json at all' }]);
  const c2 = createWdcliClient({ execFileImpl: garbled.impl, expectedAccount: 'acmeco' });
  assert.equal((await c2.wdcli(['app', 'list'])).ok, false);
  assert.equal(garbled.calls.length, 1);
});

test('account pin: every write re-checks, even inside the TTL', async () => {
  const { impl, calls } = makeExec([WHO('acmeco'), { stdout: '[]' }, WHO('acmeco'), { stdout: 'deployed' }, WHO('otherco')]);
  const client = createWdcliClient({ execFileImpl: impl, expectedAccount: 'acmeco', now: () => 5 });
  await client.wdcli(['app', 'list']);
  assert.equal((await client.wdcliRaw(['app', 'deploy', 'myApp_abcdef', '-t', 'acme_dev1'])).ok, true);
  assert.equal(calls.filter(isWhoami).length, 2);
  // the account was switched underneath us: the next write is refused
  const r = await client.wdcliRaw(['app', 'upload', '/work/myApp_abcdef']);
  assert.equal(r.ok, false);
  assert.equal(calls.filter((c) => c.args[1] === 'upload').length, 0);
});

test('account pin: off when no account is configured; whoami and version are never gated', async () => {
  const plain = makeExec([{ stdout: '[]' }]);
  const c1 = createWdcliClient({ execFileImpl: plain.impl });
  assert.equal((await c1.wdcli(['app', 'list'])).ok, true);
  assert.deepEqual(plain.calls.map((c) => c.args[0]), ['app']);

  const pinned = makeExec([{ stdout: '{}' }, { stdout: 'ok' }]);
  const c2 = createWdcliClient({ execFileImpl: pinned.impl, expectedAccount: 'acmeco' });
  await c2.wdcli(['whoami']);
  await c2.wdcliRaw(['version', '--check']);
  assert.deepEqual(pinned.calls.map((c) => c.args[0]), ['whoami', 'version']);
});

test('isWriteCommand names the platform-changing commands only', () => {
  for (const w of [['app', 'upload', 'x'], ['app', 'deploy', 'x'], ['app', 'create', 'x'], ['app', 'copy', 'x'], ['app', 'promote', 'x'], ['app', 'set', 'x']]) {
    assert.equal(isWriteCommand(w), true, w.join(' '));
  }
  for (const r of [['app', 'list'], ['app', 'download', 'x'], ['app', 'validate'], ['tenant', 'list'], ['whoami'], [], undefined]) {
    assert.equal(isWriteCommand(r), false, String(r));
  }
});
