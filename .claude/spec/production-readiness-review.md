---
okf_version: "0.2"
type: "Review"
title: "Accelerator production-readiness review"
description: "A feature-by-feature review of every accelerator against a production bar, with the defects found in the code and the enhancements (by ID) that make each one production ready."
tags: ["production", "review", "accelerators", "roadmap"]
---

# Accelerator production-readiness review

**Date:** 2026-12-04. **Scope:** the four accelerators: customers 0.3.0, payments 0.1.0, infrastructure 0.2.0 and
analytics 0.1.0. Commerce is an application and is out of scope; its reuse items stay in the
[maturity review](accelerator-maturity-review.md) §2.5.

**Method:** I read each package's PRD, roadmap and spec against its source code, and traced the paths that matter in
production: start-up, storage, background jobs, public routes, webhooks, secrets and shutdown. I checked the core
services they rely on in `../nooblyjs-core` 2.0.0. No code was changed.

**How this relates to the maturity review.** The [maturity review](accelerator-maturity-review.md) asked *can another
product reuse this?* and its IDs are `*-EN-*`. This review asks *can this run real customers' data and money in
production?* Its IDs are `*-PR-*`. Where an `EN` item also blocks production, this review raises its priority and says
so; it doesn't give it a second ID.

Each `PR` ID appears in three places: here, in the owning PRD or product document, and in its roadmap. Search for an ID
to find all three.

## 1. The production bar

Nine gates. An accelerator is **production ready** when it passes all nine, with tests or a written runbook as evidence.

| Gate | Passes when |
| --- | --- |
| **PG-1 Durable state** | `NODE_ENV=production` refuses in-memory data and queue providers. The full suite passes on a durable provider. A restart in the middle of work loses nothing and repeats nothing. |
| **PG-2 Safe with more than one process** | Each package either runs correctly on several instances, or detects a second instance and refuses (or stands by). Scheduled jobs run on exactly one instance. |
| **PG-3 No dev fallbacks** | Production refuses mock providers, console adapters, generated secrets and dev sign-in. Every required secret is named, and missing ones stop start-up. |
| **PG-4 Public routes defended** | Every unauthenticated route has a rate limit. Every webhook checks its signature, a timestamp and the event id, so a replay changes nothing. |
| **PG-5 Privacy operations** | Each package can export and erase one person's data, and has a retention period for every kind of record that holds personal data. |
| **PG-6 Operable** | Liveness and readiness checks, metrics, structured logs with correlation ids, alerts on failure, graceful shutdown that drains work, and a runbook. |
| **PG-7 Recoverable** | Backup and restore are documented and rehearsed, and records carry a schema version with a migration path between releases. |
| **PG-8 Proven against real providers** | The adapters for real providers (Stripe, GCP, AWS, email and SMS providers) pass their contract suites against sandboxes, on a schedule, in CI. |
| **PG-9 Released** | CI on Node 22 and 24 and Express 4 and 5, an audit gate, a secret scan, semver with a CHANGELOG, a published OpenAPI document and a security review. |

### Where each accelerator stands

✅ passes · ◐ partly · ✗ fails

| Gate | Customers | Payments | Infrastructure | Analytics |
| --- | :-: | :-: | :-: | :-: |
| PG-1 Durable state | ✗ | ✗ | ◐ | ✗ |
| PG-2 More than one process | ✗ | ✗ | ✗ | ◐ |
| PG-3 No dev fallbacks | ✗ | ◐ | ◐ | ◐ |
| PG-4 Public routes defended | ◐ | ◐ | ◐ | ✗ |
| PG-5 Privacy operations | ✗ | ✗ | ◐ | ✗ |
| PG-6 Operable | ◐ | ◐ | ◐ | ◐ |
| PG-7 Recoverable | ✗ | ✗ | ◐ | ✗ |
| PG-8 Real providers | ✗ | ◐ | ✗ | n/a |
| PG-9 Released | ✗ | ◐ | ✗ | ✗ |
| **Verdict** | **Not ready** | **Closest** (its two webhook defects are fixed) | **Not ready; untested on a real cloud** | **Not ready** |

**Summary.** The domain logic is good. Consent, the send pipeline, money arithmetic, the ledger and the operations
engine are all carefully designed and well tested. What none of the accelerators has yet is the production shell
around that logic. Three things are missing in every package:

