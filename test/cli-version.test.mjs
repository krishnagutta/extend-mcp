import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseVersionCheck, describeVersionCheck } from '../src/cli-version.mjs';

// Both notices are copied from real runs on 2026-12-19.
const OUTDATED = `╭──────────────────────────────────────────────────────────────────────────────╮│                                                                              ││                  Workday Developer CLI Version is Outdated.                  ││   For best experience with the Workday Developer CLI, update your version    ││                           to the latest version.                             ││                            Latest Version: 1.9.86                            ││                           Current Version: 1.9.43                            ││   Download the latest version at: https://developer.workday.com/downloads    ││                                                                              │╰──────────────────────────────────────────────────────────────────────────────╯`;
const CURRENT = `╭───────────────────────────────────────────────────────────╮
│                                                           │
│   The most recent version of wdcli is installed: 1.9.86   │
│                                                           │
╰───────────────────────────────────────────────────────────╯`;

test('fires on bad: the outdated notice yields both versions', () => {
  assert.deepEqual(parseVersionCheck(OUTDATED), { known: true, outdated: true, current: '1.9.43', latest: '1.9.86' });
  assert.match(describeVersionCheck(parseVersionCheck(OUTDATED)), /out of date: installed 1\.9\.43, latest 1\.9\.86/);
});

test('silent on good: the up-to-date notice is not flagged', () => {
  assert.deepEqual(parseVersionCheck(CURRENT), { known: true, outdated: false, current: '1.9.86', latest: '1.9.86' });
  assert.match(describeVersionCheck(parseVersionCheck(CURRENT)), /is current \(1\.9\.86\)/);
});

test('unrecognised output is unknown, never a guess', () => {
  for (const odd of ['', undefined, 'wdcli 1.9.86', 'Not logged in. Token expired', 'Latest Version: 2.0.0']) {
    assert.deepEqual(parseVersionCheck(odd), { known: false }, String(odd));
  }
  assert.match(describeVersionCheck({ known: false }), /Could not tell/);
  assert.match(describeVersionCheck(undefined), /Could not tell/);
});
