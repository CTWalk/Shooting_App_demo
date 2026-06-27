import { test, expect } from '@playwright/test';
import { createSnapshotter } from '../helpers/screenshot';
import { TEST_IDS } from '../shared/testids';

test.beforeEach(async ({ request }) => {
  await request.post('/api/reset');
});

test.describe('Role Logins - Authentication and Session', () => {
  test('SC-01: Login and Logout works for Customer @smoke', async ({ page }) => {
    const snap = createSnapshotter(page, 'SC-01', 'Login_and_Logout_works_for_Customer');

    await page.goto('/login');
    await snap('Navigate_to_login_page');

    await page.getByTestId(TEST_IDS.loginEmail).fill('customer@example.com');
    await snap('Fill_email');

    await page.getByTestId(TEST_IDS.loginPassword).fill('commerce-demo');
    await snap('Fill_password');

    await page.getByTestId(TEST_IDS.loginSubmit).click();

    // Verify successful login navigation to /store
    await expect(page).toHaveURL(/\/store/);
    await snap('Customer_authenticated_on_store');

    await expect(page.getByText('Logout')).toBeVisible();
    await snap('Logout_button_visible_in_header');

    // Verify logout
    await page.getByText('Logout').click();
    await expect(page).toHaveURL(/\/login/);
    await snap('Redirected_to_login_after_logout');
  });

  test('SC-02: Login and Logout works for Support', async ({ page }) => {
    const snap = createSnapshotter(page, 'SC-02', 'Login_and_Logout_works_for_Support');

    await page.goto('/login');
    await snap('Navigate_to_login_page');

    await page.getByTestId(TEST_IDS.loginEmail).fill('support@example.com');
    await snap('Fill_email');

    await page.getByTestId(TEST_IDS.loginPassword).fill('commerce-demo');
    await snap('Fill_password');

    await page.getByTestId(TEST_IDS.loginSubmit).click();

    // Verify successful login navigation to support queue (/support)
    await expect(page).toHaveURL(/\/support/);
    await snap('Support_authenticated_on_support_console');

    await expect(page.getByText('Logout')).toBeVisible();
    await snap('Logout_button_visible_in_header');

    // Verify logout
    await page.getByText('Logout').click();
    await expect(page).toHaveURL(/\/login/);
    await snap('Redirected_to_login_after_logout');
  });

  test('SC-03: Login and Logout works for Operations', async ({ page }) => {
    const snap = createSnapshotter(page, 'SC-03', 'Login_and_Logout_works_for_Operations');

    await page.goto('/login');
    await snap('Navigate_to_login_page');

    await page.getByTestId(TEST_IDS.loginEmail).fill('ops@example.com');
    await snap('Fill_email');

    await page.getByTestId(TEST_IDS.loginPassword).fill('commerce-demo');
    await snap('Fill_password');

    await page.getByTestId(TEST_IDS.loginSubmit).click();

    // Verify successful login navigation to inventory (/ops/inventory)
    await expect(page).toHaveURL(/\/ops\/inventory/);
    await snap('Operations_authenticated_on_inventory');

    await expect(page.getByText('Logout')).toBeVisible();
    await snap('Logout_button_visible_in_header');

    // Verify logout
    await page.getByText('Logout').click();
    await expect(page).toHaveURL(/\/login/);
    await snap('Redirected_to_login_after_logout');
  });
});