1. **Storage that survives a restart.** Payments and analytics fall back to the memory store with
   `NODE_ENV=production`, and customers is only wired to memory.
2. **Safety with more than one process.** Every package loads its data into memory and runs its jobs on a timer in
   every process.
3. **Privacy operations.** None can export or erase one person's data.

The two payments defects in §3.2 lost webhooks; both were fixed on 2026-12-04.

## 2. Cross-cutting enhancements (X-PR)

Priority: **P0** blocks the first production deployment; **P1** is needed within the first production quarter or
before load grows; **P2** improves operation.

| ID | Pri | Enhancement | Why (evidence) |
| --- | :-: | --- | --- |
| X-PR-01 | P0 | **Production guard in every package.** With `NODE_ENV=production`, `mount()` refuses: the `memory` data provider and the `memory` queue, mock providers, console adapters, and generated or default secrets, unless an explicit `allowEphemeral` or `allow…InProduction` option is set. The same rule and error wording everywhere. | Payments refuses the mock provider (`index.js:59`) but defaults `data` to `memory` (`index.js:104`). Analytics defaults `dataServiceType` to `memory` (`index.js:35`). Customers has no production checks at all. |
| X-PR-02 | P0 | **One active worker per job.** A lease (core C8) so scheduled jobs, dispatchers and operation workers run on one instance, with a `workers: false` option for web-only instances. Until C8 lands, each package takes a lease record with a heartbeat and refuses to start its jobs while another live holder exists. | Customers starts its dispatcher and scheduler in every process (`src/marketing/index.js:173`). Payments runs `setInterval(tick)` in every process (`index.js:181`). Both keep unique indexes and counters under in-process mutexes (`counter.js:5`, `store.js`). |
| X-PR-03 | P0 | **Durable storage, proven.** Each package's suite runs in CI on MongoDB and, once C9 lands, on Postgres. A restart test kills the process mid-work, restarts it, and asserts nothing was lost or repeated. Absorbs CU-EN-02. | Core's dataService has no compare-and-set, no query and no Postgres provider (`dataservice.js`, `MongoBaseProvider.js`). Infrastructure offers managed Postgres (8.6), but the accelerators can't store their own records in it. |
| X-PR-04 | P0 | **Privacy contract.** Every mount result exposes `privacy.export(subject)` and `privacy.erase(subject, { reason })`, plus a `retention` option per record kind. The customers accelerator's DSAR workflow calls them across packages. Payments keeps statutory financial records, but anonymised. | No package can find or erase one person's data. Analytics stores `userId` forever. Customers' DSAR (CU-17) is planned for v1.1, after v1.0. |
| X-PR-05 | P0 | **Rate limiting.** One shared limiter on core cache (per IP, per token or key, per tenant) on every public route, answering 429 with `Retry-After`. | Customers' tracking, unsubscribe and webhook routes, payments' hosted checkout `setup` and `pay` routes (a card-testing target), and analytics' `POST /events` have no limits. |
| X-PR-06 | P0 | **A production reference host.** A launcher with real sign-in through core `authservice` (sessions and API keys), CSRF on cookie-authenticated writes, persisted audit, the frame and the infrastructure host contract. It replaces `createDevLauncher()` in `../app.js`, and `BUILDING-APPS.md` §6 points at it. | The only host in the repo is the dev launcher, which signs anyone in as anyone and refuses production (`app.js`, `src/host/standalone.js`). Every example uses `roleResolver: () => ['admin']`. |
| X-PR-07 | P1 | **Observability contract.** `GET {apiBase}/health/live` and `/health/ready` (readiness checks storage, queue and the job lease), metric names published per package through core `measuring`, JSON logs carrying the correlation id across packages, and a list of the events that should page someone. | Health exists, but it is one check and not a readiness probe. No package records metrics. Infrastructure has no accelerator-level health route at all. |
| X-PR-08 | P1 | **Backups and restore drills.** Each package documents what to back up (containers, the secret key, `dataDir`) and has a CI test that exports, wipes, imports and runs the suite again. | No package documents backup. Payments' ledger and infrastructure's `dataDir` with its secrets are the two that can't be rebuilt. |
| X-PR-09 | P1 | **Schema versions and migrations.** Every record carries `schemaVersion`, and a migration runner at `mount()` upgrades older records idempotently. A test upgrades the previous minor release's data. | No record has a schema version, so the first field rename after go-live has no upgrade path. |
| X-PR-10 | P1 | **Aligned dependencies.** Peer `nooblyjs-core: ^2.0.0`, peer `express: ^4.18 \|\| ^5`, `node >=22.12`, and every suite run on both Express majors. No deep imports into core's `src/`. | Customers lists Express 4 as a dependency rather than a peer, peers core at `>=1.0.10`, and imports `nooblyjs-core/src/shared/utils/*` in four places. Payments peers core at `>=1.0.10`. The customers PRD §9 still says Node ≥ 18 and core ≥ 1.0.10. |
| X-PR-11 | P1 | **Self-hosted UI assets.** Serve Bootstrap and Bootstrap Icons from each package's static folder (or with SRI), so pages work under core's CSP and don't depend on a CDN. | Customers' admin and public unsubscribe pages, and payments' operator UI and hosted checkout, load from `cdn.jsdelivr.net` with no `integrity`. An unsubscribe page and a checkout page must not depend on a third party. |
| X-PR-12 | P1 | **Load and soak tests** against each PRD's NFR numbers, run nightly. Includes start-up time with a production-sized store. | No NFR in any PRD is measured. Customers and payments load whole containers at start (`baseRepository.js:68`, `store.js:68`). |
| X-PR-13 | P1 | **Security assurance.** A threat model per package, the payments security review (PY-EN-02) extended to every package, and an external penetration test before the first production product. | Only payments has a planned review. |
| X-PR-14 | P1 | **Release engineering.** Extends X-EN-03 with npm provenance, an SBOM per release, an API deprecation policy (a `v1` route lives at least 6 months after `v2`) and upgrade notes. | No package has released 1.0 or written a deprecation policy. |

