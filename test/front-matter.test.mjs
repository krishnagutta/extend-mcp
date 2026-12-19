import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseFrontMatter } from '../src/front-matter.mjs';
import { buildSchemaIndex, describe, listNames, KINDS } from '../src/schema-index.mjs';

// Field names follow the agent component document bundled with wdcli 1.9.86
// (docs/components/agent-components): .agent has name, description, skills;
// .agentskill has name, description, metadata.tags, allowed-tools, tool-wids.
const AGENT = `---
name: expense-agent
description: Helps the user file and review expense reports.
skills:
  - list-direct-reports
  - submit-expense-report
---

# System Prompt

You are expense-agent.
`;

const SKILL = `---
name: list-direct-reports
description: "List the user's direct reports: name, job, org."
metadata:
  tags:
    - workers
allowed-tools:
  - getWorkerDetail
  - createThing
tool-wids:
  - name: getWorkerDetail
    wid: "placeholder-wid-one"
  - name: createThing
    wid: "myApp_abcdef/createThing"
    type: AGENT_ACTION
    appReferenceId: myApp_abcdef
---

# List Direct Reports

Steps go here.
`;

test('parseFrontMatter reads .agent fields and keeps the body', () => {
  const fm = parseFrontMatter(AGENT);
  assert.deepEqual(fm.data, {
    name: 'expense-agent',
    description: 'Helps the user file and review expense reports.',
    skills: ['list-direct-reports', 'submit-expense-report'],
  });
  assert.ok(fm.body.startsWith('\n# System Prompt') || fm.body.startsWith('# System Prompt'));
  assert.ok(fm.body.includes('You are expense-agent.'));
});

test('parseFrontMatter reads .agentskill lists, list-of-maps and the nested metadata map', () => {
  const { data } = parseFrontMatter(SKILL);
  assert.equal(data.name, 'list-direct-reports');
  assert.equal(data.description, "List the user's direct reports: name, job, org.");
  assert.deepEqual(data.metadata, { tags: ['workers'] });
  assert.deepEqual(data['allowed-tools'], ['getWorkerDetail', 'createThing']);
  assert.deepEqual(data['tool-wids'], [
    { name: 'getWorkerDetail', wid: 'placeholder-wid-one' },
    { name: 'createThing', wid: 'myApp_abcdef/createThing', type: 'AGENT_ACTION', appReferenceId: 'myApp_abcdef' },
  ]);
});

test('fires on bad: no front matter, or an unclosed block, is undefined', () => {
  assert.equal(parseFrontMatter('# Just markdown\n'), undefined);
  assert.equal(parseFrontMatter('---\nname: x\n\n# never closed\n'), undefined);
  assert.equal(parseFrontMatter(''), undefined);
  assert.equal(parseFrontMatter(undefined), undefined);
});

test('schema index covers agent files, flags unparseable ones, and never exposes a WID', () => {
  const root = mkdtempSync(join(tmpdir(), 'agent-schema-'));
  try {
    mkdirSync(join(root, 'agents'), { recursive: true });
    writeFileSync(join(root, 'agents', 'expense-agent.agent'), AGENT);
    writeFileSync(join(root, 'agents', 'list-direct-reports.agentskill'), SKILL);
    writeFileSync(join(root, 'agents', 'broken.agentskill'), 'no front matter here\n');

    const index = buildSchemaIndex([{ dir: root, label: 'local' }]);
    assert.ok(KINDS.includes('agent') && KINDS.includes('agentskill') && KINDS.includes('agentskill-tool-wid'));
    assert.equal(index.files, 2);
    assert.deepEqual(index.unparsed, ['local/agents/broken.agentskill']);

    const agent = describe(index, 'agent', '(front matter)');
    assert.deepEqual(agent.attributes.map((a) => a.attr).sort(), ['description', 'name', 'skills']);

    const skill = describe(index, 'agentskill', '(front matter)');
    assert.deepEqual(skill.attributes.map((a) => a.attr).sort(), ['allowed-tools', 'description', 'metadata', 'name', 'tool-wids']);

    assert.deepEqual(listNames(index, 'agentskill-tool-wid').map((n) => n.name).sort(), ['(no type)', 'AGENT_ACTION']);
    const action = describe(index, 'agentskill-tool-wid', 'AGENT_ACTION');
    assert.deepEqual(action.attributes.map((a) => a.attr).sort(), ['appReferenceId', 'name', 'type', 'wid']);

    const dump = JSON.stringify([agent, skill, action, describe(index, 'agentskill-tool-wid', '(no type)')]);
    assert.ok(!dump.includes('placeholder-wid-one'), 'a WID value leaked into the schema output');
    assert.ok(!dump.includes('myApp_abcdef/createThing'), 'an agent-action WID leaked into the schema output');
    assert.ok(dump.includes('<wid>'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
