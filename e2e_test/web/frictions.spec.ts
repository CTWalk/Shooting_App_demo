import { test, expect } from '@playwright/test';
import { createSnapshotter } from '../helpers/screenshot';
import { TEST_IDS } from '../shared/testids';
import { openProductFromStore } from '../helpers/navigation';

test.describe('Commerce Frictions and Discrepancies', () => {
  test.beforeEach(async ({ request }) => {
    await request.post('/api/reset');
  });

  test('SC-09: WELCOME20 coupon shows positive toast but backend rejects discount', async ({ page, request }) => {
    const snap = createSnapshotter(page, 'SC-09', 'WELCOME20_coupon_toast_but_backend_rejects');

    // Login and add to cart
    await page.goto('/login');
    await snap('Navigate_to_login_page');

    await page.getByTestId(TEST_IDS.loginEmail).fill('customer@example.com');
    await page.getByTestId(TEST_IDS.loginPassword).fill('commerce-demo');
    await snap('Fill_customer_credentials');

    await page.getByTestId(TEST_IDS.loginSubmit).click();
    await expect(page).toHaveURL(/\/store/);
    await snap('Customer_authenticated_on_store');

    // Open the product via a real click on the storefront card.
    await openProductFromStore(page, 'Packable Rain Shell');
    await expect(page).toHaveURL(/\/product\/packable-rain-shell/);
    await snap('Navigate_to_packable_rain_shell_product_page');

    // Select variant before adding to cart (button is disabled without selection)
    await page.getByTestId('product-variant-M').click();
    await snap('Select_M_variant');

    await page.getByTestId(TEST_IDS.productAddToCart).click();
    // Add-to-cart navigates to /cart automatically
    await page.waitForURL(/\/cart/, { timeout: 5000 });
    await snap('Navigate_to_cart_page');

    // Submit coupon
    await page.getByTestId(TEST_IDS.cartCouponInput).fill('WELCOME20');
    await page.getByTestId(TEST_IDS.cartCouponApply).click();

    // Check UI optimism — the toast shows the server's ambiguous acknowledgment message
    // Use hasText filter because earlier toasts (login, add-to-cart) may still be present
    const toast = page.locator('.toast', { hasText: 'Coupon received. Eligibility check completed.' });
    await expect(toast).toBeVisible();
    await snap('Toast_confirms_coupon_received_optimistically');

    // Check backend truth via API
    const stateRes = await request.get('/api/state');
    const state = await stateRes.json();

    // Verify it was actually rejected asynchronously by the backend
    expect(state.state.coupon.status).toBe('rejected');
    expect(state.state.coupon.reason).toContain('WELCOME20 is expired');
    await snap('Backend_rejected_coupon_despite_positive_toast');
  });

  test('SC-10: Shipping quote delay is real and observable', async ({ page }) => {
    const snap = createSnapshotter(page, 'SC-10', 'Shipping_quote_delay_real_and_observable');

    // Customer Checkout
    await page.goto('/login');
    await snap('Navigate_to_login_page');

    await page.getByTestId(TEST_IDS.loginEmail).fill('customer@example.com');
    await page.getByTestId(TEST_IDS.loginPassword).fill('commerce-demo');
    await snap('Fill_customer_credentials');

    await page.getByTestId(TEST_IDS.loginSubmit).click();
    await expect(page).toHaveURL(/\/store/);
    await snap('Customer_authenticated_on_store');

    // Open the product via a real click on the storefront card.
    await openProductFromStore(page, 'Packable Rain Shell');
    await expect(page).toHaveURL(/\/product\/packable-rain-shell/);
    await snap('Navigate_to_packable_rain_shell_product_page');

    // Select variant before adding to cart
    await page.getByTestId('product-variant-M').click();
    await snap('Select_M_variant');

    await page.getByTestId(TEST_IDS.productAddToCart).click();
    // Add-to-cart navigates to /cart automatically
    await page.waitForURL(/\/cart/, { timeout: 5000 });
    await expect(page.locator('.cart-line')).toHaveCount(1);

    // Proceed to checkout via the Checkout button (human navigation)
    await page.getByTestId(TEST_IDS.cartCheckout).click();
    await page.waitForURL(/\/checkout/, { timeout: 5000 });
    await snap('Navigate_to_checkout_page');

    // Fill address form using correct field names from checkout.component.ts
    await page.getByTestId(TEST_IDS.checkoutAddressName).fill('John Test');
    await page.getByTestId(TEST_IDS.checkoutAddressLine).fill('123 Fake Street');
    await page.getByTestId(TEST_IDS.checkoutCity).fill('Test City');
    await snap('Fill_address_form_fields');

    // Start timing
    const startTime = Date.now();

    // Request Quote (button text is lowercase per the template)
    await page.getByTestId(TEST_IDS.checkoutRequestQuote).click();

    // Wait for the quote-ready badge (.badge.good appears when quoteStatus === 'ready')
    await expect(page.locator('.badge.good')).toBeVisible({ timeout: 5000 });

    const elapsed = Date.now() - startTime;
    await snap('Shipping_quote_ready_badge_visible_after_real_delay');

    // Assure delay is greater than 1s (the backend specifies minimum 1300ms)
    expect(elapsed).toBeGreaterThan(1200);
  });

  test('SC-11: Backend guards reject unavailable variant', async ({ page }) => {
    const snap = createSnapshotter(page, 'SC-11', 'Backend_guards_reject_unavailable_variant');

    // Login Customer via browser
    await page.goto('/login');
    await snap('Navigate_to_login_page');

    await page.getByTestId(TEST_IDS.loginEmail).fill('customer@example.com');
    await page.getByTestId(TEST_IDS.loginPassword).fill('commerce-demo');
    await snap('Fill_customer_credentials');

    await page.getByTestId(TEST_IDS.loginSubmit).click();
    await expect(page).toHaveURL(/\/store/);
    await snap('Customer_authenticated_on_store');

    // Use page.request (shares session cookie with the browser page) to hit the API directly
    // aerotrail-runner size "10" has 0 stock in seed data — the backend must reject it
    const addRes = await page.request.post('/api/cart/items', {
      data: { productId: 'aerotrail-runner', variant: '10', quantity: 1 }
    });

    const body = await addRes.json();

    // Backend rejects out-of-stock variants with a 409 and a specific error message
    expect(addRes.status()).toBe(409);
    expect(body.error).toBe('Select an available variant before adding to cart.');
    await snap('Backend_returned_409_for_out_of_stock_variant');
  });
});
