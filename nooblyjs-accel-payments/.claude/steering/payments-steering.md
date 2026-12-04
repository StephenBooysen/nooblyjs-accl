---
inclusion: always
type: "Steering"
title: "Payments accelerator: steering"
description: "What nooblyjs-accel-payments is, who it is for, what v1 does and does not do, and the rules every change follows."
tags: ["payments", "accelerator", "steering"]
---

# Payments accelerator: steering

> **Status:** Draft v0.1 · 2026-11-19. The folder is empty; this is the starting point. How it is built:
> `payments-spec.md`. The order it is built in: `payments-roadmap.md` (tick its boxes in the same change as the work).
> First consumer: **NooblyJS Cloud** (`nooblyjs-apps/nooblyjs-apps-hero-co`), whose plans, usage and *Add a card*
> flow need it (`hero-co/.claude/steering/roadmap.md` Phase 7).

## 1. In one paragraph

`nooblyjs-accel-payments` is a NooblyJS accelerator that lets an application **charge its customers**: keep billing
accounts, sell **plans** with **prices** (flat, per seat, or **metered usage**), run **subscriptions**, turn usage into
**invoices**, collect them from a **saved card** (or another method a provider supports), retry failed payments,
refund, and keep an auditable **ledger** of every money movement. It never touches raw card numbers: a payment
**provider** (mock first, then Stripe and Paystack) holds them. Like `nooblyjs-accel-customers` it is a **library**:
the host owns Express, the `EventEmitter` and the nooblyjs-core `ServiceRegistry`, and calls
`mount(app, eventEmitter, serviceRegistry, options)`.

## 2. Who it is for

