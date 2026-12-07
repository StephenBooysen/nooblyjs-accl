'use strict';

const { redact } = require('./privacy');

const NAME = /^[a-z][a-z0-9_.-]{0,99}$/;
const ID_MAX = 200;
const FUTURE_SKEW_MS = 24 * 60 * 60 * 1000;

/**
 * Checks one event and returns `{ ok: true, record, dropped }` or `{ ok: false, message }`.
 * The record is what gets stored: redacted properties, an ISO timestamp, and no extra keys.
 *
 * @param {*} input - one event as sent by the client
 * @param {{ maxPropertyBytes: number, now?: number }} limits
 */
function validateEvent(input, limits, now = Date.now()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, message: 'an event must be an object' };
  }
  if (typeof input.name !== 'string' || !NAME.test(input.name)) {
    return { ok: false, message: 'name must be lower-case, start with a letter, and use letters, digits, "_", "." or "-" (max 100)' };
  }
  for (const field of ['userId', 'anonymousId']) {
    if (input[field] !== undefined && input[field] !== null && (typeof input[field] !== 'string' || input[field].length === 0 || input[field].length > ID_MAX)) {
      return { ok: false, message: `${field} must be a non-empty string of at most ${ID_MAX} characters` };
    }
  }

  let timestamp = now;
  if (input.timestamp !== undefined) {
    timestamp = typeof input.timestamp === 'string' ? Date.parse(input.timestamp) : NaN;
    if (Number.isNaN(timestamp)) return { ok: false, message: 'timestamp must be an ISO 8601 date-time' };
    if (timestamp - now > FUTURE_SKEW_MS) return { ok: false, message: 'timestamp is more than 24 hours in the future' };
  }

  const properties = input.properties === undefined ? {} : input.properties;
  if (properties === null || typeof properties !== 'object' || Array.isArray(properties)) {
    return { ok: false, message: 'properties must be an object' };
  }
  const { properties: clean, dropped } = redact(properties);
  if (Buffer.byteLength(JSON.stringify(clean), 'utf8') > limits.maxPropertyBytes) {
    return { ok: false, message: `properties are larger than ${limits.maxPropertyBytes} bytes after redaction` };
  }

  const record = {
    name: input.name,
    timestamp: new Date(timestamp).toISOString(),
    properties: clean,
  };
  if (input.userId) record.userId = input.userId;
  if (input.anonymousId) record.anonymousId = input.anonymousId;
  return { ok: true, record, dropped };
}

module.exports = { validateEvent, NAME };
