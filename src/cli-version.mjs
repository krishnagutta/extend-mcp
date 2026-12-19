// Parse the notice `wdcli version --check` prints. Two shapes were observed
// (wdcli 1.9.43 on 2026-12-19 when 1.9.86 was current; wdcli 1.9.86 the same
// day). Anything else is reported as unknown rather than guessed.

const VERSION = '(\\d+\\.\\d+\\.\\d+)';

/**
 * @returns {{ known: boolean, outdated?: boolean, current?: string, latest?: string }}
 */
export function parseVersionCheck(text) {
  const t = String(text ?? '');
  const latest = t.match(new RegExp(`Latest Version:\\s*${VERSION}`, 'i'));
  const current = t.match(new RegExp(`Current Version:\\s*${VERSION}`, 'i'));
  if (latest && current) {
    return { known: true, outdated: latest[1] !== current[1], current: current[1], latest: latest[1] };
  }
  const upToDate = t.match(new RegExp(`most recent version of wdcli is installed:\\s*${VERSION}`, 'i'));
  if (upToDate) {
    return { known: true, outdated: false, current: upToDate[1], latest: upToDate[1] };
  }
  return { known: false };
}

/** One line a tool can show the user. */
export function describeVersionCheck(check) {
  if (!check?.known) return 'Could not tell whether a newer Workday Developer CLI is available.';
  return check.outdated
    ? `The Workday Developer CLI is out of date: installed ${check.current}, latest ${check.latest}. A human installs the update from developer.workday.com/downloads; re-verify this server against the new oclif.manifest.json afterwards.`
    : `The Workday Developer CLI is current (${check.current}).`;
}
