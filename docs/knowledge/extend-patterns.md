# Workday Extend patterns

Curated reference served live by the `get_extend_patterns` tool. Distilled from
[Workday/WorkdayDeveloperProgram](https://github.com/Workday/WorkdayDeveloperProgram)
(Apache-2.0, official Workday DevRel) — principally the `pmdScripting`,
`pmdWidgetDictionary`, `orchestrationToolkit`, and `prismAndExtendDesignPatterns`
catalog apps — plus operational experience with this MCP. Use
`search_extend_examples` / `read_extend_example` to pull the full working source
these summaries came from.

## App anatomy

An Extend app is a directory of declarative JSON-ish files:

- `appManifest.json` — minimal: `{ "referenceId", "name" }`.
- `presentation/<app>.amd` — app model: `tasks` (each `{ id, routingPattern, page }`)
  and `flowDefinitions` (multi-step flows with ordered, conditional `transitions`).
- `presentation/<app>.smd` — site model: languages, `siteAuth.authTypes`
  (e.g. `{ "scheme": "SSO" }`), `siteId`, `cdnEnabled`, `siteProperties`.
- `presentation/*.pmd` — one page model per page (see PMD structure below).
- `presentation/pods/*.pod` — reusable presentation fragments; referenced from
  PMDs via `{ "type": "pod", "podId": "footer" }`; the pod file has
  `{ "podId", "seed": { "template": {...} } }`.
- `presentation/scripts/*.script` — PMD Script files (see scripting below).
- `model/*` — business objects (`.businessobject`), security domains
  (`.securitydomain`), tasks (`.task`), attachment types (`.attachment`).
- `orchestration/*.orchestration` / `.suborchestration` — server-side flows.
- `cards/*.carddefinition` — Workday-surface cards.

## PMD page structure

A PMD is `{ "id", "presentation": { "title", "body", ... } }`. The body is a
tree of typed widgets: `section` (supports `horizontal: "true"`), `fieldSet`,
`pod`, and leaf widgets. Inline expressions use `<% ... %>` template syntax
(e.g. `json:create(json:attribute(...))`).

Buttons: `type: button` with `action` of `PRIMARY` / `SECONDARY` (default) /
`AUXILIARY` / `LINK`, navigating via
`taskReference: { taskId, parameterBindings }`. Gotcha from the widget
dictionary source: `taskReference.parameters` works but **`parameterBindings`
overwrites `parameters`** when both are present — prefer `parameterBindings`.

## PMD scripting essentials

From `pmdScripting`'s `.script` sources:

- Functions are `var name = function(args) { ... };` with arrow-lambda
  collection operations: `.map()`, `.filter()`, `.sort()`, `.distinct()`,
  `.join(', ')`.
- A lambda returning an object literal needs a **nested brace block**:
  ```
  workers.data.map(worker => {
  {
    'column1': worker.descriptor,
    'column2': worker.businessTitle
  }
  })
  ```
- Endpoint invocation: `getWorkerbyId.invoke({'id': id[0]})` — the argument map
  binds URL parameters; the return value is the parsed response body.
- Widget state is mutated directly: `descriptor.value = ...`,
  `workerDetail.visible = true`.
- Emptiness test is the prefix operator `empty`: `if (!(empty id)) { ... }`.
- A `.script` file **ends with an export map**:
  `{ "populate": populate }` — only exported functions are callable from PMDs.
- Common idioms in the corpus: RaaS report structures consumed as
  `Report_Entry` arrays; CSV via `.map(...).join(', ')`; date math in
  `dateCalculations.script`; logging patterns in `logging.script`.

## Widget quick reference

`pmdWidgetDictionary` ships a working page per widget. Notable coverage:
layout (`areaLayout`, `pageLayout`, `basicFormLayout`, `sections`, `sidebar`,
`tabs`), data (`grids`, `gridsEdit`, `sortFilterEditGrid`, `instanceList`,
`lists`, `loops`, `templatedListItem`), input (`dropdown`, `snapSlider`,
`calendar`, `fileUploaderRow`, `attachmentList`), display (`images`,
`labeledImage`, `labeledThumbnail`, `monikerLevel`, `progressIndicator`,
`richText`), navigation/flow (`buttons`, `popup`, `relatedAction`, `micro`,
`editWizard`, `superEdit`, `submit`), business-process (`bpExtender`,
`bpExtenderConfirm`), and query (`queryBuild`, `redirectQuery`). When unsure
how a widget behaves, read its page:
`read_extend_example` with app `pmdWidgetDictionary`,
file `presentation/<widget>.pmd`.

## Orchestration patterns

**Orchestrations are app source files.** They live in `orchestration/*.orchestration` and `*.suborchestration` and deploy with the rest of the app through `wdcli app deploy`; Orchestration Builder on the Developer Site is an optional visual editor for the same files, not the only way to author them. One rule from the bundled wdcli orchestrations doc binds either way: "Once an orchestration is deployed, subsequent app deploys will not update it", so a changed orchestration needs a new name (and the page endpoint repointed) or an edit in the Builder. Copy node shapes from `orchestrationToolkit` (for example `HTTPwithValidResponseCodesConfig.orchestration` for a Send HTTP Request with a success-code range, `OAuthCCExample.orchestration` for an `ExternalAuthRef` to a named credential). HTTP credentials are named records in the orchestration's `resources.credentials` map whose secret value is filled on the Developer Site, never in the file.

**Support position (added 2026-12).** Deploying orchestration files with wdcli works, but Workday does not support *authoring or editing* orchestration source outside Orchestration Builder. A Workday product manager wrote on the developer forum (topic 50327, 2026-11-13) that the JSON inside an orchestration "isn't a public contract", has no published schema and no guarantee of staying the same between releases, and that generating or editing it outside Builder "isn't a supported way to build"; wdcli "remains the right tool for keeping Builder-authored Apps in version control". Since a Builder release that day, Builder opens its own session copy of an app, so an orchestration uploaded with wdcli may not appear or open there until the session is discarded in favour of the App Hub copy (which discards anything that exists only in Builder's copy). `wdcli app validate` checks App Builder components only; orchestrations are validated in Orchestration Builder. The Developer Agent IDE extensions do not build orchestrations (forum topic 49029, staff reply 2026-10-23). Treat hand-edited orchestration source as a personal-tenant proof technique, decide per project whether it is acceptable, and prefer building in Builder (Developer Copilot for Orchestrate works there) and pulling the result down. [status: public-unverified for the staff statements; verified for the validate scope (Workday doc "Reference: Workday Developer CLI (WDCLI) for Extend Apps Commands", GUID-16d9d3f3-ba63-4022-8a84-ad78bd5189ca-enHYPHENus) · read: 2026-12-19]

`orchestrationToolkit` is a pattern-per-file library:

- **Error handling**: global handlers (`AsynchGlobalErrorHandlerLogging`,
  `GlobalErrorHandlerDemoNoModificationOfResponse`), local handlers with
  conditional output or propagation (`LocalErrorHandler*`), and HTTP steps with
  explicit `validResponseCodes` config vs. relying on handlers
  (`HTTPwithValidResponseCodesConfig`, `HTTPwithGlobalErrorHandlerNoValidResponseCodesSet`).
- **Paged REST consumption**: `RESTPagedGet.orchestration`.
- **Rollback on failure**: `LunchAccountUpdateWithRollback.orchestration`.
- **Validation**: `ValidateWithValidationIterator`, plus variants for custom
  responses and continue-on-condition.
- **File generation**: `CreateExcel.suborchestration` + `CreateSingleSheet`,
  `MergeXMLandCSV`, CSV→Excel task trio in `model/`.
- **Auth**: `OAuthCCExample.orchestration` (client-credentials to an external API).
- **Interop**: `launchStudioThroughSOAP.orchestration` (trigger a Studio
  integration), `LoopExternal` / `JoinLoopGrandchild` (looping compositions).

## Prism + Extend patterns

From `prismAndExtendDesignPatterns`: design pages for **large data sets**
(search-then-page rather than load-everything), and trigger Prism Data Change
Tasks through a **single-threaded correction queue** (`updateCorrectionQueue` →
`checkDataChangeStatus` → `bulkSaveProcessing`) so concurrent DCTs don't
collide. Prism must be enabled on the dev tenant. Post-deploy configuration is
manual: create the domain security policy in App Manager, grant the security
group Report/Task permissions, then run **Activate Pending Security Policy
Changes** — an app whose tasks 403 usually has pending security.

## Credentials and tenants

WDCLI has THREE independent credentials, each expiring on its own clock —
classify auth failures before "fixing" them, because retrying the wrong login
fixes nothing:

- **Account session** (`wdcli auth login`) — upload, build, most commands.
  This server maintains it automatically via system-user client credentials.
- **Tenanted token** (`wdcli tenant login <alias>`) — deploys only, one tenant
  at a time, browser SSO that only a human can complete. Per-tenant: logging
  into one tenant does not cover another.
- **API Explorer token** (copy from developer.workday.com/api-explorer) —
  direct REST calls from scripts, roughly 1-hour life.

REST gotchas: a 401 body parses as valid JSON — check the HTTP status before
parsing or an expired token masquerades as "no data"; the app REST API
silently paginates at 20, so every collection read needs an explicit limit.

Tenant safety: develop against DEVELOPMENT tenants only. Sandbox tenants
refresh weekly with PRODUCTION data and hold real employee records — "not
production" is not "safe". When `EXTEND_SAFE_TENANTS` is set it is an enforced
allowlist. Never expose `wdcli config show`, `auth token`, or `tenant token`
through any tool — all three print live bearer tokens in plaintext.

## Build diagnostics

The build is the oracle, and its failure modes are learnable:

- **Empty log = parse error.** If the log stops after "Downloading source
  code" with no Validating/Compiling lines, the grammar never parsed — an
  unknown property, a non-ASCII character, an id collision. Not a logic error.
  `upload_extend_app` flags this signature as `build_diagnosis`.
- **One variable per build.** When green goes red, bisect by reverting the
  single change; re-apply a multi-part change incrementally.
- **Green ≠ working.** A green build proves the grammar parsed, not runtime
  behavior: only a UI submission proves a form's onSend, only a launched flow
  proves an orchestration. Learnings distinguish `build-verified` from
  `runtime-verified` for exactly this reason.
- **Rule zero: never write a Workday component from memory.** Ground every
  component, in order of authority: downloaded real apps → the DevRel corpus
  (`search_extend_examples`) → the per-tag reference pages under
  developer.workday.com/documentation (the PMD tags index, doc id
  dyg1528862158582, lists every tag; each tag's page has the full property
  table) → Workday Community → the API Explorer.
- Apps are **permanent** — WDCLI has no delete. Name throwaways obviously
  (`zzTest...`), and remember apps are named `<name>_<orgShortId>`.

## Working with this MCP

- Cycle: `download_extend_app` → edit (`read`/`write_extend_app_file`) →
  `validate_extend_app` → `upload_extend_app` (builds) →
  `list_extend_app_versions` → `deploy_extend_app` to an allowlisted
  development tenant.
- Deploys to `EXTEND_PROD_TENANT` are always refused, and when
  `EXTEND_SAFE_TENANTS` is set, so is any tenant not on it. Promote through
  the Workday Developer Site after validating in a dev tenant.
- After any failure that cost a build: `log_extend_learning` (one file per
  learning, scrubbed of tenant values). Before debugging or writing an
  unfamiliar component: `get_extend_learnings`.
- Promotion ladder: development → implementation → sandbox → production, one
  level per `promote_extend_app` call, always with an explicit version and a
  human-typed confirmation string. Copies must come from a downloaded local
  directory (`copy_extend_app` enforces this). Apps and copies are permanent.
- Build logs: `list_extend_app_builds` → `get_extend_build_log <build_id>`;
  the empty-log parse-error signature is flagged automatically.
- Backups of edited files land in `EXTEND_WORK_DIR/.backups/`; uploads refuse
  while stray `.bak` files sit inside the app directory.
- `download_extend_app` refuses to overwrite local edits unless
  `overwrite: true`.
- Check a claim before making it: `search_workday_docs` then `read_workday_doc`
  for the official Developer Site page; `get_extend_bundled_doc` for the
  documents shipped inside wdcli; `get_extend_schema` and the catalog for real
  shapes. Results from the `examples` collection are community content.
- `get_extend_whoami` also reports whether the installed CLI is out of date and
  how this connection is set up (label, mode, account pin, typed approvals).
- A connection can be read-only (the upload, deploy, create, copy and promote
  tools are then absent), pinned to one account, and set to require a string
  the human types before each upload, deploy, create or copy. Never build that
  string for the user.

## Contributing upstream

The upstream `catalog/` is closed to external PRs (CODEOWNERS-gated; open an
issue instead). The `examples/` section **is** open to community contributions
— "Agent Skill" is an approved type; the section held 3 entries in 2026-08 and
37 folders, 17 of them agent skills, on 2026-12-19 — a candidate home for Extend-related agent skills built here.

## Grounding workflow

Extend syntax and limits are easy to misremember. Before writing or reviewing a component, look it up:

1. `get_extend_schema` — which attributes actually occur on a widget, endpoint, business-object field or orchestration
   node in real apps, with values and example files. An attribute or widget that does not occur there is a red flag,
   not a creative option.
2. `get_extend_best_practices` — Workday DevRel's rule-by-rule guide (the Arcane Auditor rules run on every example PR).
   Cite the rule name in a review instead of an opinion.
3. `search_extend_examples` / `read_extend_example` — copy the shape from a working app, then adapt.
4. `get_extend_learnings` — failures already paid for.
5. Official docs for numbers: developer.workday.com "Reference: Limits on Extend App Components" and "Reference:
   Orchestration Runtime Limits". Never quote a limit from memory; re-check each release.

Source tiers, strongest first: Workday documentation, real app file, tool ground truth (wdcli manifest, build log),
community post, memory. Say which one a claim rests on.

## Platform limits

Checked 2026-09 against developer.workday.com ("Limits on Extend App Components", "Orchestration Runtime Limits") and the
admin guide ("Limits on Presentation Components", "WQL Result Limits", "WQL and RaaS Comparisons"). Re-check each release.

- **Model:** 20 business objects per app; 50 fields per object; 10 SINGLE_/MULTI_INSTANCE fields per object; 25 instance
  fields targeting Workday-delivered objects per app; 5 with enableReportingFromTarget per app; 5 indexable fields per
  object; 40 derived fields per object; 3 searchable TEXT fields per app; 10 security domains, 5 business processes,
  20 tasks, 10 reports, 5 attachment objects per app; attachments 30 MB. Instance capacity is tenant-wide and SKU-bound.
- **Presentation:** 24 s per endpoint; 60 s per PMD request (load, submit, remote validation, all endpoints together);
  30 outbound endpoints per PMD; 30 non-deferred inbound endpoints; 25 MB endpoint response; 75 pages per app; 100 KB per
  .pmd/.amd/.smd/.pod/.script file; PMD script 5 s CPU, 25 call frames, 2 nested module levels; labels 255 chars;
  fileUploader 10 MB per file, 5 files, and xlsx is not in the default allowed types.
- **Orchestration:** 25 s when a page triggers a synchronous orchestration (overrides its own timeout); 5 min synchronous
  otherwise; 48 h asynchronous; one process 60 min in production, 45 min elsewhere; 31 recursive synchronous self-calls;
  300 steps; 150 orchestrations and sub-orchestrations per app; 200 MB in memory; 20 MB launch message.
- **Data access:** REST collections default 20, maximum 100 per request, so always pass an explicit limit; WQL 1,000,000
  rows per query, 10,000 per page, 5 min through api.workday.com; RaaS has no pagination; API calls are throttled per
  second with HTTP 429.
- Custom Object limits (200 fields, 1,500 instances) are a different feature and do not apply to Extend business objects.
- Workday states Extend apps "are not intended for high-volume import or export of large quantities of data".
- **Re-checked 2026-12-19** against the Developer Site pages "Reference: Limits on Presentation Components", "Limits on Model Components" and "Orchestration Runtime Limits": about 30 of the numbers above were spot-checked and still match (not a line-by-line comparison). [status: verified · source: developer.workday.com docs GUID-54854abf-9a2e-4788-8aa3-9a92ddf1e71e, GUID-7d78b63a-766a-449c-839c-f7080e7e67aa, GUID-412c9e62-1ba2-4975-a36b-b794d2b559be · read: 2026-12-19]
- **Added 2026-12:** 15 editWizard widgets and flow definitions per app, combined; 3 Card components and 3 Card Tenant Settings per app, 2 non-deferred inbound endpoints per Card, 5 s inbound endpoint timeout on a Card and 15 s card load on the Home Page; 500 MB for a single HTTP response in an orchestration; 10 model profile groups per app; derived-field expression 1,000 characters; AI widget limits are in "Extend AI in pages and orchestrations". [status: verified · source: same three Developer Site pages · read: 2026-12-19]
- **Build rate limit:** each user can create up to 6 app builds per minute; requests over the limit are rejected with HTTP 429 (enforced from 2026-12-01). Space out automated upload loops. [status: public-unverified · source: Workday developer forum topic 50990, staff post 2026-12-01 · read: 2026-12-19]
- **Personal development tenants** with no login and no authenticated API traffic for 7 consecutive days are deleted permanently, with no warning email; the expiry date shows in the Tenants section of the Developer Site. [status: verified · source: Workday/WorkdayDeveloperProgram FAQ.md, "How long does a development tenant last?" · read: 2026-12-19]

## Business object schema

From the corpus index (44 business objects). Top level always has `id`, `name`, `label`, `defaultSecurityDomains`,
`defaultCollection` ({ name, label }) and `fields`; `derivedFields` is optional. Field types seen: TEXT, SINGLE_INSTANCE,
BOOLEAN, DATE, DECIMAL, MULTI_INSTANCE, INTEGER, CURRENCY. Every field has `id`, `name`, `type`.

- **TEXT** adds `useForDisplay`, `isReferenceId`, `enableIndex`, `enableSearch`, `isPurgeable`, optional `securityDomains`.
  Indexing is opt-in (`enableIndex: true` on 4 of 46 fields that state it): decide which filters deserve an index.
- **SINGLE_INSTANCE / MULTI_INSTANCE** add `target` (uppercase Workday object such as `WORKER`, or another object in the
  same app by name), `secureByTarget`, `useForDisplay`, `enableReportingFromTarget`, `isPurgeable`.
- A target must be on the tenant's *View Business Objects Available for Extension* report. Check before modelling.
- Run `get_extend_schema` with kind `businessobject-field` for the live table rather than trusting this summary.

## Grids, paging and endpoint safety

- **Server-side paging** uses the grid's `pagingInfo` object: `{ endPoint, rowCount, data }` bound to a paged endpoint
  (see `catalog/pmdWidgetDictionary/presentation/gridsView.pmd`). `autoPaging` also exists.
- **Do not combine paging with `sortableAndFilterable` columns** (GridPagingWithSortableFilterableRule, ACTION): every page
  change refetches, re-sorts and re-filters. Page on the server and filter with prompts, or keep the set small and
  unpaged.
- A grid bound to an unfiltered collection loads everything; the 24 s endpoint limit is what users then hit. Put project,
  status and owner scope in the query, select only displayed columns, and pass a limit.
- `excelExportEnabled` is limited to about 60 s and Workday warns above 4,000 rows; export large sets with RaaS.
- **`isCollection: true` on inbound endpoints** can degrade the whole tenant under concurrent use
  (NoIsCollectionOnEndpointsRule). Prefer WQL or RaaS.
- **Always set `failOnStatusCodes`** (at least 400 and 403) or failures are swallowed (EndpointFailOnStatusCodesRule).
- Keep queries in WQL Query components (`wqlQuery` on the endpoint) with parameters instead of concatenating strings in
  PMD script; interpolating user input into `contains('…')` is also an injection risk.
- Endpoint attributes that really occur: `name`, `baseUrlType`, `url`, `authType` (sso, isu, noAuth), `exclude`,
  `deferred`, `httpMethod`, `wqlQuery`, `graphQuery`, `failOnStatusCodes`, `isCollection`, `bestEffort`, `onSend`,
  `responseErrorDetail`, `headers`.

## Orchestration vocabulary

Node types that occur in the corpus include SendWorkdayApiRequest, SendHttpRequest, CallSubflow, Loop, BatchLoop with
SizeBasedBatchStrategy or CustomBatchStrategy, JoinLoop, Aggregate, BranchOnConditions, ContinueOnConditions,
ErrorHandler, RetryPolicy with BackOff, Validate / ValidationCheck, CreateJson, CreateTextTemplate, CsvFormat / CsvColumn,
StoreDocument, LogToFile, SendIntegrationMessage, AwsLambdaInvoke. Flow type is `.maya.FlowSync` or `.maya.FlowAsync`.

- There is **no Excel parsing node** in the corpus; file ingestion examples parse CSV (`asCSV()`). Treat xlsx upload as
  unproven until demonstrated in a tenant.
- A synchronous orchestration launched from a page that loops over hundreds of writes will hit the 25 s page limit and
  apply only part of the work. Use FlowAsync, a status object the page polls, and BatchLoop.
- Add an ErrorHandler and a RetryPolicy with back-off around API steps; expect HTTP 429 under load.
- ISU-authenticated endpoints fail with HTTP 500 and an empty body until the ISU is assigned to the app in Application
  Manager in that tenant; naming it in the SMD is not enough. Re-check after every promotion.

## WDCLI operations

Verified against wdcli 1.9.20, and re-verified against wdcli 1.9.86 on 2026-12-19 (its `oclif.manifest.json` is the authority; `--help` hides commands).

- 1.9.86 has the same 34 commands as 1.9.43. It adds `--no-input` and `--quiet` to most commands; `--ci` remains and implies `--no-input`. `app preview` (local preview, Extend apps only, long-running) and `app validate` (App Builder components only) exist since 1.9.43; `version --check` reports whether a newer CLI is available, and `get_extend_whoami` surfaces it. [status: verified · source: wdcli 1.9.43 and 1.9.86 oclif.manifest.json · read: 2026-12-19]

- `app download`, `app deploy` and `app builds` need a version selector: `--version`, `--version-id` or `--latest-version`.
- `auth login` without `--system-user` is a browser OAuth flow: it listens on `127.0.0.1:64000`, opens the default
  browser, and gives up after a hard-coded 60 seconds. Landing on the Developer Site downloads page means the callback
  was missed; be signed in to the right identity first and retry. `tenant login <alias>` works the same way.
- Login environment is `enterprise` by default; `personal` and `eusovereign` exist (`--environment` / `-e`,
  `WDCLI_ENVIRONMENT` or config). Personal developer accounts (Workday Digital ID sign-in) MUST use
  `auth login --environment personal`: with the default, the "personal account" link drops the CLI's authorize
  request, the browser ends on the Developer Site home page and the CLI times out. `tenant login` then works normally.
- The browser login prints "press Enter to cancel" and reads stdin: any keypress in that terminal (including an
  agent's terminal pane) cancels it. Two concurrent logins collide on port 64000 (`EADDRINUSE`); run one at a time.
- wdcli is an oclif CLI, so `WDCLI_CONFIG_DIR`, `WDCLI_DATA_DIR` and `WDCLI_CACHE_DIR` (or a different `HOME`) give a
  fully separate profile. Use one per client or engagement; never share sessions across them.
- This server runs without system-user credentials when `WDCLI_CLIENT_ID` and `WDCLI_CLIENT_SECRET` are both empty: it
  never logs in by itself and tells you to run `wdcli auth login` in the same profile when the session expires.
- The macOS installer's post-install script links into `/usr/local/bin`; on Apple Silicon Macs that directory may not
  exist, the installer reports failure, and the payload is still at `/usr/local/opt/workday/wdcli`. Create the directory
  and the symlink by hand.

## Source status labels

Sections added from 2026-12 onward tag every item with where it came from, so a reader knows what still needs checking before relying on it. Earlier sections predate the labels; treat them as checked on the dates they state.

- `verified` means the fact was read in Workday documentation or in Workday-authored code or files (the wdcli bundle, the `catalog/` apps). It does not mean the behaviour was observed in a tenant. [status: verified · source: this repo's convention · read: 2026-12-19]
- `public-unverified` means a public source that is not Workday documentation: a forum post (staff or not), a community-contributed example, a marketing page. Confirm against documentation or a tenant before relying on it. [status: verified · source: this repo's convention · read: 2026-12-19]
- `inference` means reasoning from the above, not a statement any source makes. [status: verified · source: this repo's convention · read: 2026-12-19]
- To confirm or refresh an item, use `search_workday_docs` then `read_workday_doc`; `get_extend_bundled_doc` serves the documents shipped inside wdcli. [status: verified · source: this server's tools · read: 2026-12-19]

## Custom agents

A custom agent is two kinds of file deployed with an app; the agent runs on Workday's agent runtime and is registered in the Agent System of Record (ASOR). Read the bundled document `docs/components/agent-components` before writing either file, and never write tool names or WIDs from memory.

- Agent files live in `agents/` at the app root: one `.agent` per agent and one `.agentskill` per skill. File names are kebab-case and the front-matter `name` must equal the file name without its extension. [status: verified · source: wdcli 1.9.86 bundled doc docs/components/agent-components · read: 2026-12-19]
- `.agent` front matter has three required fields: `name`, `description`, `skills` (non-empty list of skill names that exist in the same app). The markdown body after the front matter is the agent's system prompt. There is no model field. [status: verified · source: wdcli 1.9.86 bundled doc docs/components/agent-components · read: 2026-12-19]
- `.agentskill` front matter fields: `name`, `description` (the agent uses it to decide when to invoke the skill), optional `metadata.tags`, `allowed-tools` (required, non-empty), `tool-wids` (required). The body holds the step-by-step instructions. [status: verified · source: wdcli 1.9.86 bundled doc docs/components/agent-components · read: 2026-12-19]
- `tool-wids` is the registration source of truth: one entry per tool with the exact `name` and `wid` the tenant's tool catalog returns. Every name in `allowed-tools` needs a matching `tool-wids` entry; extra `tool-wids` entries are allowed. [status: verified · source: wdcli 1.9.86 bundled doc docs/components/agent-components · read: 2026-12-19]
- A space anywhere inside a WID in a skill file stops that tool from registering; inspect pasted WIDs for leading, trailing or embedded spaces. [status: verified · source: Workday doc "Build and Deploy Custom Agents" (developer.workday.com doc GUID-c2e04f80-557a-4968-8957-9f1210156908-enHYPHENus) · read: 2026-12-19]
- A tool missing from `tool-wids` does not appear in Agent Management Hub under the skill's tools, and calls to it fail with a permission error. [status: public-unverified · source: Workday developer forum topic 51727, 2026-12-18 · read: 2026-12-19]
- An agent's own orchestrations appear as tools of type `AGENT_ACTION` with a `wid` of the form `{appReferenceId}/{orchestrationName}`; a `tool-wids` entry may set `appReferenceId` only when its `type` is `AGENT_ACTION`, and must not set `type: AGENT_READY`. [status: verified · source: wdcli 1.9.86 bundled doc docs/components/agent-components · read: 2026-12-19]
- Tool types available to a custom agent: Agent-Ready MCP tools, Custom Agent Actions, and custom scripts (bundled in the skill or generated by the model at run time). Scripts run with no network egress and cannot reach Workday APIs. [status: verified · source: Workday doc "Reference: Custom Agent Tools" (GUID-518c7fda-2746-4b4b-86d0-64fe8e7b2852-enHYPHENus) · read: 2026-12-19]
- Custom agents run in Delegate mode: every tool call uses the signed-in user's security. Workday evaluates both the user's access to the agent and to each API the agent calls, so align the agent's "Available To" groups with the groups that can use its tools. [status: verified · source: Workday docs "Custom Agents on Workday's AI Platform" (GUID-c3910467-0fd6-4f27-b78e-436cfe0a3147-enHYPHENus) and "Build and Deploy Custom Agents" · read: 2026-12-19]
- Two app types can hold agents. An Extend app supports everything. An Agent app holds only agents, skills, attributes and orchestrations, cannot contain PMD or model components, and does not count against Extend app entitlements. [status: verified · source: Workday doc "Agent App Type" (GUID-d866c860-ad8c-44d9-8cab-b0fdb5ef5a19-enHYPHENus) · read: 2026-12-19]
- Lifecycle: in a Development tenant, deploy registers the agent in ASOR automatically; then activate it and set "Available To" in Agent Management Hub. In higher environments, promote and install the app, then use Update Agents in App Manager to register it. A registered agent cannot be deleted. Agents deploy to Development, IMPL and Sandbox tenants. [status: verified · source: Workday doc "Build and Deploy Custom Agents" · read: 2026-12-19]
- Any change to a deployed agent deactivates it in ASOR; re-activate after each deploy. [status: public-unverified · source: Workday developer release notes October 2026, forum topic 47347 · read: 2026-12-19]
- Agent Traces (the Agent Traces tab of the app on the Developer Site) show the latest 100 runs, kept 30 days. The chat-inference node's Inputs list the tools the model was given and its Outputs list the tool calls; a tool missing there means an ASOR configuration problem. [status: verified · source: Workday doc "Agent Traces" (GUID-4dc75ec0-717f-41c7-8ca3-30739edd5056-enHYPHENus) · read: 2026-12-19]
- Agent pages (`.aui` files in `auis/`, chat-rendered forms and cards) are not available: the bundled document has every agent-page passage commented out as "disabled until we introduce permission gating", and the `docs/components/a2ui` document it points to is not shipped. Do not author them. [status: verified · source: wdcli 1.9.86 bundle · read: 2026-12-19]
- Custom agents use Workday Flex Credits. Developer Agent itself is metered by invocation: enterprise accounts have a yearly entitlement then spend Flex Credits; personal accounts have a lifetime entitlement after which it stops responding. [status: verified · source: Workday docs "Build and Deploy Custom Agents" and "Entitlements and Flex Credits for Developer Agent Invocations" (GUID-5b348dc5-d602-4367-8d3c-dcbd6d92c5b6-enHYPHENus) · read: 2026-12-19]
- Personal (Open Developer Program) tenants carry a deliberately tight usage limit on custom-agent chat; no number is published. [status: public-unverified · source: Workday developer forum topic 49002, staff reply 2026-10-26 · read: 2026-12-19]
- Skill-writing conventions worth borrowing from the community skill examples: a decision table (request, operation, notes), hard rules, an approval gate before any write, and refusal test prompts. Those examples are plain `SKILL.md` files that name API operations; they are not `.agentskill` files and carry no `tool-wids`. [status: public-unverified · source: Workday/WorkdayDeveloperProgram examples/help-case-agent-skill/SKILL.md (community contribution) · read: 2026-12-19]

## Custom Agent Actions

A Custom Agent Action is an orchestration, created from its own template in Orchestration Builder, that is published as a tool an agent can find and call.

- Create the orchestration from the "Custom Agent Action" template; its name is at most 30 characters. [status: verified · source: Workday doc "Configure Custom Agent Action Orchestrations" (GUID-79440bdf-bfe9-44c5-9dde-03ab6f0a6f9d-enHYPHENus) · read: 2026-12-19]
- On the Start step (Configure Request) set an Action Display Name, an Action Description that says when to use the tool, and one annotation: Destructive, Idempotent, Read-Only or Open World. Actions that are not Read-Only require user approval when called. [status: verified · source: Workday doc "Configure Custom Agent Action Orchestrations" · read: 2026-12-19]
- Every request property needs a description. Header names are at most 64 characters, using letters, numbers, hyphens and underscores. Remove empty query-parameter rows: they can break tool loading. On the End step describe each output. [status: verified · source: Workday doc "Configure Custom Agent Action Orchestrations" · read: 2026-12-19]
- The action is identified by its Action ID (Configure Request, Custom Agent Actions tab). The identifier registered in the skill must be that Action ID; another valid identifier for the same action is not accepted. [status: verified · source: Workday doc "Troubleshoot Custom Agent Actions" (GUID-205f4280-4c01-46eb-8ca4-99007320cacd-enHYPHENus) · read: 2026-12-19]
- An MCP client lists the action only when all four hold: the app containing it is deployed to the tenant, the action is registered in a skill of the agent, the skill is enabled, and the signed-in user is in a security group in the skill's "Available To". [status: verified · source: Workday doc "Troubleshoot Custom Agent Actions" · read: 2026-12-19]
- Orchestration Builder runs the orchestration as you; through an agent, each Workday resource the orchestration calls (REST API, SOAP operation, report, WQL data source, including those in suborchestrations) must also be registered on the agent's skill. A 403 (REST), 401 (SOAP) or "The task submitted is not authorized" that only appears through the agent means a resource is not registered. [status: verified · source: Workday doc "Troubleshoot Custom Agent Actions" · read: 2026-12-19]
- Registering a resource on the agent does not grant users access to it: the signed-in user still needs security to every resource the orchestration calls. Use the View Security for Agent Skill report to find policies marked Review Required or Config Required. [status: verified · source: Workday doc "Troubleshoot Custom Agent Actions" · read: 2026-12-19]
- A run status of Completed means the orchestration finished, not that the action succeeded; an orchestration that handles its own error and returns it also completes. Find the run by its Run ID (returned in `_meta` as `X-Orchestrate-Id`) on the Orchestration Activity page. [status: verified · source: Workday doc "Troubleshoot Custom Agent Actions" · read: 2026-12-19]
- Synchronous flows in the catalog carry an `mcpToolConfig` slot on their start and end steps; it is null in every catalog sample, so there is no filled shape to copy. Configure the action in Orchestration Builder rather than hand-writing it. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/pmdWidgetDictionary/orchestration/bpExtenderHelper.orchestration · read: 2026-12-19]
- Connectors for Orchestrate (ready-made steps for outside services, with a Connector Explorer to test them) are offered only in Custom Agent Action orchestrations, to Extend AI customers on the Universal Main Service Agreement. [status: public-unverified · source: Workday developer release notes October 2026, forum topic 47347 · read: 2026-12-19]
- Custom Agent Actions became generally available on 2026-10-15; the platform enforces a confirmation step for agent actions that write data. [status: public-unverified · source: Workday developer forum topics 48330 and 50713 (staff posts) · read: 2026-12-19]

## Workday MCP endpoint and Agent-Ready Tools

Workday exposes its own tools to agents over the Model Context Protocol. This is separate from this server and from the Developer Agent server that `wdcli mcp` starts.

- Agent-Ready Tools are Workday APIs shaped for agents (flat schemas, Delegate authorization). The Developer Site catalogue at developer.workday.com/mcp listed 588 tools on the read date, with Read, Write and Prompt kinds. [status: verified · source: developer.workday.com/mcp · read: 2026-12-19]
- The tenant endpoint has the form `https://{region}.agent.workday.com/{tenant_alias}/mcp`. Connecting an outside client needs a Developer account with Console access, a default agent provisioned in a development tenant (the default agent does not support production or sandbox tenants), security-admin steps to activate it and assign groups, and an OAuth client with a redirect URI. [status: verified · source: developer.workday.com/mcp/quick-start · read: 2026-12-19]
- wdcli has `tenant register-default-agent`: "Configures a development tenant for third-party agent connection. Registering this agent automatically creates an entry in the Agent Registry with all tools added." It changes the tenant, so this server does not wrap it; a human runs it. [status: verified · source: wdcli 1.9.86 oclif.manifest.json · read: 2026-12-19]
- The tools are unversioned and "agent-exclusive": Workday changes tool names, schemas, field names and descriptions without treating that as a breaking change, and prohibits using them to build hard-coded UI applications or standard integrations. Do not call them from an Extend page or orchestration as if they were REST APIs. [status: verified · source: Workday doc "Workday Agent-Ready MCP Tools: Developer Guidelines & Change Policy" (GUID-04498a6d-10ba-4a41-a917-9fa668641b8d-enHYPHENus) · read: 2026-12-19]
- The Workday MCP server supports MCP specification versions 2024-11-05, 2025-03-26, 2025-06-18 and 2025-11-25. Some clients fail on long tool names; remove such tools from the agent registration. [status: verified · source: Workday doc "Workday Agent-Ready MCP Tools: Developer Guidelines & Change Policy" · read: 2026-12-19]
- To find the Workday ID of a resource for an agent registration, call the Agent Resource Search API on the Agent Gateway host (`/asor/v1/agentResourceSearch`, with `searchString`, `toolType` and `operationType`) using the Developer Site access token; the tenant's own REST host rejects that token. [status: verified · source: Workday doc "Troubleshoot Custom Agent Actions" · read: 2026-12-19]
- An Extend app's own business-object APIs surface as Agent-Ready Tools, so an agent in that app can use the app's data without extra code. [status: public-unverified · source: Workday developer forum topics 47630 and 47597 (staff posts) · read: 2026-12-19]
- `wdcli mcp` (the Developer Agent server) accepts only clients named `workday-developer-agent`, or `claude`, `claude-ai`, `claude-code` while a built-in switch is on, and needs the `devagent.desktop.access` permission. Its 12 tools include `search_workday_agent_tools`, which the bundled agent document says to call before writing any `.agentskill`. [status: verified · source: wdcli 1.9.86 lib/mcp-server bundle · read: 2026-12-19]

## Extend AI in pages and orchestrations

"Extend AI" is Workday's name for the AI capabilities sold with Extend. These are the ones usable from an app without building an agent.

- AI widget: add an `aiPrompt` attribute to a `richText` tag. It shows a button that generates text from a prompt and from other fields named in `dependencyTags`; the user can insert, replace or regenerate. Copy the shape from the Workday doc "AI Widgets Considerations", not from memory. [status: verified · source: Workday docs "AI Widgets in Extend Pages" (GUID-e86f8d2c-c52c-4905-8ed6-0d15380a7077-enHYPHENus) and "AI Widgets Considerations" (GUID-e62464af-3646-4164-829a-6b0aa31befea-enHYPHENus) · read: 2026-12-19]
- AI widget rules: only on `richText` on edit pages; not inside `grid`, `panelList`, `loop` or `pod`; at least one button; `dependencyTags` may name only `text` and `richText` tags; `onChange` on the `richText` does not fire when generated text is shown; do not send personal or sensitive data in prompts. [status: verified · source: Workday doc "AI Widgets Considerations" · read: 2026-12-19]
- AI widget limits: 5 widgets per app, 2 buttons per `aiPrompt`, 3 `richText` tags using `aiPrompt` per app, 5,000 characters per prompt including referenced values (1,000 for Personal Accounts). [status: verified · source: Workday doc "Reference: Limits on Presentation Components" (GUID-54854abf-9a2e-4788-8aa3-9a92ddf1e71e) · read: 2026-12-19]
- Workday AI Gateway is the set of machine-learning REST APIs for Extend: Document Intelligence, Machine Learning Forecaster, Sentiment Analysis and Skills Cloud (extract, gap analysis, inference, lookup, related skills). It is available in Development tenants for all customers and in other tenants for Extend AI customers after opting in to Innovation Services. [status: verified · source: Workday doc "Concept: Workday AI Gateway" (GUID-6a9a5c40-42e1-4b9b-911d-ba5457fc61ce) · read: 2026-12-19]
- Natural language to WQL: a page endpoint calls `/ml/dataQuery/v1/` to turn a sentence into a WQL query, then renders the result with a `dynamicSection` and a parameterised pod. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/generateWQL/presentation/queryBuild.pmd · read: 2026-12-19]
- Sentiment analysis from a page: an endpoint calls `/ml/sentiment-analysis/v1/predict` and the page reads the sentiment and confidence from the result. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/charitableDonationsWithSentimentAnalysis · read: 2026-12-19]
- Document Intelligence chain: the page uploads the file and launches an orchestration; the orchestration calls `/ml/docint/v1/<scanType>` with a plain Workday API request step and a retry policy; the page keeps the response in a flow variable for the next step. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/documentIntelligenceWithTheAIGateway (presentation/scanDocument.pmd, orchestration/ScanDocumentOrchestration.orchestration) · read: 2026-12-19]
- There are no AI-specific display widgets in the catalog: AI output is shown with ordinary widgets (text area, `dynamicSection`, cards), and failures with the standard exception banner. [status: verified · source: Workday/WorkdayDeveloperProgram catalog · read: 2026-12-19]
- Endpoint mocks (`.mock_config` and `.mock_response` under `presentation/testing/`) can stand in for AI calls while building a page, which avoids spending API or agent allowance; the catalog does not show how mocks are switched on, so read the bundled document `docs/development/mock-data` first. [status: inference · source: Workday/WorkdayDeveloperProgram catalog/AWSBadgeGenerator/presentation/testing/validatePhoto.mock_config · read: 2026-12-19]
- Early-access offerings (Foundation AI Tools including Agent Context Service and Shared Agent Memory, planned for general availability in 2027R1; Agent Passport) are not usable without joining Workday's programme. [status: public-unverified · source: Workday developer forum topics 50651 and 50000 (staff posts) · read: 2026-12-19]

## Business process patterns

- A custom business process is a `.businessprocess` model file with approval and action steps and page routes that carry `{eventId}` or `{eventStepId}`; a step's page is an AMD task whose route parameters the page reads as `routeParams`. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/workFromAlmostAnywhere/model/WorkFromAnywhereRequest.businessprocess · read: 2026-12-19]
- Start a business process from a page by POSTing to the `<bpName>Events` collection with `businessProcessTarget.id`; complete a step by submitting `eventSteps/{id}/submit`. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/workFromAlmostAnywhere/presentation/createRequest.pmd and review.pmd · read: 2026-12-19]
- Start a business process from an orchestration with the same POST to the events collection. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/capitalProjectPlanning/orchestration/CreateBusinessProcessEvent.suborchestration · read: 2026-12-19]
- An orchestration can be triggered by a business process (flow type `.maya.FlowBusinessProcessTriggered`), for example to mark a request approved. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/capitalProjectPlanning/orchestration/SetRequestToApproved.orchestration · read: 2026-12-19]
- Multi-file upload on a request: a `fileUploader` posts to the `<attachment>Collection` endpoint through `onMultiPartSend`, then the page PATCHes the parent object; the attachment type is an `.attachment` model file. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/workFromAlmostAnywhere/presentation/createRequest.pmd · read: 2026-12-19]
- Tenant-configurable settings: values in an `.attributes` file are read through `attrstore` (changeable per tenant without a redeploy); AMD `appProperties` are read as `site.appProperties.*` (fixed at deploy). [status: verified · source: Workday/WorkdayDeveloperProgram catalog/workFromAlmostAnywhere/attributes/default.attributes · read: 2026-12-19]
- Do not copy from the capital planning sample its WQL built by string concatenation in page endpoints, its third-party secrets stored as business-object fields, or its debug pages and test orchestrations. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/capitalProjectPlanning · read: 2026-12-19]

