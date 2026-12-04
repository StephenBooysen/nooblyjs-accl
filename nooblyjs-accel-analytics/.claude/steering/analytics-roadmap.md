---
type: "Roadmap"
title: "Analytics accelerator: roadmap"
description: "The build order for nooblyjs-accel-analytics, with phases and exit checks."
tags: ["analytics", "accelerator", "roadmap"]
---

# Analytics accelerator: roadmap

Status: **0.1.0, 2026-12-04.** Requirements: [`analytics-prd.md`](analytics-prd.md). Tick a box in the same change as the work.

## Phase 0: Skeleton and core (done)

- [x] 0.1 Package, LICENSE (GPL-3.0-only), `mount()` and idempotent `shutdown()`, option checks before mounting.
- [x] 0.2 Event validation, privacy redaction, storage on the core data service.
- [x] 0.3 Summary, top events, health, write and read keys, production check.
- [x] 0.4 Tests: offline tests; integration tests against the real nooblyjs-core 2.0.0 registry.
- [x] 0.5 Core metrics: every event mirrored into the core measuring service; `GET /metrics` reconciles with the stored
  records (AN-FR-14 to 16).
  `GET /series` gives daily and hourly counts from core, and each mount has its own core instance (AN-FR-17 to 18).
- [ ] 0.6 Waiting on core: durable counts and explicit timestamps (core MS-AN-04, MS-AN-05). Until then, counts reset on restart and
  a backfilled event counts on the day it was loaded.

**Exit check (met):** `npm test` passes offline; the real core registry mounts, stores and shuts down.

## Phase 1: Production hardening

- [ ] 1.1 Rate limiting on `POST /events`, per write key and per IP (AN-FR-11).
- [ ] 1.2 Query push-down: index by timestamp and name in the data service, so summaries don't load the whole container (AN-FR-12).
- [ ] 1.3 OpenAPI document at `{apiBase}/openapi.json`, with a test that it matches the routes (AN-FR-13).
- [ ] 1.4 Tests on Express 4 as well as 5 (`EXPRESS_MAJOR=4`, like payments).
- [ ] 1.5 CI: tests on Node 22 and 24, `npm audit`, and a secret scan (monorepo X-EN-01).

**Exit check:** 10,000 events in one container answer a 30-day summary in under 200 ms on the memory provider;
rate limits return 429 with `Retry-After`.

## Phase 2: Adoption

- [ ] 2.1 A worked example: an app that sends `order.paid` from a payments webhook and reads the summary.
- [ ] 2.2 Decide the user-id rule shared with the customers accelerator (PRD §7 Q2).
- [ ] 2.3 Retention and deletion: a job that removes events older than a configured age, and a delete-by-user endpoint
  for data-subject requests (PRD §7 Q3).
- [ ] 2.4 A dashboard page (PRD §7 Q1), if a product needs one.

**Exit check:** an application using payments and analytics together reports a daily revenue total that matches the
payments ledger for the same period.

## Phase 3: Beyond 1.0

- [ ] 3.1 Funnels over an ordered list of events.
- [ ] 3.2 Retention cohorts.
- [ ] 3.3 Export to CSV.
