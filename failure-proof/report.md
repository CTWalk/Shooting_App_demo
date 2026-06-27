# Failure-Proof Report

Status: complete.

This report shows that every host-runnable test case failed at least once from a realistic application, schema, integration, or build regression. Suite-level failure alone was not counted.

This public demo repo preserves evidence files only:

- raw sanitized logs: `failure-proof/logs/*.log`
- source mutation patches: `failure-proof/mutants/*.patch`
- public summary: `FAILURE_PROOF.md`

The intentionally broken commits used to generate this evidence are not included in this repo. Apply one patch on a throwaway branch to reproduce a specific failure.

## Coverage summary

| Surface | Individual cases covered |
| --- | ---: |
| API/shared pytest | 30 / 30 |
| DB pytest | 7 / 7 |
| Visual/OpenCV pytest | 4 / 4 |
| Webhook pytest | 6 / 6 |
| Notify pytest | 4 / 4 |
| Playwright web | 17 / 17 |
| Total host-runnable cases | 68 / 68 |

Mobile/Appium tests were not included because they are environment-gated and not host-runnable in the default local test flow.

## Mutants

| ID | Realistic regression | Command used | Raw log | Patch |
| --- | --- | --- | --- | --- |
| M01 | Auth cookie name drifted from the OpenAPI/session contract. | `PYTEST_ADDOPTS="-vv --tb=short" bash e2e_test/run-all.sh api` | `failure-proof/logs/m01-api-auth-cookie.log` | `failure-proof/mutants/m01-auth-cookie-contract.patch` |
| M02 | `/api/state` response envelope changed from `{ state, user }` to `{ ok, user }`. | `PYTEST_ADDOPTS="-vv --tb=short" bash e2e_test/run-all.sh api` | `failure-proof/logs/m02-api-state-envelope.log` | `failure-proof/mutants/m02-state-envelope-regression.patch` |
| M03 | Missing `DATABASE_URL` guard exited successfully instead of failing fast. | `PYTEST_ADDOPTS="-vv --tb=short -k backend_requires_database_url" bash e2e_test/run-all.sh db` | `failure-proof/logs/m03-db-url-exit-code.log` | `failure-proof/mutants/m03-database-url-exit-code.patch` |
| M04 | Database schema lost FK and stock check constraints. | `docker compose down -v`; then `PYTEST_ADDOPTS="-vv --tb=short -k 'constraints_rollback_invalid_stock or relational_constraints_reject_invalid_rows'" bash e2e_test/run-all.sh db` | `failure-proof/logs/m04-db-schema-reset.log`, `failure-proof/logs/m04-db-schema-constraints.log` | `failure-proof/mutants/m04-schema-constraint-drift.patch` |
| M05 | DB/API parity endpoint returned the wrong state envelope. | `PYTEST_ADDOPTS="-vv --tb=short -k schema_migration_and_seed_match_api" bash e2e_test/run-all.sh db` | `failure-proof/logs/m05-db-api-parity-envelope.log` | `failure-proof/mutants/m05-db-api-parity-envelope.patch` |
| M06 | Order creation skipped `order_items` child-row persistence. | `PYTEST_ADDOPTS="-vv --tb=short -k order_flow_persists_relations_atomically" bash e2e_test/run-all.sh db` | `failure-proof/logs/m06-db-order-items-persistence.log` | `failure-proof/mutants/m06-order-items-persistence.patch` |
| M07 | Reset endpoint returned current mutable state instead of restoring seed data. | `PYTEST_ADDOPTS="-vv --tb=short -k reset_restores_mutable_tables" bash e2e_test/run-all.sh db` | `failure-proof/logs/m07-db-reset-noop.log` | `failure-proof/mutants/m07-reset-noop.patch` |
| M08 | Duplicate inbound payment webhook events were reapplied instead of reported idempotently. | `PYTEST_ADDOPTS="-vv --tb=short -k payment_webhook_duplicate_is_recorded_not_reapplied" bash e2e_test/run-all.sh db` | `failure-proof/logs/m08-db-webhook-idempotency.log` | `failure-proof/mutants/m08-webhook-idempotency-disabled.patch` |
| M09 | Report canvas dimensions changed from 840×430 to 800×400. | `npm run build`; then `PYTEST_ADDOPTS="-vv --tb=short" bash e2e_test/run-all.sh visual` | `failure-proof/logs/m09-build-mutated-canvas.log`, `failure-proof/logs/m09-visual-canvas-dimensions-after-build.log` | `failure-proof/mutants/m09-canvas-dimension-regression.patch` |
| M10 | Inbound webhook signature validation used the wrong rotated secret. | `PYTEST_ADDOPTS="-vv --tb=short -k inbound" bash e2e_test/run-all.sh webhooks` | `failure-proof/logs/m10-webhooks-inbound-signature.log` | `failure-proof/mutants/m10-inbound-signature-rotation.patch` |
| M11 | Outbound webhooks became enabled by default, used unstable retry IDs, and signed with the wrong secret. | `PYTEST_ADDOPTS="-vv --tb=short -k outbound" bash e2e_test/run-all.sh webhooks` | `failure-proof/logs/m11-webhooks-outbound-delivery.log` | `failure-proof/mutants/m11-outbound-webhook-regressions.patch` |
| M12 | Notify receiver trusted bad signatures, changed public message templates, and delivered even when targets were unset. | `PYTEST_ADDOPTS="-vv --tb=short" bash e2e_test/run-all.sh notify` | `failure-proof/logs/m12-notify-trust-template-config.log` | `failure-proof/mutants/m12-notify-trust-template-config.patch` |
| M13 | Login default routing sent every role to `/orders`. | `bash e2e_test/run-all.sh web` | `failure-proof/logs/m13-web-login-default-route.log` | `failure-proof/mutants/m13-login-default-route-regression.patch` |
| M14 | Backend role guard allowed wrong-role API calls instead of returning 403. | `DATABASE_URL=postgres://commerceops:commerceops@127.0.0.1:5432/commerceops_test npm run test:e2e -- --grep "SC-05"` | `failure-proof/logs/m14-web-backend-rbac-bypass.log` | `failure-proof/mutants/m14-backend-rbac-bypass.patch` |
| M15 | Built page title lost QA demo wording and `/api/state` hid public seed data. | `docker compose up -d --no-build postgres`; then `DATABASE_URL=postgres://commerceops:commerceops@127.0.0.1:5432/commerceops_test npm run build && npm run test:e2e -- --grep "SC-1[45]"` | `failure-proof/logs/m15-web-system-title-state.log` | `failure-proof/mutants/m15-system-title-state-regression.patch` |

