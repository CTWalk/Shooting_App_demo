import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const TEST_IDS = JSON.parse(fs.readFileSync(new URL("../shared/testids.json", import.meta.url), "utf8"));

const output = process.argv[2];
const reset = !process.argv.includes("--no-reset");
const baseURL = process.env.APP_BASE_URL || "http://127.0.0.1:4173";

if (!output) {
  throw new Error("Usage: node capture.mjs OUTPUT.png [--no-reset]");
}

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  if (reset) {
    await page.request.post(`${baseURL}/api/reset`);
  }
  await page.goto(`${baseURL}/#/login`);
  await page.getByTestId(TEST_IDS.loginEmail).fill("ops@example.com");
  await page.getByTestId(TEST_IDS.loginPassword).fill("commerce-demo");
  await page.getByTestId(TEST_IDS.loginSubmit).click();
  await page.waitForURL(/\/ops\/inventory/);
  await page.goto(`${baseURL}/#/reports`);
  const canvas = page.getByTestId(TEST_IDS.reportCanvas);
  await canvas.waitFor();
  await page.waitForFunction(() => {
    const element = document.querySelector('[data-testid="report-canvas"]');
    if (!(element instanceof HTMLCanvasElement)) return false;
    const pixel = element.getContext("2d")?.getImageData(50, 339, 1, 1).data;
    return pixel && pixel[3] > 0;
  });
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const dataUrl = await canvas.evaluate((element) => element.toDataURL("image/png"));
  fs.writeFileSync(output, Buffer.from(dataUrl.split(",", 2)[1], "base64"));
} finally {
  await browser.close();
}
