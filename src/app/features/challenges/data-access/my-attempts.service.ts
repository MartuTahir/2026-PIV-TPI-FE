import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../core/http';
import { MyAttemptsPage, MyAttemptsQuery, MyAttemptsWirePage } from './my-attempts.models';

@Injectable({ providedIn: 'root' })
export class MyAttemptsService {
  private readonly http = inject(HttpGenericService);

  /**
   * @param context for every request; a factory gives each request a fresh one, as the
   * interceptor writes into the context it receives (e.g. `skipErrorToast`)
   */
  resource(
    query: () => MyAttemptsQuery | undefined,
    context?: HttpContext | (() => HttpContext),
  ): HttpResourceRef<MyAttemptsPage | undefined> {
    return this.http.resource<MyAttemptsPage>(
      () => {
        const value = query();
        if (!value) return undefined;
        const params = new URLSearchParams({
          page: String(value.page),
          size: String(value.size),
          search: value.search,
        });
        if (value.status) params.set('status', value.status);
        if (value.type) params.set('type', value.type);
        const url = `/engine-challenge/attempts/me?${params}`;
        if (!context) return url;
        return { url, context: typeof context === 'function' ? context() : context };
      },
      {
        parse: body => {
          const page = body as MyAttemptsWirePage;
          return {
            data: page.content,
            pagination: {
              page: page.page,
              pageSize: page.size,
              totalItems: page.totalElements,
              totalPages: page.totalPages,
            },
          };
        },
      },
    );
  }
}
