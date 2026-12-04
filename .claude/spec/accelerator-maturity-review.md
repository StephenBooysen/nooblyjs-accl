---
okf_version: "0.2"
type: "Review"
title: "Accelerator maturity review"
description: "Maturity scores for every accelerator in the monorepo, with the enhancements that make each one reusable in products."
tags: ["maturity", "review", "accelerators"]
---

# Accelerator maturity review

**Date:** 2026-12-04. **Method:** read the code and docs, ran each package's test suite, ran `npm audit`, and
ran `npm pack --dry-run` to see what each package would publish. No code was changed for this review.

Each enhancement has an ID. The same IDs appear in the owning PRD or product document and its roadmap, so you can
search for an ID in either place.

## 0. Status update (2026-12-04)

Done after this review, on the owner's decisions:

- **Core aligned:** commerce now uses the local nooblyjs-core 2.0.0. The npm 1.0.0 release and its AI CLI dependencies are gone. The critical and high npm findings in commerce are 0 (X-EN-02, CM-EN-01).
- **License:** GPL-3.0-only for every package, matching the LICENSE files the packages already shipped. Their package.json files said ISC or UNLICENSED, and are corrected (X-EN-03, IN-EN-01).
- **Infrastructure package:** a `files` field keeps seed data out of the package (IN-EN-02).
- **Analytics built:** version 0.1.0 with a PRD, roadmap, 23 tests and a smoke run against the real core registry (AN-EN-01, AN-EN-02).
- **Commerce seed:** the default admin password (`admin123`) is removed. The admin comes from `COMMERCE_ADMIN_EMAIL` and `COMMERCE_ADMIN_PASSWORD`, and no admin is created if the password is unset (a new finding in this round).
- **Credentials:** removed from every branch and tag, and force-pushed to GitHub on 2026-12-04 (eight paths: the two commerce data files in three folder names, and the infrastructure dev encryption key). Verified: no purged path and no credential value remains in any reachable commit. The throwaway test certificates were kept, by decision (see the security report).
- **Analytics dependencies:** analytics had auto-installed the npm `nooblyjs-core` 1.0.10 as a peer, which carries the AI CLIs. It now links the local core 2.x, and its audit has 0 critical and 0 high findings.

The scores below are as they were on 2026-12-04 before these changes.

**Next:** the [production-readiness review](production-readiness-review.md) takes the same packages from *reusable* to
*production ready*. It raises CU-EN-02, CU-EN-03, IN-EN-05, PY-EN-01 and PY-EN-02 to P0 for production, and adds the
`*-PR-*` enhancements to every PRD and roadmap.

## 1. Scores

Scale: 1 = missing, 2 = weak, 3 = usable internally, 4 = ready for a second product, 5 = production-grade.

| Dimension | Customers | Payments | Infrastructure | Commerce (app) | Analytics |
| --- | :-: | :-: | :-: | :-: | :-: |
| Feature completeness | 4 | 3 | 3 | 2 | 0 |
| Tests | 4 | 4 | 5 | 2 | 0 |
| Security | 3 | 4 | 3 | 1 | 1 |
| Documentation | 4 | 4 | 4 | 2 | 0 |
| Packaging for reuse | 3 | 4 | 2 | 1 | 1 |
| API contract (OpenAPI) | 4 | 4 | 1 | 1 | 0 |
| Operability (config, health, durable store) | 3 | 3 | 3 | 2 | 0 |
| Reuse across products (mount contract, extension points) | 4 | 4 | 3 | 1 | 0 |
| **Overall** | **Beta** | **Beta, closest to reuse** | **Alpha (deepest, not yet publishable)** | **Application, not an accelerator** | **Empty** |

### Evidence behind the scores

