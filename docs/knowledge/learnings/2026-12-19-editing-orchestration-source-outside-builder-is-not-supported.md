---
title: Editing orchestration source outside Builder is not supported
date: 2026-12-19
tags: [orchestration, wdcli, orchestration-builder, support]
verification: unverified
status: public-unverified
source: Workday developer forum topics 50327 (accepted staff answer, 2026-11-13) and 49029 (staff reply, 2026-10-23); read 2026-12-19
---

**What happened:** An earlier learning here established that orchestrations are app files that deploy with wdcli and that Orchestration Builder is optional. That is mechanically true, but developers who generated orchestrations outside Builder reported that from 2026-11-13 the new orchestrations appeared in the app's list and could not be opened in Builder.

**Root cause:** Builder now opens its own session copy of an app rather than the source uploaded with wdcli. A Workday product manager stated that the JSON inside an orchestration is not a public contract, has no published schema and may change between releases, and that generating or editing it outside Builder is not a supported way to build. wdcli is described as the right tool for keeping Builder-authored apps in version control.

**Rule:** Refines the 2026-10-19 learning "orchestrations are app files, Builder is optional". Treat hand-written orchestration source as an unsupported technique that can stop working on any release: acceptable for a throwaway proof in a personal tenant, a project decision anywhere else. Prefer building in Orchestration Builder and pulling the result down. If Builder cannot open an uploaded orchestration, look for its banner offering to discard the session and load the App Hub copy, and check first that nothing exists only in Builder's copy.

**Evidence:** Forum topics 50327 and 49029. `wdcli app validate` covers App Builder components only (Workday doc "Reference: Workday Developer CLI (WDCLI) for Extend Apps Commands", verified).
