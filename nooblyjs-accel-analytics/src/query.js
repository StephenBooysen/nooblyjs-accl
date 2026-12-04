'use strict';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_WINDOW_MS = 366 * DAY_MS;

/**
 * Parses and checks the time window for a query. Defaults to the last 30 days.
 * @returns {{ ok: true, from: number, to: number } | { ok: false, message: string }}
 */
function parseWindow(query, now = Date.now()) {
  const to = query.to === undefined ? now : Date.parse(query.to);
  const from = query.from === undefined ? to - 30 * DAY_MS : Date.parse(query.from);
  if (Number.isNaN(to) || Number.isNaN(from)) return { ok: false, message: 'from and to must be ISO 8601 dates' };
  if (from >= to) return { ok: false, message: 'from must be before to' };
  if (to - from > MAX_WINDOW_MS) return { ok: false, message: 'the window may be at most 366 days' };
  return { ok: true, from, to };
}

/** Records whose timestamp falls in [from, to), optionally only one event name. */
function inWindow(records, { from, to, event }) {
  return records.filter((r) => {
    const t = Date.parse(r.timestamp);
    return t >= from && t < to && (!event || r.name === event);
  });
}

/** Summary of a window: totals, distinct people, per-day and per-event counts. */
function summarise(records, window) {
  const selected = inWindow(records, window);
  const byDay = new Map();
  const byEvent = new Map();
  const people = new Set();
  for (const r of selected) {
    const day = r.timestamp.slice(0, 10);
    byDay.set(day, (byDay.get(day) || 0) + 1);
    byEvent.set(r.name, (byEvent.get(r.name) || 0) + 1);
    const person = r.userId || r.anonymousId;
    if (person) people.add(person);
  }
  return {
    from: new Date(window.from).toISOString(),
    to: new Date(window.to).toISOString(),
    total: selected.length,
    uniquePeople: people.size,
    byDay: [...byDay].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, count]) => ({ day, count })),
    byEvent: [...byEvent].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1)).map(([name, count]) => ({ name, count })),
  };
}

/** The most frequent event names in a window. */
function topEvents(records, window, limit) {
  return summarise(records, window).byEvent.slice(0, limit);
}

module.exports = { parseWindow, summarise, topEvents, inWindow, DAY_MS };
