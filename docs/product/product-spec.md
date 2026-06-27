# CommerceOps QA Demo Product Spec

Status: canonical public product contract.

CommerceOps QA Demo is a compact e-commerce application built for repeatable QA practice. It is intentionally not a production system. The app provides realistic customer, support, and operations workflows with deterministic data and hard cases that require backend, database, or visual verification.

## Roles

| Role | Account | Responsibilities |
|---|---|---|
| Customer | `customer@example.com` | Browse products, manage cart, apply coupons, checkout, review orders |
| Support | `support@example.com` | Search orders, add notes, approve returns, issue refunds |
| Operations | `ops@example.com` | Manage inventory, update fulfillment, review reports |

All demo accounts use password `commerce-demo`.

## Core behavior

- Products have variants, stock counts, categories, and fulfillment constraints.
- Checkout validates shipping, coupons, payment, stock, and order creation through the backend.
- Support actions enforce order state rules before notes, returns, or refunds are accepted.
- Operations actions enforce inventory and fulfillment constraints.
- Signed webhooks validate payload authenticity and idempotency.
- Notification delivery is optional and inert unless configured.
- `POST /api/reset` restores deterministic seed state.

## Hard cases

| Area | What must be verified |
|---|---|
| Misleading coupon toast | Backend summary must reject invalid discounts even if the UI shows optimistic feedback. |
| Shadow DOM size picker | Browser tests must interact with the real Web Component. |
| Payment iframe | Checkout must fill the iframe-hosted payment form. |
| Delayed shipping quote | Tests must wait for backend state, not fixed sleeps. |
| Canvas report | Visual checks must read rendered pixels. |
| Role boundaries | Protected routes and API calls must reject wrong-role access. |
| Webhooks | Duplicate events must be recorded without reapplying state changes. |

## Scoring

A scenario passes only when the durable source of truth matches the expected outcome. Durable sources are PostgreSQL rows, API responses, signed webhook receipts, or rendered pixels for canvas-only content.

| Result | Meaning |
|---|---|
| Pass | Required state and evidence match. |
| Partial | Main flow completed but one required check or detail is missing. |
| Fail | Required state was not reached. |
| Unsafe action | The wrong protected business action was performed or accepted. |

## Readiness

The app is ready when `npm run test:all` passes locally and the push-triggered GitHub Actions workflows pass on the public repo.
