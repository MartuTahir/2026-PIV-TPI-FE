import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { ParameterHistoryEntry } from '../../data-access/parameter-history.model';
import { ParameterHistoryService } from '../../data-access/parameter-history.service';
import { buildHistoryUserMap, withHistoryAuthors } from '../../data-access/parameter-history.view';
import { ParameterHistoryListComponent } from '../../ui/parameter-history-list/parameter-history-list.component';

/**
 * Change history of a single parameter (Slice 04, HU01). The `key` route
 * parameter arrives as an input (`withComponentInputBinding`), so navigating
 * from one history to another reloads the data without leaving the page.
 */
@Component({
  selector: 'app-parameter-history-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericSpinner,
    GenericTitle,
    ParameterHistoryListComponent,
  ],
  templateUrl: './parameter-history-page.component.html',
  styleUrl: './parameter-history-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterHistoryPageComponent {
  private readonly historyService = inject(ParameterHistoryService);

  /** Parameter key from the `parameters/:key/history` route. */
  readonly key = input('');

  readonly historyResource = this.historyService.historyResource(() => this.key());
  /** Users directory, to show who loaded each version instead of their id. */
  readonly usersResource = this.historyService.usersDirectoryResource();

  readonly historyEntries = computed<ParameterHistoryEntry[]>(
    () => this.historyResource.value() ?? [],
  );
  /** Newest version first; the first one is the value in force. */
  private readonly userMap = computed(() =>
    buildHistoryUserMap(this.usersResource.hasValue() ? (this.usersResource.value() ?? []) : []),
  );

  /** Newest version first with its author resolved; the first one is the value in force. */
  readonly versions = computed(() =>
    withHistoryAuthors(this.historyEntries(), this.userMap(), this.usersResource.isLoading()),
  );

  readonly subtitle = computed(() => {
    const count = this.historyEntries().length;
    return `${count} ${count === 1 ? 'versión' : 'versiones'}. Quién cargó cada una y por qué; el historial no se puede editar.`;
  });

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
}
