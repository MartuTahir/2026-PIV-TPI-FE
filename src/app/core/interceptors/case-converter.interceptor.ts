import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { map } from 'rxjs';
import { camelToSnake, snakeToCamel, transformKeys } from '../utils/case-converter.util';

/**
 * Binary payloads (multipart/form-data, file blobs, raw byte buffers) must not
 * be traversed: key conversion would flatten them into an empty object.
 */
const isBinaryPayload = (body: unknown): boolean =>
  body instanceof FormData || body instanceof Blob || body instanceof ArrayBuffer;

/**
 * Interceptor that converts request bodies to snake_case and response bodies to camelCase.
 * Binary payloads (FormData uploads, Blob downloads, raw buffers) are left untouched.
 */
export const caseConverterInterceptor: HttpInterceptorFn = (req, next) => {
  let modifiedReq = req;

  // Convert request body keys to snake_case
  if (req.body && typeof req.body === 'object' && !isBinaryPayload(req.body)) {
    modifiedReq = req.clone({
      body: transformKeys(req.body, camelToSnake),
    });
  }

  return next(modifiedReq).pipe(
    map(event => {
      // Convert response body keys to camelCase
      if (
        event instanceof HttpResponse &&
        event.body &&
        typeof event.body === 'object' &&
        !isBinaryPayload(event.body)
      ) {
        return event.clone({
          body: transformKeys(event.body, snakeToCamel),
        });
      }
      return event;
    }),
  );
};
