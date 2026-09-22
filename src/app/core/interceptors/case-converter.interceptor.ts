import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { map } from 'rxjs';
import { camelToSnake, snakeToCamel, transformKeys } from '../utils/case-converter.util';

/**
 * Requests whose URL starts with `/api/market` hit tpi-market, which is already
 * camelCase end-to-end (Jackson default). Converting its bodies would break
 * POST/PATCH (400 missing fields: `customName`, `coinPrice`, ... would arrive
 * as `custom_name`, `coin_price`, ...), so those calls bypass this interceptor.
 */
const isMarketPath = (url: string): boolean => {
  const pathname = new URL(url, 'http://local').pathname;
  return pathname.startsWith('/api/market');
};

/**
 * Interceptor that converts request bodies to snake_case and response bodies to camelCase.
 * Applies to `/api/v1/*` services only; tpi-market calls under `/api/market` are skipped.
 */
export const caseConverterInterceptor: HttpInterceptorFn = (req, next) => {
  if (isMarketPath(req.url)) {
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
