# Building an application with NooblyJS Core and the accelerators

This guide is for a developer who builds an application on NooblyJS Core and adds the accelerators for the parts that
every product needs: customers, payments and analytics. The worked example is a **blogging platform** with readers,
paid memberships and post analytics. The example code was run against the repo as it is today. A runnable copy is
described at the end.

For what each accelerator is and its status, see the [root README](README.md).

## 1. The pieces

| Piece | Role in the application | Module format | Status |
| --- | --- | --- | --- |
| **nooblyjs-core** | The service registry: data, cache, logging, queues, measuring, events. Your app's foundation. | CommonJS, ESM wrapper | 2.x in the sibling repo (`../nooblyjs-core`). npm publishes 1.0.10. See section 2. |
| **nooblyjs-accel-customers** 0.3.0 | Customer records, identities, consent, marketing, support. | CommonJS | Phases 0–2 done |
| **nooblyjs-accel-payments** 0.1.0 | Accounts, cards, invoices, subscriptions, refunds, dunning, Stripe. | **ESM only** | Phases 0–2 done; Stripe exit check open |
| **nooblyjs-accel-analytics** 0.1.0 | Product events: record, summarise, daily and hourly counts. | CommonJS | 0.1.0 built |
| **nooblyjs-accl-infrastructure** | Noobly Cloud: hosting your app. Not needed to build one. | ESM | Alpha |

Each accelerator is a library. It **mounts** routes and screens on your Express app and never listens on a port. Your
app listens once.

## 2. Set up the dependencies first

Core 2.x is not on npm yet. Until it is published, link the sibling repo into your app, and install the accelerators
from their folders:

```bash
mkdir blog && cd blog
npm init -y
npm install express \
  ../nooblyjs-core \
  ../nooblyjs-accl/nooblyjs-accel-customers \
  ../nooblyjs-accl/nooblyjs-accel-payments \
  ../nooblyjs-accl/nooblyjs-accel-analytics
```

Then set `"type": "module"` in `package.json`, because payments is ESM and the example uses `import`.

**One core for the whole app.** Every accelerator receives the registry as an argument and never creates its own, so
you must create it once in your app. Do not create it inside a package's folder, and do not let each accelerator install
its own copy of core. Check with `npm ls nooblyjs-core`; there should be one version.

Node 22.12 or later is required.

## 3. Start the app in the right order

1. Create the Express app and the shared `EventEmitter`.
2. `initialize()` the core registry once, with the app and the emitter.
3. Mount each accelerator with the same app, emitter and registry.
4. Mount payments **before** any JSON body parser on its webhook path, because provider webhooks are verified on the raw body.
5. Start listening.
6. On exit, call each accelerator's `shutdown()` (each is idempotent).

Every accelerator uses the same emitter, so one listener can see events from all of them, such as `customer.created`.

## 4. The blogging platform

### Folder layout

```
blog/
  package.json      "type": "module"; dependencies from section 2
  server.mjs        mounts core and the accelerators, and holds the blog's own routes
  .env              secrets (never commit it)
```

### `server.mjs`

This is the example that was run. It uses a memory store and the mock payment provider, so it works offline.

