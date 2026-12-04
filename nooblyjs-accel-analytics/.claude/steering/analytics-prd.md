---
type: "PRD"
title: "Analytics accelerator: product requirements"
description: "What nooblyjs-accel-analytics must do, for whom, and how we will know it works."
tags: ["analytics", "accelerator", "prd"]
---

# Analytics accelerator: product requirements

**Status:** 0.1.0 · 2026-12-04. Roadmap: [`analytics-roadmap.md`](analytics-roadmap.md).

## 1. Summary

A NooblyJS application records product events (page views, sign-ups, orders) and asks simple questions of them: how
many happened, on which days, how many distinct people did them, and which events are most common. The data stays in
the application's own nooblyjs-core data service. There is no third-party tracker and no client-side script.

## 2. Who it is for

- **The host developer** who mounts the accelerator in a NooblyJS app and sends events from server code.
- **The product owner** who reads the summary and top-events endpoints (or a dashboard built on them later).

## 3. Goals and non-goals

**Goals (0.1.0):** record events reliably; count and summarise them by day and by name; never store sensitive
properties; start safely in production; mount like every other accelerator.

**Non-goals (0.1.0):** funnels, cohorts, retention, session stitching, a browser SDK, dashboards, sampling, real-time
streams, and any third-party tracker.

## 4. Requirements

| ID | Requirement | Status |
| --- | --- | --- |
| AN-FR-01 | `mount(app, eventEmitter, serviceRegistry, options)` and an idempotent `shutdown()`, with option checks before mounting. | Done |
| AN-FR-02 | Record one event, an array, or a batch of up to 500 events, all or nothing. | Partial: validation is all or nothing, but storage writes one event at a time, so a failure part-way through stores part of the batch and a retry duplicates it (AN-PR-01). Corrected 2026-12-04. |
| AN-FR-03 | Validate names, ids, timestamps and property size; reject future timestamps beyond 24 hours. | Done |
| AN-FR-04 | Remove sensitive properties at any depth before storage, and report the removed key paths to the sender. | Done |
| AN-FR-05 | Summary by window: total, distinct people, counts per day and per event; optional single-event filter. | Done |
| AN-FR-06 | Top events by count with a limit. | Done |
| AN-FR-07 | Optional write and read keys, compared in constant time; required in production. | Done |
| AN-FR-08 | Emit `analytics.events.recorded` after each stored batch. | Done |
| AN-FR-09 | Store in the core data service; work on the memory provider and pass a smoke run on the real core registry. | Done (memory and real core smoke) |
| AN-FR-10 | Health endpoint with no key. | Done |
| AN-FR-14 | Mirror every stored event into the core measuring service: `analytics.events` and `analytics.event.<name>`, bounded by `maxMetricNames`. | Done |
| AN-FR-15 | `GET /metrics` reads core totals for a window, and the totals reconcile with the stored records. | Done |
| AN-FR-16 | A metrics failure never loses an event; it is emitted as `analytics.metrics.failed`. | Done |
| AN-FR-17 | `GET /series` returns counts per day or hour from core's `series()`, and the daily buckets equal the stored daily counts for events recorded now. | Done |
| AN-FR-18 | Each mount uses its own core measuring instance, so two mounts on one registry do not share counters. | Done |
| AN-FR-19 | Core's open needs (durable counts, explicit timestamps, remote read-back) are tracked in core's PRD under MS-AN-03 to 06. | Tracked |
| AN-FR-11 | Rate limiting on the write endpoint. | Planned (roadmap) |
| AN-FR-12 | Query push-down, so reads don't load the whole container. | Planned (roadmap) |
| AN-FR-13 | Published OpenAPI document at `{apiBase}/openapi.json`. | Planned (roadmap) |

## 5. Non-functional requirements

- **Privacy:** no sensitive key is ever stored; the redaction list is the only place to change it.
- **Safety:** nothing is mounted if options or the host are wrong; production refuses to run without keys.
- **Portability:** runs on Express 4 and 5 and on any core data service provider.
- **Offline tests:** `npm test` needs no network and no external service.

## 6. Success measures

- Every mount option error is caught before anything is mounted (covered by tests).
- A batch with one bad event stores nothing (covered by tests).
- No sensitive property reaches storage in any test (covered by tests).
- A host can mount the package and record and read events against the real core registry.
- Core totals equal the stored counts for the same window, overall and per event name (covered by tests).

## 7. Production readiness requirements (2026-12-04)

From the [production-readiness review](../../../.claude/spec/production-readiness-review.md) §3.4, which has the
evidence. Tracked in the roadmap's Phase 1. **P0** blocks the first production deployment, **P1** is needed within the
first production quarter, **P2** improves operation.

| ID | Pri | Requirement |
| --- | :-: | --- |
| AN-PR-01 | P0 | Idempotent writes: each event has a `messageId` (sent by the client, or a server hash of name, user, timestamp and properties) and is stored under it, so a retried batch stores nothing twice. |
| AN-PR-02 | P0 | With `NODE_ENV=production`, `mount()` refuses the `memory` data provider unless `allowEphemeral` is set (monorepo X-PR-01). |
| AN-PR-03 | P0 | Property values are scanned for email addresses, phone numbers, card numbers (Luhn) and national id numbers, which are dropped and reported like sensitive keys. An email-like `userId` is refused, and `userId` can be stored as a keyed hash. |
| AN-PR-04 | P0 | Retention (a configured age) and delete-by-user, exposed as `privacy.export` and `privacy.erase` (monorepo X-PR-04). Answers §8 question 3. |
| AN-PR-05 | P0 | `summary` and `top` read per-day roll-ups (event × day counts and distinct users per day) written at ingest, not the raw container. Replaces AN-FR-12's dependence on core query push-down. |
| AN-PR-06 | P0 | Rate limits on `POST /events` per write key and per IP, answering 429 with `Retry-After` (AN-FR-11, raised to P0). |
| AN-PR-07 | P1 | A consent hook, `options.consent(userId) → boolean`, drops events for people who opted out, with an adapter for the customers accelerator's consent ledger (purpose `analytics`). |
| AN-PR-08 | P1 | Several named write and read keys can be active at once, so a key can be rotated without downtime. |
| AN-PR-09 | P1 | `/metrics` and `/series` are correct after a restart: counters are rebuilt from the roll-ups at start until core's durable measuring (C10, MS-AN-04 and 05) lands. |
| AN-PR-10 | P2 | A `tz` parameter for daily buckets. |
| AN-PR-11 | P2 | `/health/ready` checks the data service (X-PR-07). |

## 8. Open questions

1. Which dashboard, if any, consumes the summary endpoints first?
2. Should events from one `userId` be linkable to the customers accelerator's customer ids? (Would need a shared id rule.)
3. Retention: how long should events be kept, and who deletes them on request? (Ties to the customers DSAR work. AN-PR-04 builds the mechanism; the default age is still to decide.)
