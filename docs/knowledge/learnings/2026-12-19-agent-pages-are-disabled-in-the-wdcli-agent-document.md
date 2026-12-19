---
title: Agent pages are disabled in the wdcli agent document
date: 2026-12-19
tags: [custom-agent, agent-page, a2ui]
verification: unverified
status: verified
source: wdcli 1.9.86 bundle (docs/components/agent-components, pmd-components, page-types); read 2026-12-19
---

**What happened:** Earlier notes here discuss agent pages (chat-rendered forms and cards for a custom agent). In wdcli 1.9.43 and 1.9.86 every agent-page passage of the bundled agent document is inside a comment headed "Agent Pages disabled until we introduce permission gating", and the authoring document those passages point to is not shipped.

**Root cause:** Workday has switched the feature off in its own authoring guidance. The page documents now say agent page files must not be authored with the ordinary widget tags.

**Rule:** Do not design a custom agent around agent pages, and do not add the page-rendering tool to a skill. Use plain chat responses. Re-check the bundled agent document after each wdcli upgrade: when the comment markers go and the authoring document ships, the feature is back.

**Evidence:** Bundled documents in wdcli 1.9.86; the 1.9.43 to 1.9.86 comparison in which the pointer to the authoring document was replaced by "must not be authored with the widget tags documented here".
