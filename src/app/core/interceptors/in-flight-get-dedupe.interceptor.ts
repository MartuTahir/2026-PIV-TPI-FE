import { HttpEvent, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, finalize, share } from 'rxjs';

/**
 * Requests on their way, by what makes two of them the same: method, URL with its query and every
 * header. Only a GET of a plain JSON read is shared.
 */
@Injectable({ providedIn: 'root' })
export class InFlightReads {
  readonly byKey = new Map<string, Observable<HttpEvent<unknown>>>();
}

function isShareable(request: HttpRequest<unknown>): boolean {
  return request.method === 'GET' && request.responseType === 'json' && !request.reportProgress;
}

function keyOf(request: HttpRequest<unknown>): string {
  const headers = request.headers
    .keys()
    .sort()
    .map(name => `${name}=${request.headers.getAll(name)?.join(',')}`)
    .join(';');
  return `${request.urlWithParams}|${request.withCredentials}|${headers}`;
}

/**
 * Makes the screens that read the same thing at the same time share one request. Several
 * components asking for the cohorts of the user, the catalog of a course or the unread count each
 * start their own read; this sends one and hands the answer to all of them.
 *
 * Only reads that are on their way are shared: once the answer arrives, the next read goes to the
 * backend again, so nothing is cached and a read after a change is never stale. It sits closest to
 * the network, after the interceptors that add headers, convert the keys of the answer and report
 * errors, so each caller still gets its own copy of the answer and its own error handling.
 * A caller that leaves does not cancel the read the others wait for.
 */
export const inFlightGetDedupeInterceptor: HttpInterceptorFn = (request, next) => {
  if (!isShareable(request)) return next(request);
  const inFlight = inject(InFlightReads).byKey;
  const key = keyOf(request);
  let shared = inFlight.get(key);
  if (!shared) {
    shared = next(request).pipe(
      finalize(() => inFlight.delete(key)),
      share(),
    );
    inFlight.set(key, shared);
  }
  return shared;
};
