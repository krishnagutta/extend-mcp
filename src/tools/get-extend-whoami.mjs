import { wdcli, wdcliRaw } from '../wdcli.mjs';
import { parseVersionCheck, describeVersionCheck } from '../cli-version.mjs';
import { config } from '../config.mjs';
import { planTools } from '../profile.mjs';
import { ok, err } from '../respond.mjs';

// `version --check` needs no session, so it still answers when the account
// session has expired. A failure here must never mask the whoami result.
async function cliStatus() {
  try {
    const result = await wdcliRaw(['version', '--check'], { timeout: 20_000 });
    const check = parseVersionCheck(result.ok ? result.data : result.error);
    return { ...check, summary: describeVersionCheck(check) };
  } catch {
    return { known: false, summary: describeVersionCheck(null) };
  }
}

export function register(server) {
  server.tool(
    'get_extend_whoami',
    'Show the current WDCLI user and account, and whether the installed Workday Developer CLI is out of date. Apps you create are named <name>_<orgShortId> — this is where the org short id comes from. Also a cheap way to check the account session is alive.',
    {},
    async () => {
      const [result, cli] = await Promise.all([wdcli(['whoami']), cliStatus()]);
      if (!result.ok) {
        return err('WHOAMI_FAILED', result.error, `${result.auth?.fix ?? 'Check WDCLI credentials.'} ${cli.summary}`);
      }
      const { label, kind, mode, expectedAccount, confirmWrites } = config.profile;
      return ok({
        identity: result.data,
        cli,
        connection: {
          ...(label ? { label } : {}),
          kind,
          mode,
          account_pin: expectedAccount ? `on (${expectedAccount})` : 'off',
          typed_approval_for_writes: confirmWrites,
          ...(mode === 'read-only' ? { tools_not_registered: planTools(mode).disabled } : {}),
        },
      });
    }
  );
}
