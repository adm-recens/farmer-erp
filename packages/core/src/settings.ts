import { z } from 'zod';
import type { AppConfig } from './config.js';
import type { Db } from './db.js';

export interface CoreSettings { timezone: string; currency: string; roundingTolerancePaise: number; searchEnabled: boolean; voucherMaxUploadItems: number; }
export const coreSettingsPatchSchema = z.object({
  timezone: z.string().min(1).max(64),
  currency: z.string().regex(/^[A-Z]{3}$/),
  roundingTolerancePaise: z.number().int().min(0).max(100000),
  searchEnabled: z.boolean(),
  voucherMaxUploadItems: z.number().int().min(1).max(100),
}).partial().strict();
export interface SettingsService { getAll(): Promise<CoreSettings>; update(patch: Partial<CoreSettings>): Promise<CoreSettings>; }

export function createSettingsService(db: Db, config: AppConfig): SettingsService {
  const defaults: CoreSettings = { timezone: config.timezone, currency: 'INR', roundingTolerancePaise: config.roundingTolerancePaise, searchEnabled: true, voucherMaxUploadItems: 25 };
  const keys: { camel: keyof CoreSettings; db: string }[] = [
    { camel: 'timezone', db: 'timezone' }, { camel: 'currency', db: 'currency' },
    { camel: 'roundingTolerancePaise', db: 'rounding_tolerance_paise' },
    { camel: 'searchEnabled', db: 'search_enabled' },
    { camel: 'voucherMaxUploadItems', db: 'voucher_max_upload_items' },
  ];
  async function getAll(): Promise<CoreSettings> {
    const rows = await db.query<{ key: string; value: unknown }>('SELECT key, value FROM core.settings');
    const map = new Map(rows.rows.map((r) => [r.key, r.value]));
    return {
      timezone: typeof map.get('timezone') === 'string' ? (map.get('timezone') as string) : defaults.timezone,
      currency: typeof map.get('currency') === 'string' ? (map.get('currency') as string) : defaults.currency,
      roundingTolerancePaise: typeof map.get('rounding_tolerance_paise') === 'number' ? (map.get('rounding_tolerance_paise') as number) : defaults.roundingTolerancePaise,
      searchEnabled: typeof map.get('search_enabled') === 'boolean' ? (map.get('search_enabled') as boolean) : defaults.searchEnabled,
      voucherMaxUploadItems: typeof map.get('voucher_max_upload_items') === 'number' && Number.isInteger(map.get('voucher_max_upload_items')) && (map.get('voucher_max_upload_items') as number) >= 1 && (map.get('voucher_max_upload_items') as number) <= 100 ? (map.get('voucher_max_upload_items') as number) : defaults.voucherMaxUploadItems,
    };
  }
  async function update(patch: Partial<CoreSettings>): Promise<CoreSettings> {
    const parsed = coreSettingsPatchSchema.parse(patch);
    for (const key of keys) {
      const value = parsed[key.camel];
      if (value === undefined) continue;
      await db.query(
        `INSERT INTO core.settings (key, value, updated_at) VALUES ($1, $2::jsonb, now())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [key.db, JSON.stringify(value)],
      );
    }
    return getAll();
  }
  return { getAll, update };
}
