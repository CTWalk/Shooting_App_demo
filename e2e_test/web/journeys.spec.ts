import { test, expect } from '@playwright/test';
import { createSnapshotter } from '../helpers/screenshot';
import { TEST_IDS } from '../shared/testids';
import { openProductFromStore } from '../helpers/navigation';

test.describe('End to End Human Journeys', () => {
  test.beforeEach(async ({ request }) => {
    await request.post('/api/reset');
  });

  test('SC-12: A human tester can complete a checkout scenario & logs events @smoke', async ({ page }) => {
    const snap = createSnapshotter(page, 'SC-12', 'Complete_checkout_scenario_logs_events');

    // 1. Login Customer
    await page.goto('/login');
    await snap('Navigate_to_login_page');

    await page.getByTestId(TEST_IDS.loginEmail).fill('customer@example.com');
    await page.getByTestId(TEST_IDS.loginPassword).fill('commerce-demo');
    await snap('Fill_customer_credentials');

    await page.getByTestId(TEST_IDS.loginSubmit).click();
    await expect(page).toHaveURL(/\/store/);
    await snap('Customer_authenticated_on_store');

    // 2. Open product, select variant, then Add to Cart (button is disabled until a variant is chosen)
    await openProductFromStore(page, 'Packable Rain Shell');
    await expect(page).toHaveURL(/\/product\/packable-rain-shell/);
    await snap('Navigate_to_packable_rain_shell_product_page');

    await page.getByTestId('product-variant-S').click();
    await snap('Select_S_variant');

    await page.getByTestId(TEST_IDS.productAddToCart).click();
    // Use hasText filter because login toast may still be visible alongside add-to-cart toast
    await expect(page.locator('.toast', { hasText: 'added to cart' })).toBeVisible();
    await snap('Item_added_to_cart_toast_visible');

    // 3. Review Cart — add-to-cart auto-navigates here; cart uses class cart-line (not cart-item)
    await page.waitForURL(/\/cart/, { timeout: 5000 });
    await expect(page.locator('.cart-line')).toHaveCount(1);
    await snap('Cart_shows_one_line_item');

    // Proceed to checkout via the Checkout button (not "Proceed to Checkout")
    await page.getByTestId(TEST_IDS.cartCheckout).click();
    await page.waitForURL(/\/checkout/, { timeout: 5000 });
    await snap('Navigated_to_checkout_via_Checkout_button');

    // 4. Fill Checkout Form — correct field names from checkout.component.ts template
    await page.getByTestId(TEST_IDS.checkoutAddressName).fill('Human Tester');
    await page.getByTestId(TEST_IDS.checkoutCity).fill('Test City');
    await page.getByTestId(TEST_IDS.checkoutAddressLine).fill('456 Real Avenue');
    await snap('Fill_shipping_address_form');

    // 5. Get Shipping Quote (button text is lowercase per template; :has-text is case-insensitive)
    await page.getByTestId(TEST_IDS.checkoutRequestQuote).click();
    // Quote-ready indicator is a .badge.good element (not .quote-result.ready)
    await expect(page.locator('.badge.good')).toBeVisible({ timeout: 5000 });
    await snap('Shipping_quote_ready_badge_visible');

    // 6. Fill Payment Frame — field names from payment-frame.html
    const checkoutFrame = page.frameLocator('[data-testid="checkout-payment-frame"]');
    await checkoutFrame.locator('input[name="cardName"]').fill('Human Tester');
    await checkoutFrame.locator('input[name="cardNumber"]').fill('4242424242424242');
    await checkoutFrame.locator('input[name="cardExpiry"]').fill('12/26');
    await checkoutFrame.locator('input[name="cardCvc"]').fill('123');
    await snap('Fill_payment_iframe_with_card_details');

    // Submit the iframe form — this posts commerceops:payment-complete to the parent
    await checkoutFrame.locator('button[type="submit"]').click();

    // 7. Wait for payment to be acknowledged server-side
    await expect(page.locator('.notice.good')).toContainText('Payment completion is persisted.');
    await snap('Payment_confirmed_notice_visible');

    // 8. Place Order
    await page.getByTestId(TEST_IDS.checkoutPlaceOrder).click();

    // 9. App navigates to /orders after placing order
    await expect(page).toHaveURL(/\/orders/);
    // Verify the order list renders (orders page heading)
    await expect(page.locator('h1')).toContainText('Orders');
    await snap('Order_placed_redirected_to_orders_page');

    // 10. EVENT LOG VERIFICATION — response structure is { state: {...}, user: ... }
    const stateRes = await page.request.get('/api/state');
    const stateEnvelope = await stateRes.json();

    // Confirm the order_placed event was logged (server uses eventType "order_placed")
    expect(stateEnvelope.state.events.some((e: { eventType: string }) => e.eventType === 'order_placed')).toBeTruthy();
    await snap('API_state_confirms_order_placed_event_logged');
  });

  test('SC-13: A support role can complete a refund flow', async ({ page }) => {
    const snap = createSnapshotter(page, 'SC-13', 'Support_role_completes_refund_flow');

    // Use seed order ORD-1001 (status: delivered, paymentStatus: paid, fulfillmentStatus: delivered)
    // It is eligible for return approval then refund without any additional staging.

    // Login as Support
    await page.goto('/login');
    await snap('Navigate_to_login_page');

    await page.getByTestId(TEST_IDS.loginEmail).fill('support@example.com');
    await page.getByTestId(TEST_IDS.loginPassword).fill('commerce-demo');
    await snap('Fill_support_credentials');

    await page.getByTestId(TEST_IDS.loginSubmit).click();
    await expect(page).toHaveURL(/\/support/);
    await snap('Support_authenticated_on_support_console');

    // Support page auto-selects the first order (ORD-1001) from state.orders
    await expect(page.locator('.order-pick').first()).toBeVisible();

    // Verify ORD-1001 is selected and shows a delivered status
    await expect(page.locator('aside h2')).toContainText('ORD-1001');
    await expect(page.locator('.badge-row').filter({ hasText: 'delivered' })).toBeVisible();
    await snap('ORD_1001_selected_with_delivered_status');

    // Approve the return first (required before a refund can be issued)
    await page.getByTestId(TEST_IDS.supportApproveReturn).click();
    await expect(page.locator('.toast', { hasText: 'Return approved.' })).toBeVisible();
    await snap('Return_approved_toast_visible');

    // Issue the refund (now eligible: paymentStatus=paid, returnStatus=approved)
    await page.getByTestId(TEST_IDS.supportRefund).click();
    await expect(page.locator('.toast', { hasText: 'Refund issued.' })).toBeVisible();
    await snap('Refund_issued_toast_visible');

    // Verify the badge-row now contains the "refunded" status
    await expect(page.locator('.badge-row').filter({ hasText: 'refunded' })).toBeVisible();
    await snap('Order_status_updated_to_refunded');
  });
});
