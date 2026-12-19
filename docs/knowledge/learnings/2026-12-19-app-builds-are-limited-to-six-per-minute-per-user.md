---
title: App builds are limited to six per minute per user
date: 2026-12-19
tags: [build, wdcli, rate-limit]
verification: unverified
status: public-unverified
source: Workday developer forum topic 50990 (staff post, 2026-12-01); read 2026-12-19
---

**What happened:** Workday announced a rate limit on app build creation, enforced from 2026-12-01.

**Root cause:** Each user can create up to 6 builds per minute. Requests over the limit are rejected with HTTP 429.

**Rule:** An automated loop that uploads repeatedly must stay under 6 builds per minute; on a 429 from an upload, wait a minute and retry rather than treating it as a build failure. Validate locally first so fewer builds are needed.

**Evidence:** Forum topic 50990, "Rate limiting for app builds". Not yet seen in Workday documentation.
