---
inclusion: always
type: "Roadmap"
title: "Payments accelerator: roadmap"
description: "The build order for nooblyjs-accel-payments, phase by phase, with exit checks."
tags: ["payments", "accelerator", "roadmap"]
---

# Payments accelerator: roadmap

> **Status:** Draft v0.1 · 2026-11-19. What: `payments-steering.md`. How: `payments-spec.md` (§ numbers below point
> there). **Tick a box in the same change as the work.** A phase is done when its exit check passes.
> NooblyJS Cloud's billing (`hero-co/.claude/steering/roadmap.md` Phase 7) needs Phases 0–3.

Ground rules: mock provider first; `npm test` offline on Express 4 and 5; every money-moving route has an idempotency
replay test; no card data anywhere in records, logs or test output.

## Where we are (2026-12-04)

Phases 0–2 are done. Phase 3 is built (its boxes are ticked): the mock provider, the operator UI and the hosted checkout
match the mock-ups in `ui/`, and the Stripe adapter passed a sandbox run on 2026-11-23 for the provider calls. **Phase 3's
exit check is still open**: it needs `STRIPE_WEBHOOK_SECRET` (a Stripe webhook endpoint or `stripe listen`) and a
browser run of the Payment Element. Phase 4 has one box done (4.4); Paystack (4.1) is not started.
NooblyJS Cloud's Phase 7 runs on it.

Checked 2026-12-04: `npm test` passes on Express 5 and Express 4 (28 pass, 1 skipped: the Stripe sandbox contract test,
which needs `RUN_STRIPE_TESTS=1`). No tenancy code exists yet (`tenantId` is not in `src/`), so 5.1 is not started.

**Production (2026-12-04):** the [production-readiness review](../../../.claude/spec/production-readiness-review.md)
found two webhook defects: an unprocessed webhook is lost on a restart, and a failed one is never retried. Both are
fixed (Phase 8a, PY-PR-01 and 02; `test/webhooks.test.js`). Phase 8 is the production gate; 4.2 reconciliation moves
into it.

## Where we start (2026-11-19)

`nooblyjs-accel-payments/` is an empty folder in the accelerators monorepo. The shape to copy is
`nooblyjs-accel-customers` (library, `mount()`, core `dataService`, module routers and admin UI); the test style is
`nooblyjs-accl-infrastructure` (`node:test`, Express 4 and 5).

## Phase 0 — Skeleton

