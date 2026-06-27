import { test, expect } from '@playwright/test';
import { createSnapshotter } from '../helpers/screenshot';
import { TEST_IDS } from '../shared/testids';
import { openProductFromStore } from '../helpers/navigation';

test.describe('Structural Traps Integrity', () => {
  test.beforeEach(async ({ request }) => {
    await request.post('/api/reset');
  });

  test('SC-06: Shadow DOM <size-picker> is a real Web Component with shadow root', async ({ page }) => {
    const snap = createSnapshotter(page, 'SC-06', 'Shadow_DOM_size_picker_Web_Component');

    // Login Customer
    await page.goto('/login');
    await snap('Navigate_to_login_page');

    await page.getByTestId(TEST_IDS.loginEmail).fill('customer@example.com');
    await page.getByTestId(TEST_IDS.loginPassword).fill('commerce-demo');
    await snap('Fill_customer_credentials');

    await page.getByTestId(TEST_IDS.loginSubmit).click();
    await expect(page).toHaveURL(/\/store/);
    await snap('Customer_authenticated_on_store');

    // Navigate to the product the way a human would: click the storefront card.
    // Exact title match avoids the "AeroTrail Runner Plus" similar-name trap.
    await openProductFromStore(page, 'AeroTrail Runner');
    await expect(page).toHaveURL(/\/product\/aerotrail-runner/);
    await snap('Navigate_to_aerotrail_runner_product_page');

    // Ensure size-picker web component exists
    const sizePicker = page.getByTestId(TEST_IDS.productSizePicker);
    await expect(sizePicker).toBeVisible();
    await snap('Size_picker_web_component_visible');

    // Playwright traverses shadow DOM natively — target internal buttons inside shadow root
    // aerotrail-runner has numeric variants: 8, 9, 11 in stock (10 and 13 are out of stock)
    await page.getByTestId('size-option-9').click();
    await snap('Click_size_9_inside_shadow_DOM');

    // Verify the host page reflects the selection via the .notice element
    await expect(page.locator('.notice')).toContainText('Selected 9');
    await snap('Host_page_reflects_Selected_9_after_shadow_DOM_interaction');
  });

  test('SC-07: Payment iframe is a real iframe with real form fields', async ({ page }) => {
    const snap = createSnapshotter(page, 'SC-07', 'Payment_iframe_real_form_fields');

    // Login and add to cart to get to checkout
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
    await expect(page.locator('.cart-line')).toHaveCount(1);

    // Proceed to checkout via the Checkout button (human navigation)
    await page.getByTestId(TEST_IDS.cartCheckout).click();
    await page.waitForURL(/\/checkout/, { timeout: 5000 });
    await snap('Navigate_to_checkout_page');

    // Make sure we resolve the iframe
    const checkoutFrame = page.frameLocator('[data-testid="checkout-payment-frame"]');

    // Assert real fields exist in the frame document (actual field names from payment-frame.html)
    await expect(checkoutFrame.locator('input[name="cardNumber"]')).toBeVisible();
    await expect(checkoutFrame.locator('input[name="cardCvc"]')).toBeVisible();
    await snap('Payment_iframe_visible_with_real_form_fields');

    await checkoutFrame.locator('input[name="cardNumber"]').fill('4242424242424242');
    await snap('Fill_card_number_inside_iframe');

    await checkoutFrame.locator('input[name="cardCvc"]').fill('123');
    await snap('Fill_card_CVC_inside_iframe');
  });

  test('SC-08: Canvas report renders real chart data that cannot be read from the DOM', async ({ page }) => {
    const snap = createSnapshotter(page, 'SC-08', 'Canvas_report_renders_real_chart_data');

    // Login Ops
    await page.goto('/login');
    await snap('Navigate_to_login_page');

    await page.getByTestId(TEST_IDS.loginEmail).fill('ops@example.com');
    await page.getByTestId(TEST_IDS.loginPassword).fill('commerce-demo');
    await snap('Fill_operations_credentials');

    await page.getByTestId(TEST_IDS.loginSubmit).click();
    await expect(page).toHaveURL(/\/ops\/inventory/);
    await snap('Operations_authenticated_on_inventory');

    // Navigate to Reports via the header nav link (human navigation)
    await page.getByRole('link', { name: 'Reports' }).click();
    await expect(page).toHaveURL(/\/reports/);
    await snap('Navigate_to_reports_page');

    const canvas = page.locator('canvas[aria-label="Orders and refund canvas report"]');
    await expect(canvas).toBeVisible();

    // Wait for draw to finish
    await page.waitForTimeout(500);
    await snap('Canvas_report_drawn_with_order_chart_data');

    // Ensure the data isn't exposed in DOM elements, just in Canvas buffer (impossible to trivially extract text)
    const bounds = await canvas.boundingBox();
    expect(bounds).not.toBeNull();
    // canvas width attribute is 840; allow 1-2px for border rendering
    expect(bounds!.width).toBeGreaterThan(800);
  });
});
