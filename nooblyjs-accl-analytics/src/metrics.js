'use strict';

/**
 * Mirrors analytics counts into nooblyjs-core's measuring service, so they appear in the core
 * metrics screens and can be read with core's own `total()` and `list()`.
 *
 *   analytics.events              every stored event
 *   analytics.event.<name>       one counter per event name
 *
 * The stored records stay the source of truth. Metrics are a live view: the default core provider
 * keeps them in memory, so they reset on restart. The `api` provider sends them to a remote service.
 */

const TOTAL = 'analytics.events';
const PREFIX = 'analytics.event.';
const OTHER = `${PREFIX}_other`;

function createMetrics({ measuring, maxNames = 200, onError = () => {} } = {}) {
  const names = new Set();
  const isRemote = Boolean(measuring) && typeof measuring.increment === 'function';

  /** One counter per event name, up to `maxNames`. Later names share one overflow counter. */
  function counterFor(eventName) {
    const name = `${PREFIX}${eventName}`;
    if (names.has(name)) return name;
    if (names.size < maxNames) {
      names.add(name);
      return name;
    }
    names.add(OTHER);
    return OTHER;
  }

  async function bump(name) {
    if (isRemote) return measuring.increment(name, 1, {});
    return measuring.add(name, 1);
  }

  return {
    enabled: Boolean(measuring),
    provider: !measuring ? null : isRemote ? 'api' : 'default',

    /** Counts a batch of stored records. Never throws: a metrics failure must not lose events. */
    async recordEvents(records) {
      if (!measuring) return;
      for (const record of records) {
        try {
          await bump(TOTAL);
          await bump(counterFor(record.name));
        } catch (error) {
          onError(error);
        }
      }
    },

    /** Core totals for each counter in a window. Only the default provider can be read back. */
    totals(window) {
      if (!measuring) return null;
      if (isRemote) return { supported: false, reason: 'the api provider is write-only; read the remote service' };
      const from = new Date(window.from);
      const to = new Date(window.to);
      const metrics = [TOTAL, ...names].map((name) => ({ name, total: measuring.total(name, from, to) }));
      return { supported: true, metrics };
    },

    /**
     * Buckets stored events by hour or day, from core's series(). Only the default provider can answer.
     * Returns null when metrics are off.
     */
    series(window, { bucket = 'day', fill = false } = {}) {
      if (!measuring) return null;
      if (isRemote || typeof measuring.series !== 'function') {
        return { supported: false, reason: 'this provider cannot report series; read the remote service' };
      }
      const buckets = measuring.series(TOTAL, new Date(window.from), new Date(window.to), { bucket, fill });
      return { supported: true, bucket, buckets };
    },

    names: () => [...names],
  };
}

module.exports = { createMetrics, TOTAL, PREFIX, OTHER };
