import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericSpinner,
  GenericTitle,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { ParameterValueComponent } from '../../../01-parameters-catalog/ui/parameter-value/parameter-value.component';
import {
  HistoryUser,
  HistoryVersionView,
  ParameterHistoryEntry,
} from '../../data-access/parameter-history.model';
import { ParameterHistoryService } from '../../data-access/parameter-history.service';
import { formatHistoryAuthor } from '../../data-access/parameter-history.view';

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
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericSpinner,
    GenericTitle,
    GenericTooltip,
    ParameterValueComponent,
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
  readonly usersResource = this.historyService.usersDirectoryResource();

  readonly historyEntries = computed<ParameterHistoryEntry[]>(
    () => this.historyResource.value() ?? [],
  );

  private readonly userMap = computed(() => {
    const users = this.usersResource.hasValue() ? (this.usersResource.value() ?? []) : [];
    const map = new Map<string, HistoryUser>();
    for (const u of users) {
      const name = [u.firstNames, u.lastNames].filter(Boolean).join(' ').trim();
      map.set(u.id, {
        fullName: name || u.email,
        email: u.email,
      });
    }
    return map;
  });

  /**
   * Newest version first; the first one is the value in force. Each version carries its
   * resolved author, so the template reads it instead of calling a function per row.
   */
  readonly versions = computed<HistoryVersionView[]>(() =>
    [...this.historyEntries()]
      .sort((a, b) => b.version - a.version)
      .map(entry => ({
        ...entry,
        author: formatHistoryAuthor(
          entry.changedBy,
          this.userMap(),
          this.usersResource.isLoading(),
        ),
      })),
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
