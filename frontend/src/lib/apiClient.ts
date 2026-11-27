import { clearStaffAuth, getActiveClinicId, getStaffToken } from './auth';
import type { ErrorResponse, FastAPIHttpErrorDetail } from '@/types/api';

const rawBase = import.meta.env.VITE_API_URL || '/api/v1';
export const API_BASE_URL = rawBase.replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  code: string;
  retryable: boolean;
  details: Record<string, unknown>;
  requestId?: string;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    retryable?: boolean;
    details?: Record<string, unknown>;
    requestId?: string;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.retryable = Boolean(params.retryable);
    this.details = params.details || {};
    this.requestId = params.requestId;
  }
}

type ErrorNotifier = (error: ApiError) => void;
let errorNotifier: ErrorNotifier | null = null;

/**
 * Registers a UI toast handler so all failed API calls surface errors consistently.
 */
export function setApiErrorNotifier(notifier: ErrorNotifier | null): void {
  errorNotifier = notifier;
}

/**
 * Resolves the active clinic_id for tenant-scoped admin endpoints (?clinic_id=...).
 */
export function resolveTenantClinicId(explicitClinicId?: string): string {
  const clinicId = explicitClinicId || getActiveClinicId();
  if (!clinicId) {
    const err = new ApiError({
      status: 400,
      code: 'TENANT_CLINIC_REQUIRED',
      message: 'No active clinic membership selected for this admin request.',
      retryable: false,
    });
    errorNotifier?.(err);
    throw err;
  }
  return clinicId;
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  /** Attach staff Bearer JWT from localStorage */
  auth?: boolean;
  /** Suppress automatic Toast error notification when caller handles inline */
  silentError?: boolean;
}

function parseBackendError(
  status: number,
  statusText: string,
  payload: Partial<ErrorResponse> & Partial<FastAPIHttpErrorDetail> | null,
  headerRequestId?: string | null,
): ApiError {
  // 1. Standard AstrixError envelope: { error: { code, message, retryable, details }, request_id }
  if (payload && 'error' in payload && payload.error) {
    return new ApiError({
      status,
      code: payload.error.code,
      message: payload.error.message,
      retryable: payload.error.retryable,
      details: payload.error.details,
      requestId: payload.request_id || headerRequestId || undefined,
    });
  }

  // 2. HTTPException from get_current_staff: { detail: { error: { code, message, retryable } } }
  if (payload?.detail && typeof payload.detail === 'object' && 'error' in payload.detail) {
    const inner = payload.detail.error;
    return new ApiError({
      status,
      code: inner.code,
      message: inner.message,
      retryable: inner.retryable,
      details: inner.details,
      requestId: headerRequestId || undefined,
    });
  }

  // 3. FastAPI validation error array: { detail: [{ loc, msg, type }] }
  if (Array.isArray(payload?.detail)) {
    const msg = payload.detail.map((item) => item.msg).join('; ') || 'Validation error';
    return new ApiError({
      status,
      code: 'VALIDATION_ERROR',
      message: msg,
      retryable: false,
      requestId: headerRequestId || undefined,
    });
  }

  // 4. Plain FastAPI HTTPException: { detail: "..." }
  return new ApiError({
    status,
    code: `HTTP_${status}`,
    message:
      typeof payload?.detail === 'string'
        ? payload.detail
        : statusText || 'Unexpected server error',
    retryable: status >= 500,
    requestId: headerRequestId || undefined,
  });
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, auth = false, silentError = false, headers: customHeaders, ...rest } = options;

  const headers = new Headers(customHeaders);
  if (body !== undefined && !(body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (auth) {
    const token = getStaffToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers,
      body:
        body !== undefined
          ? body instanceof FormData
            ? body
            : JSON.stringify(body)
          : undefined,
    });
  } catch (networkErr) {
    const err = new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message:
        networkErr instanceof Error
          ? networkErr.message
          : 'Unable to reach ASTRIX Relay API server.',
      retryable: true,
    });
    if (!silentError) {
      errorNotifier?.(err);
    }
    throw err;
  }

  if (!response.ok) {
    let parsed: (Partial<ErrorResponse> & Partial<FastAPIHttpErrorDetail>) | null = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }

    if (response.status === 401 && auth) {
      clearStaffAuth();
    }

    const apiErr = parseBackendError(
      response.status,
      response.statusText,
      parsed,
      response.headers.get('X-Request-ID'),
    );

    if (!silentError) {
      errorNotifier?.(apiErr);
    }
    throw apiErr;
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
