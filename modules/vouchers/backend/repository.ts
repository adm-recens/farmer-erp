export type DbClient = import('@farmer/core').DbClient;
export interface AgentRow { id: string; name: string; address: string; phone: string; }
export interface SupplierRow { id: string; name: string; phone: string; }
export interface ImageRow { id: string; storage_key: string; mime: string; size_bytes: number; sha256: string; width: number | null; height: number | null; phash: string | null; phash_algo: string | null; phash_b0: number | null; phash_b1: number | null; phash_b2: number | null; phash_b3: number | null; phash_computed_at: Date | null; phash256: string | null; phash256_algo: string | null; phash256_bands: number[] | null; }
const IMAGE_COLUMNS = 'id, storage_key, mime, size_bytes, sha256, width, height, phash, phash_algo, phash_b0, phash_b1, phash_b2, phash_b3, phash_computed_at, phash256, phash256_algo, phash256_bands';
export const IMAGE_CANDIDATE_LIMIT = 200;
export interface ImageCandidateRow { imageId: string; phash: string; voucherId: string; voucherNo: string; voucherDate: string; supplierName: string; }
export interface Phash256CandidateRow { imageId: string; phash256: string; voucherId: string; voucherNo: string; voucherDate: string; supplierName: string; distance: number; }
export interface VoucherRow {
  id: string; voucher_no: string; voucher_date: string; agent_id: string; supplier_id: string;
  status: 'draft' | 'confirmed'; source: 'ai' | 'manual'; image_id: string | null; notes: string;
  total_qty: string; gross_total: string; deductions_total: string; grand_total: string;
  computed_grand_total: string; rounding_delta: string; created_at: Date; updated_at: Date;
  confirmed_at: Date | null; deleted_at: Date | null;
  extraction_confidence: string | null; field_confidence: Record<string, number> | null;
}
export interface ItemRow { position: number; qty: string; price: string; amount: string; }
export interface DeductionRow { position: number; label: string; rate_percent: string | null; amount: string; }

