ALTER TABLE mod_vouchers.vouchers
  ADD COLUMN extraction_confidence numeric(4,3),
  ADD COLUMN field_confidence jsonb;

ALTER TABLE mod_vouchers.vouchers
  ADD CONSTRAINT vouchers_extraction_confidence_range
  CHECK (extraction_confidence IS NULL OR (extraction_confidence >= 0 AND extraction_confidence <= 1));