```js
import express from 'express';
import { EventEmitter } from 'node:events';
import core from 'nooblyjs-core';
import customers from 'nooblyjs-accel-customers';
import analytics from 'nooblyjs-accel-analytics';
import { mount as mountPayments } from 'nooblyjs-accel-payments';

const app = express();
const eventEmitter = new EventEmitter();
core.initialize(app, eventEmitter);

// Customers: readers and newsletter consent.
const cx = await customers.mount(app, eventEmitter, core, {
  modules: ['customer', 'marketing'],          // marketing needs customer
  basePath: '/applications',                   // → /applications/customer/api/v1/...
  containerPrefix: 'cx',
  providers: { data: { type: 'memory' }, cache: { type: 'memory' } },
});

// Payments: memberships. It takes the customers mount so it can send receipts by email.
const pay = await mountPayments(app, eventEmitter, core, {
  modules: ['payments', 'billing'],
  basePath: '/admin',
  express,                                     // the host's express module, required
  provider: { type: 'mock' },                  // 'stripe' in production (see section 6)
  currency: 'USD',
  brand: 'Example Blog',
  publicUrl: 'http://127.0.0.1:3100',
  customers: cx,
  signingSecret: process.env.PAY_SIGNING_SECRET ?? 'dev-only-signing-secret-1234',
  auth: { roleResolver: () => ['admin'] },     // replace with your sign-in
});

// Analytics: post views and other product events.
const an = await analytics.mount(app, eventEmitter, core, {
  basePath: '/analytics',                      // → /analytics/api/v1/...
  containerPrefix: 'blog',
  writeKey: process.env.ANALYTICS_WRITE_KEY ?? 'w-key',
  readKey: process.env.ANALYTICS_READ_KEY ?? 'r-key',
});

// The blog's own routes. Payments and analytics are already mounted, so their JSON parsing is separate.
app.use(express.json());
const posts = [{ slug: 'hello', title: 'Hello', body: 'First post' }];

app.get('/posts/:slug', (req, res) => {
  const post = posts.find((p) => p.slug === req.params.slug);
  if (!post) return res.status(404).json({ error: 'not_found' });
  // Record the view on the server. analytics has no in-process record call, so this posts to its API.
  fetch('http://127.0.0.1:3100/analytics/api/v1/events', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-write-key': process.env.ANALYTICS_WRITE_KEY ?? 'w-key' },
    body: JSON.stringify({ name: 'post.viewed', userId: req.query.reader ?? null, properties: { slug: post.slug } }),
  }).catch(() => {});
  res.json(post);
});

app.post('/readers', async (req, res, next) => {
  try {
    const reader = await cx.customer.create({
      name: { given: req.body.name },
      emails: [{ address: req.body.email, isPrimary: true }],
    });
    res.status(201).json({ id: reader.id });
  } catch (err) {
    next(err);
  }
});

app.use((err, req, res, _next) =>
  res.status(err.status || err.statusCode || 500).json({ error: err.code || 'error', message: err.message }));

const server = app.listen(3100, () => console.log('blog on http://127.0.0.1:3100'));

process.on('SIGTERM', async () => {
  await an.shutdown();
  await pay.shutdown();
  await cx.shutdown();
  server.close();
});
```

Run it with `node server.mjs`. The `.env` file can set `ANALYTICS_WRITE_KEY`, `ANALYTICS_READ_KEY` and
`PAY_SIGNING_SECRET`.

### Try it

```bash
# A reader signs up (creates a customer record)
curl -X POST http://127.0.0.1:3100/readers -H 'content-type: application/json' \
  -d '{"email":"ana@example.com","name":"Ana"}'
# → {"id":"…"}

# Read a post (records a post.viewed event)
curl http://127.0.0.1:3100/posts/hello

# Count the views for today, per day (reads the analytics daily series from core)
curl "http://127.0.0.1:3100/analytics/api/v1/series?from=2026-12-01T00:00:00Z&to=2026-12-31T00:00:00Z" \
  -H 'x-read-key: r-key'
# → {"supported":true,"bucket":"day","buckets":[{"start":"2026-12-04T00:00:00.000Z","count":2,…}],…}

# The payments API is up
curl -i http://127.0.0.1:3100/admin/payments/api/v1/accounts
```

In the run that produced this guide, the two post views showed as 2 in the daily series and 2 in the summary. The run
imported the packages by their folder paths rather than by package name, so run `npm install` as in section 2 first.

## 5. How each accelerator fits the blog

**Customers: readers.** `cx.customer` is the in-process API: `create`, `get`, `update`, `lookup`, `upsertByIdentity(identity, profile)`,
`recordConsent`, `canContact(customerId, request)`. Use `upsertByIdentity` for sign-up from a social login, with
`identity: { namespace, value }`, so one person does not become two customers. Check `canContact` before a newsletter send. The module UIs are at
`/applications/customer/` and `/applications/marketing/`. Its REST API is documented in
[the customers README](nooblyjs-accel-customers/README.md) and served as OpenAPI.

