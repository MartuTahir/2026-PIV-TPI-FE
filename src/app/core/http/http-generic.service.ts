import { Injectable, inject } from '@angular/core';
import {
  HttpClient,
  HttpContext,
  HttpHeaders,
  HttpParams,
  HttpResponse,
  httpResource,
  HttpResourceOptions,
  HttpResourceRef,
  HttpResourceRequest,
} from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/**
 * Standard HTTP options for requests.
 */
export interface RequestOptions {
  headers?: HttpHeaders | Record<string, string | string[]>;
  params?:
    HttpParams | Record<string, string | number | boolean | readonly (string | number | boolean)[]>;
  withCredentials?: boolean;
  /** Per-request metadata (e.g. `SKIP_CASE_CONVERSION`) read by functional interceptors. */
  context?: HttpContext;
}

/**
 * Generic centralized HTTP service.
 * Standardizes backend API communication, providing:
 * 1. Declarative Signal-based `httpResource` wrappers for read/query operations.
 * 2. Observable-based methods (`post`, `put`, `patch`, `delete`) for imperative mutations.
 */
@Injectable({
  providedIn: 'root',
})
export class HttpGenericService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  /**
   * Helper to normalize the endpoint URL.
   * If the endpoint does not start with http or environment.apiUrl, it prepends the base URL.
   */
  private resolveUrl(endpoint: string): string {
    if (endpoint.startsWith('http://') || endpoint.startsWith('https://')) {
      return endpoint;
    }
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    if (cleanEndpoint.startsWith(this.baseUrl)) {
      return cleanEndpoint;
    }
    return `${this.baseUrl}${cleanEndpoint}`;
  }

  /**
   * Declarative Signal-based query using Angular 22's native `httpResource`.
   * Automatically tracks signals accessed within the request function and re-fetches when they change.
   *
   * @example
   * ```typescript
   * const courseId = signal('c-101');
   * // Automatically re-fetches whenever courseId() updates:
   * const course = this.httpService.resource<Course>(() => `/v1/courses/${courseId()}`);
   * ```
   */
  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
    options?: HttpResourceOptions<T, unknown>,
  ): HttpResourceRef<T | undefined> {
    return httpResource<T>((): HttpResourceRequest | undefined => {
      const result = urlOrRequestFn();
      if (!result) {
        return undefined;
      }
      if (typeof result === 'string') {
        return { url: this.resolveUrl(result) };
      }
      return {
        ...result,
        url: this.resolveUrl(result.url),
      };
    }, options);
  }

  /**
   * Standard GET request returning an Observable.
   */
  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    return this.http.get<T>(this.resolveUrl(endpoint), options);
  }

  /**
   * GET returning the full response, so callers can read the headers next to the body.
   */
  getResponse<T>(endpoint: string, options?: RequestOptions): Observable<HttpResponse<T>> {
    return this.http.get<T>(this.resolveUrl(endpoint), { ...(options ?? {}), observe: 'response' });
  }

  /**
   * GET returning the raw response body as a Blob.
   * Used for binary downloads (CSV template, roster exports, attachments).
   */
  getBlob(endpoint: string, options?: RequestOptions): Observable<Blob> {
    return this.http.get(this.resolveUrl(endpoint), {
      ...(options ?? {}),
      responseType: 'blob' as const,
    });
  }

  /**
   * Standard POST request for mutations / commands.
   */
  post<T, B = unknown>(endpoint: string, body: B, options?: RequestOptions): Observable<T> {
    return this.http.post<T>(this.resolveUrl(endpoint), body, options);
  }

  /**
   * POST returning the full response, so callers can read the status next to the body.
   */
  postResponse<T, B = unknown>(
    endpoint: string,
    body: B,
    options?: RequestOptions,
  ): Observable<HttpResponse<T>> {
    return this.http.post<T>(this.resolveUrl(endpoint), body, {
      ...(options ?? {}),
      observe: 'response',
    });
  }

  /**
   * Standard PUT request for complete updates.
   */
  put<T, B = unknown>(endpoint: string, body: B, options?: RequestOptions): Observable<T> {
    return this.http.put<T>(this.resolveUrl(endpoint), body, options);
  }

  /**
   * Standard PATCH request for partial updates.
   */
  patch<T, B = unknown>(endpoint: string, body: B, options?: RequestOptions): Observable<T> {
    return this.http.patch<T>(this.resolveUrl(endpoint), body, options);
  }

  /**
   * Standard DELETE request.
   */
  delete<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    return this.http.delete<T>(this.resolveUrl(endpoint), options);
  }

  /**
   * DELETE request that carries a JSON body, e.g. the password and 2FA code that confirm the
   * deletion of an account. Plain `delete` takes no body.
   */
  deleteWithBody<T, B = unknown>(
    endpoint: string,
    body: B,
    options?: RequestOptions,
  ): Observable<T> {
    return this.http.request<T>('delete', this.resolveUrl(endpoint), { ...(options ?? {}), body });
  }
}
