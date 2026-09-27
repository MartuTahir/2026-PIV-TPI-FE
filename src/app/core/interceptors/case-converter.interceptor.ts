import { HttpContextToken, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { map } from 'rxjs';
import { camelToSnake, snakeToCamel, transformKeys } from '../utils/case-converter.util';

/**
 * Per-request escape hatch for backends that are already camelCase end-to-end
 * (e.g. tpi-market, whose Jackson default is camelCase). Set it on a request's
 * `context` to skip this interceptor instead of hardcoding a URL prefix here:
 *
 * ```ts
 * this.http.get(url, { context: new HttpContext().set(SKIP_CASE_CONVERSION, true) });
 * ```
 */
export const SKIP_CASE_CONVERSION = new HttpContextToken<boolean>(() => false);

/**
 * Interceptor that converts request bodies to snake_case and response bodies to camelCase.
 * Requests that set `SKIP_CASE_CONVERSION` in their `HttpContext` bypass the conversion,
 * because converting a camelCase-native backend's payload would break it
 * (e.g. `customName`/`coinPrice` arriving as `custom_name`/`coin_price`).
 */
export const caseConverterInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.context.get(SKIP_CASE_CONVERSION)) {
    return next(req);
  }

  let modifiedReq = req;

  // Convert request body keys to snake_case
  if (req.body && typeof req.body === 'object') {
    modifiedReq = req.clone({
      body: transformKeys(req.body, camelToSnake),
    });
  }

  return next(modifiedReq).pipe(
    map(event => {
      // Convert response body keys to camelCase
      if (event instanceof HttpResponse && event.body && typeof event.body === 'object') {
        return event.clone({
          body: transformKeys(event.body, snakeToCamel),
        });
      }
      return event;
    }),
  );
};
