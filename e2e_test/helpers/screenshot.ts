/**
 * Screenshot evidence helper for the CommerceOps E2E suite.
 *
 * Usage — at the top of each test:
 *   const snap = createSnapshotter(page, 'SC-01', 'Login_and_Logout_works_for_Customer');
 *
 * After each important action + any required wait:
 *   await snap('Navigate_to_login_page');
 *   await snap('Fill_email');
 *   ...
 *
 * Screenshots are written to:
 *   playwright-report/evidence-snapshots/<scenarioId>_<scenarioTitle>/<scenarioId>-<step>_<action>.png
 */

import { Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

// Resolved relative to the project root (cwd when `npx playwright test` is run).
const EVIDENCE_ROOT = path.join(process.cwd(), 'playwright-report', 'evidence-snapshots');

/**
 * Replaces characters that are illegal on common filesystems and collapses
 * runs of underscores so folder/file names stay readable.
 */
function sanitize(s: string): string {
  return s
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')   // strip filesystem-illegal chars
    .replace(/\s+/g, '_')                       // spaces → underscores
    .replace(/[^a-zA-Z0-9_\-.]/g, '_')         // anything else → underscore
    .replace(/_+/g, '_')                        // collapse multiple underscores
    .replace(/^_+|_+$/g, '');                   // trim leading/trailing underscores
}

/**
 * Returns an async `snap(actionLabel)` function scoped to one test scenario.
 * Each call increments a zero-padded step counter and writes a viewport
 * screenshot to the scenario's evidence folder.
 *
 * @param page          Playwright Page object for the current test.
 * @param scenarioId    E.g. 'SC-01' — used as filename prefix.
 * @param scenarioTitle Short human-readable title for the folder name.
 */
export function createSnapshotter(
  page: Page,
  scenarioId: string,
  scenarioTitle: string
): (actionLabel: string) => Promise<void> {
  const folderName = sanitize(`${scenarioId}_${scenarioTitle}`);
  const folderPath = path.join(EVIDENCE_ROOT, folderName);
  fs.mkdirSync(folderPath, { recursive: true });

  let step = 0;

  return async function snap(actionLabel: string): Promise<void> {
    step += 1;
    const paddedStep = String(step).padStart(2, '0');
    const fileName = `${scenarioId}-${paddedStep}_${sanitize(actionLabel)}.png`;
    await page.screenshot({ path: path.join(folderPath, fileName), fullPage: false });
  };
}
