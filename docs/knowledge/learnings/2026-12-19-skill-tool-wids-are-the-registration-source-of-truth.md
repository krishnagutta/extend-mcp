---
title: Skill tool-wids are the registration source of truth
date: 2026-12-19
tags: [custom-agent, agentskill, tool-wids, asor]
verification: unverified
status: verified
source: wdcli 1.9.86 bundled doc docs/components/agent-components; Workday doc "Build and Deploy Custom Agents"; read 2026-12-19
---

**What happened:** Developers on the Workday developer forum added a tool to a custom agent, deployed, and found the tool absent from Agent Management Hub and its calls refused with a permission error.

**Root cause:** A skill's `allowed-tools` list only states intent. The `tool-wids` list is what the platform registers at deploy time: one entry per tool with the exact name and WID from the tenant's tool catalog. A tool named in `allowed-tools` without a matching `tool-wids` entry is not registered, and a WID containing a space does not register either.

**Rule:** For every tool a skill calls, including the app's own Custom Agent Actions and every Workday API those actions call, put a `tool-wids` entry with the exact name and WID returned by the tool catalog search. Never type a WID from memory, and check pasted WIDs for leading, trailing or embedded spaces. After deploy, confirm the tools show on the skill in Agent Management Hub before testing the chat.

**Evidence:** Bundled agent document ("Registration source of truth"); Workday doc "Build and Deploy Custom Agents" (note on spaces in a WID); developer forum topic 51727 (public-unverified report of the symptom).
