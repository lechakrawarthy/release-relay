import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { chromium, expect } from '@playwright/test';

test('the landing page opens a checkout sandbox that persists, isolates, and resets changes', async () => {
  const directory = fileURLToPath(new URL('../dist-demo/', import.meta.url));
  const server = process.env.DEMO_URL ? undefined : express().use(express.static(directory)).listen(0, '127.0.0.1');
  try {
    if (server) await once(server, 'listening');
    const address = server?.address();
    const url = process.env.DEMO_URL ?? (address && typeof address !== 'string'
      ? 'http://127.0.0.1:' + address.port : undefined);
    assert.ok(url, 'The demo URL is available.');

    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 320, height: 820 } });
      const page = await context.newPage();
      const backendRequests: string[] = [];
      page.on('request', (request) => {
        if (new URL(request.url()).pathname.startsWith('/api/')) backendRequests.push(request.url());
      });
      await page.goto(url);
      const landingTitle = page.getByRole('heading', { name: 'Would you ship this release?' });
      await expect(landingTitle).toBeVisible();
      await page.getByRole('button', { name: 'After the fix' }).click();
      await expect(page.getByText(/One authorization on retry/)).toBeVisible();
      await page.getByRole('button', { name: 'Failed test' }).click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.getByRole('link', { name: 'See the workflow' }).click();
      await expect(page.getByRole('heading', { name: 'Inside the checkout release' })).toBeInViewport();
      await page.getByRole('link', { name: 'Open the release board' }).click();
      const approval = page.getByRole('button', { name: 'Record go decision' });
      await expect(page.getByText('Changes stay in this browser tab.', { exact: false })).toBeVisible();
      await expect(approval).toBeDisabled();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

      await page.getByRole('button', { name: 'Update Payment smoke test' }).click();
      await page.getByLabel('Status', { exact: true }).selectOption('passed');
      await page.getByLabel('Evidence').fill('A staging retry returned one authorization.');
      await page.getByRole('button', { name: 'Save check' }).click();
      await expect(approval).toBeEnabled();

      await page.reload();
      await expect(approval).toBeEnabled();
      const independentTab = await context.newPage();
      try {
        await independentTab.goto(new URL('#demo-checkout', url).href);
        await expect(independentTab.getByRole('button', { name: 'Record go decision' })).toBeDisabled();
      } finally {
        await independentTab.close();
      }

      await page.getByRole('button', { name: 'Reset demo' }).click();
      await expect(approval).toBeDisabled();
      await expect(page.getByText('2 of 3 required checks passed')).toBeVisible();
      await page.getByRole('link', { name: 'Release Relay overview' }).click();
      await expect(landingTitle).toBeVisible();
      await page.getByRole('link', { name: 'Try the checkout demo' }).click();
      await expect(approval).toBeDisabled();
      assert.deepEqual(backendRequests, []);
    } finally {
      await browser.close();
    }
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
