import { test, expect } from '@playwright/test';
import { RELEASE_NOTES } from '../src/lib/release-notes.mjs';
import { defaults } from '../src/lib/request.mjs';

test.beforeEach(async ({ page }) => {
  await page.addInitScript((version) => {
    if (window !== window.top) return;
    localStorage.setItem('lucifer-share-release-seen-v1', version);
    localStorage.setItem('lucifer-share-setup-seen-v1', 'true');
    localStorage.setItem('lucifer-share-auto-update-check-v1', 'off');
    localStorage.setItem('lucifer-tag-suggestions-v1', 'off');
  }, RELEASE_NOTES.version);
});

async function setupStudio(page, { state = {}, comparison = {}, onApi } = {}) {
  const errors = [];
  const stopRequests = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.addInitScript(
    ({ initialState, initialComparison }) => {
      if (window !== window.top) return;
      localStorage.setItem('novelai-studio-v1', JSON.stringify({ version: 1, state: initialState }));
      localStorage.setItem('lucifer-comparisons-v1', JSON.stringify(initialComparison));
    },
    {
      initialState: {
        ...defaults(),
        prompt: 'base sunset forest',
        seed: 42,
        steps: 28,
        ...state,
      },
      initialComparison: {
        version: 1,
        enabled: false,
        noAnlas: false,
        mode: 'ABC',
        rounds: 1,
        locked: true,
        overrides: { B: {}, C: {} },
        ...comparison,
      },
    },
  );

  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    const method = route.request().method();
    if (/^\/api\/comparisons\/[^/]+\/stop$/.test(p)) {
      stopRequests.push({ p, method });
    }
    if (onApi) {
      const handled = await onApi(route, p, method);
      if (handled) return;
    }
    if (p === '/api/settings') return route.fulfill({ json: { tutorialComplete: true, beginner: false } });
    if (p === '/api/status') return route.fulfill({ json: { keyConfigured: true, generationBusy: false, activeComparison: null } });
    if (p === '/api/models') return route.fulfill({ json: { data: [{ id: 'nai-diffusion-5-full' }, { id: 'nai-diffusion-4-5-full' }] } });
    if (p === '/api/anlas') return route.fulfill({ json: { pricingPolicy: 'opus', calibrations: [], sessionTotal: 0 } });
    if (p === '/api/comparisons' && method === 'GET') return route.fulfill({ json: { entries: [], active: null } });
    if (p === '/api/library') return route.fulfill({ json: { entries: [] } });
    if (p === '/api/library/categories') return route.fulfill({ json: { categories: ['其他'] } });
    if (p === '/api/history') return route.fulfill({ json: { entries: [], nextCursor: null } });
    return route.fulfill({ json: { entries: [], active: null, available: false } });
  });

  await page.goto('/');
  await expect(page.getByLabel('正面提示词', { exact: true })).toBeVisible();
  return { errors, stopRequests };
}

