import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// End to end: start the real server over stdio with a given environment and ask
// it for its tool list. No wdcli command runs at startup or for tools/list.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HAS_DEPS = existsSync(join(ROOT, 'node_modules', '@modelcontextprotocol', 'sdk'));

function startAndListTools(extraEnv) {
  const work = mkdtempSync(join(tmpdir(), 'server-modes-'));
  const env = {
    PATH: process.env.PATH,
    HOME: work,
    EXTEND_WORK_DIR: join(work, 'work'),
    EXTEND_PROD_TENANT: 'acme',
    DOTENV_CONFIG_PATH: join(work, 'no-such.env'),
    ...extraEnv,
  };
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [join(ROOT, 'src', 'index.mjs')], { env, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let errText = '';
    const finish = (result) => {
      clearTimeout(timer);
      child.kill();
      rmSync(work, { recursive: true, force: true });
      resolve(result);
    };
    const timer = setTimeout(() => finish({ timedOut: true, stderr: errText }), 15_000);
    child.stderr.on('data', (d) => { errText += d; });
    child.on('exit', (code) => { if (code !== null && code !== 0) finish({ exitCode: code, stderr: errText }); });
    child.stdout.on('data', (d) => {
      out += d;
      for (const line of out.split('\n')) {
        if (!line.trim()) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        if (msg.id === 1) {
          child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
          child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })}\n`);
        }
        if (msg.id === 2) finish({ tools: msg.result.tools.map((t) => t.name).sort(), stderr: errText });
      }
    });
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '0' } } })}\n`);
  });
}

const WRITERS = ['copy_extend_app', 'create_extend_app', 'deploy_extend_app', 'promote_extend_app', 'upload_extend_app'];

test('silent on good: with no profile settings the server serves all 27 tools', { skip: !HAS_DEPS && 'dependencies not installed' }, async () => {
  const r = await startAndListTools({});
  assert.ok(r.tools, `server did not answer: ${JSON.stringify(r)}`);
  assert.equal(r.tools.length, 27);
  for (const w of WRITERS) assert.ok(r.tools.includes(w), w);
});

test('a client profile starts read-only: no platform-writing tool is offered', { skip: !HAS_DEPS && 'dependencies not installed' }, async () => {
  const r = await startAndListTools({ EXTEND_PROFILE_KIND: 'client', EXTEND_EXPECTED_ACCOUNT: 'acmeco', EXTEND_PROFILE_LABEL: 'acme dev' });
  assert.ok(r.tools, `server did not answer: ${JSON.stringify(r)}`);
  assert.equal(r.tools.length, 22);
  for (const w of WRITERS) assert.ok(!r.tools.includes(w), `${w} must not be registered in read-only mode`);
  assert.match(r.stderr, /client, read-only, account pin on/);
});

test('fires on bad: a client profile without an account pin refuses to start', { skip: !HAS_DEPS && 'dependencies not installed' }, async () => {
  const r = await startAndListTools({ EXTEND_PROFILE_KIND: 'client', EXTEND_PROFILE_LABEL: 'acme dev' });
  assert.equal(r.exitCode, 1);
  assert.match(r.stderr, /EXTEND_EXPECTED_ACCOUNT/);
});
