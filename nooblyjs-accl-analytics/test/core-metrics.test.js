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

let prefixSeq = 0;
const uniquePrefix = () => `ct${++prefixSeq}`;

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
  const an = await analytics.mount(app, emitter, core, { containerPrefix: uniquePrefix(), dataService: memoryDataService() });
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

test('the core daily series reconciles with the stored daily counts for events recorded now', async () => {
  const { app, emitter } = registry();
  const an = await analytics.mount(app, emitter, core, { containerPrefix: uniquePrefix(), dataService: memoryDataService() });
  const srv = await serve(app);
  try {
    await fetch(`${srv.base}/analytics/api/v1/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ events: [{ name: 'a' }, { name: 'b' }, { name: 'a' }] }) });
    const w = window();
    const summary = await (await fetch(`${srv.base}/analytics/api/v1/summary?from=${w.from}&to=${w.to}`)).json();
    const series = await (await fetch(`${srv.base}/analytics/api/v1/series?from=${w.from}&to=${w.to}`)).json();

    assert.equal(series.source, 'nooblyjs-core measuring');
    assert.equal(series.supported, true);
    assert.equal(series.bucket, 'day');
    const coreTotal = series.buckets.reduce((n, b) => n + b.count, 0);
    assert.equal(coreTotal, summary.total, 'core series total equals the stored total');
    assert.deepEqual(series.buckets.map((b) => [b.start.slice(0, 10), b.count]), summary.byDay.map((d) => [d.day, d.count]));
  } finally {
    await an.shutdown();
    await srv.close();
  }
});

test('the series accepts bucket=hour and rejects unknown buckets', async () => {
  const { app, emitter } = registry();
  const an = await analytics.mount(app, emitter, core, { containerPrefix: uniquePrefix(), dataService: memoryDataService() });
  const srv = await serve(app);
  try {
    await fetch(`${srv.base}/analytics/api/v1/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'x' }) });
    const w = window();
    const hourly = await (await fetch(`${srv.base}/analytics/api/v1/series?from=${w.from}&to=${w.to}&bucket=hour`)).json();
    assert.equal(hourly.bucket, 'hour');
    assert.equal(hourly.buckets.reduce((n, b) => n + b.count, 0), 1);
    const bad = await fetch(`${srv.base}/analytics/api/v1/series?from=${w.from}&to=${w.to}&bucket=week`);
    assert.equal(bad.status, 400);
  } finally {
    await an.shutdown();
    await srv.close();
  }
});

test('series is reported as unsupported for the write-only api provider, and 404 with metrics off', async () => {
  const remote = { increment: async () => {} };
  const metrics = createMetrics({ measuring: remote });
  assert.equal(metrics.series(window()).supported, false);

  const { app, emitter } = registry();
  const an = await analytics.mount(app, emitter, core, { metrics: false, dataService: memoryDataService() });
  const srv = await serve(app);
  try {
    assert.equal((await fetch(`${srv.base}/analytics/api/v1/series`)).status, 404);
  } finally {
    await an.shutdown();
    await srv.close();
  }
});

test('two mounts on one registry keep separate core counters', async () => {
  const { app, emitter } = registry();
  const a = await analytics.mount(app, emitter, core, { containerPrefix: uniquePrefix(), dataService: memoryDataService(), basePath: '/analytics-a' });
  const b = await analytics.mount(app, emitter, core, { containerPrefix: uniquePrefix(), dataService: memoryDataService(), basePath: '/analytics-b' });
  const srv = await serve(app);
  try {
    const post = (base, body) => fetch(`${srv.base}${base}/api/v1/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    await post('/analytics-a', { events: [{ name: 'x' }, { name: 'x' }] });
    await post('/analytics-b', { name: 'x' });
    const w = window();
    const countA = (await (await fetch(`${srv.base}/analytics-a/api/v1/metrics?from=${w.from}&to=${w.to}`)).json()).metrics.find((m) => m.name === 'analytics.events').total;
    const countB = (await (await fetch(`${srv.base}/analytics-b/api/v1/metrics?from=${w.from}&to=${w.to}`)).json()).metrics.find((m) => m.name === 'analytics.events').total;
    assert.equal(countA, 2);
    assert.equal(countB, 1);
  } finally {
    await a.shutdown();
    await b.shutdown();
    await srv.close();
  }
});
