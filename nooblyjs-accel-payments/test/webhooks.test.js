// Webhooks that survive a stopped process and a failing handler (production-readiness review PY-PR-01, PY-PR-02; roadmap
// Phase 8a). An event stored but never applied is applied at the next start; a redelivery of it is applied, not called a
// duplicate; a failed attempt is retried on a backoff and flagged after the last; finance can replay it.
// Every invoice here waits on 3-D Secure, so the provider's charge.succeeded webhook is what pays it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startHost, saveCard, testRegistry, HOUR } from './fixtures/host.js';
import { ProviderError } from '../src/shared/errors.js';
import { hashOf } from '../src/shared/runtime.js';

const MINUTE = 60 * 1000;
const START = '2026-06-01T00:00:00.000Z';
const iso = (ms) => new Date(ms).toISOString();

async function waitingInvoice(t, ref) {
  const account = await t.pay.payments.ensureAccount({ externalRef: ref, name: `${ref} Co`, email: `owner@${ref}.test` });
  await saveCard(t, account.id, '4000002760003184');
  const invoice = await t.pay.billing.createInvoice({ accountId: account.id, lines: [{ description: 'June', amount: 2500 }] });
  const payment = t.pay.payments.listPayments((p) => p.invoiceId === invoice.id)[0];
  assert.equal(payment.status, 'requires_action');
  return { account, invoice, payment };
}

/** The provider's event, as it would redeliver it (the same id), signed for the mock provider's endpoint. */
async function deliver(t, event) {
  const body = JSON.stringify({ created: Math.floor(t.clock.now() / 1000), ...event });
  return t.post('/admin/payments/p/webhooks/mock', { roles: '', body, headers: { 'content-type': 'application/json', ...t.pay.mock.sign(body) } });
}

const succeeded = (t) => t.pay.payments.listWebhooks((w) => w.type === 'charge.succeeded');

test('PY-PR-01 an event stored when the process stops is applied once at the next start; its redelivery is then a duplicate', async () => {
  const registry = testRegistry();
  const first = await startHost({ registry, start: START });
  const { account, invoice, payment } = await waitingInvoice(first, 'ws-crash');
  // The cardholder confirms; the provider sends charge.succeeded; the process stops while it applies it.
  const realGet = first.pay.mock.charges.get;
  first.pay.mock.charges.get = () => new Promise(() => {});
  await first.pay.mock.completeAction(payment.providerRef);
  const [stored] = succeeded(first);
  assert.equal(stored.status, 'pending');
  assert.equal(first.pay.billing.getInvoice(invoice.id).status, 'open');
  await first.abandon();
  first.pay.mock.charges.get = realGet;

  const second = await startHost({ registry, clock: first.clock, provider: first.pay.mock });
  try {
    await second.pay.idle();
    assert.equal(second.pay.billing.getInvoice(invoice.id).status, 'paid');
    const hook = second.pay.payments.getWebhook(stored.id);
    assert.deepEqual([hook.status, hook.attempts, hook.result], ['processed', 1, 'payment-succeeded']);
    assert.equal(second.pay.payments.listPayments((p) => p.invoiceId === invoice.id && p.status === 'succeeded').length, 1);
    assert.equal(second.pay.payments.ledger.balances({ accountId: account.id }).cash, 2500);
    const again = await deliver(second, { id: stored.eventId, type: 'charge.succeeded', data: { chargeRef: payment.providerRef } });
    assert.deepEqual([again.status, again.json.duplicate], [200, true]);
    await second.pay.idle();
    assert.equal(second.pay.payments.getWebhook(stored.id).attempts, 1, 'applied once');
    assert.deepEqual(second.pay.payments.ledger.unbalanced(), []);
  } finally {
    await second.close();
  }
});

