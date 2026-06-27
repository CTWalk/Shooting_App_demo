import { expect, Page, test } from "@playwright/test";
import { TEST_IDS } from "../shared/testids";

const id = (template: string, values: Record<string, string>) =>
  Object.entries(values).reduce((value, [key, replacement]) => value.replace(`{${key}}`, replacement), template);

async function login(page: Page, role: "customer" | "support" | "operations"): Promise<void> {
  const email = role === "operations" ? "ops@example.com" : `${role}@example.com`;
  const route = role === "customer" ? /\/store/ : role === "support" ? /\/support/ : /\/ops\/inventory/;
  await page.goto("/#/login");
  await page.getByTestId(TEST_IDS.loginEmail).fill(email);
  await page.getByTestId(TEST_IDS.loginPassword).fill("commerce-demo");
  await page.getByTestId(TEST_IDS.loginSubmit).click();
  await expect(page).toHaveURL(route);
}

test("@testids-foundation: every registry entry resolves on its owning screen", async ({ page }) => {
  await page.goto("/#/login");
  for (const testid of [
    TEST_IDS.loginEmail,
    TEST_IDS.loginPassword,
    TEST_IDS.loginSubmit,
    TEST_IDS.loginPresetCustomer,
    TEST_IDS.loginPresetSupport,
    TEST_IDS.loginPresetOperations
  ]) {
    await expect(page.getByTestId(testid)).toBeVisible();
  }

  await login(page, "customer");
  for (const testid of [TEST_IDS.storeSearch, TEST_IDS.storeCategory, TEST_IDS.storeReload]) {
    await expect(page.getByTestId(testid)).toBeVisible();
  }
  await expect(page.getByTestId(id(TEST_IDS.storeProduct, { productId: "aerotrail-runner" }))).toBeVisible();

  await page.goto("/#/product/aerotrail-runner-plus");
  await expect(page.getByTestId(id(TEST_IDS.productVariant, { value: "9" }))).toBeVisible();
  await page.goto("/#/product/aerotrail-runner");
  for (const testid of [TEST_IDS.productBack, TEST_IDS.productSizePicker, TEST_IDS.productAddToCart]) {
    await expect(page.getByTestId(testid)).toBeVisible();
  }
  await page.getByTestId(id(TEST_IDS.sizeOption, { value: "9" })).click();
  await page.getByTestId(TEST_IDS.productAddToCart).click();
  await expect(page).toHaveURL(/\/cart/);

  const state = await page.request.get("/api/state").then((response) => response.json());
  const lineId = state.state.cart[0].lineId as string;
  for (const testid of [
    id(TEST_IDS.cartQtyDecrement, { lineId }),
    id(TEST_IDS.cartQtyIncrement, { lineId }),
    id(TEST_IDS.cartRemove, { lineId }),
    TEST_IDS.cartCouponInput,
    TEST_IDS.cartCouponApply,
    TEST_IDS.cartCheckout
  ]) {
    await expect(page.getByTestId(testid)).toBeVisible();
  }

  await page.getByTestId(TEST_IDS.cartCheckout).click();
  for (const testid of [
    TEST_IDS.checkoutAddressName,
    TEST_IDS.checkoutCity,
    TEST_IDS.checkoutAddressLine,
    TEST_IDS.checkoutShippingMethod,
    TEST_IDS.checkoutRequestQuote,
    TEST_IDS.checkoutPaymentFrame,
    TEST_IDS.checkoutPlaceOrder
  ]) {
    await expect(page.getByTestId(testid)).toBeVisible();
  }

  await page.goto("/#/orders");
  await expect(page.getByTestId(id(TEST_IDS.orderRow, { orderId: "ORD-1001" }))).toBeVisible();
  await page.goto("/#/order/ORD-1001");
  await expect(page.getByTestId(TEST_IDS.orderReturnReason)).toBeVisible();
  await expect(page.getByTestId(TEST_IDS.orderRequestReturn)).toBeVisible();

  await page.request.post("/api/reset");
  await login(page, "support");
  for (const testid of [
    TEST_IDS.supportSearchInput,
    TEST_IDS.supportSearchSubmit,
    id(TEST_IDS.supportOrder, { orderId: "ORD-1001" }),
    TEST_IDS.supportNoteInput,
    TEST_IDS.supportAddNote,
    TEST_IDS.supportApproveReturn,
    TEST_IDS.supportRefund
  ]) {
    await expect(page.getByTestId(testid)).toBeVisible();
  }

  await page.request.post("/api/reset");
  await login(page, "operations");
  await page.goto("/#/ops/inventory");
  for (const testid of [
    id(TEST_IDS.inventoryStock, { productId: "aerotrail-runner", variant: "9" }),
    TEST_IDS.inventorySave,
    TEST_IDS.inventoryReload
  ]) {
    await expect(page.getByTestId(testid)).toBeVisible();
  }

  await page.goto("/#/ops/fulfillment");
  for (const testid of [
    id(TEST_IDS.fulfillmentOrder, { orderId: "ORD-1002" }),
    TEST_IDS.fulfillmentPack,
    TEST_IDS.fulfillmentShip,
    TEST_IDS.fulfillmentFixShipping
  ]) {
    await expect(page.getByTestId(testid)).toBeVisible();
  }

  await page.goto("/#/reports");
  for (const testid of [TEST_IDS.reportCanvas, TEST_IDS.reportRedraw, TEST_IDS.reportExport]) {
    await expect(page.getByTestId(testid)).toBeVisible();
  }
});

test("@shadow-testids: shadow picker and cart line use shared dynamic ids", async ({ page }) => {
  await page.request.post("/api/reset");
  await login(page, "customer");
  await page.goto("/#/product/aerotrail-runner");
  await page.getByTestId(id(TEST_IDS.sizeOption, { value: "9" })).click();
  await page.getByTestId(TEST_IDS.productAddToCart).click();
  await expect(page).toHaveURL(/\/cart/);

  const state = await page.request.get("/api/state").then((response) => response.json());
  const lineId = state.state.cart[0].lineId as string;
  await expect(page.getByTestId(id(TEST_IDS.cartQtyDecrement, { lineId }))).toBeVisible();
  await expect(page.getByTestId(id(TEST_IDS.cartQtyIncrement, { lineId }))).toBeVisible();
  await expect(page.getByTestId(id(TEST_IDS.cartRemove, { lineId }))).toBeVisible();
});
