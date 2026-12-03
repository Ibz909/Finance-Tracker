import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** Stable, machine-readable error codes. Clients branch on these, never on messages. */
export type ErrorCode =
  | 'BAD_REQUEST'
  | 'VALIDATION_FAILED'
  | 'NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'PAYLOAD_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'CONFIG_INVALID'
  | 'INTERNAL';

/** Every error response has this shape. */
export interface ErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    requestId: string;
    /** Field-level problems, for validation errors only. */
    details?: { path: string; message: string }[];
  };
}

/** An expected failure with a safe, user-facing message. */
export class ApiError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: ErrorCode,
    message: string,
    readonly details?: ErrorBody['error']['details'],
    readonly headers?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function errorBody(
  code: ErrorCode,
  message: string,
  requestId: string,
  details?: ErrorBody['error']['details'],
): ErrorBody {
  return { error: { code, message, requestId, ...(details ? { details } : {}) } };
}