## Orchestration patterns from the catalog

Additions to "Orchestration patterns" and "Orchestration vocabulary". Copy node shapes from the named file with `read_extend_example`; do not write them from this summary.

- Flow types beyond `.maya.FlowSync` and `.maya.FlowAsync`: `.maya.IntegrationFrameworkTrigger` (31 catalog files; launched by an integration system, which is how a flow is scheduled) and `.maya.FlowBusinessProcessTriggered`. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/orchestrateForIntegrationsSampler/orchestration/TriggerIntegration.orchestration · read: 2026-12-19]
- `CallSubflow` binds to the callee by `subflowId`, the callee file's `id` GUID, not by its name. After copying an app or a file, check the ids still line up. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/capitalProjectPlanning/orchestration/CapitalProjectPlanningBPMonitor.orchestration · read: 2026-12-19]
- Retry that honours the server's `Retry-After` header on HTTP 429 and 503 (`HeaderCondition` with `RetryAfterHeaderInterval`). [status: verified · source: Workday/WorkdayDeveloperProgram catalog/documentIntelligenceWithTheAIGateway/orchestration/ScanDocumentOrchestration.orchestration · read: 2026-12-19]
- Run a call as an integration system user: an `ApplicationSystemUser` credential whose name comes from an app attribute (`attrstore.stringValue(...)`); the ISU is also declared in the SMD and used per page endpoint with `authType: "isu"`. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/capitalProjectPlanning (orchestration/CapitalProjectPlanningBPMonitor.orchestration, attributes/default.attributes, presentation/capitalprojectplanning.smd) · read: 2026-12-19]
- Launch parameters are read with `lp.*`, integration attributes and maps with `intsys.*`. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/employeeDemographicOutbound/orchestration/EmployeeDemographicFull.orchestration · read: 2026-12-19]
- Dedicated paging steps exist for REST (`SendWorkdayRestApiPaginationRequest`) and SOAP (`SendWwsPaginationApiRequest`); prefer them to a hand-built loop. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/supplierInvoicesInbound/orchestration/INT_Check_Import_Result_Orch.orchestration · read: 2026-12-19]
- SOAP through the Workday API request step uses `wrapSoapV11()` on the request and `isSoapFault()` on the response. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/capitalProjectPlanning/orchestration/CreateRequestSequenceGenerator.suborchestration · read: 2026-12-19]
- A structured request body is addressed as `data("start","$_field")`; a multipart inbound request is read with `entity.part(n)`. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/pmdWidgetDictionary/orchestration/bpExtenderHelperFileUploader.orchestration · read: 2026-12-19]
- Document output: a PDF generation step, a zip built by a loop aggregate, and a multipart `FormDataBody` upload. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/employeeRelationsIncidentManagement/orchestration/intGeneratePDFandAttachments.orchestration · read: 2026-12-19]
- Rate limiting and quota management for external API calls can be configured per app and applied on Send HTTP Request steps in asynchronous, integration and business-process orchestrations. [status: verified · source: Workday doc "Configure API Rate Limiting and Quota Management" (listed in the Developer Site index) and Workday developer release notes December 2026 · read: 2026-12-19]

