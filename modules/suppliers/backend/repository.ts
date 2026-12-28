import type { Db } from '@farmer/core';
import type { SupplierProfilePatch } from '../contracts.js';

export interface ProfileRow {
  supplier_id: string;
  phone: string;
  address: string;
  notes: string;
  tags: string[];
  updated_at: Date;
}

const COLUMNS = 'supplier_id, phone, address, notes, tags, updated_at';

export async function listProfiles(db: Db): Promise<ProfileRow[]> {
  const res = await db.query<ProfileRow>(`SELECT ${COLUMNS} FROM mod_suppliers.supplier_profiles ORDER BY updated_at DESC`);
  return res.rows;
}

export async function getProfile(db: Db, supplierId: string): Promise<ProfileRow | undefined> {
  const res = await db.query<ProfileRow>(`SELECT ${COLUMNS} FROM mod_suppliers.supplier_profiles WHERE supplier_id = $1`, [supplierId]);
  return res.rows[0];
}

export async function upsertProfile(db: Db, supplierId: string, patch: SupplierProfilePatch): Promise<ProfileRow> {
  const res = await db.query<ProfileRow>(
    `INSERT INTO mod_suppliers.supplier_profiles (supplier_id, phone, address, notes, tags)
     VALUES ($1, coalesce($2, ''), coalesce($3, ''), coalesce($4, ''), coalesce($5::text[], '{}'::text[]))
     ON CONFLICT (supplier_id) DO UPDATE SET
       phone = coalesce($2, mod_suppliers.supplier_profiles.phone),
       address = coalesce($3, mod_suppliers.supplier_profiles.address),
       notes = coalesce($4, mod_suppliers.supplier_profiles.notes),
       tags = coalesce($5::text[], mod_suppliers.supplier_profiles.tags),
       updated_at = now()
     RETURNING ${COLUMNS}`,
    [supplierId, patch.phone, patch.address, patch.notes, patch.tags],
  );
  return res.rows[0]!;
}
