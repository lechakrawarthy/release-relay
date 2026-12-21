import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { chromium, expect } from '@playwright/test';

test('the hosted demo keeps changes through reload and resets to the blocked checkout', async () => {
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
        await independentTab.goto(url);
        await expect(independentTab.getByRole('button', { name: 'Record go decision' })).toBeDisabled();
      } finally {
        await independentTab.close();
      }

      await page.getByRole('button', { name: 'Reset demo' }).click();
      await expect(approval).toBeDisabled();
      await expect(page.getByText('2 of 3 required checks passed')).toBeVisible();
      assert.deepEqual(backendRequests, []);
    } finally {
      await browser.close();
    }
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