**Payments: memberships.** `pay.payments` and `pay.billing` hold the in-process APIs. Accounts are where a reader's
payment details and subscriptions live. Link a reader to an account by `externalRef`, which should be your reader's id.
Every money-moving request must send an `Idempotency-Key` header, so a retry does not charge twice. The operator screens
are at `/admin/payments/` and `/admin/billing/`. Payments routes need the sign-in your `auth.roleResolver` provides, and
`pay.publicPaths` (webhooks, hosted checkout, card components) must stay open without a sign-in. See the
[payments README](nooblyjs-accel-payments/README.md).

**Analytics: post views.** Record events with `POST /analytics/api/v1/events` and the write key. The analytics mount does
not expose an in-process record call, so post from the server, as the example does. Read counts with the
`summary`, `top`, `series` and `metrics` routes and the read key. Event properties named like personal data (email,
phone, token, card, address and similar) are removed before storage, and the response tells you which were dropped.
Do not send raw personal data in properties at all.

**Core: everything else.** The blog's own data (posts, comments) can use `core.dataService(...)`. Use a separate
container name, since the accelerators use their own prefixes (`cx_`, `pay_` and `an_` by default). Use `core.logger`
for logs, and the same `eventEmitter` for your own domain events.

## 6. Before production

| Item | What to do |
| --- | --- |
| Payments provider | Set `provider: { type: 'stripe', secretKey, publishableKey, webhookSecret }`. The mock provider is refused when `NODE_ENV=production`. The Stripe exit check is still open (see the payments roadmap). |
| Secrets | Set `PAY_SIGNING_SECRET` (16+ characters, required in production), `ANALYTICS_WRITE_KEY` and `ANALYTICS_READ_KEY` (required in production), and the Stripe keys. Keep them out of git. |
| Sign-in | Replace `roleResolver: () => ['admin']` with your real sign-in. Payments and customers both check roles through it. |
| Storage | Customers is wired only to the memory store today (CU-EN-02). Payments and analytics record data through core's data service, so set a persistent `data` provider for them. Analytics' core counts are in memory and reset on restart (MS-AN-04). |
| Rate limits | Analytics' event API has no rate limit yet (AN-FR-11, planned). Put your limiter in front of `POST /analytics/api/v1/events`. |
| Security headers | Core's CSP applies to the app. Payments' screens and components avoid inline styles and scripts, so they run under it. |
| Shutdown | Call every `shutdown()` on exit, as in the example. |

## 7. Known gaps when you build on this today

- **Core version.** The accelerators are built on core 2.x. npm publishes 1.0.10. Build from the sibling repo until 2.x is published.
- **Copies of core.** Each accelerator's `node_modules` can hold its own copy of core, from when it was installed. A copy
  made before a change does not have it: a host that created its registry from one of those copies got an
  "unsupported" answer for the analytics series. Use one copy, as section 2 says. Fixing the packages so they never
  install their own copy is an open item.
- **Customers storage** is memory only, and payments' Stripe path is not yet verified against a sandbox.
- **Analytics** counts reset on restart and back-dated events count on the day they are loaded (core MS-AN-04 and MS-AN-05).
- **Mixed module formats.** Payments is ESM; customers and analytics are CommonJS. An ESM host loads all three with
  `import`, as above. A CommonJS host can load payments with `await import('nooblyjs-accel-payments')`.

## 8. Running the example

The example has no separate repo yet. To run it, create the folder from section 2, add `server.mjs` from section 4, and
run `node server.mjs`. The same calls were run before this guide was written, with the packages imported by folder path.

Next steps for the repo, if you want a runnable copy here: add the example as `examples/blog/` with its own `package.json`,
and add a test that starts it and runs the four requests in "Try it".

## Related documents

- [Root README](README.md): the monorepo, its packages and their status.
- [Customers README](nooblyjs-accel-customers/README.md) and [payments README](nooblyjs-accel-payments/README.md): mount options and APIs.
- [Analytics README](nooblyjs-accel-analytics/README.md): options, the events API, and privacy rules.
- [Core product requirements](../nooblyjs-core/.claude/steering/Product%20Requirements.md): the measuring needs analytics raised (MS-AN-01 to 06).
