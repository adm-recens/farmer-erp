import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

const here = path.dirname(fileURLToPath(import.meta.url));

export function baseUrl(): string {
  return process.env.E2E_BASE_URL ?? 'http://localhost:5173';
}

export function fixturePath(name: string): string {
  return path.resolve(here, '../../../fixtures/receipts', name);
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function gotoCapture(page: Page): Promise<void> {
  await page.goto('/capture');
  await expect(page.getByRole('heading', { name: 'Capture voucher' })).toBeVisible();
}

export async function selectReceipt(page: Page, filename: string): Promise<void> {
  await page.getByLabel('Take photo').setInputFiles(fixturePath(filename));
  await expect(page.getByText(filename)).toBeVisible();
  await expect(page.getByAltText('Selected receipt preview')).toBeVisible({ timeout: 20000 });
}

export async function uploadAndExtract(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Upload & Extract' }).click();
}

export async function voucherKpi(page: Page): Promise<ReturnType<Page['locator']>> {
  return page.locator('main').getByText('Vouchers', { exact: true }).locator('..');
}