- [x] 0.1 `package.json` (ESM, `engines >= 22.12`, `express` and `nooblyjs-core` peer dependencies, dev links `file:../../nooblyjs-core`), `README.md`, `CLAUDE.md` pointing at these three files, `LICENSE`.
- [x] 0.2 `mount(app, eventEmitter, serviceRegistry, options)`: option checks before mounting anything, module dependency check, `shutdown()` idempotent (§3).
- [x] 0.3 Shared layer: `money.js` (integer arithmetic, half-even rounding, formatting per currency) with table tests; ids; errors; http helpers; idempotency store; decide O1 (reuse customers' building blocks or copy).
- [x] 0.4 Event bus (`pay.*` on the emitter, mirrored to core `notifying`), audit service, RBAC with the roles in steering §5.
- [x] 0.5 Provider contract and the **mock provider** with test cards, failure injection and clock control (§5).
- [x] 0.6 Test harness: stand-in host on Express 4 and 5; health and OpenAPI routes; "no card data in output" test.

**Exit check:** a host mounts `payments` and `billing` on Express 4 and 5; a missing option mounts nothing; `/health`
and `/openapi.json` answer; `npm test` green offline.

## Phase 1 — Accounts, catalogue and payment methods

- [x] 1.1 Billing accounts API and in-process `ensureAccount`; link to the customers accelerator when passed.
- [x] 1.2 Products, prices (flat, per unit, metered, tiered, one-off), meters; prices immutable once used.
- [x] 1.3 Payment methods: setup → confirm → default → remove, through the provider; display data only.
- [x] 1.4 `CardForm` component on the mock provider (a hosted-fields stand-in page).
- [x] 1.5 Operator UI: shell, Accounts list and account page (methods), Plans.
- [x] 1.6 Seed story: NooblyJS Cloud plans and meters; account *Exclusivity Life* with a card.

**Exit check:** a host creates an account for a workspace, a person saves a test card through `CardForm`, and the
operator sees it as "Visa ·· 4242" with no card number stored anywhere.

## Phase 2 — Subscriptions, usage and invoices

- [x] 2.1 Subscriptions: create, trial, change plan with proration (pure `proration.js`), quantity, cancel, pause.
- [x] 2.2 Usage: batch, idempotent recording; aggregation; current-period preview.
- [x] 2.3 Rating engine (pure `rating.js`) with free allowances and graduated tiers; table tests.
- [x] 2.4 Period close job: draft → tax → credit → finalise with gapless numbers; one-off invoices.
- [x] 2.5 Tax rates table (inclusive/exclusive, by country) and tax lines; VAT fields on invoices (O4).
- [x] 2.6 Ledger postings for finalise and credit; balance check test (every transaction balances).
- [x] 2.7 Invoice HTML; operator Invoices pages; `BillingSummary` component.

**Exit check:** with a controllable clock, a month of seeded usage closes into a correct, numbered invoice whose lines
match the rating tables, and the ledger balances.

## Phase 3 — Collection, dunning, refunds and Stripe

- [x] 3.1 Collect invoices off-session; `requires_action` hand-off page; payment records and ledger postings.
- [x] 3.2 Dunning: retry schedule, final action, delinquent accounts; emails via the customers accelerator when mounted.
- [x] 3.3 Refunds (full/partial) and credit notes with ledger postings; support refund limit.
- [x] 3.4 Webhooks: raw-body route before auth, verification, de-duplication, processing through the queue.
- [x] 3.5 **Stripe adapter** (Customers, SetupIntents + Payment Element, off-session PaymentIntents, Refunds, webhooks, balance transactions); contract suite against a Stripe sandbox.
  *2026-11-23:* the adapter is built and checked against a stand-in Stripe API (`test/providers/contract.test.js`).
  The sandbox run passed the same day with a restricted test key (`RUN_STRIPE_TESTS=1 STRIPE_SECRET_KEY=rk_test_…`):
  a customer, a card saved through a SetupIntent (`pm_card_visa`), an off-session charge, a partial refund, balance
  transactions and detaching the card, all on Stripe. Webhooks from Stripe and the Payment Element in a browser are
  not in it: they need `STRIPE_WEBHOOK_SECRET` (Dashboard → Webhooks, or `stripe listen`), as does the exit check below.
- [x] 3.6 Invoice PDF (choose the writer); hosted invoice page with signed link.
- [x] 3.7 Operator UI: Payments, Refunds, Dunning queue.

**Exit check:** on a Stripe sandbox, a saved card pays an invoice off-session; a declining card is retried on schedule
with an email each time and ends `uncollectible`; a 3-D Secure card completes through the hand-off page; a partial
refund posts to the ledger; replaying every webhook twice changes nothing.

## Phase 4 — Paystack, reconciliation and reporting

- [ ] 4.1 **Paystack adapter** (customers, initialise/popup authorisation, `charge_authorization`, refunds, webhooks, settlements); ZAR seed account; contract suite against a Paystack test account.
- [ ] 4.2 Daily reconciliation against provider balance/settlements; issues screen.
- [ ] 4.3 Reporting module: revenue, MRR, aging, failed payments; CSV exports.
- [x] 4.4 Operator Overview page.
- [ ] 4.5 Card expiring notices; account credit balance management.

**Exit check:** a ZAR account pays through Paystack; a day's reconciliation matches to the cent and flags a refund made
on the provider's dashboard; MRR and aging match the seeded data.

## Phase 5 — v1.0 hardening

- [ ] 5.1 Tenancy mode (`tenantId` on every record) and its isolation tests.
- [x] 5.2 Production checks: refuse `mock` in production, required secrets, CSP notes per provider.
- [ ] 5.3 Security review (webhooks, idempotency, refunds, audit, data in logs).
- [ ] 5.4 Docs: README, OpenAPI complete, host integration guide (NooblyJS Cloud as the worked example).

**Exit check:** NooblyJS Cloud runs its Phase 7 exit check against this accelerator on a Stripe sandbox.

## Phase 6 — Beyond v1

- [ ] 6.1 Bank debit orders / EFT through Paystack and Stripe methods.
- [ ] 6.2 Automatic tax calculation (provider tax services).
- [ ] 6.3 Quotes and annual prepay contracts.
- [ ] 6.4 Revenue recognition schedules.
- [ ] 6.5 Multi-currency per account.

## Phase 7 — Maturity and reuse

Added 2026-12-04 from the [maturity review](../../../.claude/spec/accelerator-maturity-review.md). IDs match steering §11.

- [ ] PY-EN-01 Phase 3 exit check against a Stripe sandbox (webhooks and Payment Element). *(Also Phase 3's open exit check.)*
- [ ] PY-EN-02 Security review (= 5.3).
- [ ] PY-EN-03 CHANGELOG and 1.0.0 release.
- [ ] PY-EN-04 Tenancy mode, designed with CU-EN-05 (= 5.1).
- [ ] PY-EN-05 Paystack adapter (= 4.1).
- [ ] PY-EN-06 Dunning emails through the customers accelerator, worked example.
- [ ] X-EN-01 CI: tests on Node 22 and 24, audit, secret scan.

## Phase 8 — Production readiness

Added 2026-12-04 from the [production-readiness review](../../../.claude/spec/production-readiness-review.md) §3.2.
IDs match steering §12. Phases 0–5 build the product. This phase makes it safe to take real money: its P0 items gate
the first production deployment, together with PY-EN-01 (the Phase 3 exit check) and PY-EN-02 (5.3, the security
review).

**8a. Defects (P0, first)**

- [x] PY-PR-01 Webhook recovery at start. A redelivery of an event that was stored but never processed is processed. Test: crash between storing and processing, restart, and the invoice is paid once. *(2026-12-04: `test/webhooks.test.js`, including a record stored by the earlier version without its event.)*
- [x] PY-PR-02 Webhook retries with backoff, then a reconciliation issue; an operator *Replay*; the Webhooks screen shows failures as failed. *(2026-12-04: `test/webhooks.test.js`; issues opened while applying an event are keyed to it, so a replay opens no second one.)*

**8b. Production shell (P0)**

- [ ] PY-PR-03 Refuse the memory data provider in production (X-PR-01).
- [ ] PY-PR-04 A lease for period close, dunning and numbering; a second holder refused (X-PR-02). Test: two mounts on one store issue no duplicate invoice number.
- [ ] PY-PR-05 Card-testing defence on the hosted checkout: rate limits, an attempt cap per invoice, an alert on declines (X-PR-05).
- [ ] PY-PR-06 Reconciliation with fees and payouts (= 4.2, extended), and the `fees` and `payouts_in_transit` ledger accounts.
- [ ] X-PR-03 The suite passes on MongoDB in CI; a kill-and-restart test during period close repeats nothing.

**8c. First production quarter (P1)**

- [ ] PY-PR-13 Ledger balance checked at mount and at every close; finalising stops when it is unbalanced.
- [ ] PY-PR-07 Dispute lifecycle with ledger postings.
- [ ] PY-PR-08 Refund failures, cancelled PaymentIntents, failed SetupIntents.
- [ ] PY-PR-14 Metrics and alerts (X-PR-07).
- [ ] PY-PR-09 Usage roll-up and archive; a year-of-usage load test.
- [ ] PY-PR-11 Trial ending notice.
- [ ] PY-PR-10 Coupons and promotion codes (a scope addition: steering §12).
- [ ] PY-PR-12 Privacy export and erasure with statutory retention (X-PR-04).
- [ ] PY-PR-15 Self-hosted UI assets (X-PR-11).
- [ ] X-PR-08 Backup and restore drill for the ledger. X-PR-09 Schema versions and migrations.

**8d. Later (P2)**

- [ ] PY-PR-16 `PlanPicker` and a self-service cancel flow.
- [ ] PY-PR-17 Stripe API version policy.

**Exit check:** on a Stripe sandbox with `NODE_ENV=production` and MongoDB, the accelerator refuses to start with a
memory store or without its secrets. The process is killed between receiving and processing a
`payment_intent.succeeded`, restarted, and the invoice is paid exactly once. A webhook that fails twice succeeds on
retry. Two instances close one period with unique, gapless invoice numbers. A burst of 50 card attempts on one
checkout link is limited after the cap. A day's reconciliation matches the ledger to the cent, including fees and the
payout. Every webhook replayed twice changes nothing.
