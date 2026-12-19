// Connection profile: what kind of account this registration of the server is
// pointed at, and how careful it must be. One checkout can be registered
// several times (one per account or engagement), each with its own CLI home;
// these settings make a registration that points at somebody else's account
// safe by default. Pure — config.mjs feeds it process.env.
//
//   EXTEND_PROFILE_LABEL      text shown in every tool result (which connection answered)
//   EXTEND_PROFILE_KIND       personal (default) | client
//   EXTEND_EXPECTED_ACCOUNT   account short id this registration may talk to (required for client)
//   EXTEND_MODE               read-only | read-write (default: read-write for personal, read-only for client)
//   EXTEND_WRITE_CONFIRMATION required | off (default: off for personal; always required for client)

export const KINDS = ['personal', 'client'];
export const MODES = ['read-only', 'read-write'];

// Tools that change something on the Workday side (App Hub or a tenant).
// In read-only mode they are not registered at all, so they cannot be called.
export const PLATFORM_WRITE_TOOLS = [
  'upload_extend_app',
  'deploy_extend_app',
  'create_extend_app',
  'copy_extend_app',
  'promote_extend_app',
];

// Everything else. Local-only writers (download, write file, log learning)
// touch only this machine's work and learnings folders and stay available.
export const READ_AND_LOCAL_TOOLS = [
  'list_extend_apps', 'get_extend_app_info', 'list_extend_app_versions', 'list_extend_app_builds', 'list_extend_tenants',
  'download_extend_app', 'list_extend_app_files', 'read_extend_app_file', 'write_extend_app_file',
  'validate_extend_app',
  'get_extend_whoami', 'get_extend_build_log',
  'get_extend_patterns', 'search_extend_examples', 'read_extend_example', 'log_extend_learning', 'get_extend_learnings',
  'get_extend_schema', 'get_extend_best_practices',
  'search_workday_docs', 'read_workday_doc', 'get_extend_bundled_doc',
];

function clean(v) {
  return String(v ?? '').trim();
}

/**
 * @returns {{ label?: string, kind: string, mode: string, expectedAccount?: string, confirmWrites: boolean }}
 * @throws {Error} with a message fit for a startup error when the settings are unsafe or invalid.
 */
export function resolveProfile(env = {}) {
  const kind = clean(env.EXTEND_PROFILE_KIND).toLowerCase() || 'personal';
  if (!KINDS.includes(kind)) {
    throw new Error(`EXTEND_PROFILE_KIND must be one of ${KINDS.join(', ')} (got '${kind}').`);
  }

  const rawMode = clean(env.EXTEND_MODE).toLowerCase();
  if (rawMode && !MODES.includes(rawMode)) {
    throw new Error(`EXTEND_MODE must be one of ${MODES.join(', ')} (got '${rawMode}').`);
  }
  const mode = rawMode || (kind === 'client' ? 'read-only' : 'read-write');

  const expectedAccount = clean(env.EXTEND_EXPECTED_ACCOUNT) || undefined;
  const label = clean(env.EXTEND_PROFILE_LABEL) || undefined;

  if (kind === 'client' && !expectedAccount) {
    throw new Error(
      'EXTEND_PROFILE_KIND=client requires EXTEND_EXPECTED_ACCOUNT (the account short id this registration may talk to). ' +
        'Without it the server cannot tell whether the CLI home is signed in to the right account, so it refuses to start.'
    );
  }
  if (kind === 'client' && !label) {
    throw new Error('EXTEND_PROFILE_KIND=client requires EXTEND_PROFILE_LABEL, so every result says which connection produced it.');
  }

  const rawConfirm = clean(env.EXTEND_WRITE_CONFIRMATION).toLowerCase();
  if (rawConfirm && !['required', 'off'].includes(rawConfirm)) {
    throw new Error(`EXTEND_WRITE_CONFIRMATION must be required or off (got '${rawConfirm}').`);
  }
  if (kind === 'client' && rawConfirm === 'off') {
    throw new Error('EXTEND_WRITE_CONFIRMATION cannot be off for a client profile: every upload and deploy there needs a typed approval.');
  }
  const confirmWrites = kind === 'client' ? true : rawConfirm === 'required';

  return { ...(label ? { label } : {}), kind, mode, ...(expectedAccount ? { expectedAccount } : {}), confirmWrites };
}

/** Which tools a mode registers. Unknown names are disabled: a tool must be classified to be served. */
export function isToolEnabled(name, mode) {
  if (READ_AND_LOCAL_TOOLS.includes(name)) return true;
  if (PLATFORM_WRITE_TOOLS.includes(name)) return mode === 'read-write';
  return false;
}

export function planTools(mode) {
  const all = [...READ_AND_LOCAL_TOOLS, ...PLATFORM_WRITE_TOOLS];
  return { enabled: all.filter((n) => isToolEnabled(n, mode)), disabled: all.filter((n) => !isToolEnabled(n, mode)) };
}

function findKey(node, key, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 6) return undefined;
  if (!Array.isArray(node) && typeof node[key] === 'string') return node[key];
  for (const v of Object.values(node)) {
    const hit = findKey(v, key, depth + 1);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

/**
 * Account pin. `whoami` is the parsed JSON of `wdcli whoami`; its account block
 * carries `organizationShortId` (wdcli 1.9.86 source). Fail closed: anything
 * other than a clear match is refused.
 * @returns {{ ok: boolean, actual?: string, reason?: string }}
 */
export function evaluateAccountPin(whoami, expectedAccount) {
  const expected = clean(expectedAccount);
  if (!expected) return { ok: true };
  const actual = findKey(whoami, 'organizationShortId');
  if (!actual) {
    return {
      ok: false,
      reason:
        `Account pin: this registration may only talk to account '${expected}', and the signed-in account could not be read from wdcli whoami. ` +
        'Refusing rather than guessing. Sign in again in this registration\'s CLI home, then retry.',
    };
  }
  if (actual !== expected) {
    return {
      ok: false,
      actual,
      reason:
        `Account pin: this registration may only talk to account '${expected}', but its CLI home is signed in to '${actual}'. ` +
        'Nothing was sent to Workday. Sign in to the right account in this registration\'s own CLI home; never share a CLI home between registrations.',
    };
  }
  return { ok: true, actual };
}
