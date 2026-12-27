export const ERROR_STATUS = {
  VALIDATION_ERROR: 400,
  INVALID_IMAGE: 400,
  UNSUPPORTED_IMAGE: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  MODULE_DISABLED: 404,
  METHOD_NOT_ALLOWED: 405,
  DUPLICATE_IMAGE: 409,
  DUPLICATE_VOUCHER: 409,
  POSSIBLE_DUPLICATE_IMAGE: 409,
  IDEMPOTENCY_CONFLICT: 409,
  CONFLICT: 409,
  NOT_A_VOUCHER: 422,
  UNPROCESSABLE_VOUCHER: 422,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  AI_UNAVAILABLE: 502,
  AI_DISABLED: 503,
  AI_RATE_LIMITED: 503,
  SERVICE_UNAVAILABLE: 503,
} as const;
export type ErrorCode = keyof typeof ERROR_STATUS;
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;
  constructor(code: ErrorCode, message?: string, details?: unknown) {
    super(message ?? code);
    this.name = 'AppError';
    this.code = code;
    this.status = ERROR_STATUS[code];
    this.details = details;
  }
}
