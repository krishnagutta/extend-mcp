---
title: Personal development tenants are deleted after 7 idle days
date: 2026-12-19
tags: [tenant, personal-account, developer-program]
verification: unverified
status: verified
source: Workday/WorkdayDeveloperProgram FAQ.md, "How long does a development tenant last?"; read 2026-12-19
---

**What happened:** While auditing this server's knowledge we found a platform rule that no earlier note recorded.

**Root cause:** Workday's developer-program FAQ states that any open developer tenant with no activity for 7 consecutive days is automatically and permanently deleted, that no warning email is sent, and that deletion cannot be undone.

**Rule:** Keep a personal development tenant alive by logging in to it or generating authenticated API traffic at least once a week. Check the exact expiry date in the Tenants section of the Developer Site. Keep app source in version control and back up tenant-side configuration that matters, because a deleted tenant takes its data with it.

**Evidence:** FAQ.md in the Workday/WorkdayDeveloperProgram repository (Apache-2.0), sections "How long does a development tenant last?" and "What is the purge policy?".