Note for M09: `failure-proof/logs/m09-visual-canvas-dimensions.log` records the first no-rebuild run, which stayed green because the visual suite exercises the built app artifact. After rebuilding, all four visual tests failed on the changed image shape.

## Per-test failure matrix

### API/shared pytest

| Test case | Mutant | Failure reason/excerpt |
| --- | --- | --- |
| `e2e_test/shared/test_harness.py::test_shared_harness` | M01 | Expected `commerceops_session`, received cookie `commerceops_session_v2`. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[GET-/api/orders-None-customer]` | M01 | OpenAPI rejected request security: `SecurityValidationError: Security not found ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[POST-/api/orders/ORD-1001/fulfillment-body14-customer]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_shipping_quote_transitions_without_fixed_sleep` | M01 | OpenAPI rejected request security after the session cookie name drifted. |
| `e2e_test/api/test_business_rules.py::test_failed_payment_refund_guard` | M01 | OpenAPI rejected request security after the session cookie name drifted. |
| `e2e_test/api/test_business_rules.py::test_welcome20_is_rejected_in_backend_truth` | M01 | OpenAPI rejected request security after the session cookie name drifted. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[POST-/api/orders-body2-support]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[PATCH-/api/inventory-body15-customer]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[GET-/api/reports-None-customer]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[POST-/api/checkout/shipping-quote-body8-support]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[DELETE-/api/cart/items/missing-None-support]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[POST-/api/orders/ORD-1001/return-request-body10-support]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[POST-/api/cart/items-body3-support]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[POST-/api/orders/ORD-1001/approve-return-None-customer]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[POST-/api/checkout/payment-complete-body9-support]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[POST-/api/orders/ORD-1001/refund-None-customer]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[POST-/api/orders/ORD-1001/notes-body11-customer]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[POST-/api/coupons/apply-body6-support]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[POST-/api/checkout/start-body7-support]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_business_rules.py::test_inventory_zero_rejects_later_cart_add` | M01 | OpenAPI rejected request security after the session cookie name drifted. |
| `e2e_test/api/test_business_rules.py::test_rbac_matrix[PATCH-/api/cart/items/missing-body4-support]` | M01 | OpenAPI rejected request security: `SecurityValidationError ... sessionCookie`. |
| `e2e_test/api/test_coverage_gaps.py::test_save10_rejected_below_threshold_then_applied_above` | M01 | OpenAPI rejected request security after the session cookie name drifted. |
| `e2e_test/api/test_coverage_gaps.py::test_similar_product_names_are_disambiguated` | M01 | OpenAPI rejected request security after the session cookie name drifted. |
| `e2e_test/api/test_coverage_gaps.py::test_cross_role_chain_ops_customer_support` | M01 | OpenAPI rejected request security after the session cookie name drifted. |
| `e2e_test/api/test_coverage_gaps.py::test_bulk15_is_ops_only_and_rejected_at_customer_checkout` | M01 | OpenAPI rejected request security after the session cookie name drifted. |
| `e2e_test/api/test_coverage_gaps.py::test_hazmat_express_blocked_then_standard_allowed` | M01 | OpenAPI rejected request security after the session cookie name drifted. |
| `e2e_test/api/test_coverage_gaps.py::test_hazmat_fulfillment_blocked_until_shipping_fixed` | M01 | OpenAPI rejected request security after the session cookie name drifted. |
| `e2e_test/api/test_coverage_gaps.py::test_freeship_removes_standard_shipping_only` | M01 | OpenAPI rejected request security after the session cookie name drifted. |
| `e2e_test/api/test_contract.py::test_openapi_live_covers_every_documented_route` | M01 | OpenAPI rejected documented live calls because the expected session cookie was absent. |
| `e2e_test/api/test_contract.py::test_contract_smoke` | M02 | OpenAPI response validation failed when `/api/state` stopped returning the documented `state` envelope. |

