'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { redact } = require('../src/privacy');

test('drops sensitive keys at any depth and reports them', () => {
  const { properties, dropped } = redact({ plan: 'pro', email: 'a@b.test', user: { phoneNumber: '1', tier: 2 } });
  assert.deepEqual(properties, { plan: 'pro', user: { tier: 2 } });
  assert.deepEqual(dropped.sort(), ['email', 'user.phoneNumber']);
});

test('keeps harmless keys that merely contain letters from the sensitive list', () => {
  const { properties, dropped } = redact({ shipping: 'express', relationship: 'x', ipsum: 1 });
  assert.deepEqual(properties, { shipping: 'express', relationship: 'x', ipsum: 1 });
  assert.deepEqual(dropped, []);
});

test('drops functions and undefined, keeps arrays of primitives', () => {
  const { properties } = redact({ a: undefined, b: () => 1, c: [1, 'two', null] });
  assert.deepEqual(properties, { c: [1, 'two', null] });
});

test('stops at the depth limit rather than storing deep trees', () => {
  const deep = { l1: { l2: { l3: { l4: { l5: 'x' } } } } };
  const { properties } = redact(deep);
  assert.equal(properties.l1.l2.l3.l4, undefined);
});