## Page and data patterns from the catalog

- Conditional flow transitions on `flowVariables`, fed by an `outboundVariable` pseudo-endpoint with flow or SESSION scope. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/documentIntelligenceWithTheAIGateway/presentation/documentIntelligenceWithTheAIGateway.amd · read: 2026-12-19]
- Re-render results after a click with a `dynamicSection` and `setData`, using a pod that takes parameters (`@@param@@`). [status: verified · source: Workday/WorkdayDeveloperProgram catalog/generateWQL/presentation/pods/resultsGrid.pod · read: 2026-12-19]
- GraphQL endpoints backed by `.graphquery` files with variables and mutations. The type names embed the deployed app id, so they must be rewritten for each copy of the app. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/vehicleRegistration/presentation/graphQueries/vehiclesByLocation.graphquery · read: 2026-12-19]
- Searchable prompts for large pick lists: `searchEndPoint`, `searchResultValues`, `instanceListQuery`. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/generateWQL/presentation/queryBuild.pmd · read: 2026-12-19]
- Page-level `onSubmit` validation that blocks the submit with `setError`. [status: verified · source: Workday/WorkdayDeveloperProgram catalog/tuitionReimbursement/presentation/requestForm.pmd · read: 2026-12-19]
- Card kinds: an Extend Card is a `.carddefinition` plus a `.cardtenantsetting` in `cards/`; a Page Configuration Card is a `.card` in `presentation/cards/`. [status: verified · source: wdcli 1.9.86 bundled doc docs/components/cards · read: 2026-12-19]
- Every business object needs at least one `defaultSecurityDomains` entry, each the `name` of a `.securitydomain` in the same app. [status: verified · source: wdcli 1.9.86 bundled doc docs/components/business-objects · read: 2026-12-19]
- Instance data in TEXT and rich text fields of Extend business objects and attachments can be translated through Translation Hub; in Development tenants an existing app needs any model change deployed to switch this on, and the SMD must list the language. [status: verified · source: Workday release note "Multi-Language Support for Workday Extend Instance Data", 2026-12-04 (doc.workday.com release-notes wcpac/10240337) · read: 2026-12-19]
- The catalog's `vehicleRegistration` app contains non-ASCII characters in page and label files, which conflicts with the earlier note in this document that a non-ASCII character causes a parse error. Unresolved: test in a tenant before relying on either. [status: inference · source: Workday/WorkdayDeveloperProgram catalog/vehicleRegistration · read: 2026-12-19]

