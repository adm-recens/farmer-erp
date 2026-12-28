import { AppError } from '@farmer/shared';
import sharp from 'sharp';
import type { KernelContext } from '@farmer/core';
import {
  calculateVoucher, type CalculatedVoucher,
} from './domain.js';
import type { VoucherCreateInput, VoucherUpdateInput, VoucherDetailDto, VoucherSummaryResponse, VoucherListItemDto, VoucherAgentOption, VoucherSupplierOption, VoucherWarning, VoucherImageDto, VoucherBulkActionFilters, VoucherBulkActionResponse } from '../contracts.js';
import * as repo from './repository.js';
import { sniffImage, sha256Hex } from './images.js';
import { computePhash, PHASH_ALGO, PHASH256_ALGO } from './phash.js';
import { decidePhash } from './duplicate.js';
import type { ReceiptExtractor } from './extraction/types.js';

export type { ReceiptExtractor };
export interface VouchersService {
  storeImage(bytes: Buffer, filename?: string, opts?: { allowPossibleDuplicate?: boolean }): Promise<{ image: VoucherImageDto; created: boolean }>;
  getImageContent(imageId: string): Promise<{ bytes: Buffer; mime: string }>;
  getImageThumbnail(imageId: string, width: number): Promise<{ bytes: Buffer; mime: string }>;
  createManual(input: VoucherCreateInput, requestId: string): Promise<VoucherDetailDto>;
  createDraftFromScan(input: { extraction: { voucherNo: string; voucherDate: string; agentName: string; agentAddress: string; agentPhone: string; supplierName: string; items: { qty: string; price: string }[]; deductions: { label: string; ratePercent: string | null; amount: string }[]; grandTotal: string; printed?: { totalQty?: string; grossTotal?: string }; uncertainFields?: string[]; confidence?: import('./extraction/confidence.js').ExtractionConfidence }; imageId: string }, requestId: string): Promise<VoucherDetailDto>;
  getDetail(id: string): Promise<VoucherDetailDto>;
  list(query: unknown): Promise<{ data: VoucherListItemDto[]; meta: { page: number; limit: number; total: number; totalPages: number } }>;
  listAgents(): Promise<VoucherAgentOption[]>;
  listSuppliers(): Promise<VoucherSupplierOption[]>;
  update(id: string, input: VoucherUpdateInput, requestId: string): Promise<VoucherDetailDto>;
  confirm(id: string, requestId: string): Promise<VoucherDetailDto>;
  remove(id: string, requestId: string): Promise<{ id: string; deleted: true }>;
  summary(query: unknown): Promise<VoucherSummaryResponse>;
  supplierInsights(id: string, query: unknown): Promise<import('../contracts.js').SupplierInsightsDto>;
  supplierOverview(): Promise<import('../contracts.js').SupplierOverviewDto[]>;
  bulkAction(action: 'approve' | 'reject', filters: VoucherBulkActionFilters, requestId: string): Promise<VoucherBulkActionResponse>;
}

