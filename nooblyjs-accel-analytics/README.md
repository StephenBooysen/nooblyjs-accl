# nooblyjs-accel-analytics

Product analytics for NooblyJS applications. Record events from your app, then ask how many happened, on which days,
and how many people did them. Events are stored in your own nooblyjs-core data service. No third-party tracker is
involved, and sensitive properties are removed before anything is stored.

Status: **0.1.0**, the first release. See [`.claude/steering/analytics-roadmap.md`](.claude/steering/analytics-roadmap.md).

## Install

```bash
npm install nooblyjs-accel-analytics   # peer dependencies: express 4 or 5, nooblyjs-core
```

Node 22.12 or later.

## Mount

```js
const analytics = require('nooblyjs-accel-analytics');

const an = await analytics.mount(app, eventEmitter, serviceRegistry, {
  basePath: '/analytics',          // API at /analytics/api/v1
  writeKey: process.env.ANALYTICS_WRITE_KEY,   // required in production
  readKey: process.env.ANALYTICS_READ_KEY,     // required in production
});
// ...
await an.shutdown();               // idempotent
```

`mount()` checks everything before it mounts anything. It never listens on a port, and it never initialises the
serviceRegistry; the host does both.

| Option | Default | Purpose |
| --- | --- | --- |
| `basePath` | `/analytics` | Mount path. `''` for the root. |
| `containerPrefix` | `an` | Data-service container prefix (`an_events`). |
| `writeKey` / `readKey` | env `ANALYTICS_WRITE_KEY` / `ANALYTICS_READ_KEY` | When set, requests must send the matching header. Required when `NODE_ENV=production`. |
| `maxPropertyBytes` | `8192` | Size limit for one event's properties, after redaction. |
| `metrics` | `true` | Mirror counts into the core measuring service. `false` turns it off. |
| `measuring` | the registry's | A measuring service instance to use, instead of `serviceRegistry.measuring(measuringType)`. |
| `measuringType` | `memory` | Provider type passed to `serviceRegistry.measuring()`. Use `api` for a remote metrics service. |
| `maxMetricNames` | `200` | Distinct per-event counters. Further names share `analytics.event._other`. |

## API

| Method and path | Key header | What it does |
| --- | --- | --- |
| `GET {apiBase}/health` | none | `{ status, module, version }` |
| `POST {apiBase}/events` | `x-write-key` | Record one event, an array, or `{ "events": [...] }` (up to 500). All-or-nothing: if one event is invalid, none are stored. Returns `202 { accepted, droppedProperties }`. |
| `GET {apiBase}/summary?from&to&event` | `x-read-key` | Totals, distinct people, counts per day and per event. Default window: the last 30 days. |
| `GET {apiBase}/top?from&to&limit` | `x-read-key` | The most frequent event names (default 10, max 100). |
| `GET {apiBase}/metrics?from&to` | `x-read-key` | Totals read back from the **core measuring service** (see below). 404 when metrics are off. |
| `GET {apiBase}/series?from&to&bucket=day\|hour&fill=true` | `x-read-key` | Counts per day or hour from the **core measuring service**. 404 when metrics are off. |

An event:

```json
{ "name": "order.paid", "userId": "u-123", "anonymousId": "a-9f", "timestamp": "2026-12-04T10:00:00Z",
  "properties": { "total": 4200, "currency": "ZAR" } }
```

- `name`: lower-case, starts with a letter, letters, digits, `_`, `.` or `-`, at most 100 characters.
- `userId` / `anonymousId`: optional. Used to count distinct people.
- `timestamp`: optional, ISO 8601, at most 24 hours in the future. Defaults to now.
- A window may be at most 366 days.

## Privacy

Any property whose key contains `email`, `phone`, `mobile`, `password`, `token`, `secret`, `card`, `cvv`, `ssn`, `iban`,
`address`, `birth` or `dob` (case-insensitive, at any depth) is removed before storage. The response lists the removed
key paths in `droppedProperties`, so the sending app can fix its tracking. Keys are never stored, so they can't leak
through a summary.

Events are stored as sent, apart from that redaction. Do not send free text you would not keep.

## Core metrics (nooblyjs-core measuring)

Every stored event is also counted in the core measuring service, so the numbers show up on core's own metrics
screens and work with core's `total()` and `list()`:

- `analytics.events`: every stored event.
- `analytics.event.<name>`: one counter per event name (up to `maxMetricNames`).

`GET {apiBase}/metrics` reads those totals back for a window. With the default (`memory`) provider the totals should equal
the stored counts; the test suite checks this. With the `api` provider the metrics are written to the remote service
and the local read is reported as unsupported.

`GET {apiBase}/series` returns the same counts bucketed by day (or hour) from core's `series()`. For events recorded now,
the daily buckets equal the stored daily counts. Core stamps each count with the time it is counted, not the event's own
timestamp, so an event loaded later than it happened is counted on the day it was loaded.

Each mount uses its own core measuring instance (`analytics-<containerPrefix>`), so two mounts on one registry keep separate counters.

The stored records stay the source of truth. The default core provider keeps metrics in memory, so they reset on
restart. A metrics failure is emitted as `analytics.metrics.failed` and never loses an event.

## Events emitted

`analytics.events.recorded` on the host's EventEmitter, with `{ count, names }`, after each stored batch.

## Limits (0.1.0)

- Reads load the whole container and filter in JavaScript. Core's memory provider has no query push-down, so this
  is fine for thousands of events and not for millions. Roadmap item AN-EN-03 covers this.
- No rate limiting on `POST /events`. Put it behind the host's limiter until AN-EN-04 is built.
- Core metrics are in memory with the default provider, and each process has its own. Use a remote measuring provider
  for more than one process.

## Develop

```bash
npm test     # node:test, offline
```

The tests use an in-memory stand-in for the data service. The integration tests use the real nooblyjs-core registry (the local 2.x): the reconciliation of stored events with core
totals and with the daily series, two mounts keeping separate counters, the registry default, `metrics:false`, the `api` provider, the overflow naming, and a failing metrics service.

## License

GPL-3.0-only. See `LICENSE`.
