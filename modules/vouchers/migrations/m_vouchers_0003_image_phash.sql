ALTER TABLE mod_vouchers.images
  ADD COLUMN phash text,
  ADD COLUMN phash_algo text,
  ADD COLUMN phash_b0 integer,
  ADD COLUMN phash_b1 integer,
  ADD COLUMN phash_b2 integer,
  ADD COLUMN phash_b3 integer,
  ADD COLUMN phash_computed_at timestamptz;

CREATE INDEX images_phash_b0_idx ON mod_vouchers.images (phash_b0) WHERE phash IS NOT NULL;
CREATE INDEX images_phash_b1_idx ON mod_vouchers.images (phash_b1) WHERE phash IS NOT NULL;
CREATE INDEX images_phash_b2_idx ON mod_vouchers.images (phash_b2) WHERE phash IS NOT NULL;
CREATE INDEX images_phash_b3_idx ON mod_vouchers.images (phash_b3) WHERE phash IS NOT NULL;
