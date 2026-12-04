'use strict';

// Integration with nooblyjs-core: the measuring service, the registry, and reconciliation of
// stored events with core's own counters.

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const express = require('express');
const core = require('nooblyjs-core');
const analytics = require('../index');
const { createMetrics, TOTAL } = require('../src/metrics');
const { memoryDataService } = require('./fixtures/dataService');

function registry() {
  const app = express();
  const emitter = new EventEmitter();
  core.initialize(app, emitter);
  return { app, emitter, core };
}

const window = () => ({ from: new Date(Date.now() - 3600_000).toISOString(), to: new Date(Date.now() + 3600_000).toISOString() });

async function serve(app) {
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) };
}

test('core totals reconcile with the stored records and the summary', async () => {
  const { app, emitter } = registry();
  const an = await analytics.mount(app, emitter, core, { basePath: '/analytics', dataService: memoryDataService() });
  const srv = await serve(app);
  try {
    const events = [
      { name: 'page.view', userId: 'u1' }, { name: 'page.view', userId: 'u2' },
      { name: 'order.paid', userId: 'u1' }, { name: 'signup' },
    ];
    const res = await fetch(`${srv.base}/analytics/api/v1/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ events }) });
    assert.equal(res.status, 202);

    const w = window();
    const summary = await (await fetch(`${srv.base}/analytics/api/v1/summary?from=${w.from}&to=${w.to}`)).json();
    const metrics = await (await fetch(`${srv.base}/analytics/api/v1/metrics?from=${w.from}&to=${w.to}`)).json();

    assert.equal(metrics.source, 'nooblyjs-core measuring');
    assert.equal(metrics.provider, 'default');
    const byName = Object.fromEntries(metrics.metrics.map((m) => [m.name, m.total]));
    assert.equal(byName[TOTAL], summary.total, 'analytics.events equals the stored total');
    for (const { name, count } of summary.byEvent) {
      assert.equal(byName[`analytics.event.${name}`], count, `per-event counter for ${name} equals the stored count`);
    }
  } finally {
    await an.shutdown();
    await srv.close();
  }
});

test('the registry is used when no measuring service is passed', async () => {
  const { app, emitter } = registry();
  const an = await analytics.mount(app, emitter, core, { dataService: memoryDataService() });
  assert.equal(an.metrics.enabled, true);
  assert.equal(an.metrics.provider, 'default');
  await an.shutdown();
});

test('metrics:false keeps core out entirely, and /metrics says so', async () => {
  const { app, emitter } = registry();
  const an = await analytics.mount(app, emitter, core, { metrics: false, dataService: memoryDataService() });
  assert.equal(an.metrics.enabled, false);
  const srv = await serve(app);
  try {
    const res = await fetch(`${srv.base}/analytics/api/v1/metrics`);
    assert.equal(res.status, 404);
  } finally {
    await an.shutdown();
    await srv.close();
  }
});

test('the remote api provider is written to with increment and reported as write-only', async () => {
  const calls = [];
  const remote = { increment: async (name, value) => { calls.push([name, value]); } };
  const metrics = createMetrics({ measuring: remote });
  await metrics.recordEvents([{ name: 'a.b' }]);
  assert.deepEqual(calls, [[TOTAL, 1], ['analytics.event.a.b', 1]]);
  assert.equal(metrics.provider, 'api');
  assert.equal(metrics.totals(window()).supported, false);
});

test('per-event counters stop at maxNames and share one overflow counter', async () => {
  const seen = [];
  const measuring = { add: (name) => seen.push(name) };
  const metrics = createMetrics({ measuring, maxNames: 2 });
  await metrics.recordEvents([{ name: 'a' }, { name: 'b' }, { name: 'c' }, { name: 'd' }]);
  assert.ok(seen.includes('analytics.event.a'));
  assert.ok(seen.includes('analytics.event.b'));
  assert.ok(!seen.includes('analytics.event.c'));
  assert.equal(seen.filter((n) => n === 'analytics.event._other').length, 2);
});

test('a failing metrics service does not lose events', async () => {
  const { app, emitter } = registry();
  const failures = [];
  emitter.on('analytics.metrics.failed', (e) => failures.push(e));
  const broken = { add() { throw new Error('metrics down'); } };
  const data = memoryDataService();
  const an = await analytics.mount(app, emitter, null, { dataService: data, measuring: broken });
  const srv = await serve(app);
  try {
    const res = await fetch(`${srv.base}/analytics/api/v1/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'kept' }) });
    assert.equal(res.status, 202);
    assert.equal((await an.store.all()).length, 1, 'the event is stored');
    assert.ok(failures.length >= 1, 'the failure is emitted');
  } finally {
    await an.shutdown();
    await srv.close();
  }
});