## Community examples and page lint

The `examples/` collection of the corpus is community-contributed (37 folders on the read date). `search_extend_examples` labels its results. Prefer `catalog/` for shapes to copy.

- `examples/extend-page-lint` is a 27-rule page checker (`pmd_lint.py`, Python standard library only, reads files, no network). Its README says 20 rules were reproduced on deployed pages, 5 come from App Builder Validate and 2 from build errors. [status: public-unverified · source: Workday/WorkdayDeveloperProgram examples/extend-page-lint/README.md (community contribution) · read: 2026-12-19]
- Lint rules worth knowing before a build: only endpoints with `deferred: true` have `invoke()`, and the response is its return value; the page `script` block takes functions only; `toLowerCase`, `includes` and `.length` fail at run time where `lowerCase()`, `contains()` and `size()` work; inbound endpoints send GET or POST only. [status: public-unverified · source: Workday/WorkdayDeveloperProgram examples/extend-page-lint/README.md (community contribution) · read: 2026-12-19]
- `examples/expenses-google-adk-agent` shows an agent built in an outside framework that reaches Workday through the Agent Harness (an Early Access programme), deployed with `wdcli app create`; its agent card binds tools by `tool_name` and resource id. [status: public-unverified · source: Workday/WorkdayDeveloperProgram examples/expenses-google-adk-agent (community contribution) · read: 2026-12-19]
- `examples/workday-mcp-agent-tools` is a local mock server with canned data, not Workday's MCP endpoint. `examples/workplace-adjustment-passport` uses business-process, button and widget shapes that do not match the catalog. Do not copy shapes from either. [status: public-unverified · source: Workday/WorkdayDeveloperProgram examples (community contributions) · read: 2026-12-19]