| Person | What they want | What they must never have to do |
| --- | --- | --- |
| **Application developer** (NooblyJS Cloud's team) | Call `pay.billing.recordUsage()` and `pay.billing.subscribe()` from their code; get `pay.invoice.paid` events; drop a card form into their page. | Learn a provider's SDK, handle webhooks' signatures, write proration or dunning logic. |
| **End customer** (a NooblyJS Cloud workspace owner) | Add a card, see what they will pay, download invoices, change plan. | Enter their card on the application's own servers. |
| **Finance / operator** (NooblyJS staff) | See revenue, open and overdue invoices, failed payments; refund; issue credit; export for accounting. | Reconcile the provider's dashboard by hand. |
| **Support agent** | See a customer's subscription, invoices and payments next to their customer 360. | Get finance rights to answer "why was I charged?". |

## 3. Principles

1. **Money is integers.** Amounts are integer minor units with an ISO 4217 currency (`{ amount: 2500, currency: 'USD' }`).
   No floats anywhere, rounding only at defined points (line totals, tax), half-even.
2. **The provider holds card data.** Only provider tokens and display data (brand, last 4, expiry) are stored. Card
   capture uses the provider's hosted fields or hosted page (PCI DSS **SAQ A** scope for the host).
3. **Every change is idempotent.** Every write that moves money takes an `idempotencyKey`; webhooks are de-duplicated by
   provider event id; replays never charge twice.
4. **The ledger is the truth for money; the provider is the truth for whether a charge happened.** Webhooks and a
   reconciliation job keep the two agreeing; a disagreement is flagged, never silently fixed.
5. **Nothing is deleted.** Invoices are finalised then paid, voided or marked uncollectible; corrections are credit notes
   and refunds. Every write is audited.
6. **Mock first.** Every feature works offline on the mock provider (tests, seed story, screens) before a real
   provider adapter.
7. **Same shape as the other accelerators.** `mount()` like customers and infrastructure; storage through core
   `dataService`; events on the shared emitter mirrored to core `notifying`; roles resolved by the host.

## 4. Scope

### In scope for v1

| Area | Capabilities |
| --- | --- |
| **Billing accounts** | One per paying party (a NooblyJS Cloud workspace), linked to a customer in `nooblyjs-accel-customers` when it is mounted; currency, country, billing email, tax id, address. |
| **Catalogue** | Products and prices: flat recurring, per unit (seats), metered (sum or max of usage per period), tiered (graduated), one-off; monthly or yearly; free tier allowances. |
| **Payment methods** | Card through the provider's hosted fields (setup intent → saved method); default method; remove; expiring-card notice. |
| **Subscriptions** | Create, change plan (proration by day), change quantity, cancel at period end or now, trial, pause collection. |
| **Usage** | `recordUsage(account, meter, quantity, { at, idempotencyKey })`; aggregation per period; usage preview for the current period. |
| **Invoices** | Draft at period end → finalise (numbered) → collect; one-off invoices; line items with periods; tax lines; PDF and HTML; credit notes. |
| **Collection** | Charge the default method; 3-D Secure via the provider when required; failed payment retries (dunning schedule); emails through the customers accelerator's transactional sender when mounted. |
| **Refunds and credits** | Full or partial refund; account credit balance applied to the next invoice. |
| **Tax** | Tax rates table (e.g. South Africa VAT 15%), inclusive or exclusive, by country; tax id on invoices. No tax engine in v1. |
| **Providers** | `mock` (default), **Stripe**, **Paystack**; webhooks verified and idempotent. |
| **Ledger and reporting** | Double-entry ledger of every money movement; revenue, MRR, open/overdue, failed payments; CSV export. |
| **Operator UI** | Accounts, subscriptions, invoices, payments, refunds, plans; dunning queue; reconciliation issues. |
| **Embeddable customer UI** | A card form component and a billing summary component the host drops into its own pages (NooblyJS Cloud's Billing page). |

### Out of scope for v1

Marketplace / split payments, payouts to third parties, multi-currency per account (one currency per account),
automatic tax calculation (Stripe Tax, etc.), revenue recognition schedules, quotes, bank debit orders and EFT
(after v1, Paystack/Stripe methods), crypto, storing card data ourselves, a hosted checkout of our own.

## 5. Roles

Resolved by the host (`auth.roleResolver`), like the customers accelerator.

| Role | May |
| --- | --- |
| `admin` | Everything, including provider settings and tax rates. |
| `finance` | Plans and prices, invoices (finalise, void, mark uncollectible), refunds, credit notes, exports. |
| `support` | Read accounts, subscriptions, invoices and payments; resend an invoice; refunds up to `support.refundLimit`. |
| `readonly` | Read everything (payment method display data only). |
| `service` | The host's own code through API keys: usage, subscriptions, payment method setup on behalf of an account. |
| `account-owner` (scoped) | Through the host only: their own account's methods, invoices and plan changes. |

## 6. Rules for every change

- `mount()` checks everything before mounting anything, never listens on a port, never initialises the registry.
- Express 4 and 5 (the host's); no wildcard routes; every async route wrapped so rejections reach the error handler.
- Errors: `{ error: { code, message, details[] } }`; server faults never expose internal messages.
- Every money-moving route needs `Idempotency-Key`; every write is audited; refusals are recorded.
- No raw card data in logs, records, events or errors (a test greps the test run's output for card-like numbers).
- Tests: `node:test`, offline on the mock provider, on Express 4 and 5; provider adapters have contract suites run
  against their sandboxes when keys are present (`RUN_STRIPE_TESTS=1`, `RUN_PAYSTACK_TESTS=1`).
- UI: plain JavaScript on Bootstrap 5.3 and Bootstrap Icons, with the NooblyJS theme
  (`nooblyjs/styling/styles.css`, copied verbatim, as core and customers do); no inline styles or scripts (core CSP).

## 7. Success measures

- NooblyJS Cloud goes from "free tier exceeded" to a saved card and a paid first invoice without leaving its own UI.
- Ledger, invoices and provider balance reconcile to the cent every day; zero double charges in replay tests.
- A failed payment is retried on schedule and the account owner is told each time, without operator action.

## 8. Open decisions

- **O1** Reuse `nooblyjs-accel-customers`' shared building blocks (`schema`, `BaseRepository`, `rbac`, `AuditService`,
  `DomainEventBus`) as a peer dependency, or copy them. **Recommendation:** peer dependency now; extract to a shared
  package when a third accelerator needs them.
- **O2** First real provider: Stripe (global, mature) or Paystack (South Africa, ZAR, local cards). **Recommendation:**
  both behind the same contract; Stripe first for USD pricing, Paystack second for ZAR.
- **O3** Who owns the plan table for NooblyJS Cloud: the payments catalogue (recommended) or the app.
- **O4** Invoice numbering format and per-country legal requirements (South African VAT invoices need specific fields).

## 11. Maturity review and reuse enhancements (2026-12-04)

Scored 4/5 on tests, security, docs, packaging and the API contract, and 3/5 on completeness and operability. It is
the closest of the accelerators to reuse. The full review is in
[`accelerator-maturity-review.md`](../../../.claude/spec/accelerator-maturity-review.md). The enhancements, by ID (tracked in
the roadmap's Phase 7):

- **PY-EN-01 (P0)** Close the Phase 3 exit check against a Stripe sandbox (webhooks, Payment Element).
- **PY-EN-02 (P0)** The Phase 5.3 security review of webhooks, idempotency, refunds, audit and logs, before a product adopts it.
- **PY-EN-03 (P1)** CHANGELOG and a 1.0.0 release once PY-EN-01 and PY-EN-02 pass (today 0.1.0).
- **PY-EN-04 (P1)** Tenancy mode (`tenantId`), designed together with CU-EN-05 in the customers accelerator.
- **PY-EN-05 (P2)** Paystack adapter (Phase 4.1) for ZAR accounts.
- **PY-EN-06 (P2)** A worked example of dunning emails through the customers accelerator.

## 12. Production readiness requirements (2026-12-04)

From the [production-readiness review](../../../.claude/spec/production-readiness-review.md) §3.2, which has the
evidence. §11's items are about reuse. These are about taking real money. They are tracked in the roadmap's Phase 8.
**P0** blocks the first production deployment, **P1** is needed within the first production quarter, **P2** improves
operation. PY-EN-01 (the Stripe sandbox exit check) and PY-EN-02 (the security review) are P0 for production too.

**Two defects come first.** (1) A webhook stored but not yet processed when the process stops is never processed, and
Stripe's retry is answered as a duplicate. A lost `payment_intent.succeeded` leaves the invoice open, and dunning
charges the card again. (2) A webhook whose processing fails is never retried, and the operator UI shows it as
processed.

| ID | Pri | Requirement |
| --- | :-: | --- |
| PY-PR-01 | P0 | Webhook recovery: at start, process every stored webhook whose `processedAt` is null. A delivery whose stored record was never processed is processed, not answered `duplicate: true`. |
| PY-PR-02 | P0 | Webhook retries: failed processing retries with backoff (1 min, 5 min, 30 min, 2 h, 12 h), then opens a reconciliation issue. Operators can *Replay* an event. The Webhooks screen shows failures as failed. |
| PY-PR-03 | P0 | With `NODE_ENV=production`, `mount()` refuses the `memory` data provider unless `allowEphemeral` is set (monorepo X-PR-01). |
| PY-PR-04 | P0 | One process owns the books: period close, dunning and invoice numbering run under a lease, and a second holder is refused (X-PR-02). Invoice and credit-note numbers stay unique and gapless across restarts and instances. |
| PY-PR-05 | P0 | Card-testing defence on the hosted checkout: rate limits per token and per IP on `setup` and `pay`, a cap on attempts per invoice, and an alert on a spike in declines. Stripe Radar rules are documented. |
| PY-PR-06 | P0 | Daily reconciliation (roadmap 4.2) is part of v1.0. It covers provider fees and payouts, with `fees` and `payouts_in_transit` ledger accounts, so the ledger agrees with the bank, not only with the provider. |
| PY-PR-07 | P1 | Disputes have a lifecycle: created, updated, closed, funds withdrawn and reinstated. Each posts to the ledger (the withdrawal, the fee, any reinstatement), surfaces the evidence due date, and flags the account. |
| PY-PR-08 | P1 | Also handle `refund.updated` / `charge.refund.updated` (a refund that fails later), `payment_intent.canceled` and `setup_intent.setup_failed`. |
| PY-PR-09 | P1 | Usage is rolled up per account, meter and period at close, and raw events are archived, so memory stays bounded. A year of hourly usage across 1,000 accounts passes a load test. |
| PY-PR-10 | P1 | Discounts: coupons (percent or amount; once, for N periods, or for ever) and promotion codes on subscriptions and invoices, posted to a `discounts` ledger account. **This extends §4's v1 scope.** |
| PY-PR-11 | P1 | Trial ending: a `pay.subscription.trial_will_end` event and email 3 days before a trial ends, with a prompt to add a card when there is no default method. |
| PY-PR-12 | P1 | Privacy: `privacy.export(account)`. `privacy.erase` anonymises the people's details on the account but keeps invoices, credit notes and the ledger for the statutory period (South Africa: 5 years) (X-PR-04). |
| PY-PR-13 | P1 | The ledger balance is checked at mount and at every close. `pay.ledger.unbalanced` raises an alert, and finalising invoices stops until the ledger balances. |
| PY-PR-14 | P1 | Metrics and alerts: charges by outcome and decline code, dunning queue size, webhook lag and failures, open reconciliation issues (X-PR-07). |
| PY-PR-15 | P1 | Bootstrap and the icons are served by the package, not a CDN, on the operator UI and the hosted checkout (X-PR-11). |
| PY-PR-16 | P2 | A `PlanPicker` component for self-service plan changes (with a proration preview) and a cancel flow that records a reason. |
| PY-PR-17 | P2 | A Stripe API version policy: the pin, a contract run on a new version before moving, and the webhook endpoint's version kept in step. |

The monorepo items X-PR-01 to X-PR-14 apply here too, in particular backups with a restore drill (X-PR-08: the ledger
can't be rebuilt from anything else) and schema migrations (X-PR-09).
