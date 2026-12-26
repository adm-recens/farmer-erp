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
export function idempotencyKey(): string { return crypto.randomUUID(); }
