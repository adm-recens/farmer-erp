import { expect, test } from '@playwright/test';
import {
  gotoCapture,
  selectReceipt,
  todayIso,
  uploadAndExtract,
  voucherKpi,
} from './helpers';

const RECEIPT = 'IMG-20240426-WA0033.jpg';

test.describe.serial('mobile voucher flow', () => {
  test('dashboard empty state routes to capture', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('No vouchers yet')).toBeVisible();
    await expect(page.getByText('Scan voucher')).toBeVisible();
    await page.getByRole('link', { name: 'Scan voucher' }).click();
    await expect(page.getByRole('heading', { name: 'Capture voucher' })).toBeVisible();
  });

  test('scan fixture 214, review warnings, and confirm', async ({ page }) => {
    await gotoCapture(page);
    await selectReceipt(page, RECEIPT);
    await uploadAndExtract(page);
    await expect(page).toHaveURL(/\/vouchers\/[^/]+\/edit\?created=1/, { timeout: 60000 });
    await expect(page.getByLabel('Voucher No')).toHaveValue('214');
    await expect(page.getByText(/Unlabeled deduction/i)).toBeVisible();
    await page.getByRole('button', { name: /Confirm & Save/i }).click();
    await expect(page).toHaveURL(/\/vouchers\/[^/?]+$/, { timeout: 60000 });
    await expect(page.locator('[data-status="confirmed"]')).toBeVisible();
    await expect(page.getByText('₹12,624.00')).toBeVisible();
    await expect(page.getByText('₹12,623.40')).toBeVisible();
  });

  test('list shows voucher 214 and detail links work', async ({ page }) => {
    await page.goto('/vouchers');
    await expect(page.getByRole('heading', { name: 'Vouchers' })).toBeVisible();
    await expect(page.getByText('214')).toBeVisible();
    await expect(page.getByText('₹12,624.00')).toBeVisible();
    await page.getByRole('link', { name: /214/ }).first().click();
    await expect(page.locator('[data-status="confirmed"]')).toBeVisible();
    await expect(page.getByText('₹12,624.00')).toBeVisible();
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
    await page.getByRole('link', { name: 'Edit' }).click();
    await page.getByRole('button', { name: /Confirm & Save/i }).click();
    await expect(page.locator('[data-status="confirmed"]')).toBeVisible({ timeout: 60000 });

    await page.goto('/vouchers');
    await expect(page.getByText('M-1')).toBeVisible();

    await page.goto('/');
    await page.getByRole('button', { name: 'Today' }).click();
    await expect(page.getByText('₹200.00').first()).toBeVisible();
    await expect(await voucherKpi(page)).toContainText('1');
  });

  test('duplicate photo shows an already-attached error', async ({ page }) => {
    await gotoCapture(page);
    await selectReceipt(page, RECEIPT);
    await uploadAndExtract(page);
    await expect(page.getByRole('alert')).toContainText(/already attached/i, { timeout: 60000 });
    await expect(
      page.getByRole('button', { name: /Enter manually with this photo/i }),
    ).toBeVisible();
  });
});
