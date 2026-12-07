'use strict';

const crypto = require('crypto');
const express = require('express');
const { validateEvent } = require('./validate');
const { parseWindow, summarise, topEvents } = require('./query');


const MAX_BATCH = 500;

function sameKey(given, expected) {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Lets the request through when no key is configured, or when the header matches the key. */
function requireKey(header, expected) {
  return (req, res, next) => {
    if (!expected || sameKey(req.get(header), expected)) return next();
    return res.status(401).json({ error: { code: 'unauthorized', message: `send a valid ${header} header` } });
  };
}

function sendError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}

/** Turns a rejected async handler into a 500 instead of an unhandled rejection (Express 4 does not catch them). */
function handler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function createRouter({ store, eventEmitter, opts, version, metrics }) {
  const router = express.Router();
  const limits = { maxPropertyBytes: opts.maxPropertyBytes };

  router.get('/health', (req, res) => {
    res.json({ status: 'ok', module: 'analytics', version });
  });

  router.post('/events', express.json({ limit: '256kb' }), requireKey('x-write-key', opts.writeKey), handler(async (req, res) => {
    const body = req.body;
    const inputs = Array.isArray(body) ? body : body && Array.isArray(body.events) ? body.events : [body];
    if (inputs.length === 0) return sendError(res, 400, 'empty', 'send at least one event');
    if (inputs.length > MAX_BATCH) return sendError(res, 413, 'too_many', `send at most ${MAX_BATCH} events per request`);

    // All or nothing: if any event is invalid, nothing is stored.
    const records = [];
    const dropped = new Set();
    for (let i = 0; i < inputs.length; i += 1) {
      const result = validateEvent(inputs[i], limits);
      if (!result.ok) return sendError(res, 400, 'invalid_event', `event ${i}: ${result.message}`);
      records.push(result.record);
      result.dropped.forEach((key) => dropped.add(key));
    }

    await store.addMany(records);
    await metrics.recordEvents(records);
    eventEmitter.emit('analytics.events.recorded', { count: records.length, names: [...new Set(records.map((r) => r.name))] });
    return res.status(202).json({ accepted: records.length, droppedProperties: [...dropped] });
  }));

  router.get('/summary', requireKey('x-read-key', opts.readKey), handler(async (req, res) => {
    const window = parseWindow(req.query);
    if (!window.ok) return sendError(res, 400, 'invalid_window', window.message);
    const event = typeof req.query.event === 'string' ? req.query.event : undefined;
    return res.json(summarise(await store.all(), { ...window, event }));
  }));

  router.get('/top', requireKey('x-read-key', opts.readKey), handler(async (req, res) => {
    const window = parseWindow(req.query);
    if (!window.ok) return sendError(res, 400, 'invalid_window', window.message);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
    return res.json({ from: new Date(window.from).toISOString(), to: new Date(window.to).toISOString(), events: topEvents(await store.all(), window, limit) });
  }));

  router.get('/metrics', requireKey('x-read-key', opts.readKey), handler(async (req, res) => {
    const window = parseWindow(req.query);
    if (!window.ok) return sendError(res, 400, 'invalid_window', window.message);
    const totals = metrics.totals(window);
    if (!totals) return sendError(res, 404, 'metrics_off', 'core metrics are not connected to this accelerator');
    return res.json({ source: 'nooblyjs-core measuring', provider: metrics.provider, from: new Date(window.from).toISOString(), to: new Date(window.to).toISOString(), ...totals });
  }));

  router.get('/series', requireKey('x-read-key', opts.readKey), handler(async (req, res) => {
    const window = parseWindow(req.query);
    if (!window.ok) return sendError(res, 400, 'invalid_window', window.message);
    const bucket = req.query.bucket === undefined ? 'day' : String(req.query.bucket);
    if (bucket !== 'day' && bucket !== 'hour') return sendError(res, 400, 'invalid_bucket', "bucket must be 'day' or 'hour'");
    const series = metrics.series(window, { bucket, fill: req.query.fill === 'true' });
    if (!series) return sendError(res, 404, 'metrics_off', 'core metrics are not connected to this accelerator');
    return res.json({ source: 'nooblyjs-core measuring', provider: metrics.provider, from: new Date(window.from).toISOString(), to: new Date(window.to).toISOString(), ...series });
  }));

  return router;
}

module.exports = { createRouter, requireKey, MAX_BATCH };
