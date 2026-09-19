import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { map } from 'rxjs';
import { camelToSnake, snakeToCamel, transformKeys } from '../utils/case-converter.util';
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => transformKeys(item, keyMapFn));
  }

  const transformedObj: Record<string, any> = {};
  for (const key of Object.keys(obj)) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      const transformedKey = keyMapFn(key);
      transformedObj[transformedKey] = transformKeys(obj[key], keyMapFn);
    }
  }
  return transformedObj;
};

/**
 * Interceptor that converts request bodies to snake_case and response bodies to camelCase.
 */
export const caseConverterInterceptor: HttpInterceptorFn = (req, next) => {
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
    })
  );
};
