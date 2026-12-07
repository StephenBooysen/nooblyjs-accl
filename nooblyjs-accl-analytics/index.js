'use strict';

/**
 * nooblyjs-accel-analytics: product analytics for NooblyJS applications.
 *
 *   const analytics = require('nooblyjs-accel-analytics');
 *   const an = await analytics.mount(app, eventEmitter, serviceRegistry, { basePath: '/analytics' });
 *   // POST {basePath}/api/v1/events, GET {basePath}/api/v1/summary, GET {basePath}/api/v1/top
 *   await an.shutdown();
 *
 * It never listens on a port and never initialises the serviceRegistry; the host does both.
 */

const { createStore } = require('./src/store');
const { createRouter } = require('./src/routes');
const { createMetrics } = require('./src/metrics');
const { redact } = require('./src/privacy');
const { validateEvent } = require('./src/validate');
const { parseWindow, summarise, topEvents } = require('./src/query');

const { version } = require('./package.json');

function normaliseOptions(options = {}) {
  const opts = {
    basePath: options.basePath ?? '/analytics',
    containerPrefix: options.containerPrefix ?? 'an',
    writeKey: options.writeKey || process.env.ANALYTICS_WRITE_KEY || null,
    readKey: options.readKey || process.env.ANALYTICS_READ_KEY || null,
    maxPropertyBytes: options.maxPropertyBytes ?? 8192,
    dataService: options.dataService,
    metrics: options.metrics !== false,
    measuring: options.measuring,
    measuringType: options.measuringType ?? 'memory',
    maxMetricNames: options.maxMetricNames ?? 200,
    dataServiceType: options.dataServiceType ?? 'memory',
  };
  if (!/^(|\/[a-z0-9][a-z0-9/-]*[a-z0-9])$/i.test(opts.basePath)) {
    throw new Error("mount: options.basePath must look like '/analytics' (no trailing slash), or '' for the root");
  }
  if (!/^[a-z][a-z0-9]{0,15}$/.test(opts.containerPrefix)) {
    throw new Error('mount: options.containerPrefix must be 1-16 lower-case letters/digits, starting with a letter');
  }
  if (!Number.isInteger(opts.maxPropertyBytes) || opts.maxPropertyBytes < 256 || opts.maxPropertyBytes > 65536) {
    throw new Error('mount: options.maxPropertyBytes must be an integer from 256 to 65536');
  }
  if (process.env.NODE_ENV === 'production' && (!opts.writeKey || !opts.readKey)) {
    throw new Error('mount: writeKey and readKey (or ANALYTICS_WRITE_KEY and ANALYTICS_READ_KEY) are required in production');
  }
  return opts;
}

/**
 * Mounts the analytics API. Returns `{ name, version, apiBase, store, shutdown }`.
 * Throws before mounting anything if the options or the host are wrong.
 */
async function mount(app, eventEmitter, serviceRegistry, options = {}) {
  if (!app || typeof app.use !== 'function') throw new Error('mount: an Express app is required');
  if (!eventEmitter || typeof eventEmitter.emit !== 'function') throw new Error('mount: an EventEmitter is required');
  if (!options.dataService && (!serviceRegistry || typeof serviceRegistry.dataService !== 'function')) {
    throw new Error('mount: a nooblyjs-core ServiceRegistry is required');
  }

  const opts = normaliseOptions(options);
  const dataService = opts.dataService || serviceRegistry.dataService(opts.dataServiceType);
  const store = createStore({ dataService, container: `${opts.containerPrefix}_events` });
  await store.init();

  // Core measuring service: the one passed in, else the registry's (type from measuringType). metrics:false turns it off.
  let measuring = null;
  if (opts.metrics) {
    if (opts.measuring) measuring = opts.measuring;
    else if (serviceRegistry && typeof serviceRegistry.measuring === 'function') {
      // One measuring instance per analytics mount, so two mounts on one registry never share counters.
      measuring = serviceRegistry.measuring(opts.measuringType, { instanceName: `analytics-${opts.containerPrefix}` });
    }
  }
  const logger = serviceRegistry && serviceRegistry.logger ? serviceRegistry.logger('console') : null;
  const metrics = createMetrics({
    measuring,
    maxNames: opts.maxMetricNames,
    onError: (error) => { eventEmitter.emit('analytics.metrics.failed', { message: error.message }); if (logger) logger.warn?.('[accel-analytics] metrics: ' + error.message); },
  });

  const apiBase = `${opts.basePath}/api/v1`;
  app.use(apiBase, createRouter({ store, eventEmitter, opts, version, metrics }));

  let closed = false;
  return {
    name: 'analytics',
    version,
    apiBase,
    store,
    metrics,
    async shutdown() {
      if (closed) return;
      closed = true;
    },
  };
}

module.exports = { mount, normaliseOptions, redact, validateEvent, parseWindow, summarise, topEvents, version };
