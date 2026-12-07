'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateEvent } = require('../src/validate');

const limits = { maxPropertyBytes: 1024 };
const NOW = Date.parse('2026-12-04T12:00:00Z');

test('accepts a minimal event and fills in the timestamp', () => {
  const r = validateEvent({ name: 'page.view' }, limits, NOW);
  assert.equal(r.ok, true);
  assert.equal(r.record.name, 'page.view');
  assert.equal(r.record.timestamp, '2026-12-04T12:00:00.000Z');
  assert.deepEqual(r.record.properties, {});
});

test('keeps ids and an explicit timestamp, and redacts properties', () => {
  const r = validateEvent({ name: 'order.paid', userId: 'u1', anonymousId: 'a1', timestamp: '2026-12-03T08:00:00Z', properties: { total: 42, email: 'x@y.test' } }, limits, NOW);
  assert.equal(r.ok, true);
  assert.equal(r.record.userId, 'u1');
  assert.equal(r.record.anonymousId, 'a1');
  assert.equal(r.record.timestamp, '2026-12-03T08:00:00.000Z');
  assert.deepEqual(r.record.properties, { total: 42 });
  assert.deepEqual(r.dropped, ['email']);
});

test('rejects bad names', () => {
  for (const name of ['', 'Page View', '1start', 'x'.repeat(101), 42, undefined]) {
    assert.equal(validateEvent({ name }, limits, NOW).ok, false, `name ${String(name)} should fail`);
  }
});

test('rejects bad ids and timestamps', () => {
  assert.equal(validateEvent({ name: 'a', userId: '' }, limits, NOW).ok, false);
  assert.equal(validateEvent({ name: 'a', anonymousId: 7 }, limits, NOW).ok, false);
  assert.equal(validateEvent({ name: 'a', timestamp: 'yesterday' }, limits, NOW).ok, false);
  assert.equal(validateEvent({ name: 'a', timestamp: '2026-12-06T12:00:00Z' }, limits, NOW).ok, false, 'more than a day ahead');
});

test('rejects non-object properties and oversized properties', () => {
  assert.equal(validateEvent({ name: 'a', properties: [1] }, limits, NOW).ok, false);
  assert.equal(validateEvent({ name: 'a', properties: 'x' }, limits, NOW).ok, false);
  const big = { name: 'a', properties: { blob: 'x'.repeat(2000) } };
  assert.equal(validateEvent(big, limits, NOW).ok, false);
});

test('rejects events that are not objects', () => {
  assert.equal(validateEvent(null, limits, NOW).ok, false);
  assert.equal(validateEvent('page.view', limits, NOW).ok, false);
});
