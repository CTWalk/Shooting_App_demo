# CommerceOps QA Demo

CommerceOps QA Demo is an open-source e-commerce practice application for testing browser E2E flows, API contracts, database integrity, webhooks, visual assertions, and notification delivery.

It is intentionally a test target, not a production commerce system. The app combines believable customer, support, and operations workflows with deterministic hard cases such as misleading UI feedback, delayed state changes, Shadow DOM controls, a payment iframe, and a canvas-only report.

Detailed scenarios and scoring rules are public by design so experiments are reproducible and contributors can understand exactly what the test suite measures.

## Quick Start

### Requirements

- Node.js `^20.19.0`, `^22.12.0`, or `^24.0.0`
- npm
- Docker with Compose
- Python 3.11+ for the Python test suites

### Run the application

```bash
npm install
npm run db:up
npm run build
DATABASE_URL=postgresql://commerceops:commerceops@127.0.0.1:5432/commerceops npm start
```

Open [http://localhost:4173](http://localhost:4173). Set `PORT` to use another port.

`npm start` migrates and connects to PostgreSQL, serves the most recent Angular build from `dist/commerceops/browser`, and exposes the JSON API from the same Node.js process. Re-run `npm run build` after frontend changes.

### Demo accounts

All accounts use the password `commerce-demo`.

| Role | Email | Default area |
|---|---|---|
| Customer | `customer@example.com` | Store, cart, checkout, orders |
| Support | `support@example.com` | Order search, returns, refunds |
| Operations | `ops@example.com` | Inventory, fulfillment, reports |

The login screen also provides role preset buttons.

## What This Project Exercises

- Server-enforced role-based access control across customer, support, and operations workflows
- Product variants, stock changes, coupons, shipping rules, checkout, returns, refunds, and fulfillment
- Misleading UI confirmation that must be checked against backend truth
- Shadow DOM size selection and an iframe-hosted payment form
- Delayed shipping quotes and cross-role state changes
- A canvas report whose data is available only as rendered pixels
- Signed inbound and outbound webhooks with idempotency and retry behavior
- Optional Slack/Telegram-style notification fan-out through a local receiver

The central testing rule is: assert database, backend, or pixel truth—never UI optimism alone.

## Architecture

```text
Angular SPA ───────────────┐
                          ├── Node.js server (`server.js`) ── PostgreSQL
Payment iframe ────────────┘                │
                                           ├── signed webhooks
                                           └── optional notify receiver

Test surfaces:
Playwright · pytest/OpenAPI · webhook doubles · OpenCV
```

- Frontend: Angular 21 standalone application in `src/`
- Backend: dependency-light Node.js HTTP server in `server.js`
- State: normalized PostgreSQL tables; `data/seed-state.json` is the deterministic reset fixture
- API contract: `openapi.yaml`
- Notifications: `notify/index.js`
- Tests: all test code, helpers, doubles, and strategies live under `e2e_test/`

`POST /api/reset` restores runtime state from the seed. Test suites call it automatically so tests remain isolated.

## Common Commands

| Command | Purpose |
|---|---|
| `npm run build` | Build the Angular application |
| `npm run db:up` | Start local PostgreSQL |
| `npm run db:migrate` | Apply the SQL schema |
| `npm run db:reset` | Restore PostgreSQL from the seed fixture |
| `npm start` | Migrate, then serve the built SPA and API on port `4173` |
| `npm run check` | Syntax-check the server and build the app |
| `npm run test:e2e` | Build and run the Playwright web suite |
| `npm run test:api` | Run API and shared Python tests |
| `make -C e2e_test db` | Run direct PostgreSQL validation |
| `npm run test:visual` | Run OpenCV canvas tests |
| `npm run test:all` | Run all host-runnable suites through the local orchestrator |

## Testing

Start with [`e2e_test/README.md`](e2e_test/README.md) and [`e2e_test/TEST-STRATEGY.md`](e2e_test/TEST-STRATEGY.md).

One-time setup:

```bash
python3 -m venv .venv
.venv/bin/pip install -r e2e_test/requirements-test.txt
npm install
npx playwright install chromium
npm run db:up
npm run build
```

Run the host-runnable local CI gate:

```bash
npm run check
npm run test:all
```

The testing layers are:

| Surface | Tooling | Primary responsibility |
|---|---|---|
| Web | Playwright | Browser journeys, RBAC, Shadow DOM, iframe, structural behavior |
| API | pytest, requests, OpenAPI | Contracts, business rules, backend truth |
| Database | pytest, psycopg, PostgreSQL | Persisted rows, relationships, constraints, rollback, API parity |
| Webhooks | pytest, local sink | Signatures, idempotency, retry, non-blocking delivery |
| Visual | Playwright capture, OpenCV | Canvas regression and semantic pixel checks |
| Notify | pytest, local mock chat | Signed receiver and exact Slack/Telegram payloads |

## Failure-Proof Evidence

This repo includes evidence that the tests fail for realistic regressions instead of passing by coincidence.

- Summary and matrix: [`FAILURE_PROOF.md`](FAILURE_PROOF.md)
- Detailed per-test report: [`failure-proof/report.md`](failure-proof/report.md)
- Raw sanitized runner output: [`failure-proof/logs/`](failure-proof/logs/)
- Reproducible mutation patches: [`failure-proof/mutants/`](failure-proof/mutants/)

The evidence is documentation only. Do not apply mutation patches on `main`; use a throwaway branch when reproducing a failure.

## Configuration

Optional integrations are inert when their variables are unset.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4173` | Application server port |
| `DATABASE_URL` | required | PostgreSQL connection string |
| `WEBHOOK_IN_SECRET` | unset | Verify inbound payment webhook signatures |
| `WEBHOOK_OUT_URL` | unset | Receive outbound QA events |
| `WEBHOOK_OUT_SECRET` | unset | Sign outbound events |
| `WEBHOOK_OUT_EVENTS` | selected core events | Comma-separated outbound event allowlist |
| `NOTIFY_PORT` | `4175` | Notification receiver port |
| `NOTIFY_SLACK_WEBHOOK` | unset | Slack-compatible incoming webhook target |
| `NOTIFY_TELEGRAM_TOKEN` | unset | Telegram bot token |
| `NOTIFY_TELEGRAM_CHAT` | unset | Telegram chat identifier |
| `NOTIFY_TELEGRAM_BASE_URL` | Telegram API | Override used by the hermetic test double |
| `APP_BASE_URL` | `http://127.0.0.1:4173` | Python suite target |
| `PLAYWRIGHT_BASE_URL` | `http://localhost:4173` | Playwright target |

Never commit real credentials. Use environment variables or ignored `.env` files.

## Repository Map

```text
Shooting_app_demo/
├── src/                   Angular application
├── public/                Static browser assets
├── server.js              API and static-file server
├── db.js · db/            PostgreSQL state repository and schema
├── compose.yaml           Local PostgreSQL service
├── notify/                Optional notification receiver
├── data/                  Deterministic seed fixture
├── e2e_test/              Test suites, helpers, doubles, and strategies
├── docs/                  Public product, testing, and archive docs
├── failure-proof/         Failure evidence logs and patches
├── openapi.yaml           Public API contract
└── scripts/               Build/runtime support scripts
```

## Documentation

See [`docs/README.md`](docs/README.md) for the documentation map.

| Document | Use it for |
|---|---|
| [`docs/product/product-spec.md`](docs/product/product-spec.md) | Product behavior, scenarios, hard cases, and scoring |
| [`docs/testing/test-enablement-spec.md`](docs/testing/test-enablement-spec.md) | Cross-surface test design |
| [`e2e_test/TEST-STRATEGY.md`](e2e_test/TEST-STRATEGY.md) | Test architecture and execution guidance |
| [`docs/archive/original-spec.md`](docs/archive/original-spec.md) | Historical first specification summary |

## License and Intended Use

This repository is a public learning, experimentation, and testing demo. It is not designed for production commerce, real payments, or storage of personal data.

**Version:** 0.2.0
