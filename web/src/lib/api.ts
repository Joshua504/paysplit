export type ApiErrorBody = {
  code?: string
  message?: string
  fields?: Record<string, string>
  request_id?: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fields?: Record<string, string>
  readonly requestId?: string

  constructor(status: number, body: ApiErrorBody) {
    super(body.message ?? 'Something went wrong.')
    this.name = 'ApiError'
    this.status = status
    this.code = body.code ?? 'unknown_error'
    this.fields = body.fields
    this.requestId = body.request_id
  }
}

type ApiOptions = Omit<RequestInit, 'body'> & {
  body?: unknown
  /** Money-moving requests must send a stable key so retries are safe. */
  idempotencyKey?: string
}

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { body, idempotencyKey, headers, ...rest } = options
  const response = await fetch(`/api/v1${path}`, {
    ...rest,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  if (response.status === 204) {
    return undefined as T
  }

  const isJson = response.headers.get('content-type')?.includes('application/json')
  const payload = isJson ? await response.json().catch(() => null) : null

  if (!response.ok) {
    throw new ApiError(response.status, (payload as ApiErrorBody | null) ?? {})
  }
  return payload as T
}

export type Health = {
  status: 'ok' | 'degraded'
  version: string
  commit: string
  checks: Record<string, string>
}
