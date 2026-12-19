---
title: Text and rich text updates may not show after the December 11 update
date: 2026-12-19
tags: [model, business-object, known-issue]
verification: unverified
status: public-unverified
source: Workday developer forum topic 51801 (staff post, 2026-12-18); read 2026-12-19
---

**What happened:** Workday posted a known issue: some users may not see the latest updates to text and rich text fields in Extend model business objects. It affects data created or modified after the 2026-12-11 service update. No workaround was given.

**Root cause:** A platform defect, not an app defect. The post links a customer alert and says it will be updated.

**Rule:** Until Workday closes the issue, do not conclude that a write to a text or rich text field failed only because a read does not show the new value. Check the forum topic for status before debugging app code, and re-test once it is marked resolved. This learning is dated: re-check it before relying on it after 2027-01.

**Evidence:** Forum topic 51801, "Known Issue: Issue Discovered on Model Object Instance".
