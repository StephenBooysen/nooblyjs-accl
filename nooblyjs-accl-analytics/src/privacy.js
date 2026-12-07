'use strict';

/**
 * Keys that must never be stored in an analytics event. Matching is case-insensitive and
 * applies to every nested object, so `user.email` and `contact.phoneNumber` are dropped too.
 */
const SENSITIVE_KEY = /email|phone|mobile|password|passwd|token|secret|card|cvv|ssn|iban|address|birth|dob/i;

const MAX_DEPTH = 4;

/**
 * Returns a copy of `properties` without sensitive keys, and the list of dropped key paths.
 * Only plain objects and JSON-safe values are kept; functions and undefined are dropped.
 */
function redact(properties) {
  const dropped = [];

  function walk(value, depth, prefix) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      return Array.isArray(value) ? value.map((item) => (item && typeof item === 'object' ? walk(item, depth + 1, prefix) : item)) : value;
    }
    if (depth >= MAX_DEPTH) return undefined;
    const out = {};
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (SENSITIVE_KEY.test(key)) {
        dropped.push(path);
        continue;
      }
      if (child === undefined || typeof child === 'function') continue;
      out[key] = child !== null && typeof child === 'object' ? walk(child, depth + 1, path) : child;
    }
    return out;
  }

  return { properties: walk(properties || {}, 0, ''), dropped };
}

module.exports = { redact, SENSITIVE_KEY };
