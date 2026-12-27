import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import {
  fixturePath,
  gotoCapture,
  selectReceipt,
  todayIso,
  uploadAndExtract,
  voucherKpi,
} from './helpers';

const RECEIPT = 'IMG-20240426-WA0033.jpg';
const APP_VERSION = readFileSync(new URL('../../../VERSION', import.meta.url), 'utf8').trim();

test.describe.serial('mobile voucher flow', () => {
  test('dashboard empty state routes to capture', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('No vouchers today')).toBeVisible();
    await expect(page.getByTestId('app-version')).toContainText(`v${APP_VERSION}`);
    await expect(page.getByRole('link', { name: 'Scan receipts' })).toBeVisible();
    await page.getByRole('link', { name: 'Scan receipts' }).click();
    await expect(page.getByRole('heading', { name: 'Scan receipts' })).toBeVisible();
  });

  test('scan fixture 214, review warnings, and confirm', async ({ page }) => {
    await gotoCapture(page);
    await selectReceipt(page, RECEIPT);
    await uploadAndExtract(page);
    await expect(page).toHaveURL(/\/vouchers\/[^/]+\/edit\?created=1/, { timeout: 60000 });
    await expect(page.getByLabel('Voucher No')).toHaveValue('214');
    await expect(page.getByText('AI extraction confidence')).toBeVisible();
    await expect(page.getByText('92%')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Supplier' })).toBeVisible();
    await expect(page.getByText('Original receipt')).toBeVisible();
    await expect(page.getByPlaceholder('Unlabeled deduction').first()).toBeVisible();
    await expect(page.getByText('Deduction has no label')).toHaveCount(0);
    await page.getByRole('button', { name: /Open image: Voucher receipt/i }).hover();
    await expect(page.getByTestId('image-hover-preview')).toBeVisible();
    await page.getByRole('button', { name: /Confirm & Save/i }).click();
    await expect(page).toHaveURL(/\/vouchers\/[^/?]+$/, { timeout: 60000 });
    await expect(page.locator('[data-status="confirmed"]')).toBeVisible();
    await expect(page.getByText('Unlabeled')).toBeVisible();
    await expect(page.getByText(/Voucher number found on/)).toHaveCount(0);
    await expect(page.getByText('₹12,624.00').first()).toBeVisible();
    await expect(page.getByText('₹12,623.40').first()).toBeVisible();
  });

  test('list shows voucher 214 and detail links work', async ({ page }) => {
    await page.goto('/vouchers');
    await expect(page.getByRole('heading', { name: 'Vouchers' })).toBeVisible();
    await expect(page.getByText('214')).toBeVisible();
    await expect(page.getByText('₹12,624.00')).toBeVisible();
    await expect(page.getByText('92% AI')).toBeVisible();
    await page.getByRole('link', { name: /214/ }).first().click();
    await expect(page.locator('[data-status="confirmed"]')).toBeVisible();
    await expect(page.getByText('₹12,624.00').first()).toBeVisible();
    await expect(page.getByText('AI extraction confidence')).toBeVisible();
  });

  test('dashboard custom range shows the scanned voucher', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Custom' }).click();
    await page.getByLabel('From date').fill('2024-04-01');
    await page.getByLabel('To date').fill('2024-04-30');
    await expect(page.getByText('₹12,624.00').first()).toBeVisible();
    await expect(await voucherKpi(page)).toContainText('1');
  });

  test('manual entry draft then confirm appears in list and today dashboard', async ({ page }) => {
    await gotoCapture(page);
    await page.getByRole('button', { name: 'Manual entry' }).click();
    await page.getByLabel('Voucher No').fill('M-1');
    await page.getByLabel('Voucher Date').fill(todayIso());
    await page.getByLabel('Agent Name').fill('Test Agent');
    await page.getByLabel('Supplier Name').fill('TK');
    await page.getByLabel('Quantity').fill('2');
    await page.getByLabel('Price').fill('100');
    await page.getByLabel('Grand total').fill('200');
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page).toHaveURL(/\/vouchers\/[^/?]+$/, { timeout: 60000 });
    await expect(page.locator('[data-status="draft"]')).toBeVisible();

    await page.goto('/vouchers?status=draft');
    await expect(page.locator('main').getByText('M-1')).toBeVisible();
    await page.getByRole('button', { name: /Approve voucher M-1/i }).click();
    await expect(page.getByText(/Voucher M-1 approved/i)).toBeVisible({ timeout: 60000 });
    await page.getByRole('button', { name: 'Confirmed' }).click();
    await expect(page.locator('main').getByText('M-1')).toBeVisible();
    await expect(page.locator('[data-status="confirmed"]').first()).toBeVisible();

    await page.goto('/');
    await page.getByRole('button', { name: 'Today' }).click();
    await expect(page.getByText('₹200.00').first()).toBeVisible();
    await expect(await voucherKpi(page)).toContainText('1');
  });

  test('reject a draft from the list with confirmation', async ({ page }) => {
    await gotoCapture(page);
    await page.getByRole('button', { name: 'Manual entry' }).click();
    await page.getByLabel('Voucher No').fill('R-2');
    await page.getByLabel('Voucher Date').fill(todayIso());
    await page.getByLabel('Agent Name').fill('Test Agent');
    await page.getByLabel('Supplier Name').fill('TK');
    await page.getByLabel('Quantity').fill('1');
    await page.getByLabel('Price').fill('50');
    await page.getByLabel('Grand total').fill('50');
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page).toHaveURL(/\/vouchers\/[^/?]+$/, { timeout: 60000 });

    await page.goto('/vouchers?status=draft');
    await expect(page.locator('main').getByText('R-2')).toBeVisible();
    await page.getByRole('button', { name: /Reject voucher R-2/i }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /Reject draft/i }).click();
    await expect(page.getByText(/Draft R-2 rejected/i)).toBeVisible({ timeout: 60000 });
    await expect(page.locator('main').getByText('R-2')).toHaveCount(0, { timeout: 10000 });
  });

  test('duplicate photo shows an already-attached error', async ({ page }) => {
    await gotoCapture(page);
    await selectReceipt(page, RECEIPT);
    await uploadAndExtract(page);
    await expect(page.getByText(/already added/i).first()).toBeVisible({ timeout: 60000 });
    await expect(page.getByRole('link', { name: /Open voucher/i })).toBeVisible();
  });

  test('re-encoded copy is blocked as a visual duplicate', async ({ page }) => {
    const source = await readFile(fixturePath(RECEIPT));
    const variant = await sharp(source).resize({ width: 600 }).jpeg({ quality: 70 }).toBuffer();
    const dir = await mkdtemp(path.join(os.tmpdir(), 'farmer-e2e-dup-'));
    const copy = path.join(dir, 'visual-duplicate.jpg');
    await writeFile(copy, variant);

    await gotoCapture(page);
    await selectReceipt(page, copy);
    await uploadAndExtract(page);
    await expect(page.getByText(/already added/i).first()).toBeVisible({ timeout: 60000 });
    await expect(page.getByRole('link', { name: /Open voucher/i })).toBeVisible();
  });
});
