---
type: "Roadmap"
title: "Roadmap: Noobly Cloud (Infrastructure accelerator)"
description: "The build order for Noobly Cloud, with phases and exit checks."
tags: ["infrastructure", "roadmap"]
---

# Roadmap: Noobly Cloud (Infrastructure accelerator)

The order Noobly Cloud is built in. What and why: `infrastructure-product.md`. How: `infrastructure-architecture.md` (§ numbers below point
there). Tick a box in the same change as the work. Each phase ends with its **exit check**: the phase is not done until
that passes.

Ground rules for every phase:

- Everything works **offline on the mock provider first** (seed story, tests, screens); the real clouds come after,
  behind the same adapter contract (§6).
- A screen is done when it matches its mockup in `.claude/steering/ui/` at desktop and phone width, is keyboard and
  screen-reader usable, and its numbers come from records (no hard-coded totals).
- `npm test` stays green and offline. New routes get permission tests; new operation types get crash-and-recover tests.

## Where we are (2026-12-04)

Checked against the code, the tests and the git history on 2026-12-04.

- **Complete:** phase 0 (except 0.6b), phase 1, phase 2 except the three real-cloud items (2.8–2.10), phase 6, phase 8.9.
- **Built, boxes open:** 8.1–8.4 have one open item each (8.2.8, 8.3.3, 8.4.2). 8.5–8.8 are partly built on local
  sites (see the notes under each heading); their cloud adapters are not.
- **Not started:** phase 4 (buckets: there is no bucket service yet), phase 5 (databases on the cloud), phase 7.
- **Blocked on accounts, not code:** the real-cloud exit checks of phases 2, 3, 6 and 8 need a GCP sandbox project and
  an AWS sandbox account. Everything else is tested offline.
- **Tests:** `npm test` runs 265 tests on each of Express 5 and Express 4: 261 pass and 4 skip on both, 0 fail.
- **Production:** not ready. The [production-readiness review](../spec/production-readiness-review.md) §3.3 found the
  adapters untested on a real cloud, Databases and Buckets in the nav with no service, no secret key rotation, no
  patching on Debian and Rocky VMs and no alerts. Phase 10 is the production gate.

The repo started from a seeded hosted app whose **loading contract we keep** (the entry point, now `mount()`, the host capabilities, the
HostedApp description, FsStore records, the error shape, the UI module + frame, live redraw, `node:test` with a
stand-in host) and whose **domain we replace** (infrastructure designs, environments, provisioning runs, drift,
blueprints, policies, approvals). Known gaps in the seed (all three resolved in phase 0; kept as history):

- `package.json` is named `nooblyjs-ai-infrastructure` and its `start`/`seed` scripts run `server.js`, which doesn't
  exist.
- `README.md` describes an older cloud micro-service; `CLAUDE.md` describes the NooblyJS AI app and points at files that
  aren't here (`.claude/steering/nooblyjs-ai.md`, `stack.md`, `structure.md`, `docs/roadmap-history.md`).
- The page fallback route `'/{*rest}'` is Express 5 only; the launcher (`../app.js`) runs Express 4 and does not
  build a `host` yet. (The seed was written against the NooblyJS AI host, which is only an example of a launcher.)

---

## Phase 0 — Reset the skeleton

Goal: the seeded contract, with this product's name, nav and empty pages, loaded by the launcher and standalone (§3.3).

