import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../core/http';
import { MyAttemptsPage, MyAttemptsQuery, MyAttemptsWirePage } from './my-attempts.models';

@Injectable({ providedIn: 'root' })
export class MyAttemptsService {
  private readonly http = inject(HttpGenericService);

  resource(query: () => MyAttemptsQuery): HttpResourceRef<MyAttemptsPage | undefined> {
    return this.http.resource<MyAttemptsPage>(
      () => {
        const value = query();
        const params = new URLSearchParams({
          page: String(value.page),
          size: String(value.size),
          search: value.search,
        });
        if (value.status) params.set('status', value.status);
        if (value.type) params.set('type', value.type);
        return `/engine-challenge/attempts/me?${params}`;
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
