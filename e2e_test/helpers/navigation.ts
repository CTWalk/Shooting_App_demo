/**
 * Human-like navigation helpers for the CommerceOps E2E suite.
 *
 * These replace direct `page.goto('#/...')` URL jumps with the real clicks a
 * human tester would perform, so the regression suite exercises the app's
 * routing/linking exactly as a user does.
 */

import { Page, expect } from '@playwright/test';

/**
 * Opens a product detail page from the storefront the way a human would:
 * locate the product card by its exact title and click its "View" link.
 *
 * Exact (heading-level, exact-text) matching is mandatory because the catalog
 * intentionally contains similar names — e.g. "AeroTrail Runner" vs
 * "AeroTrail Runner Plus" — and a substring match would be ambiguous and could
 * silently open the wrong product.
 *
 * @param page         Playwright Page object for the current test.
 * @param productName  The exact product title shown on its storefront card.
 */
export async function openProductFromStore(page: Page, productName: string): Promise<void> {
  const card = page.locator('article.product-card').filter({
    has: page.getByRole('heading', { level: 2, name: productName, exact: true })
  });
  await expect(card).toHaveCount(1);
  await card.getByRole('link', { name: 'View' }).click();
}
