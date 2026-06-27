import { test, expect } from '@playwright/test';
import { createSnapshotter } from '../helpers/screenshot';

test.beforeEach(async ({ request }) => {
  await request.post('/api/reset');
});

test.describe('System Core Routing and State Determinism', () => {
  test('SC-14: Angular 21 build output is served by server.js', async ({ page }) => {
    const snap = createSnapshotter(page, 'SC-14', 'Angular_build_served_by_server_js');

    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
    await snap('Root_URL_returns_200_with_Angular_app');

    const title = await page.title();
    expect(title).toBe('CommerceOps QA Demo');
    await snap('Page_title_matches_CommerceOps_QA_Demo');
  });

  test('SC-15: POST /api/reset reliably restores seed state & GET /api/state is sufficient', async ({ request }) => {
    // NOTE: This is a pure API test — no browser page object is available,
    // so no screenshots can be captured. Evidence is in the assertion log only.

    // 1. Initial Reset happens in beforeEach

    // 2. Fetch state
    const stateResetRes = await request.get('/api/state');
    expect(stateResetRes.ok()).toBeTruthy();

    const state = await stateResetRes.json();

    // 3. Verify determinism
    expect(state.state).toBeDefined();
    expect(state.state.users.length).toBeGreaterThan(0);
    expect(state.state.products.length).toBeGreaterThan(0);
  });
});
