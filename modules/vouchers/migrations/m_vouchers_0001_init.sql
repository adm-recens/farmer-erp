CREATE SCHEMA IF NOT EXISTS mod_vouchers;
DO $$ BEGIN
  CREATE TYPE mod_vouchers.voucher_status AS ENUM ('draft', 'confirmed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE mod_vouchers.voucher_source AS ENUM ('ai', 'manual');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE mod_vouchers.extraction_status AS ENUM ('success', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE mod_vouchers.agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX agents_identity_uidx ON mod_vouchers.agents (lower(name), coalesce(phone, ''));

CREATE TABLE mod_vouchers.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX suppliers_name_uidx ON mod_vouchers.suppliers (lower(name));

CREATE TABLE mod_vouchers.images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_key text UNIQUE NOT NULL,
  original_filename text,
  mime text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0),
  sha256 text UNIQUE NOT NULL,
  width integer,
  height integer,
  uploaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE mod_vouchers.vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_no text NOT NULL,
  voucher_date date NOT NULL,
  agent_id uuid NOT NULL REFERENCES mod_vouchers.agents(id),
  supplier_id uuid NOT NULL REFERENCES mod_vouchers.suppliers(id),
  status mod_vouchers.voucher_status NOT NULL DEFAULT 'draft',
  source mod_vouchers.voucher_source NOT NULL,
  image_id uuid REFERENCES mod_vouchers.images(id),
  notes text NOT NULL DEFAULT '',
  total_qty numeric(10,2) NOT NULL DEFAULT 0,
  gross_total numeric(12,2) NOT NULL DEFAULT 0,
  deductions_total numeric(12,2) NOT NULL DEFAULT 0,
  grand_total numeric(12,2) NOT NULL DEFAULT 0,
  computed_grand_total numeric(12,2) NOT NULL DEFAULT 0,
  rounding_delta numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  deleted_at timestamptz
);
CREATE UNIQUE INDEX vouchers_active_unique_uidx
  ON mod_vouchers.vouchers (agent_id, voucher_no, voucher_date) WHERE deleted_at IS NULL;
CREATE INDEX vouchers_date_idx ON mod_vouchers.vouchers (voucher_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX vouchers_status_idx ON mod_vouchers.vouchers (status);
CREATE INDEX vouchers_supplier_idx ON mod_vouchers.vouchers (supplier_id);
CREATE INDEX vouchers_agent_idx ON mod_vouchers.vouchers (agent_id);
CREATE INDEX vouchers_image_idx ON mod_vouchers.vouchers (image_id);

CREATE TABLE mod_vouchers.voucher_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id uuid NOT NULL REFERENCES mod_vouchers.vouchers(id) ON DELETE CASCADE,
  position integer NOT NULL,
  qty numeric(10,2) NOT NULL CHECK (qty > 0),
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  amount numeric(12,2) NOT NULL,
  UNIQUE (voucher_id, position)
);

CREATE TABLE mod_vouchers.voucher_deductions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id uuid NOT NULL REFERENCES mod_vouchers.vouchers(id) ON DELETE CASCADE,
  position integer NOT NULL,
  label text NOT NULL,
  rate_percent numeric(6,2),
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  UNIQUE (voucher_id, position)
);

CREATE TABLE mod_vouchers.extraction_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  image_id uuid NOT NULL REFERENCES mod_vouchers.images(id),
  voucher_id uuid REFERENCES mod_vouchers.vouchers(id),
  status mod_vouchers.extraction_status NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  prompt_version text NOT NULL,
  latency_ms integer NOT NULL DEFAULT 0,
  request_hash text NOT NULL DEFAULT '',
  raw_response jsonb,
  error_code text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX extraction_runs_image_idx ON mod_vouchers.extraction_runs (image_id);
