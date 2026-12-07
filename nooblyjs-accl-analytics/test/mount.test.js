'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const express = require('express');
const analytics = require('../index');
const { memoryDataService } = require('./fixtures/dataService');

const savedEnv = { ...process.env };
test.afterEach(() => { process.env = { ...savedEnv }; });

async function start(options = {}) {
  const app = express();
  const emitter = new EventEmitter();
  const seen = [];
  emitter.on('analytics.events.recorded', (e) => seen.push(e));
  const an = await analytics.mount(app, emitter, null, { dataService: memoryDataService(), ...options });
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}${an.apiBase}`;
  return {
    an, base, seen,
    async close() { await an.shutdown(); await new Promise((r) => server.close(r)); },
  };
}

const json = (method, body, headers = {}) => ({
  method,
  headers: { 'content-type': 'application/json', ...headers },
  body: body === undefined ? undefined : JSON.stringify(body),
});

test('mount refuses a missing app, emitter or service registry', async () => {
  await assert.rejects(analytics.mount(null, new EventEmitter(), null, {}), /Express app/);
  await assert.rejects(analytics.mount(express(), null, null, {}), /EventEmitter/);
  await assert.rejects(analytics.mount(express(), new EventEmitter(), {}, {}), /ServiceRegistry/);
});

test('mount validates options before mounting anything', async () => {
  const app = express();
  await assert.rejects(analytics.mount(app, new EventEmitter(), null, { dataService: memoryDataService(), basePath: '/bad/' }), /basePath/);
  await assert.rejects(analytics.mount(app, new EventEmitter(), null, { dataService: memoryDataService(), containerPrefix: '1x' }), /containerPrefix/);
  await assert.rejects(analytics.mount(app, new EventEmitter(), null, { dataService: memoryDataService(), maxPropertyBytes: 10 }), /maxPropertyBytes/);
});

test('production refuses to start without both access keys', async () => {
  process.env.NODE_ENV = 'production';
  await assert.rejects(start({ writeKey: 'w' }), /readKey/);
  await assert.rejects(start({}), /writeKey/);
  const ok = await start({ writeKey: 'w', readKey: 'r' });
  await ok.close();
});

test('health answers without any key', async () => {
  const t = await start({ writeKey: 'w', readKey: 'r' });
  try {
    const res = await fetch(`${t.base}/health`);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).module, 'analytics');
  } finally { await t.close(); }
});

test('records a single event, a batch, and emits an event for each request', async () => {
  const t = await start();
  try {
    const one = await fetch(`${t.base}/events`, json('POST', { name: 'page.view', userId: 'u1' }));
    assert.equal(one.status, 202);
    assert.equal((await one.json()).accepted, 1);

    const batch = await fetch(`${t.base}/events`, json('POST', { events: [{ name: 'a.b' }, { name: 'a.c', properties: { phone: '1' } }] }));
    const body = await batch.json();
    assert.equal(body.accepted, 2);
    assert.deepEqual(body.droppedProperties, ['phone']);
    assert.equal(t.seen.length, 2);
  } finally { await t.close(); }
});

test('a batch with one bad event stores nothing', async () => {
  const t = await start();
  try {
    const res = await fetch(`${t.base}/events`, json('POST', { events: [{ name: 'good' }, { name: 'BAD NAME' }] }));
    assert.equal(res.status, 400);
    assert.match((await res.json()).error.message, /event 1/);
    const summary = await (await fetch(`${t.base}/summary`)).json();
    assert.equal(summary.total, 0);
  } finally { await t.close(); }
});

test('summary and top report what was recorded', async () => {
  const t = await start();
  try {
    await fetch(`${t.base}/events`, json('POST', { events: [{ name: 'page.view', userId: 'u1' }, { name: 'page.view', userId: 'u2' }, { name: 'signup' }] }));
    const from = new Date(Date.now() - 86400000).toISOString();
    const to = new Date(Date.now() + 86400000).toISOString();
    const s = await (await fetch(`${t.base}/summary?from=${from}&to=${to}`)).json();
    assert.equal(s.total, 3);
    assert.equal(s.uniquePeople, 2);
    const top = await (await fetch(`${t.base}/top?from=${from}&to=${to}&limit=1`)).json();
    assert.deepEqual(top.events, [{ name: 'page.view', count: 2 }]);
    const bad = await fetch(`${t.base}/summary?from=${to}&to=${from}`);
    assert.equal(bad.status, 400);
  } finally { await t.close(); }
});

test('when keys are set, writes need the write key and reads need the read key', async () => {
  const t = await start({ writeKey: 'write-secret', readKey: 'read-secret' });
  try {
    assert.equal((await fetch(`${t.base}/events`, json('POST', { name: 'a' }))).status, 401);
    assert.equal((await fetch(`${t.base}/events`, json('POST', { name: 'a' }, { 'x-write-key': 'wrong' }))).status, 401);
    assert.equal((await fetch(`${t.base}/events`, json('POST', { name: 'a' }, { 'x-write-key': 'write-secret' }))).status, 202);
    assert.equal((await fetch(`${t.base}/summary`)).status, 401);
    assert.equal((await fetch(`${t.base}/summary`, { headers: { 'x-read-key': 'write-secret' } })).status, 401, 'write key is not a read key');
    assert.equal((await fetch(`${t.base}/summary`, { headers: { 'x-read-key': 'read-secret' } })).status, 200);
  } finally { await t.close(); }
});

test('shutdown is idempotent', async () => {
  const t = await start();
  await t.an.shutdown();
  await t.an.shutdown();
  await t.close();
});
