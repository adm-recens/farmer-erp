import { expect, test } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';

const base = {
  agentName: 'BULK AGENT',
  agentAddress: 'ADDRESS',
  agentPhone: '000',
  supplierName: 'BULK-REVIEW',
  items: [{ qty: '1', price: '100' }],
  deductions: [],
  grandTotal: '100.00',
  notes: '',
};

async function createDraft(request: APIRequestContext, voucherNo: string, voucherDate: string) {
  const response = await request.post('/api/v1/vouchers', {
    data: { ...base, voucherNo, voucherDate },
  });
  expect(response.ok()).toBeTruthy();
}

test.describe.serial('bulk draft review', () => {
  test('approve all then reject all filtered drafts', async ({ page, request }) => {
    await createDraft(request, 'BR-1', '2024-07-01');
    await createDraft(request, 'BR-2', '2024-07-02');

    await page.goto('/vouchers?status=draft&q=BULK-REVIEW');
    await expect(page.getByText('BULK-REVIEW').first()).toBeVisible();
    await page.getByRole('button', { name: /approve all/i }).click();
    const approveDialog = page.getByRole('alertdialog');
    await approveDialog.getByRole('button', { name: 'Approve all' }).click();
    await expect(page.getByText(/Approved 2 of 2 drafts/i)).toBeVisible({ timeout: 60000 });

    await createDraft(request, 'BR-3', '2024-07-03');
    await createDraft(request, 'BR-4', '2024-07-04');
    await page.goto('/vouchers?status=draft&q=BULK-REVIEW');
    await expect(page.getByText('BULK-REVIEW').first()).toBeVisible();
    await page.getByRole('button', { name: /reject all/i }).click();
    const rejectDialog = page.getByRole('alertdialog');
    await expect(rejectDialog).toContainText(/soft-deleted/i);
    await rejectDialog.getByRole('button', { name: 'Reject all' }).click();
    await expect(page.getByText(/Rejected 2 of 2 drafts/i)).toBeVisible({ timeout: 60000 });
    await expect(page.getByText('BULK-REVIEW')).toHaveCount(0, { timeout: 10000 });
  });
});