### 2.1 Core enhancements this needs (in `nooblyjs-core`)

C1–C6 are already proposed in the [customer architecture §6.3](customer-accelerator-architecture.md#63-proposed-nooblyjs-core-enhancements):
caller keys, conditional update, query push-down, indexes, atomic increment and delayed enqueue. Production needs
these four as well:

| ID | Enhancement | Unblocks |
| --- | --- | --- |
| C7 | `queue.dequeue` returns a lease with a visibility timeout, plus `ack(lease)` and `nack(lease, { delayMs })`, on memory and Redis. | Work survives a crash after dequeue. Today `dequeue` removes the item (`queueing.js:116`). |
| C8 | `cache.acquire(key, { ttlMs, owner })`, `renew` and `release` (Redis `SET NX PX`; memory for one process). | X-PR-02 job leadership in every package. |
| C9 | A Postgres `dataService` provider (JSONB), with C2, C3 and C4 native. | X-PR-03. The accelerators can store their own records in infrastructure's managed Postgres (8.6). |
| C10 | Durable measuring with explicit timestamps (core PRD MS-AN-04 and MS-AN-05). | Analytics metrics that survive a restart (AN-PR-09); per-package metrics (X-PR-07). |

## 3. Per accelerator

### 3.1 Customers (CU-PR)

**What is production quality already.** The party model, E.164 and email normalisation, identities with unique
indexes, and the append-only consent ledger. The send pipeline records a reason for every skip, and claims each
communication with a version check before sending. Tracking tokens are HMAC-signed. The click redirect resolves to a
stored `TrackingLink` and refuses anything that isn't http(s), so the open-redirect guard in CU-EN-06 holds by reading
(it still needs a test). IP addresses are hashed, and one-click unsubscribe follows RFC 8058. Error responses never
expose server messages. Correlation ids, 401/403 RBAC, and PII redaction in the audit log are all in place.

**What is missing for production.**

| ID | Pri | Enhancement | Evidence |
| --- | :-: | --- | --- |
| CU-PR-01 | P0 | **Production guard** (X-PR-01). In production, refuse: the console adapter for any enabled channel, a missing `marketing.tracking.signingSecret` or `tracking.baseUrl`, and the memory data provider. | Every channel defaults to the console adapter (`src/marketing/index.js:78`), so production SMS goes to an in-memory outbox and is recorded as sent. A missing signing secret becomes a random one with a warning (`:87`): after a restart, every unsubscribe link already sent stops working, which breaks CAN-SPAM's 30-day rule. |
| CU-PR-02 | P0 | **Real channel adapters in v1.0**: one email provider with native bounce and complaint webhooks (SES or SendGrid, PRD §12 Q4) and one SMS provider (Twilio). Pulled forward from Phase 5 v1.2. | Only SMTP exists, and SMTP has no bounce or complaint feed. The default webhook format (`X-CX-Signature`) is not one any provider sends, so automatic suppression (MK-9) never fires on a real provider. |
| CU-PR-03 | P0 | **Webhook replay protection**: sign a timestamp and the tenant, reject outside a 5-minute tolerance, and de-duplicate by the provider's event id. | The default `verifySignature` signs only the body (`channels/index.js:56`). The tenant comes from an unsigned query parameter (`routes/public.js:82`), so a captured body can be replayed against another tenant. |
| CU-PR-04 | P0 | **Single-writer safety** (X-PR-02): leader lease for the dispatcher and scheduler, `workers: false` for web instances, and refusal to run two writers until core C2 and C5 land. | Unique indexes, customer numbers and the dispatcher's claim are protected only by in-process mutexes. Two instances can double-send and duplicate customer numbers. |
| CU-PR-05 | P0 | **DSAR access and erasure in v1.0** (CU-17's export and erasure parts, plus X-PR-04), with retention jobs for rendered communication bodies and engagement events. Merge and unmerge stay in v1.1. | GDPR and POPIA require a response within a month from the first real customer. CU-17 is P1 and scheduled after v1.0. |
| CU-PR-06 | P0 | **Rate limits on public routes** (X-PR-05). This raises CU-EN-03 to P0. | Open, click, unsubscribe and webhook routes write records without authentication. |
| CU-PR-07 | P1 | **Scale beyond boot-time loading.** Use core C3 and C4 push-down, or durable indexes, instead of rebuilding every index from a full container read at start. Archive communications older than the retention period. Measure the PRD §9 targets (X-PR-12). | `BaseRepository.init()` reads the whole container to rebuild indexes (`baseRepository.js:68`), and lists filter in memory. At the PRD's 1M customers and 10M communications a month, that is unbounded memory and start-up time. |
| CU-PR-08 | P1 | **Deliverability guard**: per-message bounce and complaint rates that pause a message above thresholds (complaints ≥ 0.3%, hard bounces ≥ 5%) and alert, plus a sending-domain check (SPF, DKIM and DMARC present) on channel configuration. | PRD §9 lists the Gmail and Yahoo bulk-sender rules, but no feature enforces them. |
| CU-PR-09 | P1 | **Don't mount an empty module.** Default `modules` to `['customer', 'marketing']` until Phase 3 ships, and refuse `support` in production while it is a scaffold. | `support` mounts by default and serves a status page only (`src/support/index.js`). |
| CU-PR-10 | P1 | **Dependencies** (X-PR-10): Express as a peer, tests on Express 4 and 5, core peer `^2.0.0`, the PRD §9 compatibility row corrected, and core's public exports instead of `src/` imports. | `package.json` lists `express ^4` as a dependency. A host on Express 5 gets two copies. |
| CU-PR-11 | P1 | **Metrics and alerts** (X-PR-07): queued, sent, failed and skipped by reason; adapter latency; dispatcher lag; webhook failures. | No `measuring` calls in the package. |
| CU-PR-12 | P1 | **Bulk import with consent evidence** (PL-15) in v1.0. Adoption means migrating an existing list, and consent without evidence is not consent. | Import is in Phase 4 with no evidence requirement. |
| CU-PR-13 | P1 | **Self-hosted UI assets** (X-PR-11) on the public unsubscribe page first. | `routes/public.js` links Bootstrap from jsDelivr. |
| CU-PR-14 | P2 | **Tamper-evident audit**: hash-chained audit entries and an export to an external sink. | The audit log sits in the same store as the data it audits. |
| CU-PR-15 | P2 | **Optional field-level encryption** for PII at rest, with a key from the host. | PII is only masked when presented. |

### 3.2 Payments (PY-PR)

**What is production quality already.** Integer money with a minor-unit exponent table and half-even rounding.
Idempotency keys go on every money-moving route and are forwarded to Stripe. The Stripe adapter is free of SDKs,
pins the API version, has a 30-second timeout, and checks signatures with a 5-minute tolerance. Webhooks are stored
before processing and de-duplicated by event id. Refunds made on Stripe's dashboard are recorded and flagged. The mock
provider is refused in production and the signing secret is required. A test greps the output for card numbers. The
hosted checkout's `?return=` is limited to the host's own origin.

**Defects found in the code (fix first).** *Both fixed on 2026-12-04 (PY-PR-01 and PY-PR-02, `test/webhooks.test.js`).*

1. **A webhook can be lost for good.** `receiveWebhook` stores the event with `processedAt: null`, returns 200, and
   processes it in-process (`src/payments/service.js:508-522`). If the process stops in between, nothing processes it
   at start. Stripe's retry then hits the de-duplication check and is answered `duplicate: true`. A
   `payment_intent.succeeded` lost this way leaves a paid invoice open, and dunning charges the card again.
2. **A failed webhook is never retried.** A processing error is stored as `result: 'failed: …'` with `processedAt`
   set, so the event is never tried again. The operator UI compares `result === 'error'`
   (`src/views/js/app.js:471`), so a failed event shows the *processed* pill.

| ID | Pri | Enhancement | Evidence |
| --- | :-: | --- | --- |
| PY-PR-01 | P0 | **Webhook recovery**: at start, process every stored webhook whose `processedAt` is null. A duplicate whose record was never processed is processed rather than answered `duplicate: true`. Test: crash between insert and processing, restart, and the invoice is paid exactly once. | Defect 1. |
| PY-PR-02 | P0 | **Webhook retries**: failed processing retries with backoff (1 min, 5 min, 30 min, 2 h, 12 h), then opens a reconciliation issue. Add an operator *Replay* action, and fix the status pill (`failed` when `result` starts with `failed`). | Defect 2. |
| PY-PR-03 | P0 | **Durable store in production** (X-PR-01): refuse the `memory` data provider unless `allowEphemeral`. | `index.js:104` defaults `data` to `memory`. Invoices and the ledger vanish on a restart. |
| PY-PR-04 | P0 | **One process owns the books** (X-PR-02): a lease for period close, dunning and numbering, and refusal to start jobs while another holder is live. | `store.js` serves reads from a copy of every container loaded at start. Jobs run on a timer in every process (`index.js:181`). Invoice numbers come from an in-process counter, so two instances would issue duplicate invoice numbers, which a VAT invoice may not have. |
| PY-PR-05 | P0 | **Card-testing defence** on the hosted checkout (X-PR-05): rate limits per token and per IP on `/invoices/{token}/setup` and `/pay`, a cap on attempts per invoice, an alert on a spike in declines, and Stripe Radar rules documented. | Anyone with a payment link can try cards with no limit. |
| PY-PR-06 | P0 | **Reconciliation in v1.0**: roadmap 4.2 is promoted from Phase 4. It must include Stripe fees and payouts (balance transactions carry `fee`), and the ledger gains `fees` and `payouts_in_transit` accounts. | Steering principle 4 depends on a reconciliation job that isn't built. Fees and payouts aren't in the ledger, so cash never matches the bank. |
| PY-PR-07 | P1 | **Dispute lifecycle**: handle `charge.dispute.created`, `.updated`, `.closed`, `.funds_withdrawn` and `.funds_reinstated`, with ledger postings for the withdrawal, the fee and any reinstatement; surface the evidence due date; flag the account. | A dispute only opens an issue (`service.js:481`). The money that leaves is never posted. |
| PY-PR-08 | P1 | **The events still missing**: `refund.updated` / `charge.refund.updated` (a refund that fails after succeeding), `payment_intent.canceled` and `setup_intent.setup_failed`. | The adapter's map handles seven event types (`providers/stripe.js`). |
| PY-PR-09 | P1 | **Usage at volume**: roll raw usage up per account, meter and period at close, archive the raw events, and keep memory bounded. Load test: a year of hourly usage across 1,000 accounts. | Every usage event is a record kept in memory for ever (`pay_usage`). NooblyJS Cloud meters by the hour. |
| PY-PR-10 | P1 | **Discounts**: coupons (percent or amount, once, repeating N periods or for ever) and promotion codes on subscriptions and invoices, with ledger postings to a `discounts` account. | Not in steering scope. It is the most common SaaS billing feature that's missing. |
| PY-PR-11 | P1 | **Trial ending notice**: a `pay.subscription.trial_will_end` event and email 3 days before a trial ends, and a card prompt when there is no default method. | Trials exist (`billing/service.js:233`) but end silently. |
| PY-PR-12 | P1 | **Privacy** (X-PR-04): `privacy.export(account)`. `erase` anonymises the name, email and address but keeps invoices, credit notes and the ledger for the statutory period (South Africa: 5 years). | Steering says "nothing is deleted", which is right for money but needs a POPIA and GDPR answer for the people on the records. |
| PY-PR-13 | P1 | **Books integrity at start**: run `ledger.unbalanced()` at mount and on every close, raise `pay.ledger.unbalanced` (an alert), and refuse to finalise invoices while the ledger is unbalanced. | The check exists (`ledger.unbalanced`) but runs only in tests and the UI. |
| PY-PR-14 | P1 | **Metrics and alerts** (X-PR-07): charges by outcome and decline code, dunning queue size, webhook lag and failures, open reconciliation issues. | No metrics. |
| PY-PR-15 | P1 | **Self-hosted assets** (X-PR-11) on the operator UI and the hosted checkout. | `src/views/index.html:7-8` and `src/billing/checkout.js:20` load from jsDelivr. |
| PY-PR-16 | P2 | **Self-service plan change and cancel**: a `PlanPicker` component with a proration preview and a cancel flow that records a reason. | `BillingSummary` shows the plan but can't change it. |
| PY-PR-17 | P2 | **Stripe API version policy**: a documented upgrade path (pinned version, a contract run on the new version, the webhook endpoint's version kept in step). | The pin is `2024-06-20` (`providers/stripe.js`), over two years old. |

The maturity items still stand and are prerequisites: PY-EN-01 (the Stripe sandbox exit check) and PY-EN-02 (the
security review) are P0 for production. PY-EN-05 (Paystack) is P0 only if the first production product bills in ZAR.

### 3.3 Infrastructure (IN-PR)

**What is production quality already.** The operations engine: idempotent steps, crash-and-recover tests at every
step, cancel with undo, and one operation at a time per resource. The provider contract suite runs against fakes that
check every JWT and SigV4 signature. Secrets use AES-256-GCM with the reference as additional data and a key check at
start, and production refuses to run without a key. The dev launcher refuses production. Containers run with all
capabilities dropped, `no-new-privileges`, a read-only root and PID limits, and an egress firewall stops tenants
reaching the host's network. Agent enrolment is rate limited. Git tokens never appear on a command line. FsStore writes
are atomic (temp file, fsync, rename). Labels keep it to resources it created.

**What is missing for production.**

| ID | Pri | Enhancement | Evidence |
| --- | :-: | --- | --- |
| IN-PR-01 | P0 | **Real clouds in CI**: wire `INFRA_CLOUD_TESTS=gcp,aws` with sandbox credentials as a nightly job, with the leftover sweeper and a spending cap. This raises IN-EN-05 (2.8–2.10 and the exit checks) to P0. | Every adapter is tested only against fakes. Architecture §14 says the real-cloud wiring is "not yet wired". No exit check in phases 2, 3, 6 or 8 has run on a real account. |
| IN-PR-02 | P0 | **Feature flags for unbuilt areas**: `features: { buckets, databases }`, off until phases 4 and 5 ship. The nav, Overview totals and create tiles honour them. | Databases and Buckets are in the nav (product §5), but phases 4 and 5 are not started. A production user would reach screens with no service behind them. |
| IN-PR-03 | P0 | **Control-plane recovery**: a documented backup of `dataDir` and the secret key, held separately; a restore drill test; and a lock on `dataDir` so a second process refuses to start on it. | Records, secrets and operations live in local files with no HA. The key is the only way to open the secrets. |
| IN-PR-04 | P0 | **Secret key hygiene**: in production, require a dedicated `INFRA_SECRET_KEY` (no fallback to `SESSION_SECRET` or `SETTINGS_SECRET`), and add a key ring with key ids plus a `rotate-key` command that re-encrypts every secret. | `secrets.js:52` falls back to the session secret. Rotating the session secret would then make every stored secret unreadable, and there is no way to rotate the key itself. |
| IN-PR-05 | P0 | **Patching on every image**: cloud-init turns on automatic security updates (`unattended-upgrades` on Ubuntu and Debian, `dnf-automatic` on Rocky) with a reboot window for kernel updates; Docker and Caddy versions are pinned, with an *Update host* operation; MongoDB minor updates as an operation (product §4 promises Noobly Cloud "patches" MongoDB). | `src/remote/cloud-init.js` sets `package_update: true` only. Ubuntu cloud images turn on security updates by default, but Debian 12 and Rocky 9 don't. Nothing reboots for a kernel update, and Docker (`docker.io`) and Caddy are never updated after first boot. |
| IN-PR-06 | P0 | **Alerts**: rules for VM not running, disk above 90%, certificate failing or within 14 days of expiry, deploy failed, account needing attention, backup missed and agent offline. Alerts are raised as events and sent through a notification channel (customers' transactional email, or a webhook), de-duplicated. | Health is pull-only (the detail page asks). Nobody learns that a production VM is down. |
| IN-PR-07 | P0 | **Multi-tenant isolation before platform hosting takes outside customers**: an optional sandboxed runtime (gVisor `runsc`) for untrusted code, per-tenant disk quotas, bandwidth limits, outbound port 25 blocked, ephemeral single-tenant builder runs with no cross-tenant build cache, and abuse signals (sustained CPU at the limit, outbound connection fan-out). | Hardening flags are good (`agent/docker.js:79-83`), but tenants share a kernel. Builders run tenants' Dockerfiles. |
| IN-PR-08 | P0 | **Usage feed to billing**: the hourly usage roll-up (8.5.5) writes to `pay.billing.recordUsage` with an idempotency key per workload, meter and hour, so each hour is billed exactly once. | NooblyJS Cloud bills on usage. The cloud-host collector (8.5.1–8.5.5) isn't built. |
| IN-PR-09 | P1 | **Cost guardrails**: per-account quotas (most VMs, highest monthly estimate) enforced at create, and alerts on the estimated spend. Pulls the alert half of 7.4 forward. | A runaway script or a mistaken loop can launch VMs without limit. |
| IN-PR-10 | P1 | **Accelerator health and OpenAPI**: `GET /api/v1/health/live` and `/ready` (store, key check, job heartbeat, queue), with IN-EN-04's OpenAPI document. | There is a VM health route (`routes/vms.js:19`) but no health route for the accelerator. |
| IN-PR-11 | P1 | **Credential lifecycle**: rotation for the control SSH key, agent credentials and webhook secrets; GCP workload identity federation; an AWS instance profile when the control plane runs in AWS. | AWS assumes the role with this server's own `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` (`providers/aws/index.js:132`), which are long-lived. GCP uses service account JSON keys. The control key never rotates. |
| IN-PR-12 | P1 | **Ingress high availability**: two ingress VMs per region, with failover of the static address (or a cloud load balancer), and a health-checked failover operation. | One static address per ingress pool region is a single point of failure for every tenant. |
| IN-PR-13 | P1 | **Image scanning and SBOM** at build (Trivy or Grype), with a policy: block critical findings in base images, warn on others. | Builds take tenants' Dockerfiles and the pinned bases with no vulnerability check. |
| IN-PR-14 | P1 | **Tenant offboarding**: `platform.deleteTenant()` removes workloads, databases, key value stores, images, logs and secrets, reports what it removed, and is audited. | There is no tenant delete. Data and cost stay behind after a customer leaves. |
| IN-PR-15 | P2 | **Host key without trust-on-first-use**: read the VM's host key from the serial console (GCP) or console output (AWS) before the first SSH connection. | The host key is pinned on first use (roadmap 2.7), so the first connection can be intercepted. |
| IN-PR-16 | P2 | **Logs retention and export**: a retention period per tenant and an export to a bucket. | Logs stay on hosts with no retention policy. |
| IN-PR-17 | P2 | **Rate limit the Git hook route** (X-PR-05). | `hooks/git/:app` computes an HMAC for any caller. |
| IN-PR-18 | P2 | **A store on core dataService** (Postgres through C9) as an alternative to FsStore, so the control plane can run as more than one instance. | FsStore is one process on one disk (architecture D1). |

### 3.4 Analytics (AN-PR)

**What is production quality already.** Validation of names, ids, timestamps and sizes. Sensitive keys are removed at
any depth. Keys are compared in constant time, and production refuses to start without them. A metrics failure never
loses an event, and each mount has its own measuring instance.

**What is missing for production.**

| ID | Pri | Enhancement | Evidence |
| --- | :-: | --- | --- |
| AN-PR-01 | P0 | **Idempotent writes**: a client `messageId` per event (or a server hash of name, user, timestamp and properties), stored with `addWithKey`, so a retried batch stores nothing twice. Correct AN-FR-02: validation is all or nothing, storage is not. | `addMany` writes one event at a time (`src/store.js:13`). A failure part-way through stores part of the batch and returns 500, and the client's retry duplicates what was stored. |
| AN-PR-02 | P0 | **Durable store in production** (X-PR-01): refuse the `memory` data provider unless `allowEphemeral`. | `dataServiceType` defaults to `memory` (`index.js:35`), even in production. |
| AN-PR-03 | P0 | **PII in values, not only in key names**: scan string values for email addresses, phone numbers, card numbers (Luhn) and national id numbers, and drop or mask them. Refuse an email-like `userId`, and offer keyed hashing of `userId` (pseudonymisation). | The redaction regex matches key names only (`src/privacy.js`). `{ "search": "jane@example.com" }` is stored as sent. |
| AN-PR-04 | P0 | **Retention and delete-by-user in Phase 1**: roadmap 2.3 is promoted, implementing X-PR-04's `privacy.erase(userId)`. | `userId` is personal data, kept for ever, with no delete. |
| AN-PR-05 | P0 | **Read from roll-ups, not the raw container**: write per-day counts (event × day, plus distinct users per day) at ingest, so `summary` and `top` are O(days), not O(events). This replaces 1.2's dependence on core push-down. | Every `GET /summary` and `GET /top` calls `store.all()` (`src/routes.js`). |
| AN-PR-06 | P0 | **Rate limits** (AN-FR-11, X-PR-05). This raises 1.1 to P0. | `POST /events` has none. |
| AN-PR-07 | P1 | **Consent hook**: `options.consent(userId) → boolean`, which drops events for people who opted out of analytics, with an adapter for the customers accelerator's consent ledger (purpose `analytics`). | No consent check. Server-side analytics on identified users still needs a lawful basis. |
| AN-PR-08 | P1 | **Key rotation**: several active write and read keys, each named, so a key can be replaced without downtime. | One write key and one read key (`index.js`). |
| AN-PR-09 | P1 | **Correct metrics after a restart**: until core C10 lands, rebuild the counters from the roll-ups at start, or mark `/metrics` and `/series` answers with the time the counters started. | Core counts are in memory and reset on restart (roadmap 0.6). The endpoints answer as if nothing had happened before. |
| AN-PR-10 | P2 | **Time zones**: a `tz` parameter for daily buckets. | Buckets are UTC days only. |
| AN-PR-11 | P2 | **Readiness**: `/health/ready` checks the data service (X-PR-07). | `/health` always answers `ok`. |

## 4. Recommended order

1. **Now (days):** ~~PY-PR-01 and PY-PR-02, the two payments defects~~ (fixed 2026-12-04). AN-PR-01, the duplicate events.
2. **Gate 0 (weeks), the production shell in every package:** X-PR-01 guard, X-PR-02 lease (on a lease record until
   C8), X-PR-03 durable storage in CI, X-PR-05 rate limits, X-PR-06 reference host, and X-EN-01 CI.
3. **Gate 1, by package, for the first product:**
   - Payments: PY-EN-01, PY-EN-02, PY-PR-03 to 06, then 1.0.0.
   - Customers: CU-PR-01 to 06, then 1.0.0 without the contact centre.
   - Analytics: AN-PR-01 to 06.
   - Infrastructure: IN-PR-01 to 06, then IN-PR-07 and 08 before platform hosting takes outside tenants.
4. **Gate 2, the first production quarter:** the P1 items, X-PR-07 to X-PR-14, and core C7–C10.

## 5. Decisions this review needs

1. **The first production product and its date.** It decides which P0 items are on the critical path. For example,
   PY-EN-05 Paystack is P0 only if it bills in ZAR, and IN-PR-07 only if it hosts outside tenants' code.
2. **Single instance or several, for v1.** Single instance with a lease (X-PR-02) is cheaper and is enough for the
   v1 targets. Several instances need core C2, C5, C7 and C8 first. **Recommendation:** single instance with a lease
   for v1.
3. **The durable store.** MongoDB, which core supports today, or Postgres, which needs core C9 but matches
   infrastructure's managed Postgres. **Recommendation:** MongoDB for the first release, and C9 in parallel.
4. **Customers v1.0 scope.** Ship 1.0 as customer and marketing only, with the contact centre as 1.1. This review
   assumes yes (CU-PR-09).
5. **Who builds the production host** (X-PR-06): this monorepo, or reuse NooblyJS Cloud's host. **Recommendation:**
   a small reference host here, so every product starts from one.