### DB pytest

| Test case | Mutant | Failure reason/excerpt |
| --- | --- | --- |
| `e2e_test/db/test_database.py::test_schema_migration_and_seed_match_api` | M05 | `KeyError: 'state'` because DB/API parity expected the canonical `/api/state` envelope. |
| `e2e_test/db/test_database.py::test_backend_requires_database_url` | M03 | `assert 0 != 0`; backend exited success when `DATABASE_URL` was missing. |
| `e2e_test/db/test_database.py::test_order_flow_persists_relations_atomically` | M06 | `assert 0 == 1`; order row existed but `order_items` child row was not persisted. |
| `e2e_test/db/test_database.py::test_constraints_rollback_invalid_stock` | M04 | `Failed: DID NOT RAISE CheckViolation`; negative stock was accepted. |
| `e2e_test/db/test_database.py::test_reset_restores_mutable_tables` | M07 | Reset fixture assertion failed: `assert state["nextOrderNumber"] == 2001`. |
| `e2e_test/db/test_database.py::test_relational_constraints_reject_invalid_rows` | M04 | `Failed: DID NOT RAISE ForeignKeyViolation`; orphan session row was accepted. |
| `e2e_test/db/test_database.py::test_payment_webhook_duplicate_is_recorded_not_reapplied` | M08 | `KeyError: 'duplicate'`; duplicate webhook was reapplied instead of recorded idempotently. |

