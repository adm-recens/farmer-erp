ALTER TABLE mod_vouchers.images
  ADD COLUMN phash256 text,
  ADD COLUMN phash256_algo text,
  ADD COLUMN phash256_bands integer[];

CREATE INDEX images_phash256_bands_gin
  ON mod_vouchers.images USING gin (phash256_bands)
  WHERE phash256 IS NOT NULL;
