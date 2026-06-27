# CommerceOps Test Suites

All test suites, helpers, local doubles, and suite strategies live under `e2e_test/`.

## Quick commands

```bash
make -C e2e_test help
make -C e2e_test api
make -C e2e_test db
make -C e2e_test web
make -C e2e_test visual
make -C e2e_test webhooks
make -C e2e_test notify
make -C e2e_test all
```

The local orchestrator starts PostgreSQL-backed app services and required local doubles, then stops them after the run.

## Suites

| Directory | Purpose |
|---|---|
| `web/` | Playwright browser behavior and structural browser hard cases |
| `api/` | HTTP contract and business-rule checks |
| `db/` | PostgreSQL schema and persistence checks |
| `visual_cv/` | Canvas image checks with OpenCV |
| `webhooks/` | Inbound and outbound webhook checks |
| `notify/` | Notification receiver and fan-out checks |
| `mobile/` | Optional Appium hybrid-device checks |
| `tools/` | Local webhook and chat doubles |

See [`TEST-STRATEGY.md`](TEST-STRATEGY.md) for the project-wide testing strategy.
