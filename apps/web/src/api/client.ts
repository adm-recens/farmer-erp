export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number, public details?: unknown, public requestId?: string) { super(message); this.name = 'ApiError'; }
}
export interface Envelope<T> { data: T; meta?: Record<string, unknown>; }
async function parse(res: Response): Promise<Envelope<unknown>> {
  const text = await res.text();
  const body = text ? JSON.parse(text) : {};
  if (!res.ok || body?.error) {
    const e = body?.error ?? {};
    throw new ApiError(e.code ?? 'INTERNAL_ERROR', e.message ?? `HTTP ${res.status}`, res.status, e.details, e.requestId);
  }
  return body as Envelope<unknown>;
}
export async function apiRequest<T>(path: string, init: Omit<RequestInit, 'body'> & { body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
  const { body, headers, ...rest } = init;
  const res = await fetch('/api' + path, {
    ...rest,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return (await parse(res)).data as T;
}
export async function apiRequestWithMeta<T>(path: string, init: Omit<RequestInit, 'body'> & { body?: unknown; headers?: Record<string, string> } = {}): Promise<{ data: T; meta: Record<string, unknown> }> {
  const { body, headers, ...rest } = init;
  const res = await fetch('/api' + path, {
    ...rest,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const env = await parse(res);
  return { data: env.data as T, meta: env.meta ?? {} };
}
export function idempotencyKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