export function createVouchersService(ctx: KernelContext, _opts: { extractor?: ReceiptExtractor } = {}): VouchersService {
  const { db, storage, settings, audit, events, config } = ctx;
  async function tolerance(): Promise<number> { return (await settings.getAll()).roundingTolerancePaise; }
  function imageDto(row: repo.ImageRow): VoucherImageDto {
    return { id: row.id, mime: row.mime, sizeBytes: row.size_bytes, width: row.width, height: row.height, sha256: row.sha256, url: `/api/v1/images/${row.id}/content` };
  }
  function isUniqueViolation(err: unknown): boolean {
    return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
  }
  function duplicateDetails(summary: repo.ActiveVoucherSummary, match: 'image' | 'visual', distance?: number) {
    return {
      existingVoucherId: summary.id,
      existingVoucherNo: summary.voucherNo,
      existingVoucherDate: summary.voucherDate,
      existingSupplierName: summary.supplierName,
      match,
      ...(distance === undefined ? {} : { distance }),
    };
  }
  async function existingImageResult(image: repo.ImageRow): Promise<{ image: VoucherImageDto; created: boolean }> {
    const linked = await repo.findActiveVoucherByImage(db, image.id);
    if (linked) throw new AppError('DUPLICATE_IMAGE', 'This receipt photo is already attached to a voucher', duplicateDetails(linked, 'image'));
    return { image: imageDto(image), created: false };
  }
  async function buildDetail(voucherId: string, extraWarnings: VoucherWarning[] = [], client?: repo.DbClient): Promise<VoucherDetailDto> {
    const c = client ?? db;
    const v = await repo.getVoucherRow(c, voucherId);
    if (!v) throw new AppError('NOT_FOUND', 'Voucher not found');
    const [agent, supplier, items, deductions, image] = await Promise.all([
      repo.getAgent(c, v.agent_id), repo.getSupplier(c, v.supplier_id), repo.listItems(c, v.id), repo.listDeductions(c, v.id),
      v.image_id ? repo.getImageById(c, v.image_id) : Promise.resolve(undefined),
    ]);
    const calc = calculateVoucher({
      items: items.map((i) => ({ qty: i.qty, price: i.price, amount: i.amount })),
      deductions: deductions.map((d) => ({ label: d.label, ratePercent: d.rate_percent, amount: d.amount })),
      grandTotal: v.grand_total, tolerancePaise: await tolerance(),
    });
    const warnings = [...calc.warnings, ...extraWarnings];
    return {
      id: v.id, voucherNo: v.voucher_no, voucherDate: v.voucher_date, status: v.status, source: v.source,
      agent: { id: agent.id, name: agent.name, address: agent.address, phone: agent.phone },
      supplier: { id: supplier.id, name: supplier.name, phone: supplier.phone },
      items, deductions: deductions.map((d) => ({ position: d.position, label: d.label, ratePercent: d.rate_percent, amount: d.amount })),
      totalQty: calc.derived.totalQty, grossTotal: calc.derived.grossTotal, deductionsTotal: calc.derived.deductionsTotal,
      grandTotal: v.grand_total, computedGrandTotal: calc.derived.computedGrandTotal, roundingDelta: calc.derived.roundingDelta,
      notes: v.notes, image: image ? imageDto(image) : null, warnings,
      confidence: v.extraction_confidence === null ? null : { overall: Number(v.extraction_confidence), fields: v.field_confidence ?? {} },
      createdAt: v.created_at.toISOString(), updatedAt: v.updated_at.toISOString(), confirmedAt: v.confirmed_at ? v.confirmed_at.toISOString() : null,
    };
  }

  async function storeImage(bytes: Buffer, filename?: string, opts: { allowPossibleDuplicate?: boolean } = {}): Promise<{ image: VoucherImageDto; created: boolean }> {
    if (bytes.length > config.uploadMaxBytes) throw new AppError('INVALID_IMAGE', `Image exceeds ${config.uploadMaxBytes} bytes`);
    const sniff = sniffImage(bytes);
    const sha = sha256Hex(bytes);
    const existing = await repo.findImageBySha(db, sha);
    if (existing) return existingImageResult(existing);

    let phash: Awaited<ReturnType<typeof computePhash>> | null = null;
    try {
      phash = await computePhash(bytes);
    } catch (err) {
      ctx.logger.warn({ filename, code: (err as { code?: string }).code ?? 'PHASH_FAILED' }, 'perceptual hash failed; continuing without dedupe metadata');
    }
    if (phash) {
      // 16 bands over 256 bits guarantee a candidate while the possible threshold stays below 16.
      const closest = await repo.findClosestActiveImage256(
        db,
        phash.hex256,
        phash.bands256,
        config.imagePhash256WarnDistance,
      );
      if (closest) {
        const decision = decidePhash(closest.distance, config.imagePhash256BlockDistance, config.imagePhash256WarnDistance);
        const summary = {
          id: closest.voucherId,
          voucherNo: closest.voucherNo,
          voucherDate: closest.voucherDate,
          supplierName: closest.supplierName,
        };
        if (decision === 'block') {
          throw new AppError('DUPLICATE_IMAGE', 'This receipt photo is already attached to a voucher', duplicateDetails(summary, 'visual', closest.distance));
        }
        if (decision === 'possible' && !opts.allowPossibleDuplicate) {
          throw new AppError('POSSIBLE_DUPLICATE_IMAGE', 'This receipt photo looks like an existing voucher', duplicateDetails(summary, 'visual', closest.distance));
        }
      }
    }

    const stored = await storage.put(bytes, sniff.ext);
    let row: repo.ImageRow;
    try {
      row = await repo.insertImage(db, { storageKey: stored.storageKey, originalFilename: filename ?? null, mime: sniff.mime, sizeBytes: bytes.length, sha256: sha, width: sniff.width, height: sniff.height, phash: phash?.hex, phashAlgo: phash ? PHASH_ALGO : undefined, bands: phash?.bands, phash256: phash?.hex256, phash256Algo: phash ? PHASH256_ALGO : undefined, bands256: phash?.bands256 });
    } catch (err) {
      if (isUniqueViolation(err)) {
        const raced = await repo.findImageBySha(db, sha);
        if (raced) {
          await storage.delete(stored.storageKey).catch(() => undefined);
          return existingImageResult(raced);
        }
      }
      await storage.delete(stored.storageKey).catch(() => undefined);
      throw err;
    }
    return { image: imageDto(row), created: true };
  }

  async function persistEditable(client: repo.DbClient, voucherId: string | null, input: VoucherCreateInput | VoucherUpdateInput, opts: { source: 'ai' | 'manual'; imageId: string | null; printed?: { totalQty?: string; grossTotal?: string }; confidence?: { overall: number; fields: Record<string, number> } | null }): Promise<{ id: string; calc: CalculatedVoucher }> {
    const tol = await tolerance();
    const calc = calculateVoucher({
      items: input.items.map((i) => ({ ...i })), deductions: input.deductions.map((d) => ({ ...d })),
      grandTotal: input.grandTotal, tolerancePaise: tol, printed: opts.printed,
    });
    const agent = await repo.upsertAgent(client, input.agentName, input.agentAddress, input.agentPhone);
    const supplier = await repo.upsertSupplier(client, input.supplierName, '');
    const duplicate = await repo.findDuplicateVoucher(client, supplier.id, input.voucherNo, input.voucherDate, voucherId ?? undefined);
    if (duplicate) throw new AppError('DUPLICATE_VOUCHER', 'Voucher already exists for this supplier, number, and date', { existingVoucherId: duplicate.id });
    if (voucherId) {
      await client.query(
        `UPDATE mod_vouchers.vouchers SET voucher_no=$2, voucher_date=$3, agent_id=$4, supplier_id=$5, notes=$6,
          total_qty=$7, gross_total=$8, deductions_total=$9, grand_total=$10, computed_grand_total=$11, rounding_delta=$12, updated_at=now()
         WHERE id=$1`,
        [voucherId, input.voucherNo, input.voucherDate, agent.id, supplier.id, input.notes,
         calc.derived.totalQty, calc.derived.grossTotal, calc.derived.deductionsTotal, calc.grandTotal,
         calc.derived.computedGrandTotal, calc.derived.roundingDelta]);
      await repo.replaceChildren(client, voucherId, calc.items, calc.deductions);
      return { id: voucherId, calc };
    }
    const inserted = await repo.insertVoucher(client, {
      voucherNo: input.voucherNo, voucherDate: input.voucherDate, agentId: agent.id, supplierId: supplier.id,
      status: 'draft', source: opts.source, imageId: opts.imageId, notes: input.notes,
      totals: { ...calc.derived, grandTotal: calc.grandTotal }, items: calc.items, deductions: calc.deductions,
      confidence: opts.confidence ?? null,
    });
    return { id: inserted.id, calc };
  }

  function mapUniqueError(err: unknown): never {
    if (typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505') {
      throw new AppError('DUPLICATE_VOUCHER', 'Voucher already exists for this supplier, number, and date');
    }
    throw err;
  }

  async function confirmOne(id: string, requestId: string): Promise<VoucherDetailDto> {
    return db.tx(async (client) => {
      const v = await repo.getVoucherRow(client, id, { forUpdate: true });
      if (!v) throw new AppError('NOT_FOUND', 'Voucher not found');
      if (v.status === 'confirmed') return buildDetail(id, [], client);
      const items = await repo.listItems(client, id);
      if (items.length === 0) throw new AppError('UNPROCESSABLE_VOUCHER', 'Cannot confirm voucher with no items');
      await client.query(`UPDATE mod_vouchers.vouchers SET status = 'confirmed', confirmed_at = now(), updated_at = now() WHERE id = $1`, [id]);
      await audit.record({ actor: 'owner', action: 'voucher.confirm', entityType: 'voucher', entityId: id, after: { status: 'confirmed' }, requestId }, client);
      await events.emit(client, { aggregateType: 'voucher', aggregateId: id, eventType: 'vouchers.voucher.confirmed', payload: { voucherId: id, voucherNo: v.voucher_no, voucherDate: v.voucher_date, grandTotal: v.grand_total } });
      return buildDetail(id, [], client);
    });
  }

  async function removeOne(id: string, requestId: string): Promise<{ id: string; deleted: true }> {
    return db.tx(async (client) => {
      const v = await repo.getVoucherRow(client, id, { forUpdate: true });
      if (!v) throw new AppError('NOT_FOUND', 'Voucher not found');
      await client.query('UPDATE mod_vouchers.vouchers SET deleted_at = now(), updated_at = now() WHERE id = $1', [id]);
      await audit.record({ actor: 'owner', action: 'voucher.delete', entityType: 'voucher', entityId: id, before: { status: v.status }, requestId }, client);
      if (v.status === 'confirmed') {
        await events.emit(client, { aggregateType: 'voucher', aggregateId: id, eventType: 'vouchers.voucher.deleted', payload: { voucherId: id } });
      }
      return { id, deleted: true as const };
    });
  }

  async function bulkAction(action: 'approve' | 'reject', filters: VoucherBulkActionFilters, requestId: string): Promise<VoucherBulkActionResponse> {
    const includeSearch = (await settings.getAll()).searchEnabled;
    const matched = await repo.countMatchingDrafts(db, filters, includeSearch);
    const max = 200;
    if (matched > max) {
      throw new AppError('VALIDATION_ERROR', `Too many drafts match (${matched}); narrow the filters (max ${max})`, { matched, max });
    }
    const drafts = await repo.listMatchingDrafts(db, filters, includeSearch, max);
    let succeeded = 0;
    const failed: VoucherBulkActionResponse['failed'] = [];
    for (const draft of drafts) {
      try {
        if (action === 'approve') await confirmOne(draft.id, requestId);
        else await removeOne(draft.id, requestId);
        succeeded += 1;
      } catch (err) {
        const appErr = err instanceof AppError ? err : null;
        failed.push({
          id: draft.id,
          voucherNo: draft.voucherNo,
          code: appErr?.code ?? 'INTERNAL_ERROR',
          message: appErr?.message ?? (err instanceof Error ? err.message : 'Bulk action failed'),
        });
      }
    }
    return { action, matched, succeeded, failed };
  }

  async function buildSummary(query: unknown): Promise<VoucherSummaryResponse> {
      const q = query as import('../contracts.js').VoucherSummaryQuery;
      const conditions = ['deleted_at IS NULL', q.includeDrafts ? '1=1' : "status = 'confirmed'"];
      const params: unknown[] = [];
      const includeSearch = (await settings.getAll()).searchEnabled;
      if (includeSearch && q.q) {
        params.push(q.q); const p = params.length;
        conditions.push(`(voucher_no ILIKE '%' || $${p} || '%' OR EXISTS (SELECT 1 FROM mod_vouchers.suppliers s WHERE s.id = vouchers.supplier_id AND s.name ILIKE '%' || $${p} || '%') OR to_char(voucher_date, 'DD/MM/YYYY') LIKE '%' || $${p} || '%' OR voucher_date::text LIKE '%' || $${p} || '%')`);
      }
      if (q.from) { params.push(q.from); conditions.push(`voucher_date >= $${params.length}::date`); }
      if (q.to) { params.push(q.to); conditions.push(`voucher_date <= $${params.length}::date`); }
      if (q.agentId) { params.push(q.agentId); conditions.push(`agent_id = $${params.length}`); }
      if (q.supplierId) { params.push(q.supplierId); conditions.push(`supplier_id = $${params.length}`); }
      const where = conditions.join(' AND ');
      const tot = await db.query<{ voucher_count: string; total_qty: string; gross_total: string; deductions_total: string; grand_total: string; computed_grand_total: string; rounding_delta_total: string }>(
        `SELECT count(*)::text AS voucher_count, coalesce(sum(total_qty),0)::text AS total_qty, coalesce(sum(gross_total),0)::text AS gross_total,
          coalesce(sum(deductions_total),0)::text AS deductions_total, coalesce(sum(grand_total),0)::text AS grand_total,
          coalesce(sum(computed_grand_total),0)::text AS computed_grand_total, coalesce(sum(rounding_delta),0)::text AS rounding_delta_total
         FROM mod_vouchers.vouchers WHERE ${where}`, params);
      const daily = await db.query<{ date: string; count: string; gross_total: string; grand_total: string }>(
        `SELECT voucher_date::text AS date, count(*)::text AS count, sum(gross_total)::text AS gross_total, sum(grand_total)::text AS grand_total
         FROM mod_vouchers.vouchers WHERE ${where} GROUP BY voucher_date ORDER BY voucher_date`, params);
      const monthly = await db.query<{ month: string; count: string; gross_total: string; grand_total: string }>(
        `SELECT to_char(voucher_date, 'YYYY-MM') AS month, count(*)::text AS count, sum(gross_total)::text AS gross_total, sum(grand_total)::text AS grand_total
         FROM mod_vouchers.vouchers WHERE ${where} GROUP BY 1 ORDER BY 1`, params);
      const byLabel = await db.query<{ label: string; total: string }>(
        `SELECT d.label, sum(d.amount)::text AS total FROM mod_vouchers.voucher_deductions d
         JOIN mod_vouchers.vouchers v ON v.id = d.voucher_id
         WHERE v.id IN (SELECT id FROM mod_vouchers.vouchers WHERE ${where})
         GROUP BY d.label ORDER BY total DESC`, params);
      const t = tot.rows[0]!;
      return {
        voucherCount: Number(t.voucher_count), totalQty: t.total_qty, grossTotal: t.gross_total, deductionsTotal: t.deductions_total,
        grandTotal: t.grand_total, computedGrandTotal: t.computed_grand_total, roundingDeltaTotal: t.rounding_delta_total,
        deductionsByLabel: byLabel.rows.map((r) => ({ label: r.label, total: r.total })),
        daily: daily.rows.map((r) => ({ date: r.date, count: Number(r.count), grossTotal: r.gross_total, grandTotal: r.grand_total })),
        monthly: monthly.rows.map((r) => ({ month: r.month, count: Number(r.count), grossTotal: r.gross_total, grandTotal: r.grand_total })),
      };
  }

  return {
    storeImage,
    async getImageContent(imageId) {
      const img = await repo.getImageById(db, imageId);
      if (!img) throw new AppError('NOT_FOUND', 'Image not found');
      try {
        return { bytes: await storage.get(img.storage_key), mime: img.mime };
      } catch (err) {
        if ((err as { code?: string }).code === 'ENOENT') {
          throw new AppError('NOT_FOUND', 'Image content not found');
        }
        throw err;
      }
    },
    async getImageThumbnail(imageId, width) {
      const img = await repo.getImageById(db, imageId);
      if (!img) throw new AppError('NOT_FOUND', 'Image not found');
      let bytes: Buffer;
      try {
        bytes = await storage.get(img.storage_key);
      } catch (err) {
        if ((err as { code?: string }).code === 'ENOENT') {
          throw new AppError('NOT_FOUND', 'Image content not found');
        }
        throw err;
      }
      const safeWidth = Math.min(Math.max(Math.trunc(width) || 160, 80), 640);
      const out = await sharp(bytes, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize({ width: safeWidth, withoutEnlargement: true })
        .webp({ quality: 70 })
        .toBuffer();
      return { bytes: out, mime: 'image/webp' };
    },
    async createManual(input, requestId) {
      try {
        return await db.tx(async (client) => {
          let imageId: string | null = null;
          if (input.imageId) {
            const img = await repo.getImageById(client, input.imageId);
            if (!img) throw new AppError('VALIDATION_ERROR', 'Unknown imageId');
            const linked = await repo.findActiveVoucherByImage(client, input.imageId);
            if (linked) throw new AppError('DUPLICATE_IMAGE', 'Image already attached to a voucher', duplicateDetails(linked, 'image'));
            imageId = input.imageId;
          }
          const res = await persistEditable(client, null, input, { source: 'manual', imageId });
          await audit.record({ actor: 'owner', action: 'voucher.create', entityType: 'voucher', entityId: res.id, after: { source: 'manual' }, requestId }, client);
          return buildDetail(res.id, [], client);
        });
      } catch (err) { mapUniqueError(err); }
    },
    async createDraftFromScan({ extraction, imageId }, requestId) {
      try {
        return await db.tx(async (client) => {
          const img = await repo.getImageById(client, imageId);
          if (!img) throw new AppError('VALIDATION_ERROR', 'Unknown imageId');
          const linked = await repo.findActiveVoucherByImage(client, imageId);
          if (linked) throw new AppError('DUPLICATE_IMAGE', 'Image already attached to a voucher', duplicateDetails(linked, 'image'));
          const input = {
            voucherNo: extraction.voucherNo, voucherDate: extraction.voucherDate,
            agentName: extraction.agentName, agentAddress: extraction.agentAddress, agentPhone: extraction.agentPhone,
            supplierName: extraction.supplierName, notes: '',
            items: extraction.items.map((i) => ({ qty: i.qty, price: i.price })),
            deductions: extraction.deductions.map((d) => ({ label: d.label, ratePercent: d.ratePercent, amount: d.amount })),
            grandTotal: extraction.grandTotal, imageId,
          };
          const res = await persistEditable(client, null, input as VoucherCreateInput, {
            source: 'ai', imageId, printed: extraction.printed, confidence: extraction.confidence ?? null,
          });
          const uncertainWarnings: VoucherWarning[] = (extraction.uncertainFields ?? []).map((field) => ({ code: 'UNCERTAIN_FIELD', message: `AI was uncertain about ${field}`, field }));
          await audit.record({ actor: 'ai', action: 'voucher.create', entityType: 'voucher', entityId: res.id, after: { source: 'ai', imageId }, requestId }, client);
          return buildDetail(res.id, uncertainWarnings, client);
        });
      } catch (err) { mapUniqueError(err); }
    },
    async getDetail(id) {
      const v = await repo.getVoucherRow(db, id);
      if (!v) throw new AppError('NOT_FOUND', 'Voucher not found');
      return buildDetail(id, []);
    },
    async list(query) {
      const q = query as import('../contracts.js').VoucherListQuery;
      const conditions: string[] = ['deleted_at IS NULL']; const params: unknown[] = [];
      if (q.status !== 'all') { params.push(q.status); conditions.push(`status = $${params.length}`); }
      if (q.from) { params.push(q.from); conditions.push(`voucher_date >= $${params.length}::date`); }
      if (q.to) { params.push(q.to); conditions.push(`voucher_date <= $${params.length}::date`); }
      if (q.agentId) { params.push(q.agentId); conditions.push(`agent_id = $${params.length}`); }
      if (q.supplierId) { params.push(q.supplierId); conditions.push(`supplier_id = $${params.length}`); }
      if (q.q) {
        params.push(q.q); const p = params.length;
        conditions.push(`(voucher_no ILIKE '%' || $${p} || '%' OR EXISTS (SELECT 1 FROM mod_vouchers.suppliers s WHERE s.id = vouchers.supplier_id AND s.name ILIKE '%' || $${p} || '%') OR to_char(voucher_date, 'DD/MM/YYYY') LIKE '%' || $${p} || '%' OR voucher_date::text LIKE '%' || $${p} || '%')`);
      }
      const finalWhere = conditions.join(' AND ');
      const count = await db.query<{ count: string }>(`SELECT count(*)::text AS count FROM mod_vouchers.vouchers WHERE ${finalWhere}`, params);
      const total = Number(count.rows[0]?.count ?? '0');
      const offset = (q.page - 1) * q.limit;
      const rows = await db.query<repo.VoucherRow>(
        `SELECT * FROM mod_vouchers.vouchers WHERE ${finalWhere} ORDER BY voucher_date DESC, created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, offset]);
      const data = [] as VoucherListItemDto[];
      for (const v of rows.rows) {
        const [agent, supplier] = await Promise.all([repo.getAgent(db, v.agent_id), repo.getSupplier(db, v.supplier_id)]);
        data.push({ id: v.id, voucherNo: v.voucher_no, voucherDate: v.voucher_date, status: v.status, source: v.source,
          agentName: agent.name, supplierName: supplier.name, totalQty: v.total_qty, grossTotal: v.gross_total,
          deductionsTotal: v.deductions_total, grandTotal: v.grand_total, imageId: v.image_id, createdAt: v.created_at.toISOString(),
          extractionConfidence: v.extraction_confidence === null ? null : Number(v.extraction_confidence) });
      }
      return { data, meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) } };
    },
    async listAgents() {
      const r = await db.query<repo.AgentRow>('SELECT id, name, address, phone FROM mod_vouchers.agents ORDER BY lower(name)');
      return r.rows;
    },
    async listSuppliers() {
      const r = await db.query<repo.SupplierRow>('SELECT id, name, phone FROM mod_vouchers.suppliers ORDER BY lower(name)');
      return r.rows;
    },
    async update(id, input, requestId) {
      try {
        return await db.tx(async (client) => {
          const before = await repo.getVoucherRow(client, id, { forUpdate: true });
          if (!before) throw new AppError('NOT_FOUND', 'Voucher not found');
          await persistEditable(client, id, input, { source: before.source, imageId: before.image_id });
          await audit.record({ actor: 'owner', action: 'voucher.update', entityType: 'voucher', entityId: id, before: { voucherNo: before.voucher_no, grandTotal: before.grand_total }, after: { voucherNo: input.voucherNo, grandTotal: input.grandTotal }, requestId }, client);
          if (before.status === 'confirmed') {
            await events.emit(client, { aggregateType: 'voucher', aggregateId: id, eventType: 'vouchers.voucher.updated', payload: { voucherId: id } });
          }
          return buildDetail(id, [], client);
        });
      } catch (err) { mapUniqueError(err); }
    },
    confirm: confirmOne,
    remove: removeOne,
    bulkAction,
    summary: buildSummary,
    async supplierOverview() {
      const rows = await repo.supplierOverview(db);
      return rows.map((r) => ({
        id: r.id, name: r.name, phone: r.phone,
        confirmedCount: Number(r.confirmed_count), draftCount: Number(r.draft_count),
        grandTotal: r.grand_total, lastVoucherDate: r.last_voucher_date,
      }));
    },
    async supplierInsights(id, query) {
      const q = query as import('../contracts.js').SupplierInsightsQuery;
      if (q.from && q.to && q.from > q.to) throw new AppError('VALIDATION_ERROR', 'from must be on or before to');
      const supplier = await repo.getSupplier(db, id);
      if (!supplier) throw new AppError('NOT_FOUND', 'Supplier not found');
      const summary = await buildSummary({ supplierId: id, from: q.from, to: q.to, includeDrafts: q.includeDrafts });
      const conditions = ['deleted_at IS NULL', 'supplier_id = $1']; const params: unknown[] = [id];
      if (q.from) { params.push(q.from); conditions.push(`voucher_date >= $${params.length}::date`); }
      if (q.to) { params.push(q.to); conditions.push(`voucher_date <= $${params.length}::date`); }
      const where = conditions.join(' AND ');
      const statusWhere = q.includeDrafts ? where : `${where} AND status = 'confirmed'`;
      const counts = await db.query<{ confirmed_count: string; draft_count: string; avg_grand_total: string; first_voucher_date: string | null; last_voucher_date: string | null }>(
        `SELECT count(*) FILTER (WHERE status = 'confirmed')::text AS confirmed_count,
          count(*) FILTER (WHERE status = 'draft')::text AS draft_count,
          coalesce(round(avg(grand_total) FILTER (WHERE ${q.includeDrafts ? '1=1' : "status = 'confirmed'"}), 2), 0)::text AS avg_grand_total,
          min(voucher_date) FILTER (WHERE ${q.includeDrafts ? '1=1' : "status = 'confirmed'"})::text AS first_voucher_date,
          max(voucher_date) FILTER (WHERE ${q.includeDrafts ? '1=1' : "status = 'confirmed'"})::text AS last_voucher_date
         FROM mod_vouchers.vouchers WHERE ${where}`, params);
      const agents = await db.query<{ id: string; name: string; count: string; grand_total: string }>(
        `SELECT a.id, a.name, count(*)::text AS count, coalesce(sum(v.grand_total),0)::text AS grand_total
         FROM mod_vouchers.vouchers v JOIN mod_vouchers.agents a ON a.id = v.agent_id
         WHERE v.id IN (SELECT id FROM mod_vouchers.vouchers WHERE ${statusWhere})
         GROUP BY a.id, a.name ORDER BY sum(v.grand_total) DESC`, params);
      const confidence = await db.query<{ average: string | null; low_count: string; total: string }>(
        `SELECT avg(extraction_confidence)::text AS average,
          count(*) FILTER (WHERE extraction_confidence < 0.6)::text AS low_count,
          count(extraction_confidence)::text AS total
         FROM mod_vouchers.vouchers WHERE ${statusWhere} AND source = 'ai' AND extraction_confidence IS NOT NULL`, params);
      const c = counts.rows[0]!;
      const conf = confidence.rows[0]!;
      return {
        supplier: { id: supplier.id, name: supplier.name, phone: supplier.phone },
        range: { from: q.from ?? null, to: q.to ?? null, includeDrafts: q.includeDrafts },
        kpis: {
          voucherCount: summary.voucherCount,
          confirmedCount: Number(c.confirmed_count),
          draftCount: Number(c.draft_count),
          totalQty: summary.totalQty,
          grossTotal: summary.grossTotal,
          deductionsTotal: summary.deductionsTotal,
          grandTotal: summary.grandTotal,
          avgGrandTotal: c.avg_grand_total,
          firstVoucherDate: c.first_voucher_date,
          lastVoucherDate: c.last_voucher_date,
        },
        monthly: summary.monthly,
        daily: summary.daily,
        deductionsByLabel: summary.deductionsByLabel,
        agents: agents.rows.map((r) => ({ id: r.id, name: r.name, count: Number(r.count), grandTotal: r.grand_total })),
        confidence: {
          average: conf.average === null ? null : Number(conf.average),
          lowCount: Number(conf.low_count),
          total: Number(conf.total),
        },
      };
    },
  };
}
