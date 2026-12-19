# extend-mcp

MCP server for Workday Extend app development. Gives Claude Desktop full read/write access to your Extend apps via the [Workday Developer CLI (WDCLI)](https://developer.workday.com/tools/cli).

## What it does

| Tool | What you can ask Claude |
|---|---|
| `list_extend_apps` | "List all our Extend apps" |
| `get_extend_app_info` | "Show info on the vendor-onboarding app" |
| `list_extend_app_versions` | "What versions does myApp have?" |
| `list_extend_app_builds` | "Show build history for v427" |
| `list_extend_tenants` | "What tenants can I deploy to?" |
| `download_extend_app` | "Download the vendor-onboarding app" |
| `list_extend_app_files` | "What files does the app have?" |
| `read_extend_app_file` | "Read the home page of vendor-onboarding" |
| `write_extend_app_file` | "Update the Open Positions section" |
| `validate_extend_app` | "Validate before I upload" |
| `upload_extend_app` | "Upload my changes and wait for build" |
| `deploy_extend_app` | "Deploy v428 to our dev tenant" |
| `get_extend_patterns` | "How does PMD scripting handle object literals?" |
| `search_extend_examples` | "Find a working fileUploader example" |
| `read_extend_example` | "Show me the widget dictionary's buttons page" |
| `log_extend_learning` | "Record what we learned from that build failure" |
| `get_extend_whoami` | "What account am I on? What's our org short id?" |
| `get_extend_build_log` | "Show the log for build 4821" |
| `create_extend_app` | "Create a new app called Vendor Onboarding" |
| `copy_extend_app` | "Copy the downloaded app as a V2" |
| `promote_extend_app` | "Promote v17 to sandbox" (asks you to type a confirmation) |
| `get_extend_learnings` | "Any past learnings about pagination?" |
| `get_extend_schema` | "Which attributes does a grid really have?" (schema-by-example from the DevRel corpus) |
| `get_extend_best_practices` | "What does Workday say about grid paging?" (DevRel guide + Arcane Auditor rules, submit and deploy checklists) |
| `search_workday_docs` | "Find Workday's page on Custom Agent Actions" (titles of the official Developer Site docs) |
| `read_workday_doc` | "Read the limits on presentation components" (one official doc page as text) |
| `get_extend_bundled_doc` | "What does the CLI's agent document say about tool-wids?" (documents Workday ships inside wdcli) |

## Prerequisites

- [Claude Desktop](https://claude.ai/download)
- [Node.js 18+](https://nodejs.org)
- [WDCLI 1.0+](https://developer.workday.com/tools/cli) — install the macOS/Linux binary
- A Workday Developer Platform **system user** with CLI access for your organization

## Quick install

```bash
WDCLI_CLIENT_ID=your_id \
WDCLI_CLIENT_SECRET=your_secret \
EXTEND_PROD_TENANT=your_prod_tenant_alias \
  curl -fsSL https://raw.githubusercontent.com/krishnagutta/extend-mcp/main/install.sh | bash
```

Restart Claude Desktop after install. That's it.

## Getting credentials

You need a Workday Developer Platform system user:

1. Go to [developer.workday.com](https://developer.workday.com) → sign in with your organization's SSO
2. Navigate to your org → **System Users**
3. Create a new system user or use an existing one
4. Copy the **Client ID** and **Client Secret**
5. Pass them as `WDCLI_CLIENT_ID` / `WDCLI_CLIENT_SECRET` in the install command above

> Each team member should create their own system user. Do not share credentials.

### Personal developer accounts (no system user)

Leave `WDCLI_CLIENT_ID` / `WDCLI_CLIENT_SECRET` empty and log in once in the browser, in the same profile
(`HOME` / `WDCLI_CONFIG_DIR`) the server runs with:

```bash
wdcli auth login --environment personal   # or: export WDCLI_ENVIRONMENT=personal
wdcli tenant login <your-dev-tenant>      # needed for deploys
```

Without `--environment personal`, signing in with a Workday Digital ID lands you on the Developer Site home
page and the CLI reports `Timed out waiting for authentication`. While the login waits, do not press Enter in
that terminal (it cancels), and do not start a second login (both need port 64000).

## Manual install

```bash
git clone https://github.com/krishnagutta/extend-mcp.git ~/Documents/extend-mcp
cd ~/Documents/extend-mcp
npm install
```

Then add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "extend-mcp": {
      "command": "node",
      "args": ["/Users/YOUR_USERNAME/Documents/extend-mcp/src/index.mjs"],
      "env": {
        "WDCLI_CLIENT_ID": "your_client_id",
        "WDCLI_CLIENT_SECRET": "your_client_secret",
        "EXTEND_PROD_TENANT": "your_prod_tenant_alias",
        "EXTEND_SAFE_TENANTS": "your_dev_tenant_alias1,your_dev_tenant_alias2",
        "EXTEND_WORK_DIR": "/Users/YOUR_USERNAME/extend-workspace"
      }
    }
  }
}
```

Restart Claude Desktop.

## Updating

```bash
cd ~/Documents/extend-mcp && git pull && npm install
```

Then restart Claude Desktop.

## Contributing

1. Fork this repo and create a branch
2. Add your tool in `src/tools/your-tool.mjs` following the existing pattern
3. Register it in `src/index.mjs`
4. Test locally: `WDCLI_CLIENT_ID=xxx WDCLI_CLIENT_SECRET=yyy node src/index.mjs`
5. Open a PR

Each tool file exports a single `register(server)` function. See `src/tools/list-apps.mjs` for the simplest example.

## Architecture

```
src/
├── index.mjs            # entry point: registers each tool the connection's mode allows
├── config.mjs           # environment: credentials mode, tenant guard, work dir, connection profile
├── profile.mjs          # connection profile: kind, mode, account pin, which tools a mode serves
├── wdcli.mjs            # the wdcli client used by tools
├── wdcli-core.mjs       # subprocess wrapper: auth, retries, auth-failure classification, account pin
├── tenant-guard.mjs     # production block and enforced deploy allowlist
├── promote-guard.mjs    # typed approval for promotion
├── write-guard.mjs      # typed approval for upload, deploy, create, copy (when the profile requires it)
├── respond.mjs          # result envelopes (carry the profile label when set)
├── workspace.mjs        # path safety for the work dir
├── knowledge.mjs        # markdown sections for the patterns and best-practice tools
├── learnings.mjs        # one-file-per-learning store, scrub check, source status
├── examples-corpus.mjs  # runtime clone of Workday's example repo, search, provenance labels
├── schema-index.mjs     # schema-by-example over real app files (JSON components and agent front matter)
├── front-matter.mjs     # YAML front matter reader for .agent / .agentskill
├── workday-docs.mjs     # Workday Developer Site docs: index and page fetch
├── bundled-docs.mjs     # documents bundled with wdcli, read from a local extract
├── cli-version.mjs      # parses `wdcli version --check`
├── build-log.mjs, validation-verdict.mjs, lifecycle-args.mjs
└── tools/               # one file per tool (27), each exporting register(server)
```

All tools return JSON. Errors always include `{ error: true, code, message, suggestion }`.

## Knowledge tools

`get_extend_patterns` serves a curated Extend reference (app anatomy, PMD
structure and scripting, widgets, orchestration and Prism patterns) straight
from `docs/knowledge/extend-patterns.md` — every workspace running this server
gets it, no repo checkout needed. `search_extend_examples` and
`read_extend_example` search and read ~30 complete working apps (and the community examples) from
[Workday/WorkdayDeveloperProgram](https://github.com/Workday/WorkdayDeveloperProgram)
(Apache-2.0, official Workday DevRel), shallow-cloned on first use into
`EXTEND_WORK_DIR/.knowledge/` (requires git + network; pass `refresh: true`
to fetch the latest upstream).

## Sources and status

Three tools reach Workday's own material, in this order of authority:

1. `search_workday_docs` / `read_workday_doc` read the official Developer Site documentation from Workday's public index (`developer.workday.com/llms.txt`) and per-page markdown. Only that site is fetched.
2. `get_extend_bundled_doc` reads the documents Workday ships inside the Developer CLI, from a local extract folder (`EXTEND_BUNDLED_DOCS_DIR`, default `<EXTEND_WORK_DIR>/../knowledge/wdcli-bundled-docs`). They are not included in this repo.
3. `search_extend_examples` / `read_extend_example` read Workday's example repo. `catalog` is Workday-built; `examples` is community-contributed and is labelled `public-unverified` in results.

Knowledge added to `docs/knowledge/extend-patterns.md` from 2026-12 tags every item `[status · source · read date]` with one of `verified` (read in Workday documentation or Workday-authored code), `public-unverified` (forum post, community example, marketing page) or `inference`. Learnings can carry the same `status` and a `source`. `verified` means read, not observed in a tenant.

## More than one account

Register the server once per account or engagement, each with its own CLI home (`HOME`, `XDG_*`, `WDCLI_*_DIR`), `.env`, work folder and learnings folder. Never share a CLI home between registrations. These optional settings make a registration that points at someone else's account safe by default:

| Setting | Effect |
|---|---|
| `EXTEND_PROFILE_LABEL` | Text added to every tool result, so a transcript shows which connection answered |
| `EXTEND_EXPECTED_ACCOUNT` | Account pin: the account short id this registration may talk to. No command reaches Workday until `wdcli whoami` shows it; a mismatch or an unreadable answer is refused. Every write re-checks |
| `EXTEND_MODE` | `read-only` does not register the tools that change something on the Workday side (upload, deploy, create, copy, promote). `read-write` registers all |
| `EXTEND_WRITE_CONFIRMATION` | `required` makes upload, deploy, create and copy need a string the human types (for example `DEPLOY myApp_abcdef v17 TO acme_dev1`); deploy then needs an explicit version |
| `EXTEND_PROFILE_KIND` | `client` turns all of the above on: read-only unless `EXTEND_MODE=read-write`, pin and label required (the server refuses to start without them), typed approval always on. Default `personal` changes nothing |

With none of these set the server behaves exactly as before.

## Safety notes

- **Production deploys are blocked** — `deploy_extend_app` refuses to deploy to the configured production tenant (`EXTEND_PROD_TENANT`), and the server refuses to start if that variable is unset — the guard fails closed. Promote through the Workday Developer Site after validating in a development tenant.
- **Deploy allowlist** — when `EXTEND_SAFE_TENANTS` is set it is enforced: any tenant not on it is refused. List only development tenants — sandbox tenants refresh weekly with production data and hold real employee records.
- **Auth failures name their fix** — wdcli has three independent credentials (account session, per-tenant token, API Explorer token); errors are classified and say exactly which login to rerun.
- **No token exposure** — the server never invokes the wdcli commands that print live bearer tokens (`config show`-style), enforced by a source-scan test.
- **Account pin, read-only mode and typed approvals** — see "More than one account". Local-only tools (download, write file, log learning) stay available in read-only mode; they touch only this machine.
- **Backups on write** — `write_extend_app_file` keeps backups under `EXTEND_WORK_DIR/.backups/`, outside the uploaded app directory.
- **Credentials stay local** — never commit `.env` or put credentials in `config.json`.
