import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

const here = path.dirname(fileURLToPath(import.meta.url));

export function baseUrl(): string {
  return process.env.E2E_BASE_URL ?? 'http://localhost:5173';
}

export function fixturePath(name: string): string {
  if (path.isAbsolute(name)) return name;
  return path.resolve(here, '../../../fixtures/receipts', name);
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function gotoCapture(page: Page): Promise<void> {
  await page.goto('/capture');
  await expect(page.getByRole('heading', { name: 'Scan receipts' })).toBeVisible();
}

export async function selectReceipt(page: Page, filename: string): Promise<void> {
  const display = path.basename(filename);
  await page.getByLabel('Take photo').setInputFiles(fixturePath(filename));
  await expect(page.getByText(display)).toBeVisible();
  await expect(page.getByAltText(`Receipt ${display}`)).toBeVisible({ timeout: 20000 });
}

export async function selectReceipts(page: Page, filenames: string[]): Promise<void> {
  await page
    .getByLabel('Choose receipts')
    .setInputFiles(filenames.map((filename) => fixturePath(filename)));
  await expect(page.getByText(`Receipts (${filenames.length} of 25)`)).toBeVisible();
}

export async function uploadAndExtract(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Extract receipt/i }).click();
}

export async function voucherKpi(page: Page): Promise<ReturnType<Page['locator']>> {
  return page
    .locator('main')
    .locator('div')
    .filter({ hasText: /^Vouchers\s*\d+$/ })
    .first();
}
