DROP INDEX IF EXISTS mod_vouchers.vouchers_active_unique_uidx;

CREATE UNIQUE INDEX vouchers_active_unique_uidx
  ON mod_vouchers.vouchers (supplier_id, voucher_no, voucher_date) WHERE deleted_at IS NULL;
