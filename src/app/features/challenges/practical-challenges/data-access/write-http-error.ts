/**
 * Problem details returned by the practical-challenge API.
 */
export interface WriteHttpErrorDetails {
  readonly type: string | undefined;
  readonly title: string | undefined;
  readonly detail: string | undefined;
  readonly retryAfter: string | undefined;
}

/**
 * Shared HTTP error for the feature's fetch-based write operations.
 */
export class WriteHttpError extends Error {
  readonly type: string | undefined;
  readonly title: string | undefined;
  readonly detail: string | undefined;
  readonly retryAfter: string | undefined;

  constructor(
    readonly status: number,
    message: string,
    details: WriteHttpErrorDetails = {
      type: undefined,
      title: undefined,
      detail: undefined,
      retryAfter: undefined,
    },
  ) {
    super(message);
    this.name = 'WriteHttpError';
    this.type = details.type;
    this.title = details.title;
    this.detail = details.detail;
    this.retryAfter = details.retryAfter;
  }
}

/**
 * Successful HTTP response that violates the JSON response contract.
 */
export class WriteHttpResponseError extends Error {
  constructor(
    readonly reason: 'empty-body' | 'invalid-json',
    readonly operation: string,
  ) {
    super(
      reason === 'empty-body'
        ? `${operation} returned an empty response body`
        : `${operation} returned an invalid JSON response`,
    );
    this.name = 'WriteHttpResponseError';
  }
}

/**
 * Reads optional RFC 9457 problem details and the Retry-After response header.
 * An empty or malformed error body still leaves the HTTP status available.
 * @param response failed HTTP response
 * @returns normalized problem details
 */
export async function readWriteHttpErrorDetails(
  response: Response,
): Promise<WriteHttpErrorDetails> {
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  const body = await response.text();
  let type: string | undefined;
  let title: string | undefined;
  let detail: string | undefined;

  if (body.trim() && contentType.includes('json')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(body) as unknown;
    } catch (error: unknown) {
      if (!(error instanceof SyntaxError)) {
        throw error;
      }
    }

    if (isRecord(parsed)) {
      type = stringProperty(parsed, 'type');
      title = stringProperty(parsed, 'title');
      detail = stringProperty(parsed, 'detail');
    }
  } else if (body.trim() && contentType.startsWith('text/plain')) {
    detail = body.trim();
  }

  return {
    type,
    title,
    detail,
    retryAfter: response.headers.get('Retry-After') ?? undefined,
  };
}

/**
 * Reads a successful JSON response and reports missing or invalid bodies
 * explicitly instead of leaking a JSON parsing SyntaxError.
 * @param response successful HTTP response
 * @param operation description of the request for error diagnostics
 * @returns decoded response body
 */
export async function readWriteHttpJson<T>(response: Response, operation: string): Promise<T> {
  const body = await response.text();
  if (!body.trim()) {
    throw new WriteHttpResponseError('empty-body', operation);
  }

  try {
    return JSON.parse(body) as T;
  } catch (error: unknown) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    throw new WriteHttpResponseError('invalid-json', operation);
  }
}

/**
 * Builds a localized, user-facing summary of an HTTP write failure.
 * @param error caught error
 * @param action localized action that failed
 * @returns detailed message, or undefined for non-HTTP errors
 */
export function describeWriteHttpError(error: unknown, action: string): string | undefined {
  if (!(error instanceof WriteHttpError)) {
    return undefined;
  }

  const explanation = [error.title, error.detail].filter(isNonEmpty).join(' — ');
  const fallback = `Error HTTP ${error.status}`;
  const problemType = error.type ? ` Tipo: ${error.type}.` : '';
  const retry = error.retryAfter ? ` Retry-After: ${error.retryAfter}.` : '';

  return `${action}: ${explanation || fallback} (HTTP ${error.status}).${problemType}${retry}`;
}

/**
 * Builds a user-facing message for a successful response with a broken JSON
 * body contract.
 * @param error caught error
 * @param action localized action that failed
 * @returns protocol-error message, or undefined for other errors
 */
export function describeWriteHttpResponseError(error: unknown, action: string): string | undefined {
  if (!(error instanceof WriteHttpResponseError)) {
    return undefined;
  }

  return error.reason === 'empty-body'
    ? `No se pudo ${action}: el servidor respondió sin el contenido esperado.`
    : `No se pudo ${action}: el servidor respondió con un contenido inválido.`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringProperty(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function isNonEmpty(value: string | undefined): value is string {
  return value !== undefined && value.length > 0;
}