- [x] 0.1 Remove the seeded domain: `src/services/{designs,environments,runs,drift,policies,policy-checks,approvals,sweep,views,code}.js`, their routes, pages, seed data and tests. Keep `src/util/*`, `public/js/{lib,live}.js`, `test/fixtures/host.js`, `test/helpers.js`.
- [x] 0.2 Rename the package (`nooblyjs-accelerator-infrastructure`), fix its description, add `exports["./host"]`; rewrite `README.md` and `CLAUDE.md` for this product (point at these three steering docs).
- [x] 0.3 `NAV` and the HostedApp description for Overview, Virtual machines, Apps, Databases, Buckets; `public/js/module.js` with every route from product.md §5, each page rendering its title and an empty state.
- [x] 0.4 `src/host/standalone.js` (`createStandaloneHost()`: nooblyjs-core `createShell()`, `/ui` static, FsStore, dev sign-in, in-memory events + SSE) and `server.js`; `npm start` serves the frame on :11008.
- [x] 0.5 Express 4/5 compatibility: replace `'/{*rest}'` with the fallback middleware (§3.4); run the suite under both majors.
- [x] 0.6 Load the accelerator from the launcher `../app.js` via its entry point (now `mount()`; using `createDevLauncher()` until the launcher builds its own host). Proven by `test/launcher.test.js` (CommonJS, Express 4, real nooblyjs-core).
- [x] 0.6a One entry-point convention for all accelerators (architecture O8, decided 2026-11-19): `mount(app, eventEmitter, serviceRegistry, options)`, as `nooblyjs-accel-customers` and `nooblyjs-accel-payments`. `register()` is gone; events are also emitted on `eventEmitter`; the description has an idempotent `shutdown()` (`close` is the same function). Proven by `test/mount.test.js` and `test/launcher.test.js` on Express 4 and 5.
- [ ] 0.6b Make `../app.js` runnable: ~~it calls `serviceRegistry.dataServe()`~~ (fixed: `dataService()`). *Checked 2026-12-04, still open:* the root `node_modules` is installed and `passport` is in it, but the root `package.json` doesn't list `passport`; `app.js` imports `nooblyjs-accelerator-infrastructure/…`, which doesn't resolve from the root (the folder is `nooblyjs-accl-infrastructure`); and `patchEmitter` is defined but never applied.
- [x] 0.7 `infrastructure.css` skeleton: scoped, app tokens for cloud and engine badges (§11.4).

**Exit check:** `npm test` green on Express 4 and 5; both `npm start` and the launcher (`../app.js`) show the five nav
items and every route from product.md §5 renders (deep link + refresh); `mount()` with a missing host capability
mounts nothing.

## Phase 1 — Foundations (mock cloud)

Goal: everything the resource screens stand on, plus the Overview, on the mock provider.

- [x] 1.1 Provider contract (`src/providers/contract.js`) and registry (per-account instances, lazy SDK loading).
- [x] 1.2 Mock provider: in-memory cloud, timings, failure injection, out-of-band changes (§6.3).
- [x] 1.3 Records and repos for accounts, VMs, endpoints, apps, deploys, databases, buckets, operations, ssh keys, activity, config (§5).
- [x] 1.4 Operations engine: queue, steps, per-account concurrency, one-at-a-time per resource, recover, cancel, retry, events (§7).
- [x] 1.5 Scheduled job runner (host clock, `unref`, stopped by `close()`), with the inventory sync and account check jobs (§8).
- [x] 1.6 Secrets service (AES-256-GCM files in `secrets/`, not the nooblyjs-core settings service, which serves values over HTTP: architecture D13); log scrubbing (§10).
- [x] 1.7 Catalogue (`gcp.yaml`, `aws.yaml` with `asOf`) and `public/js/shared/estimate.js`; `GET /catalog`; tests against the mockups' figures (§12).
- [x] 1.8 Activity: `withWords()` sentences for every event type; `GET /activity`; Activity page.
- [x] 1.9 Cloud accounts on mock: API, sidebar status card ("Connected"), **Accounts page** (needs a design; build from kit components until then). The Git connections section of that page comes in phase 6.
- [x] 1.10 Seed story reproducing the mockups (product.md §9), records + mock cloud state; `npm run seed [-- --reset]`.
- [x] 1.11 **Overview** page (`Main.dc.html`): totals, create tiles, HTTPS endpoints, recent activity, spend this month.
- [x] 1.12 App components shared by all screens: `cloudBadge`, `engineBadge`, `kv`, `copyField`, `confirmDialog`, `actionsMenu` (§11.3).

**Exit check:** after `npm run seed`, the Overview matches `Main.dc.html` with computed numbers; killing the server
mid-operation and restarting resumes it with no duplicate mock resource.

## Phase 2 — Virtual machines

Goal: launch, see and run Linux VMs, first on mock, then on GCP, then on AWS.

