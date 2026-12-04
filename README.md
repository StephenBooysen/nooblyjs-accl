# nooblyjs-accelerators

A monorepo of NooblyJS accelerators (library packages that a host app mounts) and the apps that use them.
Status as of 2026-12-04; each package's roadmap has the detail.

| Folder | Package | What it is | Status | Roadmap |
| --- | --- | --- | --- | --- |
| `nooblyjs-accel-customers` | `nooblyjs-accel-customers` 0.3.0 | Customers, marketing and (planned) contact centre | Phases 0–2 done; Phase 3 scaffold | [`.claude/spec/customer-accelerator-roadmap.md`](.claude/spec/customer-accelerator-roadmap.md) |
| `nooblyjs-accel-payments` | `nooblyjs-accel-payments` 0.1.0 | Billing, invoices, cards, dunning, refunds, Stripe | Phases 0–2 done; Phase 3 built, Stripe exit check open | [`payments-roadmap.md`](nooblyjs-accel-payments/.claude/steering/payments-roadmap.md) |
| `nooblyjs-accl-infrastructure` | `nooblyjs-accelerator-infrastructure` 0.2.0 | Noobly Cloud: VMs, apps from Git, local servers, platform hosting | Phases 0, 1, 6, 8.9 done; 2–3 and 8 partly built on the mock cloud | [`.claude/steering/infrastructure-roadmap.md`](.claude/steering/infrastructure-roadmap.md) |
| `nooblyjs-accel-commerce` | `nooblyjs-apps-commerce` 1.0.0 | Example e-commerce, warehouse and delivery app | Application, not an accelerator; no roadmap here | [README](nooblyjs-accel-commerce/README.md) |
| `nooblyjs-accel-analytics` | `nooblyjs-accel-analytics` 0.1.0 | Product analytics: record events, summarise by day and by event, privacy filtering | 0.1.0 built; 23 tests; PRD and roadmap in `.claude/steering/` | [`analytics-roadmap.md`](nooblyjs-accel-analytics/.claude/steering/analytics-roadmap.md) |

**Production readiness (2026-12-04):** none of the accelerators is production ready yet. The
[production-readiness review](.claude/spec/production-readiness-review.md) measures each one against nine gates, lists
two payments webhook defects to fix first, and adds a production phase (IDs `*-PR-*`) to every roadmap.

To build an application that uses core and these accelerators (for example a blog with readers, memberships and
analytics), read [`BUILDING-APPS.md`](BUILDING-APPS.md).

Shared docs live in `.claude/`: the steering index is [`.claude/steering/index.md`](.claude/steering/index.md), the
spec index is [`.claude/spec/index.md`](.claude/spec/index.md).

## Setup

```bash
npm install                 # postinstall runs scripts/run-all.js install (accelerators in the `nooblyjs-accel-*` folders)
npm test                    # runs each accelerator's `test` script
```

`nooblyjs-core` is a sibling repo and is expected at `../nooblyjs-core` (the root `package.json` uses `file:../nooblyjs-core`;
the accelerators use `file:../../nooblyjs-core` from their own folders). The accelerators are plain npm packages, so each
one can also be installed on its own (`npm test` inside its folder).

## Running the apps

- **Noobly Cloud on its own:** `cd nooblyjs-accl-infrastructure && npm start`, then open http://localhost:11008/infrastructure.
- **Root launcher:** `node app.js` (port 3003). It is not runnable yet: it imports the infrastructure package by a name that
  does not resolve from the root, and it does not declare `passport`. See the open item 0.6b in the infrastructure roadmap.
- **Commerce app:** `cd nooblyjs-accel-commerce && npm start` (port 3003).

## Known issues (2026-12-04)

- `nooblyjs-accel-commerce/data/google-oauth-config.json` and `data/users.json` are tracked in git. The first holds a
  Google OAuth client secret and the second a password hash. Rotate the secret, move both files out of git, and decide
  whether the history needs rewriting.
- `scripts/run-all.js` only picks up folders named `nooblyjs-accel-*`, so `nooblyjs-accl-infrastructure` is skipped by
  `npm test`, `npm start` and the other scripts.
- Root `app.js` defines `patchEmitter` but never calls it, and imports the infrastructure package by the wrong path.
- The root `package.json` requires `passport` without declaring it.
- The customers package has no CI configuration.
- Payments: a webhook stored but not yet processed when the process stops is never processed, and a webhook that fails
  processing is never retried (PY-PR-01, PY-PR-02).
- Payments and analytics fall back to the in-memory store with `NODE_ENV=production`, and customers has no production
  checks at all (X-PR-01).

## Tests

| Package | Command | Result on 2026-12-04 |
| --- | --- | --- |
| customers | `npx jest` | 243 of 243 pass |
| payments | `npm test` (Express 5 and 4) | 28 pass, 1 skipped (the Stripe sandbox test) |
| infrastructure | `npm test` (Express 5 and 4) | 261 pass, 4 skipped, 0 fail, on each major |
