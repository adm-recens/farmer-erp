CREATE SCHEMA IF NOT EXISTS mod_suppliers;

CREATE TABLE mod_suppliers.supplier_profiles (
  supplier_id uuid PRIMARY KEY,
  phone text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  tags text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