- [x] 2.1 VM API (§13) with permissions (product.md §7) and confirm-to-delete.
- [x] 2.2 `vm.launch`, `vm.start`, `vm.stop`, `vm.restart`, `vm.delete` steps; static IP, firewall/security group, labels.
- [x] 2.3 Form components: `formSection`, `optionCards`, `switchRow`, `summary`; `forms.js`; shared `names.js`.
- [x] 2.4 **Virtual machines** page (`VirtualMachines.dc.html`): cloud chips, search (in the URL), table, statuses, actions menu, info band.
- [x] 2.5 **Launch a Linux VM** page (`LaunchVM.dc.html`): five sections, live summary and estimate, SSH keys (saved or pasted), "My IP only" (`GET /my-ip`, honours `trust proxy`), 422 field errors. Section 5 (the public endpoint) came with phase 3.
- [x] 2.6 **VM detail** page (`VMDetail.dc.html`): header and actions, Details card, launch progress while starting; Health tiles from mock metrics.
- [x] 2.7 cloud-init template (§9): `noobly` user, keys, Docker; ready marker; SSH runner (`ssh2`; scripts piped to `bash -s`, host key pinned on first use), tested against an in-process SSH server; a mock runner for mock VMs.
- [ ] 2.8 **GCP compute adapter**: network `noobly-cloud`, instance, static address, firewall, images, machine types, extra data disks and disk resize, Cloud Monitoring CPU; contract suite passes against a sandbox project.
  *2026-11-21:* built without the SDK (`src/providers/gcp/`; architecture D3), with everything above except data disks and resize, which are not in the contract yet. Tested against a fake of Google's APIs (`test/providers/gcp.test.js`, 8 tests). Still open: the sandbox project run.