- **Customers (0.3.0).** 243 Jest tests pass. `BaseRepository` coverage is 98.85%. Phases 0–2 are built. `GET …/openapi.json` is served. Packaging is clean: `files` is set, `engines` is `>=22`, and `nooblyjs-core` is a peer dependency. Gaps: no CI, no CHANGELOG, no `examples/host-app.js`, no durable data provider (only the in-memory core store is wired), `sendSafeError` is missing, and no rate limiting on public routes.
- **Payments (0.1.0).** 28 of 29 tests pass; the one skipped test needs a Stripe key. The package has an `exports` map, `engines >=22.12`, and a clean publish set. OpenAPI is served at `openapi.json`. Production refuses the mock provider, and a webhook signing secret is required. Gaps: the Phase 3 exit check is open, there is no Paystack adapter, no tenancy mode, and no security review yet.
- **Infrastructure (0.2.0).** 265 tests pass on each of Express 5 and Express 4 (261 pass, 4 skipped). The launcher `mount()` contract is the most developed of the set. Gaps: the license is `UNLICENSED` and there is no LICENSE file, so products can't legally reuse it. There is no `files` field, so the package would publish its seed data (including 4 twelve-digit numbers that look like cloud account IDs), its internal specs and its `.env.example`. There is no OpenAPI for `/infrastructure/api/v1`. The root launcher doesn't load it (see the open item 0.6b).
- **Commerce (1.0.0).** An application with its own auth, duplicating core's `authservice`. 15 tests, 5 failing in `seedService.test.js`. It depends on `nooblyjs-core@1.0.0` from npm, which pulls in the AI CLIs and brings the critical findings. Its committed Google secret and user hash have been removed from tracking. It has no roadmap in this repo.
- **Analytics.** Only `package.json` and a `node_modules` folder. Its `start` script points at a missing `app.js`.

### Cross-cutting findings

- **No CI anywhere in the monorepo.** There is no `.github/` folder, so no test, audit or secret scan runs on a push.
- **No LICENSE or CHANGELOG** in most packages, and no semver release process.
- **Package names don't match folders**: `nooblyjs-accl-infrastructure` is published as `nooblyjs-accelerator-infrastructure`, and `nooblyjs-accel-commerce` as `nooblyjs-apps-commerce`. `scripts/run-all.js` only matches the `nooblyjs-accel-*` prefix, so it skips infrastructure.
- **`nooblyjs-core` is the shared dependency and the largest risk.** The npm `1.0.0` release is pinned by commerce and pulls in the AI CLIs. The local core repo is at 2.0.0, which the other packages don't use. Every accelerator should depend on the same core version.
- **Secrets hygiene.** The committed credentials are removed from tracking, but they remain in history. A secret scanner in CI (see X-EN-01) would stop a repeat.

## 2. Enhancements for reuse in products

Priority: **P0** blocks reuse by another product; **P1** needed before a second product adopts it; **P2** improves it.

### 2.1 Cross-cutting (X)

| ID | Priority | Enhancement | Where it lands |
| --- | :-: | --- | --- |
| X-EN-01 | P0 | Add `.github/workflows` CI: `npm test` on Node 22 and 24 for each package, `npm audit --omit=dev` with a failing threshold, and a secret scan (for example gitleaks) on every push. | Roadmap, each package's Phase 7 |
| X-EN-02 | P0 | Align every package on one `nooblyjs-core` version (2.x) and the same Express majors, then remove the npm `1.0.0` dependency from commerce. | Core decision, see §3 |
| X-EN-03 | P1 | Add a LICENSE and CHANGELOG.md to every publishable package, with a semver tag per release. | Each package |
| X-EN-04 | P1 | Rename packages so the npm name matches the folder, or the reverse. Make `scripts/run-all.js` match every accelerator. | Monorepo root |
| X-EN-05 | P1 | One integration guide: how a host mounts two accelerators together (customers + payments, the NooblyJS Cloud example). | Each PRD, §integration |
| X-EN-06 | P2 | A shared `test/helpers` package for the stand-in host, so each accelerator stops copying one. | Monorepo |

### 2.2 Customers (CU-EN)

| ID | Priority | Enhancement |
| --- | :-: | --- |
| CU-EN-01 | P0 | Add `examples/host-app.js` and make it the documented integration path (closes the Phase 0 gap). |
| CU-EN-02 | P0 | A durable data provider (file or a database adapter) passing the same suite as memory. Today the memory store is the only one wired. |
| CU-EN-03 | P1 | Rate limiting on public routes (tracking, unsubscribe, webhook, transactional, support intake). |
| CU-EN-04 | P1 | Close the `sendSafeError` gap, or record in the spec that `ClientError` is the only error path. |
| CU-EN-05 | P1 | Settle PRD open question 2 (multi-tenancy). Payments already plans a `tenantId` mode, so the two should share one design. |
| CU-EN-06 | P1 | Verify and test the PII masking claim in the schema layer, and the open-redirect guard in tracking. Both were not checked in detail. |
| CU-EN-07 | P2 | Ship `exports` in `package.json` so hosts can import `nooblyjs-accel-customers/components/*` as payments does. |

