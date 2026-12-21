import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { seedDemo } from '../server/demo.ts';
import { startHarness } from './harness.ts';

test('checkout demo, mobile layout, and release creation in Chromium', async () => {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  const harness = await startHarness(dist);
  try {
    await seedDemo(harness.collection);
    const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
      page.setDefaultTimeout(8000);
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(harness.base);
      await expect(page.getByRole('heading', { name: 'Checkout reliability update' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Approve release' })).toBeDisabled();
      await expect(page.getByText('2 of 3 required checks passed')).toBeVisible();
      if (process.env.CAPTURE_DEMO === '1') {
        await page.screenshot({ path: 'docs/release-board.png', fullPage: true, animations: 'disabled' });
      }
      const filter = page.getByRole('group', { name: 'Check status' });
      const allChecks = filter.getByRole('button', { name: /^All / });
      const rows = page.locator('.check-list').getByRole('listitem');
      await expect(allChecks).toHaveAttribute('aria-pressed', 'true');
      await expect(rows).toHaveCount(4);
      await filter.getByRole('button', { name: 'Pending 1' }).click();
      await expect(rows).toHaveCount(1);
      await expect(rows).toContainText(['Notify support']);
      await filter.getByRole('button', { name: 'Passed 2' }).click();
      await expect(rows).toHaveCount(2);
      await expect(rows).toContainText(['Integration suite', 'Rollback rehearsal']);
      await expect(page.getByText('2 of 3 required checks passed')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Approve release' })).toBeDisabled();
      await filter.getByRole('button', { name: 'Blocked 1' }).click();
      await expect(rows).toHaveCount(1);
      await expect(rows).toContainText(['Payment smoke test']);
      await expect(page.getByRole('button', { name: 'Delete release' })).toHaveCount(0);

      await page.getByRole('button', { name: 'Put on hold' }).click();
      await page.getByLabel('Decision note').fill('Wait for a clean payment retry.');
      await page.getByRole('dialog').getByRole('button', { name: 'Put on hold' }).click();
      await expect(page.getByText('Decision recorded.', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Update Payment smoke test' }).click();
      await expect(page.getByRole('dialog', { name: 'Payment smoke test' })).toBeVisible();
      await page.getByRole('radio', { name: 'Passed' }).check();
      await expect(page.getByLabel('Evidence')).toHaveValue('');
      await page.getByLabel('Evidence').fill('Retry succeeded with a single authorization.');
      await page.getByRole('button', { name: 'Save check' }).click();
      await expect(page.getByText('No checks match this status.')).toBeVisible();
      await expect(rows).toHaveCount(0);
      await expect(filter.getByRole('button', { name: 'Blocked 0' })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('button', { name: 'Approve release' })).toBeEnabled();

      await page.getByRole('button', { name: 'Approve release' }).click();
      await page.getByLabel('Decision note').fill('Required smoke tests now pass.');
      await page.getByRole('dialog').getByRole('button', { name: 'Approve release' }).click();
      await expect(page.getByRole('button', { name: 'Record rollback' })).toBeVisible();
      await page.getByRole('button', { name: 'Activity', exact: true }).click();
      await expect(page.getByText('Go decision recorded', { exact: true })).toBeVisible();
      await expect(page.getByText('No-go decision recorded', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Delete release' })).toHaveCount(0);
      if (process.env.CAPTURE_DEMO === '1') {
        await page.screenshot({ path: 'docs/decision-history.png', fullPage: true, animations: 'disabled' });
      }

      await page.getByRole('button', { name: 'Record rollback' }).click();
      await page.getByLabel('Rollback result').fill('Redeployed v2.7.4 and verified payment recovery.');
      await page.getByRole('dialog').getByRole('button', { name: 'Record rollback' }).click();
      await expect(page.getByText('Rollback recorded', { exact: true })).toBeVisible();
      await page.reload();
      await expect(page.getByText('Rolled back', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Activity', exact: true }).click();
      await expect(page.getByText('Retry succeeded with a single authorization.', { exact: true })).toBeVisible();

      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      await page.getByRole('button', { name: 'New release' }).click();
      await page.getByLabel('Release name').fill('Warehouse dashboard');
      await page.getByLabel('Service', { exact: true }).fill('warehouse');
      await page.getByLabel('Version', { exact: true }).fill('v1.2.0');
      await page.getByLabel('Environment').selectOption('Staging');
      await page.getByLabel('Release owner').fill('Riya');
      await page.getByLabel('What is changing?').fill('Makes the queue easier to scan.');
      await page.getByLabel('Rollback trigger').fill('Queue stops loading.');
      await page.getByLabel('Rollback steps').fill('Deploy the previous version.');
      await page.getByLabel('Check 1', { exact: true }).fill('Verify the queue');
      await page.getByRole('dialog').getByLabel('Owner', { exact: true }).fill('Riya');
      await page.getByRole('button', { name: 'Create release' }).click();
      await expect(page.getByRole('heading', { name: 'Warehouse dashboard' })).toBeVisible();
      await expect(page.getByText('0 of 1 required checks passed')).toBeVisible();
      await expect(allChecks).toHaveAttribute('aria-pressed', 'true');
      const warehouseUrl = page.url();
      const deleteButton = page.getByRole('button', { name: 'Delete release', exact: true });
      const deleteDialog = page.getByRole('dialog', { name: 'Delete release' });
      await deleteButton.click();
      await expect(deleteDialog.getByText('Warehouse dashboard')).toBeVisible();
      await deleteDialog.getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByRole('heading', { name: 'Warehouse dashboard' })).toBeVisible();
      await expect(page).toHaveURL(warehouseUrl);
      await deleteButton.click();
      await deleteDialog.getByRole('button', { name: 'Delete release' }).click();
      await expect(page.getByText('Release deleted.', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Checkout reliability update' })).toBeVisible();
      await expect(page).toHaveURL(harness.base + '/#demo-checkout');
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Checkout reliability update' })).toBeVisible();
      await expect(page.getByRole('button', { name: /Warehouse dashboard/ })).toHaveCount(0);

      const searchUrl = harness.base + '/#demo-search';
      await page.getByRole('button', { name: /Search index refresh/ }).click();
      await deleteButton.click();
      const otherContext = await browser.newContext();
      try {
        const other = await otherContext.newPage();
        other.setDefaultTimeout(8000);
        await other.goto(searchUrl);
        await other.getByRole('button', { name: 'Put on hold' }).click();
        await other.getByLabel('Decision note').fill('Wait for the catalog benchmark.');
        await other.getByRole('dialog').getByRole('button', { name: 'Put on hold' }).click();
        await expect(other.getByText('Decision recorded.', { exact: true })).toBeVisible();

        await deleteDialog.getByRole('button', { name: 'Delete release' }).click();
        await expect(page.getByText('Only untouched releases can be deleted.')).toBeVisible();
        await expect(page).toHaveURL(searchUrl);
        await expect(deleteButton).toHaveCount(0);
        await page.getByRole('button', { name: 'Activity', exact: true }).click();
        await expect(page.getByText('No-go decision recorded', { exact: true })).toBeVisible();
        await expect(page.getByRole('list').getByText('Wait for the catalog benchmark.', { exact: true })).toBeVisible();
      } finally {
        await otherContext.close();
      }
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  } finally {
    await harness.close();
  }
});
