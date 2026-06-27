# Failure-Proof Evidence

This repo includes evidence that each host-runnable test fails when a realistic regression is introduced. The purpose is to show that the test suite checks meaningful behavior rather than passing by coincidence.

## What is included

- `failure-proof/report.md`: per-test failure matrix
- `failure-proof/logs/*.log`: sanitized raw runner output
- `failure-proof/mutants/*.patch`: patch for each intentional regression

The evidence was produced in a private local validation branch. The broken commits are not included in this public demo repo.

## How to reproduce one failure

1. Create a throwaway branch.
2. Apply one patch from `failure-proof/mutants/`.
3. Run the command listed for that mutation in `failure-proof/report.md`.
4. Discard the throwaway branch when finished.

Do not apply mutation patches directly on `main`.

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

Mobile/Appium tests are environment-gated and are not part of the default host-runnable gate.
