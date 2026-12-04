'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseWindow, summarise, topEvents } = require('../src/query');

const NOW = Date.parse('2026-12-04T12:00:00Z');
const records = [
  { name: 'page.view', timestamp: '2026-12-01T10:00:00.000Z', userId: 'u1' },
  { name: 'page.view', timestamp: '2026-12-01T11:00:00.000Z', anonymousId: 'a1' },
  { name: 'order.paid', timestamp: '2026-12-02T09:00:00.000Z', userId: 'u1' },
  { name: 'page.view', timestamp: '2026-12-03T09:00:00.000Z' },
  { name: 'old.event', timestamp: '2026-10-01T00:00:00.000Z', userId: 'u9' },
];

test('parseWindow defaults to the last 30 days and rejects bad windows', () => {
  const w = parseWindow({}, NOW);
  assert.equal(w.ok, true);
  assert.equal(w.to, NOW);
  assert.equal(w.to - w.from, 30 * 24 * 60 * 60 * 1000);
  assert.equal(parseWindow({ from: '2026-12-02', to: '2026-12-01' }, NOW).ok, false);
  assert.equal(parseWindow({ from: 'nope' }, NOW).ok, false);
  assert.equal(parseWindow({ from: '2025-01-01', to: '2026-12-01' }, NOW).ok, false, 'more than 366 days');
});

test('summarise counts totals, distinct people and days inside the window', () => {
  const w = parseWindow({ from: '2026-12-01', to: '2026-12-04' }, NOW);
  const s = summarise(records, w);
  assert.equal(s.total, 4);
  assert.equal(s.uniquePeople, 2, 'u1 and a1 (anonymous events count as a person)');
  assert.deepEqual(s.byDay, [
    { day: '2026-12-01', count: 2 },
    { day: '2026-12-02', count: 1 },
    { day: '2026-12-03', count: 1 },
  ]);
  assert.deepEqual(s.byEvent[0], { name: 'page.view', count: 3 });
});

test('summarise can filter to one event name', () => {
  const w = parseWindow({ from: '2026-12-01', to: '2026-12-04', event: 'order.paid' }, NOW);
  const s = summarise(records, { ...w, event: 'order.paid' });
  assert.equal(s.total, 1);
});

test('topEvents orders by count and respects the limit', () => {
  const w = parseWindow({ from: '2026-12-01', to: '2026-12-04' }, NOW);
  const top = topEvents(records, w, 1);
  assert.deepEqual(top, [{ name: 'page.view', count: 3 }]);
});
