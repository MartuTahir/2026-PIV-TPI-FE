import { Injectable, Signal, signal } from '@angular/core';
import { Observable, of } from 'rxjs';

import {
  persistDefaultPageSize,
  readDefaultPageSize,
} from '../../../../../core/utils/persisted-page-size.util';

/**
 * Service managing default page size preferences for lists and tables across the platform.
 *
 * In /admin/settings, the admin chooses the default items-per-page limit.
 * This service provides reactive state and handles saving the default.
 */
@Injectable({ providedIn: 'root' })
export class PageSizeSettingsService {
  private readonly defaultSize = signal<number>(readDefaultPageSize());

  /** Current default page size across the frontend. */
  readonly currentDefaultSize: Signal<number> = this.defaultSize.asReadonly();

  /**
   * Updates the default page size preference and notifies the rest of the application.
   *
   * @param size new default page size
   * @returns observable of the saved size for form pipeline integration
   */
  update(size: number): Observable<number> {
    persistDefaultPageSize(size);
    this.defaultSize.set(size);
    return of(size);
  }
}
