# E2E Test Suite - Showcase Purpose

⚠️ **This folder contains E2E test scripts for **showcase and validation purposes only**.**

## Overview

These are end-to-end tests written with [Playwright](https://playwright.dev/) that validate the core functionality and happy paths of the CommerceOps demo platform.

## Important Notes

### Prerequisites

To run these tests, you need to have **Playwright** installed:

```bash
npm install
```

This will install `@playwright/test` as defined in `package.json`.

### Optional Usage

These tests are **completely optional** and are provided as:
- **Reference tests** to verify the platform's happy paths
- **Validation scripts** to ensure the application works as expected after setup
- **Learning material** to understand the platform's behavior

### Running Tests (Optional)

All commands below must be run from the **`Shooting_app/`** root directory. The `--config` flag is required because `playwright.config.ts` lives inside the `e2e_test/` subfolder, not the project root.

#### Run modes explained

| Flag | What you see | Best for |
|------|-------------|----------|
| _(none)_ | Headless — no browser window opens | CI / fast local runs |
| `--headed` | A real browser opens and you watch every action live | Observing test behaviour in real time |
| `--ui` | Playwright's interactive dashboard (timeline, steps, network, screenshots) | Debugging a failing test step-by-step |

#### Commands

```bash
# Run all tests (headless, fastest)
npx playwright test --config=e2e_test/playwright.config.ts

# Run all tests with a visible browser (headed / observe mode)
npx playwright test --config=e2e_test/playwright.config.ts --headed

# Open Playwright UI mode (interactive debugger)
npx playwright test --config=e2e_test/playwright.config.ts --ui

# Run a single spec file (headed example — swap --headed for --ui as needed)
npx playwright test --config=e2e_test/playwright.config.ts --headed e2e_test/web/auth.logins.spec.ts
npx playwright test --config=e2e_test/playwright.config.ts --headed e2e_test/web/rbac.spec.ts
npx playwright test --config=e2e_test/playwright.config.ts --headed e2e_test/web/journeys.spec.ts
npx playwright test --config=e2e_test/playwright.config.ts --headed e2e_test/web/frictions.spec.ts
npx playwright test --config=e2e_test/playwright.config.ts --headed e2e_test/web/structural.spec.ts
npx playwright test --config=e2e_test/playwright.config.ts --headed e2e_test/web/system.serve-build.spec.ts
```

## Test Organization

- **`auth.logins.spec.ts`** - Authentication and login flows
- **`rbac.spec.ts`** - Role-based access control validation
- **`journeys.spec.ts`** - End-to-end user journey scenarios
- **`frictions.spec.ts`** - Edge cases and realistic friction points
- **`structural.spec.ts`** - UI structure and component validation
- **`system.serve-build.spec.ts`** - Build and serve system validation

## Configuration

- **`playwright.config.ts`** - Playwright test configuration
- **`STRATEGY.md`** - Detailed test strategy documentation

## Support

Refer to the main README in the parent directory for general setup and usage instructions.

If you encounter issues with tests, it's likely due to environment or Playwright installation - these are optional and not required for basic usage of the CommerceOps platform.