test('PY-PR-01 an event stored without its body by an earlier version is flagged at start, and applied when the provider resends it', async () => {
  const registry = testRegistry();
  const first = await startHost({ registry, start: START });
  const { invoice, payment } = await waitingInvoice(first, 'ws-legacy');
  await first.close();
  // The provider has the payment as succeeded; the earlier version stored the event without applying it.
  await first.pay.mock.completeAction(payment.providerRef);
  const eventId = 'evt_legacy_1';
  const id = `wh_${hashOf(`mock:${eventId}`).slice(0, 32)}`;
  await registry.data.addWithKey('pay_webhooks', id, { id, provider: 'mock', eventId, type: 'charge.succeeded', receivedAt: START, processedAt: null, result: null, version: 1, createdAt: START, updatedAt: START });

  const second = await startHost({ registry, clock: first.clock, provider: first.pay.mock });
  try {
    await second.pay.idle();
    const flagged = second.pay.payments.getWebhook(id);
    assert.deepEqual([flagged.status, flagged.replayable], ['failed', false]);
    const issue = second.pay.payments.listIssues((i) => i.kind === 'webhook_failed')[0];
    assert.equal(issue.status, 'open');
    assert.match(issue.message, /Resend it from the provider's dashboard/);
    assert.equal((await second.post(`/admin/payments/api/v1/webhooks/${id}:replay`, { roles: 'finance', body: {} })).status, 409, 'nothing to replay');
    // The provider resends it: not a duplicate, because it was never applied.
    const resent = await deliver(second, { id: eventId, type: 'charge.succeeded', data: { chargeRef: payment.providerRef } });
    assert.deepEqual([resent.json.duplicate, resent.json.redelivered], [false, true]);
    await second.pay.idle();
    assert.equal(second.pay.billing.getInvoice(invoice.id).status, 'paid');
    assert.equal(second.pay.payments.getWebhook(id).status, 'processed');
    assert.equal(second.pay.payments.listIssues((i) => i.id === issue.id)[0].status, 'resolved');
  } finally {
    await second.close();
  }
});

test('PY-PR-02 a failed event is retried at 1 and then 5 minutes, and applied when the cause clears', async () => {
  const t = await startHost({ start: START });
  try {
    const { invoice, payment } = await waitingInvoice(t, 'ws-retry');
    const realGet = t.pay.mock.charges.get;
    let failures = 2;
    t.pay.mock.charges.get = async (ref) => {
      if (failures > 0) { failures -= 1; throw new ProviderError('unavailable'); }
      return realGet(ref);
    };
    await t.pay.mock.completeAction(payment.providerRef);
    await t.pay.idle();
    let [hook] = succeeded(t);
    const t0 = Date.parse(START);
    assert.deepEqual([hook.status, hook.attempts, hook.nextAttemptAt], ['retrying', 1, iso(t0 + MINUTE)]);
    assert.equal(t.pay.billing.getInvoice(invoice.id).status, 'open');
    t.clock.advance(30 * 1000);
    await t.pay.tick();
    assert.equal(t.pay.payments.getWebhook(hook.id).attempts, 1, 'not before it is due');
    t.clock.advance(30 * 1000);
    await t.pay.tick();
    hook = t.pay.payments.getWebhook(hook.id);
    assert.deepEqual([hook.status, hook.attempts, hook.nextAttemptAt], ['retrying', 2, iso(t0 + 6 * MINUTE)]);
    t.clock.advance(5 * MINUTE);
    await t.pay.tick();
    hook = t.pay.payments.getWebhook(hook.id);
    assert.deepEqual([hook.status, hook.attempts, hook.nextAttemptAt, hook.lastError], ['processed', 3, null, null]);
    assert.equal(t.pay.billing.getInvoice(invoice.id).status, 'paid');
    assert.equal(t.pay.payments.listIssues((i) => i.kind === 'webhook_failed').length, 0);
  } finally {
    await t.close();
  }
});

test('PY-PR-02 after the last retry the event is failed and flagged; finance replays it once the cause is fixed', async () => {
  const t = await startHost({ start: START });
  try {
    const { invoice, payment } = await waitingInvoice(t, 'ws-exhaust');
    const realGet = t.pay.mock.charges.get;
    t.pay.mock.charges.get = async () => { throw new ProviderError('unavailable'); };
    await t.pay.mock.completeAction(payment.providerRef);
    await t.pay.idle();
    for (const wait of [MINUTE, 5 * MINUTE, 30 * MINUTE, 2 * HOUR, 12 * HOUR]) {
      t.clock.advance(wait);
      await t.pay.tick();
    }
    const [hook] = succeeded(t);
    assert.deepEqual([hook.status, hook.attempts, hook.nextAttemptAt], ['failed', 6, null]);
    t.clock.advance(HOUR);
    await t.pay.tick();
    assert.equal(t.pay.payments.getWebhook(hook.id).attempts, 6, 'no automatic attempt after the last');
    const issue = t.pay.payments.listIssues((i) => i.kind === 'webhook_failed')[0];
    assert.deepEqual([issue.status, issue.ref], ['open', { type: 'webhook', id: hook.id }]);
    assert.ok(t.seen.some((e) => e.type === 'pay.reconciliation.issue' && e.data.kind === 'webhook_failed'));
    // The list says failed (the old screen called it processed), and never shows the stored event.
    const listed = await t.get('/admin/payments/api/v1/webhooks', { roles: 'readonly' });
    const row = listed.json.items.find((w) => w.id === hook.id);
    assert.deepEqual([row.status, row.replayable, row.event], ['failed', true, undefined]);
    // Support may not replay; finance may, once the provider answers again.
    assert.equal((await t.post(`/admin/payments/api/v1/webhooks/${hook.id}:replay`, { roles: 'support', body: {} })).status, 403);
    assert.equal((await t.post(`/admin/payments/api/v1/webhooks/${hook.id}:frob`, { roles: 'finance', body: {} })).status, 404);
    t.pay.mock.charges.get = realGet;
    const replayed = await t.post(`/admin/payments/api/v1/webhooks/${hook.id}:replay`, { roles: 'finance', body: {} });
    assert.equal(replayed.status, 200);
    assert.deepEqual([replayed.json.status, replayed.json.attempts, replayed.json.result], ['processed', 7, 'payment-succeeded']);
    assert.equal(t.pay.billing.getInvoice(invoice.id).status, 'paid');
    assert.equal(t.pay.payments.listIssues((i) => i.id === issue.id)[0].status, 'resolved');
    assert.equal(t.pay.audit.list({ action: 'webhook.replayed' }).length, 1);
    assert.deepEqual(t.pay.payments.ledger.unbalanced(), []);
  } finally {
    await t.close();
  }
});

test('Applying an event again opens no second issue: a replayed dispute stays one dispute', async () => {
  const t = await startHost({ start: START });
  try {
    const a = await t.pay.payments.ensureAccount({ externalRef: 'ws-dispute', name: 'Dispute Co', email: 'owner@dispute.test' });
    await saveCard(t, a.id);
    const inv = await t.pay.billing.createInvoice({ accountId: a.id, lines: [{ description: 'June', amount: 900 }] });
    const payment = t.pay.payments.listPayments((p) => p.invoiceId === inv.id && p.status === 'succeeded')[0];
    await t.pay.mock.dispute(payment.providerRef);
    await t.pay.idle();
    const [hook] = t.pay.payments.listWebhooks((w) => w.type === 'dispute.created');
    assert.equal(hook.status, 'processed');
    const replayed = await t.post(`/admin/payments/api/v1/webhooks/${hook.id}:replay`, { roles: 'admin', body: {} });
    assert.equal(replayed.json.status, 'processed');
    assert.equal(t.pay.payments.listIssues((i) => i.kind === 'dispute').length, 1);
  } finally {
    await t.close();
  }
});
