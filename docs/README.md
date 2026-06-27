# CommerceOps QA Demo Documentation

This directory contains durable public documentation for understanding and extending the CommerceOps QA Demo. Detailed hard cases and scoring rules are public so tests can be reproduced and reviewed.

## Source-of-Truth Map

| Document | Audience | Status | Authority |
|---|---|---|---|
| [`product/product-spec.md`](product/product-spec.md) | Product contributors and test authors | Canonical | Product behavior, scenarios, hard cases, scoring, and acceptance criteria |
| [`testing/test-enablement-spec.md`](testing/test-enablement-spec.md) | Test contributors | Canonical design | Cross-surface testability, contracts, and automation architecture |
| [`../e2e_test/TEST-STRATEGY.md`](../e2e_test/TEST-STRATEGY.md) | Anyone running or extending tests | Canonical operations | Current test organization, selection, and execution |
| [`archive/original-spec.md`](archive/original-spec.md) | Maintainers researching design history | Historical | Original draft summary only; superseded by the canonical product specification |

Each test surface also has a colocated `STRATEGY.md` under [`../e2e_test/`](../e2e_test/README.md).

## Precedence

When documents disagree:

1. Running code, seed data, and `openapi.yaml` describe current implemented behavior.
2. `product/product-spec.md` describes intended product and QA behavior.
3. `testing/test-enablement-spec.md` describes intended cross-surface test design.
4. `e2e_test/TEST-STRATEGY.md` and suite strategies describe current test operation.
5. Archive material provides context only.

Implementation drift should be resolved deliberately: either fix the code to meet the contract or update the canonical document with the changed decision.