### 2.3 Payments (PY-EN)

| ID | Priority | Enhancement |
| --- | :-: | --- |
| PY-EN-01 | P0 | Close the Phase 3 exit check: run the webhook and Payment Element checks against a Stripe sandbox with `STRIPE_WEBHOOK_SECRET`. |
| PY-EN-02 | P0 | Phase 5.3 security review of webhooks, idempotency, refunds and audit before the first product adopts it. |
| PY-EN-03 | P1 | A CHANGELOG and a 1.0.0 release once PY-EN-01 and PY-EN-02 pass. Version is 0.1.0 today. |
| PY-EN-04 | P1 | Tenancy mode (`tenantId`, Phase 5.1), aligned with CU-EN-05. |
| PY-EN-05 | P2 | Paystack adapter (Phase 4.1) for the ZAR accounts. |
| PY-EN-06 | P2 | A documented `customers` integration for dunning emails, shown in one worked example. |

### 2.4 Infrastructure (IN-EN)

| ID | Priority | Enhancement |
| --- | :-: | --- |
| IN-EN-01 | P0 | Choose a license and add a LICENSE file. `UNLICENSED` blocks reuse by any other product. |
| IN-EN-02 | P0 | Add a `files` field so the package doesn't publish `src/seed/data`, the specs or `.env.example`. Confirm the 4 twelve-digit numbers in the seed are placeholders, or remove them. |
| IN-EN-03 | P0 | Close roadmap 0.6b so the root launcher loads the package (fix the import path, call `patchEmitter`, declare `passport`). |
| IN-EN-04 | P1 | An OpenAPI document for `/infrastructure/api/v1`, served at `openapi.json` as customers and payments do. |
| IN-EN-05 | P1 | Real-account runs for the GCP and AWS adapters (roadmap 2.8–2.10 and the exit checks). These are the reason a product can trust it. |
| IN-EN-06 | P2 | Bucket service (phase 4) if any product needs storage through the accelerator. |
| IN-EN-07 | P2 | Make the local runtime (phase 8.9) a documented way to run one product's services on the company's own servers. |

### 2.5 Commerce (CM-EN)

Commerce is an application. These enhancements are about making its parts reusable, so it isn't a fourth accelerator.

| ID | Priority | Enhancement |
| --- | :-: | --- |
| CM-EN-01 | P0 | Replace the `nooblyjs-core@1.0.0` npm dependency (see X-EN-02). It's the source of the critical findings. |
| CM-EN-02 | P0 | Fix the 5 failing `seedService` tests, and add CI for the package (X-EN-01). |
| CM-EN-03 | P1 | Replace its own auth with core's `authservice`, as customers' roadmap already decided. |
| CM-EN-04 | P1 | Move its Stripe integration onto the payments accelerator, and its customer records onto the customers accelerator. Both exist for this. |
| CM-EN-05 | P2 | Split warehouse and delivery into their own packages if a second product needs them. |
| CM-EN-06 | P2 | Write a roadmap for the package. It has requirements in `.claude/spec/` but no phases or exit checks. |

### 2.6 Analytics (AN-EN)

| ID | Priority | Enhancement |
| --- | :-: | --- |
| AN-EN-01 | P0 | Decide whether analytics is an accelerator or should be removed. Today it's an empty package. |
| AN-EN-02 | P1 | If kept: write a PRD, define a `mount()` contract like the others, and fix its `start` script. |

## 3. Decisions this review needs from you

1. **The core dependency.** Commerce pins `nooblyjs-core@1.0.0` from npm, and it's the source of the critical findings. The local core repo is at 2.0.0. Should every accelerator move to the local core 2.x? That's the largest single fix, and it affects all of them.
2. **Infrastructure license.** Which license should Noobly Cloud use, given that other products will reuse it?
3. **Analytics.** Build it as an accelerator, or delete the folder?
4. **Git history.** Do you want the committed credentials purged from history (see the earlier security report)?