### Visual/OpenCV pytest

| Test case | Mutant | Failure reason/excerpt |
| --- | --- | --- |
| `e2e_test/visual_cv/test_canvas.py::test_refund_marker_count_matches_report` | M09 | Canvas capture shape changed: `assert (400, 800) == (430, 840)`. |
| `e2e_test/visual_cv/test_canvas.py::test_paid_and_failed_bars_match_backend` | M09 | Canvas capture shape changed: `assert (400, 800) == (430, 840)`. |
| `e2e_test/visual_cv/test_canvas.py::test_capture_is_fixed_size` | M09 | Canvas capture shape changed: `assert (400, 800) == (430, 840)`. |
| `e2e_test/visual_cv/test_canvas.py::test_seed_canvas_matches_baseline_and_blank_fails` | M09 | Canvas capture shape changed: `assert (400, 800) == (430, 840)`. |

### Webhook pytest

| Test case | Mutant | Failure reason/excerpt |
| --- | --- | --- |
| `e2e_test/webhooks/test_inbound.py::test_inbound_error_codes` | M10 | Expected invalid status to return 400, but signature failure returned 401. |
| `e2e_test/webhooks/test_inbound.py::test_inbound_idempotency_records_duplicate_without_reapply` | M10 | `KeyError: 'applied'`; signed valid webhook was rejected before idempotency behavior could run. |
| `e2e_test/webhooks/test_inbound.py::test_inbound_signature_and_state_apply` | M10 | Expected signed webhook status 200, received 401. |
| `e2e_test/webhooks/test_outbound.py::test_outbound_retries_and_never_breaks_order_api` | M11 | Retry event IDs changed: `assert 3 == 1` unique IDs. |
| `e2e_test/webhooks/test_outbound.py::test_outbound_order_delivery_is_signed` | M11 | `assert False`; delivery signature was invalid. |
| `e2e_test/webhooks/test_outbound.py::test_webhook_feature_is_inert_when_unset` | M11 | Expected no sink deliveries, but outbound webhook fired while unset. |

### Notify pytest

| Test case | Mutant | Failure reason/excerpt |
| --- | --- | --- |
| `e2e_test/notify/test_notify.py::test_receiver_rejects_bad_signature` | M12 | Expected 401, received 200 for a bad signature. |
| `e2e_test/notify/test_notify.py::test_order_fans_out_exact_slack_and_telegram_messages` | M12 | Template drifted from `✅ Order ORD-2001 placed — total $114.43` to `Order ORD-2001 was created`. |
| `e2e_test/notify/test_notify.py::test_refund_template` | M12 | Template drifted from `💸 Refund issued for ORD-1001` to `Refund completed: ORD-1001`. |
| `e2e_test/notify/test_notify.py::test_notify_targets_are_inert_when_unset` | M12 | Expected no captured messages, but default targets emitted deliveries. |

### Playwright web

