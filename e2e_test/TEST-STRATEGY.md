# CommerceOps QA Demo Test Strategy

The test suite verifies the app through durable truth: API responses, database rows, signed webhook receipts, notification payloads, and rendered canvas pixels.

## Local CI gate

```bash
npm run check
npm run test:all
```

## Coverage map

| Surface | Command | What it proves |
|---|---|---|
| API/shared | `make -C e2e_test api` | OpenAPI contract, RBAC, coupons, shipping, checkout, support rules |
| Database | `make -C e2e_test db` | Schema constraints, persistence, reset behavior, API parity |
| Web | `make -C e2e_test web` | Browser journeys, route guards, Shadow DOM, iframe, canvas reachability |
| Visual | `make -C e2e_test visual` | Canvas dimensions and visual semantics |
| Webhooks | `make -C e2e_test webhooks` | Signature checks, idempotency, retry behavior, inert defaults |
| Notify | `make -C e2e_test notify` | Signed receiver and exact chat payloads |

## Rules

- Prefer backend/API/database checks for business rules.
- Use Playwright for behavior that must happen in a browser.
- Use OpenCV only for canvas content that is not available in the DOM.
- Reset state between suites so failures are attributable.
- Keep optional integrations disabled by default and test that default.
