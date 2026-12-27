import { expect, test } from '@playwright/test';
import { fixturePath } from './helpers';

const RECEIPTS = [
  'IMG-20240426-WA0033.jpg',
  'IMG-20240615-WA0016.jpg',
  'IMG-20240909-WA0140.jpg',
  'IMG-20241126-WA0117.jpg',
];

test('ERP settings page changes the upload cap', async ({ page }) => {
  await page.goto('/settings');
  await expect(page.getByText('Application Settings')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Settings sections' })).toBeVisible();

  await page.getByRole('button', { name: 'About' }).click();
  await expect(page.getByText('Feature history')).toBeVisible();
  await expect(page.getByText(/v1\.0\.1\.2 · ERP settings/)).toBeVisible();

  await page.getByRole('button', { name: 'Vouchers' }).click();
  await expect(page.getByLabel('Max receipts per upload')).toBeVisible();
  await page.getByLabel('Max receipts per upload').fill('3');
  await page.getByRole('button', { name: 'Save vouchers' }).click();
  await expect(page.getByText('Voucher settings saved')).toBeVisible({ timeout: 60000 });

  await page.screenshot({ path: 'test-results/settings-mobile.png', fullPage: true });

  await page.goto('/capture');
  await page.getByLabel('Choose receipts').setInputFiles(
    RECEIPTS.map((name) => fixturePath(name)),
  );
  await expect(page.getByText('Receipts (3 of 3)')).toBeVisible();
  await expect(page.getByText(/1 over the 3 limit/)).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/settings');
  await expect(page.getByRole('navigation', { name: 'Settings sections' })).toBeVisible();
  await page.screenshot({ path: 'test-results/settings-desktop.png', fullPage: true });
});
