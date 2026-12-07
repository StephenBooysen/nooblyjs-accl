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

Extended 2026-12-04 with the [production-readiness review](../../../.claude/spec/production-readiness-review.md)
§3.4 (IDs match PRD §7). Items 1.1 and 1.6 to 1.10 are P0 for production. 1.2 is now met by roll-ups (1.9) rather than core
push-down.

- [ ] 1.1 Rate limiting on `POST /events`, per write key and per IP (AN-FR-11, AN-PR-06).
- [ ] 1.2 ~~Query push-down: index by timestamp and name in the data service~~ Replaced by 1.9: summaries read per-day roll-ups, so they don't load the whole container (AN-FR-12).
- [ ] 1.3 OpenAPI document at `{apiBase}/openapi.json`, with a test that it matches the routes (AN-FR-13).
- [ ] 1.4 Tests on Express 4 as well as 5 (`EXPRESS_MAJOR=4`, like payments).
- [ ] 1.5 CI: tests on Node 22 and 24, `npm audit`, and a secret scan (monorepo X-EN-01).
- [ ] 1.6 AN-PR-01 Idempotent writes by `messageId`; a retried batch stores nothing twice.
- [ ] 1.7 AN-PR-02 Refuse the memory data provider in production (X-PR-01).
- [ ] 1.8 AN-PR-03 Value scanning for email, phone, card and id numbers; email-like `userId` refused; optional keyed hash of `userId`.
- [ ] 1.9 AN-PR-05 Per-day roll-ups written at ingest; `summary` and `top` read them.
- [ ] 1.10 AN-PR-04 Retention job and delete-by-user as `privacy.export` and `privacy.erase` (moved here from 2.3; X-PR-04).
- [ ] 1.11 AN-PR-08 Several named keys at once, for rotation. AN-PR-09 Counters rebuilt from roll-ups at start.
- [ ] 1.12 AN-PR-07 Consent hook, with the customers accelerator adapter.
- [ ] 1.13 AN-PR-10 `tz` for daily buckets. AN-PR-11 `/health/ready` (P2).

**Exit check:** 10,000 events in one container answer a 30-day summary in under 200 ms on the memory provider, and
1,000,000 events do on MongoDB. Rate limits return 429 with `Retry-After`. A batch retried after a failure part-way
through is stored exactly once. `{ "q": "jane@example.com" }` is not stored. `privacy.erase(userId)` removes every
event for that user. Production refuses a memory store.

## Phase 2: Adoption

- [ ] 2.1 A worked example: an app that sends `order.paid` from a payments webhook and reads the summary.
- [ ] 2.2 Decide the user-id rule shared with the customers accelerator (PRD §8 Q2).
- [ ] 2.3 ~~Retention and deletion~~ Moved to Phase 1 as 1.10 (AN-PR-04): production needs it from the first day.
- [ ] 2.4 A dashboard page (PRD §8 Q1), if a product needs one.

**Exit check:** an application using payments and analytics together reports a daily revenue total that matches the
payments ledger for the same period.

## Phase 3: Beyond 1.0

- [ ] 3.1 Funnels over an ordered list of events.
- [ ] 3.2 Retention cohorts.
- [ ] 3.3 Export to CSV.
