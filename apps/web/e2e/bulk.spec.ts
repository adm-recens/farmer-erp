import { expect, test } from '@playwright/test';
import { gotoCapture, selectReceipts } from './helpers';

const RECEIPTS = [
  'IMG-20240426-WA0033.jpg',
  'IMG-20240615-WA0016.jpg',
  'IMG-20240909-WA0140.jpg',
];

test.describe.serial('bulk receipt scan', () => {
  test('processes 3 receipts and reports duplicate voucher numbers', async ({ page, request }) => {
    await gotoCapture(page);
    await selectReceipts(page, RECEIPTS);
    await page.getByRole('button', { name: /Extract 3 receipts/i }).click();

    await expect(page.getByText('3 receipts processed')).toBeVisible({ timeout: 180000 });
    await expect(page.getByText(/1 draft ready/i)).toBeVisible();
    await expect(page.getByText(/2 already added/i)).toBeVisible();
    await expect(page.getByText('Draft ready · Voucher 214')).toBeVisible();
    await expect(page.getByRole('link', { name: /Open voucher/i }).first()).toBeVisible();

    await page.getByRole('button', { name: /remove all issues \(2\)/i }).click();
    await expect(page.getByText(/Removed 2 issue items/i)).toBeVisible();
    await expect(page.getByText(/2 already added/i)).toHaveCount(0);

    const review = page.getByRole('link', { name: 'Review' }).first();
    await expect(review).toBeVisible();
    const href = await review.getAttribute('href');

    await page.getByRole('button', { name: /Review 1 draft/i }).click();
    await expect(page).toHaveURL(/\/vouchers\?status=draft/);
    await expect(page.getByText('214')).toBeVisible();

    if (href) {
      const id = href.split('/')[2];
      const deleted = await request.delete(`/api/v1/vouchers/${id}`);
      expect(deleted.ok()).toBeTruthy();
    }
  });
});
