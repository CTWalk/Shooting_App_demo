# CommerceOps QA Demo Test Enablement Spec

Status: canonical public testing design.

The same app is tested through several surfaces so regressions are caught at the cheapest reliable layer first. Browser tests cover browser-only behavior; API, database, webhook, visual, and notification tests verify lower-level truth directly.

## Test surfaces

| Surface | Tooling | Responsibility |
|---|---|---|
| Web | Playwright | Login, role routing, browser journeys, Shadow DOM, iframe, canvas reachability |
| API | pytest, requests, OpenAPI | Contract validation and business rules without UI ambiguity |
| Database | pytest, psycopg, PostgreSQL | Schema, constraints, persistence, rollback, and API parity |
| Webhooks | pytest, local sink | Signature validation, duplicate handling, retry behavior, inert defaults |
| Visual | Playwright capture, OpenCV | Canvas dimensions and semantic pixel checks |
| Notify | pytest, mock chat receiver | Signed receiver and exact outbound payloads |
| Mobile | Appium | Optional hybrid-device parity when an emulator is available |

## Design rules

- Assert durable truth, not only UI messages.
- Keep seed data deterministic.
- Keep optional integrations inert when env vars are unset.
- Prefer lower-level tests for business rules and browser tests for browser-only behavior.
- Keep local doubles inside `e2e_test/tools/`.

## Local gate

```bash
npm run check
npm run test:all
```

`npm run test:all` starts the required local services, resets app state between suites, and runs all host-runnable tests.
