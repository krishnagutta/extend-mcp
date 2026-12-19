# extend-mcp — session rules

MCP server for Workday Extend app development. Entry: `src/index.mjs`; tools in
`src/tools/` (one file per tool, each exports `register(server)`); subprocess
wrapper in `src/wdcli.mjs`; env config in `src/config.mjs`.

## Public repo — scrub rule (standing)

This repo is PUBLIC. Never include client names, tenant IDs or aliases, org
names, internal URLs, credentials, or real WIDs — in files OR commit messages.
Use generic placeholders (`<tenant>-sb`, `acme`, `myApp_xxxxx`) in all examples,
tool descriptions, and tests. Scan every diff before pushing.

## This server is NOT local-only

`src/wdcli.mjs` shells out to `wdcli` with real `WDCLI_CLIENT_ID` /
`WDCLI_CLIENT_SECRET`, and tools deploy to live tenants. Therefore:

- Never log, echo, or commit credential values; `.env` stays gitignored.
- Every deploy/write tool is consequential. Preserve the production guard
  (`src/tenant-guard.mjs` — fail closed; `EXTEND_PROD_TENANT` unset must never
  make prod deployable; `EXTEND_SAFE_TENANTS` when set is an ENFORCED
  allowlist) and require explicit user confirmation before any tenant write.
- NEVER wrap the wdcli commands that print live bearer tokens (config-show /
  auth-token / tenant-token style) as tools — `test/no-token-commands.test.mjs`
  scans the source for this and must stay.
- wdcli has THREE independent credentials (account session; per-tenant token
  via human browser SSO; ~1h API Explorer token). Classify auth failures and
  name the exact fix — never "fix" a tenant-token failure by account re-login
  (`classifyAuthFailure` in `src/wdcli-core.mjs`).
- Develop against DEVELOPMENT tenants only: sandbox tenants refresh weekly
  with PRODUCTION data. Apps are permanent (WDCLI has no delete) — name any
  throwaway app obviously.
- Never advertise "no network calls / no credentials" — that describes a
  different (Studio) MCP, not this one.

## GitHub account

Before any repo-admin operation (merge, branch-protection read, settings):
`gh api user --jq .login` must return `krishnagutta`. The shared gh CLI drifts
to another account whose failures mislead (admin merges report "Waiting on code
owner review"; protection reads 404). Fix: `gh auth switch --user krishnagutta`.

## Workflow conventions

- `src/` and `docs/` changes go through a PR (admin-merge after self-review).
  Knowledge/log-only commits may go straight to main.
- Bump the version when the tool count changes.
- Before adding any tool that wraps a wdcli command not already used here,
  verify the real command surface first: wdcli is oclif-based and HIDES
  commands — `oclif.manifest.json` in the wdcli install directory
  (locally: /usr/local/opt/workday/wdcli/) is authoritative, not
  `wdcli --help`. All 22 tools' argv were verified against it (2026-08-20) and
  the 14 commands the tools build were re-verified against wdcli 1.9.86
  (2026-12-19). Re-verify after every CLI upgrade.
  Every non-auth invocation passes `--ci` so a subprocess can never hang on
  an interactive prompt.
- promote_extend_app requires the human to literally type
  "PROMOTE <ref> v<version> TO <LEVEL>" — never construct that string for
  them. copy_extend_app must always pass a LOCAL directory as source (the
  copy-by-reference-id path silently uploads nothing).
- Every tool must be classified in `src/profile.mjs` (read/local or platform
  writer) and listed in `TOOLS` in `src/index.mjs`; `test/profile.test.mjs`
  fails otherwise. A tool that changes anything on the Workday side is a
  platform writer and must honour `config.profile.confirmWrites`.
- Client names, tenant names, URLs and app ids never go into this repo, not
  even as profile examples: use `acme`, `acmeco`, `acme_dev1`, `myApp_abcdef`.
- Tests: Node stdlib runner (`npm test` → `node --test "test/**/*.test.mjs"`),
  no new deps. Every rule/guard needs BOTH a fires-on-bad and a silent-on-good
  case, verified against an independent oracle (hand-specified expectations,
  not the implementation's own logic).
- Knowledge must ship THROUGH the MCP: if a curated knowledge base exists, a
  tool must serve it live (docs alone never reach a teammate's workspace).
  Two-tier: append-only intake log, periodically promoted into a curated
  reference — verify each entry against current code BEFORE promoting.

## Source tiers and status (standing)

Workday documentation decides. In order: the Developer Site
(`search_workday_docs` / `read_workday_doc`), Workday-authored material (the
wdcli bundled documents via `get_extend_bundled_doc`, the `catalog/` apps),
then the developer forum and community examples, then inference. Every item
added to `extend-patterns.md` from 2026-12 ends with
`[status: verified|public-unverified|inference · source: … · read: YYYY-MM-DD]`
on one line; `test/knowledge.test.mjs` enforces it for the sections listed
there (add a new section's title to that list). `verified` means read in
Workday documentation or Workday-authored code, never "seen working in a
tenant" — that is what a learning's `verification` field records. Never vendor
Workday's bundled CLI documents into this repo, and never copy a real WID.

## Knowledge flow (implemented)

- `docs/knowledge/learnings/` — ONE FILE per learning (a shared append-to-one
  file guarantees merge conflicts), written by `log_extend_learning` (which
  scrubs credentials/tenant values — public repo) and queried by
  `get_extend_learnings` (full-text + tag + verification). Tag honestly:
  `build-verified` proves the grammar parsed; only runtime observation earns
  `runtime-verified`. Corrections of earlier learnings are themselves
  learnings (`corrects: <slug>`).
- `docs/knowledge/intake.md` — historical pre-tool intake log (frozen for new
  entries; see its header).
- `docs/knowledge/extend-patterns.md` — the curated tier, served live by
  `get_extend_patterns` (re-read per call; edits reach users without restart).
  New `## Section` headings become addressable sections automatically; the
  knowledge tests assert core sections exist and bodies stay non-trivial.
- `search_extend_examples` / `read_extend_example` — searchable corpus of
  Workday DevRel sample apps, shallow-cloned at runtime into
  `EXTEND_WORK_DIR/.knowledge/wdp` (never vendored into this repo). Always
  attribute: Workday/WorkdayDeveloperProgram, Apache-2.0.
