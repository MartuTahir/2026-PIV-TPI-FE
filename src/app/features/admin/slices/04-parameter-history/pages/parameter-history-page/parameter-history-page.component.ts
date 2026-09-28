import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { ParameterHistoryEntry } from '../../data-access/parameter-history.model';
import { ParameterHistoryService } from '../../data-access/parameter-history.service';

/**
 * Change history of a single parameter (Slice 04, HU01). The `key` route
 * parameter arrives as an input (`withComponentInputBinding`), so navigating
 * from one history to another reloads the data without leaving the page.
 */
@Component({
  selector: 'app-parameter-history-page',
  standalone: true,
  imports: [
    DatePipe,
    GenericCard,
    GenericButton,
    GenericBadge,
    GenericCallout,
    GenericIcon,
    GenericSpinner,
  ],
  templateUrl: './parameter-history-page.component.html',
  styleUrl: './parameter-history-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterHistoryPageComponent {
  private readonly router = inject(Router);
  private readonly historyService = inject(ParameterHistoryService);

  /** Parameter key from the `parameters/:key/history` route. */
  readonly key = input('');

  readonly historyResource = this.historyService.historyResource(() => this.key());

  readonly historyEntries = computed<ParameterHistoryEntry[]>(
    () => this.historyResource.value() ?? [],
  );
  readonly errorMessage = computed(() => {
    const error = this.historyResource.error();
    if (!error) {
      return null;
    }
    const body = error instanceof HttpErrorResponse ? (error.error as { message?: unknown }) : null;
    return typeof body?.message === 'string' && body.message
      ? body.message
      : 'No se pudo cargar el historial del parámetro.';
  });

  reload(): void {
    this.historyResource.reload();
  }

  goBack(): void {
    void this.router.navigate(['/admin/parameters']);
  }

  formatValue(value: unknown): string {
    if (value === null || value === undefined) {
      return '—';
    }
    if (typeof value === 'string') {
      return value;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      return value.toString();
    }
    return JSON.stringify(value, null, 2);
  }
}