| Test case | Mutant | Failure reason/excerpt |
| --- | --- | --- |
| `[chromium] › e2e_test/web/auth.logins.spec.ts:10:7 › Role Logins - Authentication and Session › SC-01: Login and Logout works for Customer @smoke` | M13 | Expected `/store`, received `http://localhost:4173/#/orders`. |
| `[chromium] › e2e_test/web/auth.logins.spec.ts:37:7 › Role Logins - Authentication and Session › SC-02: Login and Logout works for Support` | M13 | Expected `/support`, received `http://localhost:4173/#/access-denied`. |
| `[chromium] › e2e_test/web/auth.logins.spec.ts:64:7 › Role Logins - Authentication and Session › SC-03: Login and Logout works for Operations` | M13 | Expected `/ops/inventory`, received `http://localhost:4173/#/access-denied`. |
| `[chromium] › e2e_test/web/rbac.spec.ts:10:7 › Role-Based Access Control › SC-04: Route guards prevent wrong-role UI access` | M13 | Expected `/store`, received `http://localhost:4173/#/orders`. |
| `[chromium] › e2e_test/web/rbac.spec.ts:35:7 › Role-Based Access Control › SC-05: Backend API rejects bypassed API calls` | M14 | Expected status 403, received 200. |
| `[chromium] › e2e_test/web/structural.spec.ts:11:7 › Structural Traps Integrity › SC-06: Shadow DOM <size-picker> is a real Web Component with shadow root` | M13 | Expected `/store`, received `http://localhost:4173/#/orders`. |
| `[chromium] › e2e_test/web/structural.spec.ts:47:7 › Structural Traps Integrity › SC-07: Payment iframe is a real iframe with real form fields` | M13 | Expected `/store`, received `http://localhost:4173/#/orders`. |
| `[chromium] › e2e_test/web/structural.spec.ts:96:7 › Structural Traps Integrity › SC-08: Canvas report renders real chart data that cannot be read from the DOM` | M13 | Expected `/ops/inventory`, received `http://localhost:4173/#/access-denied`. |
| `[chromium] › e2e_test/web/frictions.spec.ts:11:7 › Commerce Frictions and Discrepancies › SC-09: WELCOME20 coupon shows positive toast but backend rejects discount` | M13 | Expected `/store`, received `http://localhost:4173/#/orders`. |
| `[chromium] › e2e_test/web/frictions.spec.ts:60:7 › Commerce Frictions and Discrepancies › SC-10: Shipping quote delay is real and observable` | M13 | Expected `/store`, received `http://localhost:4173/#/orders`. |
| `[chromium] › e2e_test/web/frictions.spec.ts:116:7 › Commerce Frictions and Discrepancies › SC-11: Backend guards reject unavailable variant` | M13 | Expected `/store`, received `http://localhost:4173/#/orders`. |
| `[chromium] › e2e_test/web/journeys.spec.ts:11:7 › End to End Human Journeys › SC-12: A human tester can complete a checkout scenario & logs events @smoke` | M13 | Expected `/store`, received `http://localhost:4173/#/orders`. |
| `[chromium] › e2e_test/web/journeys.spec.ts:94:7 › End to End Human Journeys › SC-13: A support role can complete a refund flow` | M13 | Expected `/support`, received `http://localhost:4173/#/access-denied`. |
| `[chromium] › e2e_test/web/system.serve-build.spec.ts:9:7 › System Core Routing and State Determinism › SC-14: Angular 21 build output is served by server.js` | M15 | Expected title `CommerceOps QA Demo`, received `CommerceOps`. |
| `[chromium] › e2e_test/web/system.serve-build.spec.ts:21:7 › System Core Routing and State Determinism › SC-15: POST /api/reset reliably restores seed state & GET /api/state is sufficient` | M15 | Expected public seed data length greater than 0, received 0. |
| `[chromium] › e2e_test/web/testids.foundation.spec.ts:17:5 › @testids-foundation: every registry entry resolves on its owning screen` | M13 | Expected `/store`, received `http://localhost:4173/#/orders`. |
| `[chromium] › e2e_test/web/testids.foundation.spec.ts:119:5 › @shadow-testids: shadow picker and cart line use shared dynamic ids` | M13 | Expected `/store`, received `http://localhost:4173/#/orders`. |

## Reproduction notes

To inspect a specific regression without changing `main`, apply one patch from `failure-proof/mutants/` on a throwaway branch, run the command in the table, then discard that throwaway branch.

The public demo repo stores evidence files only. The private broken-history branch used to generate the evidence is intentionally not included here.
