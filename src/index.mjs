import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { config } from './config.mjs';
import { isToolEnabled } from './profile.mjs';
import { setProfileLabel } from './respond.mjs';

import { register as registerListApps } from './tools/list-apps.mjs';
import { register as registerGetAppInfo } from './tools/get-app-info.mjs';
import { register as registerListAppVersions } from './tools/list-app-versions.mjs';
import { register as registerListAppBuilds } from './tools/list-app-builds.mjs';
import { register as registerListTenants } from './tools/list-tenants.mjs';
import { register as registerDownloadApp } from './tools/download-app.mjs';
import { register as registerListAppFiles } from './tools/list-app-files.mjs';
import { register as registerReadAppFile } from './tools/read-app-file.mjs';
import { register as registerWriteAppFile } from './tools/write-app-file.mjs';
import { register as registerValidateApp } from './tools/validate-app.mjs';
import { register as registerUploadApp } from './tools/upload-app.mjs';
import { register as registerDeployApp } from './tools/deploy-app.mjs';
import { register as registerGetPatterns } from './tools/get-extend-patterns.mjs';
import { register as registerSearchExamples } from './tools/search-extend-examples.mjs';
import { register as registerReadExample } from './tools/read-extend-example.mjs';
import { register as registerLogLearning } from './tools/log-extend-learning.mjs';
import { register as registerGetLearnings } from './tools/get-extend-learnings.mjs';
import { register as registerGetSchema } from './tools/get-extend-schema.mjs';
import { register as registerBestPractices } from './tools/get-extend-best-practices.mjs';
import { register as registerWhoami } from './tools/get-extend-whoami.mjs';
import { register as registerBuildLog } from './tools/get-extend-build-log.mjs';
import { register as registerCreateApp } from './tools/create-extend-app.mjs';
import { register as registerCopyApp } from './tools/copy-extend-app.mjs';
import { register as registerPromoteApp } from './tools/promote-extend-app.mjs';
import { register as registerSearchWorkdayDocs } from './tools/search-workday-docs.mjs';
import { register as registerReadWorkdayDoc } from './tools/read-workday-doc.mjs';
import { register as registerBundledDoc } from './tools/get-extend-bundled-doc.mjs';

const server = new McpServer({
  name: 'extend-mcp',
  version: '1.5.0',
});

setProfileLabel(config.profile.label);

// Every tool, by the name it registers. A tool is served only when the
// connection's mode allows it (src/profile.mjs); in read-only mode the tools
// that change something on the Workday side are never registered, so they
// cannot be called. test/profile.test.mjs checks that every tool file is
// classified there.
const TOOLS = [
  // Discovery
  ['list_extend_apps', registerListApps],
  ['get_extend_app_info', registerGetAppInfo],
  ['list_extend_app_versions', registerListAppVersions],
  ['list_extend_app_builds', registerListAppBuilds],
  ['list_extend_tenants', registerListTenants],

  // Local file operations (download first, then read/write)
  ['download_extend_app', registerDownloadApp],
  ['list_extend_app_files', registerListAppFiles],
  ['read_extend_app_file', registerReadAppFile],
  ['write_extend_app_file', registerWriteAppFile],

  // Validation & deployment
  ['validate_extend_app', registerValidateApp],
  ['upload_extend_app', registerUploadApp],
  ['deploy_extend_app', registerDeployApp],

  // Identity & lifecycle (command surface verified against oclif.manifest.json)
  ['get_extend_whoami', registerWhoami],
  ['get_extend_build_log', registerBuildLog],
  ['create_extend_app', registerCreateApp],
  ['copy_extend_app', registerCopyApp],
  ['promote_extend_app', registerPromoteApp],

  // Knowledge (curated patterns + Workday DevRel example corpus + learnings loop)
  ['get_extend_patterns', registerGetPatterns],
  ['search_extend_examples', registerSearchExamples],
  ['read_extend_example', registerReadExample],
  ['log_extend_learning', registerLogLearning],
  ['get_extend_learnings', registerGetLearnings],

  // Grounding (schema-by-example index + Workday DevRel best practices, both from the live corpus)
  ['get_extend_schema', registerGetSchema],
  ['get_extend_best_practices', registerBestPractices],

  // Workday documentation (top source tier), read from the Developer Site's public markdown surface
  ['search_workday_docs', registerSearchWorkdayDocs],
  ['read_workday_doc', registerReadWorkdayDoc],

  // Workday-authored documents bundled with the CLI, served from a local extract
  ['get_extend_bundled_doc', registerBundledDoc],
];

const skipped = [];
for (const [name, register] of TOOLS) {
  if (isToolEnabled(name, config.profile.mode)) register(server);
  else skipped.push(name);
}

const transport = new StdioServerTransport();
await server.connect(transport);

process.stderr.write(
  `[extend-mcp] Server started. Work dir: ${config.workDir}. Profile: ${config.profile.label ?? '(no label)'}, ${config.profile.kind}, ${config.profile.mode}` +
    `${config.profile.expectedAccount ? ', account pin on' : ''}${skipped.length ? `. Not registered in this mode: ${skipped.join(', ')}` : ''}\n`
);
