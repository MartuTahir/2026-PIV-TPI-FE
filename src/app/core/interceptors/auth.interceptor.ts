import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../../environments/environment';

/**
 * Interceptor to automatically include credentials (cookies) in requests to the API.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // Only add withCredentials to API requests
  if (req.url.startsWith(environment.apiUrl)) {
    const authReq = req.clone({
      withCredentials: true
    });
    return next(authReq);
  }
  
  return next(req);
};
