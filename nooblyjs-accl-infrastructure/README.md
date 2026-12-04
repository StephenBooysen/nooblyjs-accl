# Noobly Cloud — nooblyjs-accelerator-infrastructure

A NooblyJS accelerator to run your own infrastructure on **Google Cloud** and **AWS** without their consoles: launch
Linux VMs, deploy apps from Git onto them, create databases (managed MySQL, or MongoDB on a VM) and storage buckets,
put them on public addresses, and see what everything costs.

Status (2026-12-04): **phases 0, 1, 6 and 8.9 are complete; phases 2 and 3 are built on the mock cloud, and their real-cloud
checks are open.** Built: the Overview, cloud accounts and Git connections, the activity log, virtual machines (launch,
stop, start, restart, delete, health, SSH keys, HTTPS endpoints with Caddy), apps deployed from Git (blue/green on one VM),
and the local servers (the noobly agent on your own Ubuntu machines, with an egress firewall). Operations pick up again
after a restart. The GCP and AWS adapters are tested against fakes; nothing has been run against a real project or
account yet. Buckets and databases are not built; their screens are routed placeholders. Platform hosting (phase 8)
is partly built: see `../.claude/steering/infrastructure-roadmap.md` for exactly what is done and what comes next.

## Run it on its own

```bash
npm install
npm start            # http://localhost:11008/infrastructure — pick a person at /login
npm run seed -- --reset   # start again from the seed story (the design mockups' data)
```

The first start writes the seed story: Stevie's GCP and AWS accounts on the mock cloud, with the VMs, apps, databases
and buckets from the design mockups.

Development only: the sign-in lets anyone be anyone, so `npm start` refuses to run with `NODE_ENV=production`.

## Load it from a launcher

The accelerator is an ES module. A launcher (such as `../app.js`, which is CommonJS on Express 4) loads it and calls
`mount()`, the entry point every NooblyJS accelerator shares:

```js
const { mount } = await import('nooblyjs-accelerator-infrastructure');
const hosted = await mount(app, eventEmitter, serviceRegistry, { mountPath: '/infrastructure', dataDir, host });
hosted.status();                 // the sidebar card
eventEmitter.on('infrastructure.vm.ready', (event) => { /* … */ });
await hosted.shutdown();
```

`host` is what the launcher shares: sign-in, permissions, audit, events, a file store, the frame page. Until a
launcher has its own, `nooblyjs-accelerator-infrastructure/host` provides a development one (`createDevLauncher()`).
The full contract is in `../.claude/steering/infrastructure-architecture.md` §3.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `11008` | Standalone only. |
| `DATA_DIR` | `./data` | Standalone only; this accelerator's files go in `<DATA_DIR>/infrastructure`. |
| `INFRA_PROVIDERS` | `mock` | The clouds this install may use: `mock`, `gcp`, `aws` (comma-separated). The GCP and AWS adapters need no SDK; they are tested against fakes, not yet against real accounts. The access to grant is in [docs/least-privilege.md](docs/least-privilege.md). |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN` | none | This server's own AWS credentials. They are used only to assume each AWS account's `noobly-cloud` role. |
| `INFRA_SECRET_KEY` | the launcher's `SETTINGS_SECRET`, then `SESSION_SECRET` | Encrypts cloud credentials and passwords. Required in production; in development one is made in `secrets/dev-key.txt`. |
| `INFRA_MOCK_STEP_MS` | `1200` | How long one unit of mock cloud work takes (a network: 2 units; a VM: 3). |
| `INFRA_SYNC_CHECK_MS` | `60000` | How often to check which background jobs (account check, inventory sync) are due. |
| `INFRA_OPS_PER_ACCOUNT` | `4` | How many operations may run at once in one cloud account. |
| `INFRA_PUBLIC_URL` | the launcher's `publicUrl` | The `https://` address Git hosts, pool hosts' agents and ingress VMs reach this server on. Apps' push webhooks need it. |
| `INFRA_GIT_MOCK` | `1` outside production | `1`: public repositories the mock Git host knows are read from it, with no network (tokens starting `mock_` always are). `0`: only real GitHub and GitLab. |

## Tests

`npm test` runs every test offline, on Express 5 and then on Express 4. Pages are rendered in Node with `linkedom`
against a seeded accelerator's real API.