- [ ] 2.9 **AWS compute adapter**: VPC, EC2, Elastic IP and the public DNS name, security group, AMIs via SSM, EBS data volumes and resize, CloudWatch CPU; contract suite passes against a sandbox account.
  *2026-11-21:* built without the SDK (`src/providers/aws/`, SigV4 checked against AWS's example), with everything above except EBS data volumes and resize. Rocky Linux has no public SSM parameter, so AWS doesn't offer it yet. Tested against a fake that checks every signature (`test/providers/aws.test.js`, 11 tests). Still open: the sandbox account run.
- [ ] 2.10 Real account connection for GCP (service account JSON) and AWS (AssumeRole + ExternalId), with a documented least-privilege role for each.
  *2026-11-21:* both credential forms are read and checked (`INFRA_PROVIDERS=gcp,aws`; AWS assumes the role with this server's `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`). The roles are in `docs/least-privilege.md`. Still open: confirming those lists on a real project and account.
- [x] 2.11 VM memory/disk health over SSH; 60 s cache.
- [x] 2.12 Cost snapshot job: accrue each hour at the rate of the state a resource was in (architecture §8, §12).

**Exit check:** on a real GCP project and a real AWS account, a Contributor launches an Ubuntu 24.04 VM with Docker
from the form, sees it go Starting 1→2 of 3 → Running live, SSHes in with the shown command, stops and starts it
(same IP), and an Approver deletes it; nothing labelled `noobly-install` is left behind.

## Phase 3 — Public endpoints

- [x] 3.1 Caddy in cloud-init; one site file per address (`src/remote/caddy.js`; endpoints on one address share it by path); HTTP→HTTPS redirect; uploaded certificates (checked against the domain and key, kept as a secret, sent over SFTP) (§9).
- [x] 3.2 **The cloud's address** (architecture D9): the AWS public DNS name or the GCP static IP; HTTP, plus HTTPS with Caddy `tls internal`; the UI wording that it is self-signed and a domain gives a trusted certificate; several apps on one address by path.
- [x] 3.3 **Own domains**: the A record (or AWS CNAME) to add, shown once the IP is reserved; the DNS check job (§8; public resolvers, the mock DNS in `mock-cloud/dns.yaml` for mock accounts); Let's Encrypt via Caddy.
- [x] 3.4 `endpoint.add` (and `endpoint.change`, `endpoint.remove`) operations and the `vm.launch` step 3; ports 80/443 opened on demand and closed with the last endpoint; a site Caddy refuses is rolled back.
- [x] 3.5 Certificate status and expiry from Caddy; the certificate check job.
- [x] 3.6 VM detail **HTTPS endpoints** card (add, edit, remove); endpoint column on the VM list; Overview endpoints card live; "Paused while stopped".

**Exit check:** on both clouds, a VM launched with the cloud's address answers on `http://<address>` straight away
(and on HTTPS, self-signed); a VM launched with "my own domain" serves `https://<domain>` with a valid Let's Encrypt
certificate once the A record is added, and the DNS/cert pills go Waiting → Verified/Valid without a page refresh.

## Phase 4 — Buckets

*Not started (2026-12-04): there is no bucket service yet. Bucket records appear only in the seed and the sync job.*

Buckets come before databases: simpler cloud APIs and no private networking.

- [ ] 4.1 Bucket API, name check, `bucket.create/update/delete` operations; storage classes, access, versioning, lifecycle on mock.
- [ ] 4.2 **Create a bucket** page (`CreateBucket.dc.html`): debounced availability check, class cards with prices, access, versioning/clean-up, summary.
- [ ] 4.3 **Buckets** page (`Buckets.dc.html`): table with selection; object browser (folders, breadcrumb, cursor paging), object panel, bucket settings.
- [ ] 4.4 Objects API: streamed upload with progress and size cap, new folder, download, delete (confirm), share for ≤ 7 days (`approve`); `dropZone` component.
- [ ] 4.5 Making a bucket public is `approve`, people-only, confirm-typed, audited.
- [ ] 4.6 **GCS adapter** and **S3 adapter**; bucket stats job (Monitoring / CloudWatch).
- [ ] 4.7 App access grants (`iam.grantBucket`) stored as secrets; "Give an app access" select (wired to apps in phase 6).

**Exit check:** on both clouds, create a private bucket and a public one, upload a 200 MB file from the browser with
progress, open the public URL, share a private file and open the link in a signed-out browser, delete with confirm.

## Phase 5 — Databases (managed MySQL, and MongoDB on a VM)

- [ ] 5.1 Database API, `db.create/backup/restore/resize/delete` operations on mock for both engines; generated admin password in secrets.
- [ ] 5.2 Same-cloud rule (architecture D10): `allowVms` and app links limited to the database's account (and AWS region), refused with 422 otherwise; no public access option.
- [ ] 5.3 **Create a database** page (`CreateDatabase.dc.html`): engine, version, cloud cards worded per engine, region hint, tiers with prices (VM sizes for MongoDB), storage, auto-grow, HA (MySQL only), fixed "Private · only VMs in this cloud account" text instead of the public option, VMs that can connect (same account only), backup time and retention, admin user, summary.
- [ ] 5.4 **Databases** page (`Databases.dc.html`): cards with selection (`/databases/:name`), storage meters, panel with `tabs`: Connect (masked string, Reveal — `approve`, audited, hides after 60 s; who can connect; allow another VM; the same-cloud sentence; SSH-tunnel command for laptops), Backups (list, back up now, restore to new), Users, Metrics.
- [ ] 5.5 **Cloud SQL adapter**: private IP via Private Service Access (set up once per account), SSL required, backups, HA, resize, users, metrics.
- [ ] 5.6 **RDS adapter**: subnet group, security group from VM security groups, `rds.force_ssl`, backup window/retention, Multi-AZ, resize, users, CloudWatch metrics.
- [ ] 5.7 **MongoDB on a VM** (architecture D8, §9): database VMs (`role: database`, hidden from the VM list), data disk, `mongodb-install` script (MongoDB 7.0 Community, auth on, private IP only), firewall on 27017 for `allowVms`.
- [ ] 5.8 MongoDB users with `mongosh` over SSH; metrics from `db.serverStatus()`; restart; resize (with downtime warning); storage auto-grow (disk resize + online filesystem grow).
- [ ] 5.9 MongoDB backups: per-account backups bucket, VM identity limited to its prefix, systemd timer running `mongodump`, lifecycle retention, back up now, backup status job, restore into a new database VM with `mongorestore`.

**Exit check:** on both clouds, create a Standard MySQL database and a Standard MongoDB database, each private to one
VM in the same account; connect from that VM with the revealed string; confirm a VM that wasn't allowed (and any VM in
the other cloud) cannot connect or be chosen; take a backup of each and restore it to a new database.

## Phase 6 — Apps (deploy from Git)

- [x] 6.1 **Git connections** with personal access tokens (architecture D11): GitHub and GitLab; the Owner adds a token on the Accounts page; the token's user, scopes and expiry are checked on save and daily; stored in secrets; used to list repos and create webhooks. *(2026-11-21: `src/services/git.js`, `/git/connections`, the Accounts page's Git connections; the `git-check` job daily. Tests: `test/git.test.js`, the Accounts page test.)*
- [x] 6.2 `POST /git/check`: read the Dockerfile through the Git host's API; report exposed port and base image. *(Base image of the final stage, its EXPOSE, the branches, the head commit; multi-stage. Test: `test/git.test.js`.)*
- [x] 6.3 `app.deploy` operation, nine steps, blue/green on one VM, health check gate, streamed build log, deploy history (§9); private clones on the VM through a `GIT_ASKPASS` helper so the token is never on a command line. *(On the mock cloud and the mock Git host: `test/apps.test.js`. The scripts run over SSH unchanged on a real VM; that waits for a cloud account, like 3.6.)*
- [x] 6.4 Env vars: plain, secret, linked to a database (connection string) or bucket (name + grant keys), written to a 0600 env file on the VM. *(Test: `test/apps.test.js` reads the 0600 file on the mock VM.)*
- [x] 6.5 **Deploy an app from Git** page (`DeployApp.dc.html`): source with check result, VM cards with load, run settings, env rows with link buttons, HTTPS endpoint with path and health check, "What happens next". *(Data from `GET /apps/-form`. Test: the pages test.)*
- [x] 6.6 **Apps** page (`Apps.dc.html`): status chips, search, table, Redeploy / View log / Start VM. *(Test: the pages test. The mockup's "4 live on HTTPS" is 3 in the seed: queue-worker has no endpoint.)*
- [x] 6.7 **App detail** page (needs a design): deploy history, logs (`docker logs` tail), env (secrets hidden), stop, delete. *(Built without a mockup. Test: the pages test.)*
- [x] 6.8 VM detail **Apps on this VM** and **Latest deploy** cards; Overview "Deployed/Building" activity. *(Test: the pages test.)*
- [x] 6.9 Auto-deploy webhook (`hooks/git/:app`, mounted before auth, HMAC verified, branch filtered); requires `INFRA_PUBLIC_URL`. *(Redeliveries start nothing. Tests: `test/apps.test.js`; hero-co `test/deploys.test.js` for its gate.)*
- [x] 6.10 Requests per 24 h and 2xx/3xx share from Caddy access logs on VM detail. *(Test: `test/apps.test.js`.)*

**Exit check:** deploy `storefront` from a private GitHub repo (personal access token) to a VM with a linked database
in the same cloud and a bucket, reach it on its endpoint, push a commit and watch it rebuild and switch with zero failed requests; push a commit whose health check fails
and confirm the old version keeps serving. *(Open: every step passes on the mock (`test/apps.test.js`); "zero failed
requests" needs a real VM taking traffic, so this waits for a cloud account, like 3.6.)*

## Phase 7 — Beyond v1

Ordered by expected value; each needs its open decision settled first (architecture §16).

- [ ] 7.1 MongoDB high availability: a three-VM replica set across zones.
- [ ] 7.2 Trusted HTTPS on the cloud's address without the person's domain (O9).
- [ ] 7.3 Bucket custom domains over HTTPS (GCS backend bucket + managed cert behind a load balancer; S3 + CloudFront + ACM). Reuses the CDN mechanism from 8.8.
- [ ] 7.4 Real billed spend (O7: GCP billing export, AWS Cost Explorer) beside the estimate; budgets and alerts.
- [ ] 7.5 Catalogue refresh script from the Cloud Billing Catalog and AWS Price List APIs.
- [ ] 7.6 Adopt existing cloud resources into Noobly Cloud.
- [ ] 7.7 Resize VMs; snapshots; scheduled stop/start for non-production VMs.
- [ ] 7.8 ~~On-VM agent as an alternative to inbound SSH (O4).~~ Decided 2026-11-20: the agent is built for local servers in 8.9; cloud VMs may adopt it later in place of the SSH collector of 8.5.

## Phase 8 — Platform hosting (for NooblyJS Cloud)

Goal: run many tenants' services on shared VMs behind a launcher, so NooblyJS Cloud
(`nooblyjs-apps/nooblyjs-apps-hero-co`) can use this accelerator as its control plane. Built **after phase 6 and
before phase 7's items**; off unless `mount(..., { platform: { enabled: true } })`. Specs, one per step, with
requirements, design and tasks: `nooblyjs-accl-infrastructure/.claude/specs/` (the boxes below are the specs' tasks:
tick both).

### 8.1 Platform API and workloads — [spec](../../nooblyjs-accl-infrastructure/.claude/specs/08.1-platform-api.md)

- [x] 8.1.1 `platform` option on `mount()`; with it off, no routes, jobs or records are added.
- [x] 8.1.2 Workload and deploy records; tenant-scoped repos.
- [x] 8.1.3 `services.platform` in-process API with validation and error codes.
- [x] 8.1.4 Workload operation types, per-workload lock, per-tenant cap; tenant-tagged events mirrored to `eventEmitter`.
- [x] 8.1.5 Tenant and workload labels on everything created for a workload.
- [x] 8.1.6 Operator **Platform** page (read-only).
- [x] 8.1.7 Seed: tenant `exclusivity-life` with NooblyJS Cloud's eight services. Six workloads (api, storefront, agents, orders, records, etl); `database` and `cache` join as their own resource types with 8.6 and 8.7.

### 8.2 Container hosting on shared VMs — [spec](../../nooblyjs-accl-infrastructure/.claude/specs/08.2-container-hosting.md)

- [x] 8.2.1 Host pools (`role: host` VMs, hidden from the VM list); each host runs the noobly agent (spec 8.9), so cloud hosts and local servers share one runtime; Platform screen section.
- [x] 8.2.2 Placement (spread, no over-reservation, full, grow) with unit tests.
- [x] 8.2.3 Instance records and their steps on the shared runtime; CPU/memory limits and hardening flags; user namespaces on hosts.
- [x] 8.2.4 Tenant networks and `<name>.<tenant>.internal`; cross-tenant isolation test (on one host).
- [x] 8.2.5 Run-to-completion jobs (exit code, duration, peak memory; never twice at once).
- [x] 8.2.6 Crash events, restart counts; suspend/resume.
- [x] 8.2.7 `pool.grow` and `host.drain`.
- [ ] 8.2.8 Private names across hosts (R5's cross-host traffic, filtered per tenant).

### 8.3 Builds and the image registry — [spec](../../nooblyjs-accl-infrastructure/.claude/specs/08.3-builds-and-registry.md)

- [x] 8.3.1 Runtime templates (Node 22, Python 3.12, Go 1.23) with pinned bases (shipped with the agent; `npm run refresh-bases`).
- [x] 8.3.2 Builder pools and build limits.
- [ ] 8.3.3 Registry in the provider contract: mock (done), Artifact Registry, ECR (with the adapters, 2.8–2.10).
  *2026-11-21:* both built and tested against the fakes. Pulls use a separate read-only identity. ECR's repository per image is made by the optional `registry.prepare(ref)` before a push. Ticked with 2.8/2.9.
- [x] 8.3.4 Build steps, streamed and masked log, build-time variables (a BuildKit secret, in no layer).
- [x] 8.3.5 Image retention; prebuilt image source.

### 8.4 Instances, ingress and rolling deploys — [spec](../../nooblyjs-accl-infrastructure/.claude/specs/08.4-ingress-and-instances.md)

- [x] 8.4.1 Ingress pools per region (static address each; Platform screen card).
- [ ] 8.4.2 Wildcard certificate (DNS-01 on Cloud DNS / Route 53), shared across ingress VMs. (The Caddy config is rendered and tested; it needs a cloud account, a Caddy with the DNS module, and phase 4's bucket for shared storage.)
- [x] 8.4.3 Per-workload Caddy sites and `ingress.sync` (Caddy's admin API, from data the agent checks); active health checks.
- [x] 8.4.4 Rolling deploy and scale; failed health check keeps the old version.
- [x] 8.4.5 Custom domains with on-demand TLS.
- [x] 8.4.6 Host firewall for instance ports (from the ingress; same-tenant hosts wait for 8.2.8).
- [x] 8.4.7 Request and bytes-out counters per workload.
- [x] 8.4.8 Idle sleep: a web service with `sleep.afterMin` and no requests stops; the next request wakes it.

### 8.5 Workload telemetry — [spec](../../nooblyjs-accl-infrastructure/.claude/specs/08.5-workload-telemetry.md)

*2026-12-04:* local sites have instances, logs that survive a restart, real exit codes and one install id per folder
(the log streaming of 8.9.9). The per-host collector for cloud hosts is not built.
- [ ] 8.5.1 `telemetry.sh` and parser.
- [ ] 8.5.2 Per-host collector sessions with reconnect and cursors.
- [ ] 8.5.3 `telemetry.subscribe()`, events, short buffers, operator live log.
- [ ] 8.5.4 Ingress requests/bytes per workload.
- [ ] 8.5.5 Hourly usage roll-up and `usage()`.
- [ ] 8.5.6 Mock telemetry for the seed story.

### 8.6 Managed Postgres — [spec](../../nooblyjs-accl-infrastructure/.claude/specs/08.6-managed-postgres.md)

*2026-12-04:* Postgres on local sites is built, one database per tenant through the agent relay
(`src/platform/postgres-local.js`). The boxes stay open until the cloud adapters and screens land.
- [ ] 8.6.1 Postgres engine module, contract additions, mock.
- [ ] 8.6.2 Cloud SQL for PostgreSQL adapter.
- [ ] 8.6.3 RDS for PostgreSQL adapter.
- [ ] 8.6.4 Screens: Postgres card, PITR, replica.
- [ ] 8.6.5 Per-tenant users and network rule; `services.platform.databases`.

### 8.7 Managed Key Value — [spec](../../nooblyjs-accl-infrastructure/.claude/specs/08.7-managed-key-value.md)

*2026-12-04:* Key Value on local sites is built (`src/platform/keyvalue.js`). The boxes stay open
until the cloud adapters and screens land.
- [ ] 8.7.1 Records, contract, mock, operations.
- [ ] 8.7.2 Memorystore adapter.
- [ ] 8.7.3 ElastiCache for Valkey adapter.
- [ ] 8.7.4 Key Value section and Create form; Overview totals.
- [ ] 8.7.5 Platform API and tenant network rule.

### 8.8 Static sites and CDN — [spec](../../nooblyjs-accl-infrastructure/.claude/specs/08.8-static-sites-cdn.md)

*2026-12-04:* static sites are served by the platform on local sites and the mock cloud (
`src/platform/sites.js`). The CDN adapters and custom domains are not built.
- [ ] 8.8.1 `static` workload kind; upload with content types and cache headers.
- [ ] 8.8.2 CDN contract and mock; atomic origin switch and rollback.
- [ ] 8.8.3 Cloud CDN and CloudFront adapters.
- [ ] 8.8.4 Custom domains, `_redirects`/`_headers`, SPA fallback.
- [ ] 8.8.5 Bandwidth, requests and cache hit rate per site.

### 8.9 Local servers — [spec](../../nooblyjs-accl-infrastructure/.claude/specs/08.9-local-servers.md)

Needs only 8.1, so it can come before 8.2–8.5: it is the first real runtime (LAN, on enrolled Ubuntu servers).

- [x] 8.9.1 Protocol module (frames, command schemas, size limits) with unit tests; the in-process mock agent.
- [x] 8.9.2 `host.onUpgrade` in the host contract; the agent endpoint, hello and heartbeat, offline detection.
- [x] 8.9.3 Sites, servers and enrolment records; tokens and credentials; API and the operator's *Sites and servers* section.
- [x] 8.9.4 The `local` provider and server facts, allocatable and warnings.
- [x] 8.9.5 The agent: Docker over the socket, `network.ensure`, `container.run/stop/remove/list` with the hardening flags, labels.
- [x] 8.9.6 Builds on the agent: clone (`https://`, `file://` in dev), runtime templates, streamed and masked build log.
- [x] 8.9.7 `runtime-local.js`: placement over online servers, rollout, health check, jobs, "Site … is full", re-placement after 5 minutes offline.
- [x] 8.9.8 Environment through `resolveSecrets` and env files; never on a command line or in a log.
- [x] 8.9.9 Logs and stats streaming into `telemetry.subscribe()` with cursors and resume.
- [x] 8.9.10 `install.sh` (systemd, or foreground without it) and `noobly-agent` CLI; the opt-in real-Docker test.
- [x] 8.9.11 R14 egress firewall: tenant containers and builds reach the internet, not the server or its private network (`test/agent-firewall.test.js`).

**Exit check:** NooblyJS Cloud's seed story runs for real in one region: two tenants' web services (2 instances each)
deploy from GitHub through a builder and the registry, serve on `*.<platformDomain>` through a rolling deploy with
zero failed requests, stream logs and metrics to the launcher, and link a Postgres and a Key Value store reachable
only by their own tenant; a static site serves through the CDN.

## Phase 9 — Maturity and reuse

Added 2026-12-04 from the [maturity review](../spec/accelerator-maturity-review.md). IDs match product §12.

- [x] IN-EN-01 License: GPL-3.0-only, LICENSE file added (2026-12-04).
- [x] IN-EN-02 `files` field: seed data, platform seed and tests kept out of the package (2026-12-04). The seed's twelve-digit numbers are byte counts and one account labelled "mock", not real account IDs.
- [ ] IN-EN-03 Close 0.6b (the root launcher loads the package).
- [ ] IN-EN-04 OpenAPI for `/infrastructure/api/v1`.
- [ ] IN-EN-05 Real-account runs for GCP and AWS (= 2.8–2.10 and the exit checks).
- [ ] IN-EN-06 Bucket service (= phase 4), if a product needs it.
- [ ] IN-EN-07 Local runtime documented for product use (= 8.9).
- [ ] X-EN-01 CI: tests on Node 22 and 24, audit, secret scan.
- [x] X-EN-02 Core aligned: commerce moved from npm nooblyjs-core 1.0.0 to the local 2.0.0 (2026-12-04); customers and infrastructure already used 2.0.0.

## Phase 10 — Production readiness

Added 2026-12-04 from the [production-readiness review](../spec/production-readiness-review.md) §3.3. IDs match
product §13. Phase 9 makes the package reusable. This phase makes it safe to run people's infrastructure. 10a and 10b
gate the first production deployment. 10c gates platform hosting for outside tenants (phase 8).

**10a. Proof and honesty (P0)**

- [ ] IN-PR-01 Nightly real-cloud contract runs in CI with the sweeper and a spending cap; the phase 2, 3 and 6 exit checks on real accounts (raises IN-EN-05).
- [ ] IN-PR-02 `features: { buckets, databases }` flags, off until phases 4 and 5 ship.
- [ ] X-PR-06 The production reference host replaces `createDevLauncher()` in `../app.js` (after IN-EN-03 / 0.6b).

**10b. Run it safely (P0)**

- [ ] IN-PR-04 A dedicated `INFRA_SECRET_KEY` in production, a key ring, and `rotate-key`.
- [ ] IN-PR-03 Backup and restore of `dataDir` and the key, a restore drill test, and a `dataDir` lock.
- [ ] IN-PR-05 Automatic security updates on every image, pinned Docker and Caddy, and an *Update host* operation.
- [ ] IN-PR-06 Alert rules and a notification channel.

**10c. Before outside tenants (P0 for phase 8 in production)**

- [ ] IN-PR-07 Tenant isolation: gVisor option, disk quotas, bandwidth limits, port 25 blocked, single-tenant builds, abuse signals.
- [ ] IN-PR-08 Usage roll-up to payments' `recordUsage`, exactly once per workload, meter and hour (needs 8.5.5).
- [ ] 8.2.8 Private names across hosts (already open above).

**10d. First production quarter (P1)**

- [ ] IN-PR-09 Quotas and spend alerts.
- [ ] IN-PR-10 Live and ready health routes, and the OpenAPI document (IN-EN-04).
- [ ] IN-PR-11 Credential rotation; workload identity federation; an AWS instance profile.
- [ ] IN-PR-12 Ingress high availability.
- [ ] IN-PR-13 Image scanning and SBOM at build.
- [ ] IN-PR-14 Tenant offboarding.

**10e. Later (P2)**

- [ ] IN-PR-15 Host keys from console output, not trust on first use.
- [ ] IN-PR-16 Log retention and export.
- [ ] IN-PR-17 Rate limit on the Git hook route.
- [ ] IN-PR-18 A store on core dataService (Postgres, core C9) for more than one control-plane instance.

**Exit check:** with `NODE_ENV=production`, the production host and real GCP and AWS sandbox accounts, the nightly run
passes and leaves nothing behind. A Debian 12 VM installs security updates on its own. Stopping a VM raises an alert
that reaches a person within 5 minutes. `rotate-key` re-encrypts every secret, and the server starts with the new key.
A `dataDir` restored from last night's backup opens every secret, and its operations resume. A second process on the
same `dataDir` refuses to start. Databases and Buckets don't appear while their flags are off.

## Designs still needed

Screens in product.md with no mockup yet: **Cloud accounts** (and connect flows for GCP and AWS), **Git
connections** (adding a personal access token), **App detail**, **Activity**, **confirm-delete dialog**, the
**actions menu**, **error and empty states** for each list, and the **Backups / Users / Metrics** tabs of the
database panel. Phases build them from kit components first and restyle when a design arrives.

The existing mockups also need small changes to match the decisions: Launch VM's "generated address" becomes "the
cloud's address"; Create a database loses "Public, with an IP allowlist" and gains MongoDB-on-a-VM wording; the
Databases panel loses the private-tunnel sentence.
