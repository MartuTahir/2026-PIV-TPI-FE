import { HttpResourceRef } from '@angular/common/http';
import { Injectable, Signal, inject } from '@angular/core';

import { HttpGenericService } from '../../../core/http';

import { StudentOrderDetail, StudentOrdersPage } from './student-orders.models';

@Injectable({ providedIn: 'root' })
export class StudentOrdersService {
  private readonly http = inject(HttpGenericService);

  /** The UI uses page one; Spring uses page zero. Identity comes from gateway cookies. */
  history(
    courseId: Signal<string | undefined>,
    page: Signal<number>,
    size: Signal<number> | number = 10,
  ): HttpResourceRef<StudentOrdersPage | undefined> {
    return this.http.resource<StudentOrdersPage>(() => {
      const id = courseId();
      if (!id) return undefined;
      return {
        url: '/market/orders',
        params: {
          courseId: id,
          page: Math.max(0, page() - 1),
          size: typeof size === 'number' ? size : size(),
        },
      };
    });
  }

  detail(orderId: Signal<string | undefined>): HttpResourceRef<StudentOrderDetail | undefined> {
    return this.http.resource<StudentOrderDetail>(() => {
      const id = orderId();
      return id ? `/market/orders/${encodeURIComponent(id)}` : undefined;
    });
  }
}
