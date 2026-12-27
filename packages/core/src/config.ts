import { z } from 'zod';
import { AppError } from '@farmer/shared';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  MIGRATIONS_ROOT: z.string().default('.'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  APP_PIN: z.string().regex(/^\d{4,12}$/).optional().or(z.literal('')).transform((v) => (v ? v : undefined)),
  SESSION_SECRET: z.string().optional().or(z.literal('')).transform((v) => (v ? v : undefined)),
  APP_TIMEZONE: z.string().min(1).default('Asia/Kolkata'),
  ROUNDING_TOLERANCE_PAISE: z.coerce.number().int().min(0).max(100000).default(100),
  ENABLED_MODULES: z.string().default('').transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean)),
  UPLOAD_DIR: z.string().default('/data/uploads'),
  UPLOAD_MAX_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  AI_PROVIDER: z.enum(['gemini', 'disabled', 'fake']).default('disabled'),
  GEMINI_API_KEY: z.string().optional().or(z.literal('')).transform((v) => (v ? v : undefined)),
  GEMINI_MODEL: z.string().optional().or(z.literal('')).transform((v) => (v ? v : undefined)),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(45000),
  AI_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(5).default(2),
  AI_CONCURRENCY: z.coerce.number().int().min(1).max(10).default(2),
  SCAN_RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).default(120),
  IMAGE_PHASH256_BLOCK_DISTANCE: z.coerce.number().int().min(0).max(256).default(12),
  IMAGE_PHASH256_WARN_DISTANCE: z.coerce.number().int().min(0).max(256).default(15),
});

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  migrationsRoot: string;
  logLevel: string;
  appPin?: string;
  sessionSecret?: string;
  timezone: string;
  roundingTolerancePaise: number;
  enabledModules: string[];
  uploadDir: string;
  uploadMaxBytes: number;
  aiProvider: 'gemini' | 'disabled' | 'fake';
  geminiApiKey?: string;
  geminiModel?: string;
  aiTimeoutMs: number;
  aiMaxAttempts: number;
  aiConcurrency: number;
  scanRateLimitPerMin: number;
  imagePhash256BlockDistance: number;
  imagePhash256WarnDistance: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new AppError('VALIDATION_ERROR', `Invalid configuration: ${issues}`);
  }
  const e = parsed.data;
  if (e.APP_PIN && (!e.SESSION_SECRET || e.SESSION_SECRET.length < 32)) {
    throw new AppError('VALIDATION_ERROR', 'SESSION_SECRET (>=32 chars) is required when APP_PIN is set');
  }
  if (e.AI_PROVIDER === 'gemini' && (!e.GEMINI_API_KEY || !e.GEMINI_MODEL)) {
    throw new AppError('VALIDATION_ERROR', 'GEMINI_API_KEY and GEMINI_MODEL are required when AI_PROVIDER=gemini');
  }
  if (e.IMAGE_PHASH256_BLOCK_DISTANCE > e.IMAGE_PHASH256_WARN_DISTANCE) {
    throw new AppError('VALIDATION_ERROR', 'IMAGE_PHASH256_BLOCK_DISTANCE must be <= IMAGE_PHASH256_WARN_DISTANCE');
  }
  if (e.AI_PROVIDER === 'fake' && e.NODE_ENV === 'production') {
    throw new AppError('VALIDATION_ERROR', 'AI_PROVIDER=fake is forbidden in production');
  }
  return {
    nodeEnv: e.NODE_ENV, port: e.PORT, databaseUrl: e.DATABASE_URL, migrationsRoot: e.MIGRATIONS_ROOT,
    logLevel: e.LOG_LEVEL, appPin: e.APP_PIN, sessionSecret: e.SESSION_SECRET, timezone: e.APP_TIMEZONE,
    roundingTolerancePaise: e.ROUNDING_TOLERANCE_PAISE, enabledModules: e.ENABLED_MODULES,
    uploadDir: e.UPLOAD_DIR, uploadMaxBytes: e.UPLOAD_MAX_BYTES, aiProvider: e.AI_PROVIDER,
    geminiApiKey: e.GEMINI_API_KEY, geminiModel: e.GEMINI_MODEL, aiTimeoutMs: e.AI_TIMEOUT_MS,
    aiMaxAttempts: e.AI_MAX_ATTEMPTS, aiConcurrency: e.AI_CONCURRENCY,
    scanRateLimitPerMin: e.SCAN_RATE_LIMIT_PER_MIN,
    imagePhash256BlockDistance: e.IMAGE_PHASH256_BLOCK_DISTANCE,
    imagePhash256WarnDistance: e.IMAGE_PHASH256_WARN_DISTANCE,
  };
}
