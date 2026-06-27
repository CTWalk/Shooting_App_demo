import { test, expect } from '@playwright/test';
import { createSnapshotter } from '../helpers/screenshot';
import { TEST_IDS } from '../shared/testids';

test.describe('Role-Based Access Control', () => {
  test.beforeEach(async ({ request }) => {
    await request.post('/api/reset');
  });

  test('SC-04: Route guards prevent wrong-role UI access', async ({ page }) => {
    const snap = createSnapshotter(page, 'SC-04', 'Route_guards_prevent_wrong_role_UI_access');

    // Login as Customer
    await page.goto('/login');
    await snap('Navigate_to_login_page');

    await page.getByTestId(TEST_IDS.loginEmail).fill('customer@example.com');
    await page.getByTestId(TEST_IDS.loginPassword).fill('commerce-demo');
    await snap('Fill_customer_credentials');

    await page.getByTestId(TEST_IDS.loginSubmit).click();
    await expect(page).toHaveURL(/\/store/);
    await snap('Customer_authenticated_on_store');

    // Direct-URL access attempt: a customer has no nav link to /reports, so the
    // realistic bypass is typing the URL. This stays a goto by design — the route
    // guard reaction is exactly what this scenario verifies.
    await page.goto('/#/reports');

    // UI should bounce user to Access Denied
    await expect(page).toHaveURL(/\/access-denied/);
    await snap('Route_guard_redirected_to_access_denied');
  });

  test('SC-05: Backend API rejects bypassed API calls', async ({ request }) => {
    // NOTE: This is a pure API test — no browser page object is available,
    // so no screenshots can be captured. Evidence is in the assertion log only.

    // 1. Establish Customer session
    const loginRes = await request.post('/api/auth/login', {
      data: { email: 'customer@example.com', password: 'commerce-demo' }
    });
    expect(loginRes.ok()).toBeTruthy();

    // 2. Attempt to fetch restricted Support API (/api/orders)
    const interceptRes = await request.get('/api/orders');

    // Expect standard rejection
    expect(interceptRes.status()).toBe(403);
    const result = await interceptRes.json();
    expect(result.error).toBe('This account cannot perform that action.');
  });
});