test('reset parameters is disabled during comparison submission and execution and never sends stop', async ({ page }) => {
  let holdSubmit = null;
  let comparisonStatus = 'running';
  let pollCount = 0;

  const runningRecord = () => ({
    id: 'cmp-regression-1',
    createdAt: '2026-12-05T00:00:00.000Z',
    mode: 'AB',
    rounds: 1,
    status: comparisonStatus,
    jobs: [
      { round: 1, variant: 'A', seed: 42, status: comparisonStatus === 'completed' ? 'success' : 'running', diff: [] },
      { round: 1, variant: 'B', seed: 42, status: comparisonStatus === 'completed' ? 'success' : 'queued', diff: [] },
    ],
  });

  const { errors, stopRequests } = await setupStudio(page, {
    comparison: { mode: 'AB', overrides: { B: { prompt: 'variant B moonlit lake' }, C: {} } },
    onApi: async (route, p, method) => {
      if (p === '/api/comparisons' && method === 'POST') {
        holdSubmit = route;
        return true;
      }
      if (p === '/api/comparisons/cmp-regression-1' && method === 'GET') {
        pollCount++;
        await route.fulfill({ json: runningRecord() });
        return true;
      }
      return false;
    },
  });

  const moreBtn = page.getByRole('button', { name: '更多工具', exact: true });
  const resetBtn = page.getByRole('menuitem', { name: '重置参数', exact: true });
  const enableToggle = page.getByRole('checkbox', { name: /开启 A\/B\/C 对照/ });
  await enableToggle.check();
  await moreBtn.click();
  await expect(resetBtn).toBeEnabled();
  await page.keyboard.press('Escape');

  // 1. Submitting state: hold POST /api/comparisons
  await page.locator('.generate').click();
  await expect.poll(() => Boolean(holdSubmit)).toBe(true);
  await moreBtn.click();
  await expect(resetBtn).toBeDisabled();

  await resetBtn.click({ force: true });
  expect(stopRequests).toEqual([]);
  await expect(enableToggle).toBeChecked();
  await expect(page.getByLabel('正面提示词', { exact: true })).toHaveValue('base sunset forest');

  // 2. Running state: resolve POST /api/comparisons with a running comparison record
  await holdSubmit.fulfill({ json: runningRecord() });
  holdSubmit = null;
  await expect.poll(() => pollCount).toBeGreaterThanOrEqual(1);
  await expect(resetBtn).toBeDisabled();

  await resetBtn.click({ force: true });
  const pollsBeforeWait = pollCount;
  await expect.poll(() => pollCount).toBeGreaterThan(pollsBeforeWait);
  expect(stopRequests).toEqual([]);
  await expect(enableToggle).toBeChecked();
  await expect(page.locator('.generate')).toContainText('对照执行中');

  // 3. Complete comparison and verify reset button becomes enabled again
  comparisonStatus = 'completed';
  await expect(resetBtn).toBeEnabled();
  await page.keyboard.press('Escape');
  expect(stopRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('undo after reset parameters restores full comparison config, variant B, 3 rounds, and variant parameters', async ({ page }) => {
  const { errors, stopRequests } = await setupStudio(page, {
    state: { prompt: 'base A autumn hill', steps: 26 },
  });

  const positive = page.getByLabel('正面提示词', { exact: true });
  const enableToggle = page.getByRole('checkbox', { name: /开启 A\/B\/C 对照/ });
  const moreBtn = page.getByRole('button', { name: '更多工具', exact: true });
  const resetBtn = page.getByRole('menuitem', { name: '重置参数', exact: true });

  // Enable comparison, select variant B, edit B prompt, and set 3 rounds
  await enableToggle.check();
  await page.getByLabel('对照轮数', { exact: true }).fill('3');
  const variantB = page.locator('.variant-tabs button').filter({ hasText: /^B/ });
  await variantB.click();
  await expect(variantB).toHaveClass(/selected/);
  await positive.fill('variant B starry ocean');
  await expect(positive).toHaveValue('variant B starry ocean');

  // Click reset parameters from studio topbar more menu
  await moreBtn.click();
  await resetBtn.click();
  await expect(positive).toHaveValue('');
  await expect(enableToggle).not.toBeChecked();

  // Click undo apply in status banner
  const undoBtn = page.getByRole('button', { name: '撤销应用', exact: true });
  await expect(undoBtn).toBeVisible();
  await undoBtn.click();

  // Verify full comparison state is restored: enabled, variant B selected, 3 rounds, B & A prompts intact
  await expect(enableToggle).toBeChecked();
  await expect(page.getByLabel('对照轮数', { exact: true })).toHaveValue('3');
  await expect(variantB).toHaveClass(/selected/);
  await expect(positive).toHaveValue('variant B starry ocean');

  const variantA = page.locator('.variant-tabs button').filter({ hasText: /^A$/ });
  await variantA.click();
  await expect(positive).toHaveValue('base A autumn hill');

  expect(stopRequests).toEqual([]);
  expect(errors).toEqual([]);
});

for (const variant of ['B', 'C']) {
  test('undo preserves edits to hidden comparison variant ' + variant, async ({page}) => {
    await setupStudio(page);
    const toggle = page.getByRole('checkbox', {name: /开启 A\/B\/C 对照/});
    const tab = page.locator('.variant-tabs button').filter({hasText: new RegExp('^' + variant)});
    const prompt = page.getByLabel('正面提示词', {exact:true});
    await page.getByRole('button', {name:'更多工具', exact:true}).click();
    await page.getByRole('menuitem', {name:'重置参数', exact:true}).click();
    await toggle.check();
    await tab.click();
    await prompt.fill('edited after reset');
    await toggle.uncheck();
    await page.getByRole('button', {name:'撤销应用', exact:true}).click();
    await expect(page.getByRole('alert')).toContainText('已有新的编辑');
    await expect(toggle).not.toBeChecked();
    await toggle.check();
    await tab.click();
    await expect(prompt).toHaveValue('edited after reset');
  });
}
