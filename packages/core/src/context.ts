import type { AppConfig } from './config.js';
import type { Db } from './db.js';
import type { EventBusService } from './events.js';
import type { IdempotencyService } from './idempotency.js';
import type { Logger } from './logger.js';
import type { AuditService } from './audit.js';
import type { AuthService } from './auth.js';
import type { SettingsService } from './settings.js';
import type { StorageService } from './storage.js';

export interface KernelContext {
  config: AppConfig; logger: Logger; db: Db; settings: SettingsService; storage: StorageService;
  auth: AuthService; audit: AuditService; idempotency: IdempotencyService; events: EventBusService;
}