export async function upsertAgent(client: DbClient, name: string, address: string, phone: string): Promise<AgentRow> {
  const found = await client.query<AgentRow>(
    `SELECT id, name, address, phone FROM mod_vouchers.agents
     WHERE lower(name) = lower($1) AND coalesce(phone, '') = coalesce($2, '')`, [name, phone]);
  if (found.rows[0]) {
    if (!found.rows[0].address && address) {
      const upd = await client.query<AgentRow>(
        `UPDATE mod_vouchers.agents SET address = $2, updated_at = now() WHERE id = $1 RETURNING id, name, address, phone`,
        [found.rows[0].id, address]);
      return upd.rows[0]!;
    }
    return found.rows[0];
  }
  const ins = await client.query<AgentRow>(
    `INSERT INTO mod_vouchers.agents (name, address, phone) VALUES ($1,$2,$3) RETURNING id, name, address, phone`,
    [name, address, phone]);
  return ins.rows[0]!;
}
export async function upsertSupplier(client: DbClient, name: string, phone = ''): Promise<SupplierRow> {
  const found = await client.query<SupplierRow>(
    `SELECT id, name, phone FROM mod_vouchers.suppliers WHERE lower(name) = lower($1)`, [name]);
  if (found.rows[0]) return found.rows[0];
  const ins = await client.query<SupplierRow>(
    `INSERT INTO mod_vouchers.suppliers (name, phone) VALUES ($1,$2) RETURNING id, name, phone`, [name, phone]);
  return ins.rows[0]!;
}
export async function findImageBySha(client: DbClient, sha256: string): Promise<ImageRow | undefined> {
  const r = await client.query<ImageRow>(
    `SELECT ${IMAGE_COLUMNS} FROM mod_vouchers.images WHERE sha256 = $1`, [sha256]);
  return r.rows[0];
}
export async function getImageById(client: DbClient, id: string): Promise<ImageRow | undefined> {
  const r = await client.query<ImageRow>(
    `SELECT ${IMAGE_COLUMNS} FROM mod_vouchers.images WHERE id = $1`, [id]);
  return r.rows[0];
}
export async function insertImage(client: DbClient, row: {
  storageKey: string; originalFilename: string | null; mime: string; sizeBytes: number; sha256: string;
  width: number | null; height: number | null;
  phash?: string; phashAlgo?: string; bands?: readonly [number, number, number, number];
  phash256?: string; phash256Algo?: string; bands256?: readonly number[];
}): Promise<ImageRow> {
  const bands = row.bands ?? [null, null, null, null];
  const r = await client.query<ImageRow>(
    `INSERT INTO mod_vouchers.images (storage_key, original_filename, mime, size_bytes, sha256, width, height,
       phash, phash_algo, phash_b0, phash_b1, phash_b2, phash_b3, phash_computed_at,
       phash256, phash256_algo, phash256_bands)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,CASE WHEN $8::text IS NULL THEN NULL ELSE now() END,$14,$15,$16)
     RETURNING ${IMAGE_COLUMNS}`,
    [row.storageKey, row.originalFilename, row.mime, row.sizeBytes, row.sha256, row.width, row.height,
     row.phash ?? null, row.phashAlgo ?? null, bands[0], bands[1], bands[2], bands[3],
     row.phash256 ?? null, row.phash256Algo ?? null, row.bands256 ?? null]);
  return r.rows[0]!;
}
export interface ActiveVoucherSummary { id: string; voucherNo: string; voucherDate: string; supplierName: string; }
export interface SupplierOverviewRow {
  id: string; name: string; phone: string;
  confirmed_count: string; draft_count: string;
  grand_total: string; last_voucher_date: string | null;
}
export async function findActiveVoucherByImage(client: DbClient, imageId: string): Promise<ActiveVoucherSummary | undefined> {
  const r = await client.query<ActiveVoucherSummary>(
    `SELECT v.id, v.voucher_no AS "voucherNo", v.voucher_date AS "voucherDate", s.name AS "supplierName"
     FROM mod_vouchers.vouchers v JOIN mod_vouchers.suppliers s ON s.id = v.supplier_id
     WHERE v.image_id = $1 AND v.deleted_at IS NULL LIMIT 1`, [imageId]);
  return r.rows[0];
}
export async function findImageCandidatesByBands(
  client: DbClient,
  bands: readonly [number, number, number, number],
  limit = IMAGE_CANDIDATE_LIMIT,
): Promise<ImageCandidateRow[]> {
  const r = await client.query<ImageCandidateRow>(
    `SELECT i.id AS "imageId", i.phash AS phash, v.id AS "voucherId",
            v.voucher_no AS "voucherNo", v.voucher_date AS "voucherDate", s.name AS "supplierName"
     FROM mod_vouchers.images i
     JOIN mod_vouchers.vouchers v ON v.image_id = i.id AND v.deleted_at IS NULL
     JOIN mod_vouchers.suppliers s ON s.id = v.supplier_id
     WHERE i.phash IS NOT NULL
       AND (i.phash_b0 = $1 OR i.phash_b1 = $2 OR i.phash_b2 = $3 OR i.phash_b3 = $4)
     ORDER BY i.uploaded_at ASC LIMIT $5`,
    [bands[0], bands[1], bands[2], bands[3], limit]);
  return r.rows;
}
export async function findClosestActiveImage256(
  client: DbClient,
  phash256Hex: string,
  bands256: readonly number[],
  maxDistance: number,
): Promise<Phash256CandidateRow | undefined> {
  const r = await client.query<Phash256CandidateRow>(
    `SELECT i.id AS "imageId", i.phash256 AS phash256, v.id AS "voucherId",
            v.voucher_no AS "voucherNo", v.voucher_date AS "voucherDate", s.name AS "supplierName",
            bit_count(('x' || i.phash256)::bit(256) # ('x' || $1)::bit(256))::int AS distance
     FROM mod_vouchers.images i
     JOIN mod_vouchers.vouchers v ON v.image_id = i.id AND v.deleted_at IS NULL
     JOIN mod_vouchers.suppliers s ON s.id = v.supplier_id
     WHERE i.phash256 IS NOT NULL
       AND i.phash256_bands && $2::integer[]
       AND bit_count(('x' || i.phash256)::bit(256) # ('x' || $1)::bit(256))::int <= $3
     ORDER BY distance ASC, i.uploaded_at ASC LIMIT 1`,
    [phash256Hex, bands256, maxDistance]);
  return r.rows[0];
}
export async function findClosestActiveImage(
  client: DbClient,
  phashHex: string,
): Promise<(ImageCandidateRow & { distance: number }) | undefined> {
  const r = await client.query<ImageCandidateRow & { distance: number }>(
    `SELECT i.id AS "imageId", i.phash AS phash, v.id AS "voucherId",
            v.voucher_no AS "voucherNo", v.voucher_date AS "voucherDate", s.name AS "supplierName",
            bit_count(('x' || i.phash)::bit(64) # ('x' || $1)::bit(64))::int AS distance
     FROM mod_vouchers.images i
     JOIN mod_vouchers.vouchers v ON v.image_id = i.id AND v.deleted_at IS NULL
     JOIN mod_vouchers.suppliers s ON s.id = v.supplier_id
     WHERE i.phash IS NOT NULL
     ORDER BY distance ASC, i.uploaded_at ASC LIMIT 1`,
    [phashHex]);
  return r.rows[0];
}
export interface MissingPhash256Row { id: string; storage_key: string; uploaded_at: string; }
export async function listImagesMissingPhash256(
  client: DbClient,
  limit = 50,
  after?: { uploadedAt: string; id: string },
): Promise<MissingPhash256Row[]> {
  if (!after) {
    const r = await client.query<MissingPhash256Row>(
      `SELECT id, storage_key, to_char(uploaded_at, 'YYYY-MM-DD"T"HH24:MI:SS.USOF') AS uploaded_at
       FROM mod_vouchers.images WHERE phash256 IS NULL
       ORDER BY uploaded_at ASC, id ASC LIMIT $1`, [limit]);
    return r.rows;
  }
  const r = await client.query<MissingPhash256Row>(
    `SELECT id, storage_key, to_char(uploaded_at, 'YYYY-MM-DD"T"HH24:MI:SS.USOF') AS uploaded_at
     FROM mod_vouchers.images
     WHERE phash256 IS NULL AND (uploaded_at > $2::timestamptz OR (uploaded_at = $2::timestamptz AND id > $3::uuid))
     ORDER BY uploaded_at ASC, id ASC LIMIT $1`,
    [limit, after.uploadedAt, after.id]);
  return r.rows;
}
export interface MissingPhashRow { id: string; storage_key: string; uploaded_at: string; }
export async function listImagesMissingPhash(
  client: DbClient,
  limit = 50,
  after?: { uploadedAt: string; id: string },
): Promise<MissingPhashRow[]> {
  if (!after) {
    const r = await client.query<MissingPhashRow>(
      `SELECT id, storage_key, to_char(uploaded_at, 'YYYY-MM-DD"T"HH24:MI:SS.USOF') AS uploaded_at FROM mod_vouchers.images WHERE phash IS NULL
       ORDER BY uploaded_at ASC, id ASC LIMIT $1`, [limit]);
    return r.rows;
  }
  const r = await client.query<MissingPhashRow>(
    `SELECT id, storage_key, to_char(uploaded_at, 'YYYY-MM-DD"T"HH24:MI:SS.USOF') AS uploaded_at FROM mod_vouchers.images
     WHERE phash IS NULL AND (uploaded_at > $2::timestamptz OR (uploaded_at = $2::timestamptz AND id > $3::uuid))
     ORDER BY uploaded_at ASC, id ASC LIMIT $1`,
    [limit, after.uploadedAt, after.id]);
  return r.rows;
}
export interface DraftFilters { q?: string; from?: string; to?: string; agentId?: string; supplierId?: string; }
function draftWhere(filters: DraftFilters, includeSearch: boolean): { text: string; params: unknown[] } {
  const conditions = ["deleted_at IS NULL", "status = 'draft'"];
  const params: unknown[] = [];
  if (filters.from) { params.push(filters.from); conditions.push(`voucher_date >= $${params.length}::date`); }
  if (filters.to) { params.push(filters.to); conditions.push(`voucher_date <= $${params.length}::date`); }
  if (filters.agentId) { params.push(filters.agentId); conditions.push(`agent_id = $${params.length}`); }
  if (filters.supplierId) { params.push(filters.supplierId); conditions.push(`supplier_id = $${params.length}`); }
  const q = includeSearch ? filters.q?.trim() : undefined;
  if (q) {
    params.push(q); const p = params.length;
    conditions.push(`(voucher_no ILIKE '%' || $${p} || '%' OR EXISTS (SELECT 1 FROM mod_vouchers.suppliers s WHERE s.id = vouchers.supplier_id AND s.name ILIKE '%' || $${p} || '%') OR to_char(voucher_date, 'DD/MM/YYYY') LIKE '%' || $${p} || '%' OR voucher_date::text LIKE '%' || $${p} || '%')`);
  }
  return { text: conditions.join(' AND '), params };
}
export async function countMatchingDrafts(client: DbClient, filters: DraftFilters, includeSearch: boolean): Promise<number> {
  const where = draftWhere(filters, includeSearch);
  const r = await client.query<{ count: string }>(`SELECT count(*)::text AS count FROM mod_vouchers.vouchers WHERE ${where.text}`, where.params);
  return Number(r.rows[0]?.count ?? '0');
}
export async function listMatchingDrafts(
  client: DbClient,
  filters: DraftFilters,
  includeSearch: boolean,
  limit: number,
): Promise<{ id: string; voucherNo: string }[]> {
  const where = draftWhere(filters, includeSearch);
  const r = await client.query<{ id: string; voucherNo: string }>(
    `SELECT id, voucher_no AS "voucherNo" FROM mod_vouchers.vouchers
     WHERE ${where.text} ORDER BY voucher_date ASC, created_at ASC LIMIT $${where.params.length + 1}`,
    [...where.params, limit]);
  return r.rows;
}
export async function findDuplicateVoucher(client: DbClient, supplierId: string, voucherNo: string, voucherDate: string, excludeId?: string): Promise<{ id: string } | undefined> {
  const r = await client.query<{ id: string }>(
    `SELECT id FROM mod_vouchers.vouchers WHERE supplier_id = $1 AND voucher_no = $2 AND voucher_date = $3 AND deleted_at IS NULL AND ($4::uuid IS NULL OR id <> $4) LIMIT 1`,
    [supplierId, voucherNo, voucherDate, excludeId ?? null]);
  return r.rows[0];
}
export async function insertVoucher(client: DbClient, row: {
  voucherNo: string; voucherDate: string; agentId: string; supplierId: string; status: 'draft' | 'confirmed'; source: 'ai' | 'manual';
  imageId: string | null; notes: string; totals: { totalQty: string; grossTotal: string; deductionsTotal: string; computedGrandTotal: string; grandTotal: string; roundingDelta: string };
  items: { qty: string; price: string; amount: string }[];
  deductions: { label: string; ratePercent: string | null; amount: string }[];
  confidence?: { overall: number; fields: Record<string, number> } | null;
}): Promise<VoucherRow> {
  const v = await client.query<VoucherRow>(
    `INSERT INTO mod_vouchers.vouchers (voucher_no, voucher_date, agent_id, supplier_id, status, source, image_id, notes,
       total_qty, gross_total, deductions_total, grand_total, computed_grand_total, rounding_delta, confirmed_at,
       extraction_confidence, field_confidence)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb)
     RETURNING *`,
    [row.voucherNo, row.voucherDate, row.agentId, row.supplierId, row.status, row.source, row.imageId, row.notes,
     row.totals.totalQty, row.totals.grossTotal, row.totals.deductionsTotal, row.totals.grandTotal,
     row.totals.computedGrandTotal, row.totals.roundingDelta, row.status === 'confirmed' ? new Date() : null,
     row.confidence?.overall ?? null, row.confidence ? JSON.stringify(row.confidence.fields) : null]);
  await replaceChildren(client, v.rows[0]!.id, row.items, row.deductions);
  return v.rows[0]!;
}
export async function replaceChildren(client: DbClient, voucherId: string, items: { qty: string; price: string; amount: string }[], deductions: { label: string; ratePercent: string | null; amount: string }[]): Promise<void> {
  await client.query('DELETE FROM mod_vouchers.voucher_items WHERE voucher_id = $1', [voucherId]);
  await client.query('DELETE FROM mod_vouchers.voucher_deductions WHERE voucher_id = $1', [voucherId]);
  for (const [i, item] of items.entries()) {
    await client.query(`INSERT INTO mod_vouchers.voucher_items (voucher_id, position, qty, price, amount) VALUES ($1,$2,$3,$4,$5)`,
      [voucherId, i, item.qty, item.price, item.amount]);
  }
  for (const [i, d] of deductions.entries()) {
    await client.query(`INSERT INTO mod_vouchers.voucher_deductions (voucher_id, position, label, rate_percent, amount) VALUES ($1,$2,$3,$4,$5)`,
      [voucherId, i, d.label, d.ratePercent, d.amount]);
  }
}
export async function getVoucherRow(client: DbClient, id: string, opts: { forUpdate?: boolean; includeDeleted?: boolean } = {}): Promise<VoucherRow | undefined> {
  const r = await client.query<VoucherRow>(
    `SELECT * FROM mod_vouchers.vouchers WHERE id = $1 ${opts.includeDeleted ? '' : 'AND deleted_at IS NULL'} ${opts.forUpdate ? 'FOR UPDATE' : ''}`, [id]);
  return r.rows[0];
}
export async function listItems(client: DbClient, voucherId: string): Promise<ItemRow[]> {
  const r = await client.query<ItemRow>(`SELECT position, qty, price, amount FROM mod_vouchers.voucher_items WHERE voucher_id = $1 ORDER BY position`, [voucherId]);
  return r.rows;
}
export async function listDeductions(client: DbClient, voucherId: string): Promise<DeductionRow[]> {
  const r = await client.query<DeductionRow>(`SELECT position, label, rate_percent, amount FROM mod_vouchers.voucher_deductions WHERE voucher_id = $1 ORDER BY position`, [voucherId]);
  return r.rows;
}
export async function getAgent(client: DbClient, id: string): Promise<AgentRow> {
  const r = await client.query<AgentRow>(`SELECT id, name, address, phone FROM mod_vouchers.agents WHERE id = $1`, [id]);
  return r.rows[0]!;
}
export async function getSupplier(client: DbClient, id: string): Promise<SupplierRow> {
  const r = await client.query<SupplierRow>(`SELECT id, name, phone FROM mod_vouchers.suppliers WHERE id = $1`, [id]);
  return r.rows[0]!;
}
export interface ExtractionRunRow { id: string; image_id: string; voucher_id: string | null; status: 'success' | 'failed'; provider: string; model: string; prompt_version: string; latency_ms: number; request_hash: string; raw_response: unknown; error_code: string | null; error_message: string | null; created_at: Date; }
export async function insertExtractionRun(client: DbClient, row: {
  imageId: string; voucherId: string | null; status: 'success' | 'failed'; provider: string; model: string;
  promptVersion: string; latencyMs: number; requestHash: string;
  rawResponse: unknown; errorCode: string | null; errorMessage: string | null;
}): Promise<ExtractionRunRow> {
  const r = await client.query<ExtractionRunRow>(
    `INSERT INTO mod_vouchers.extraction_runs (image_id, voucher_id, status, provider, model, prompt_version, latency_ms, request_hash, raw_response, error_code, error_message)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11) RETURNING *`,
    [row.imageId, row.voucherId, row.status, row.provider, row.model, row.promptVersion, row.latencyMs, row.requestHash,
     row.rawResponse === null || row.rawResponse === undefined ? null : JSON.stringify(row.rawResponse), row.errorCode, row.errorMessage]);
  return r.rows[0]!;
}
export async function linkExtractionRunToVoucher(client: DbClient, runId: string, voucherId: string): Promise<void> {
  await client.query('UPDATE mod_vouchers.extraction_runs SET voucher_id = $2 WHERE id = $1', [runId, voucherId]);
}


export async function supplierOverview(db: DbClient): Promise<SupplierOverviewRow[]> {
  const res = await db.query<SupplierOverviewRow>(
    `SELECT s.id, s.name, s.phone,
       count(*) FILTER (WHERE v.status = 'confirmed')::text AS confirmed_count,
       count(*) FILTER (WHERE v.status = 'draft')::text AS draft_count,
       coalesce(sum(v.grand_total) FILTER (WHERE v.status = 'confirmed'), 0)::text AS grand_total,
       max(v.voucher_date) FILTER (WHERE v.status = 'confirmed')::text AS last_voucher_date
     FROM mod_vouchers.suppliers s
     LEFT JOIN mod_vouchers.vouchers v ON v.supplier_id = s.id AND v.deleted_at IS NULL
     GROUP BY s.id, s.name, s.phone
     ORDER BY lower(s.name)`,
  );
  return res.rows;
}
