import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { UserLookupService } from '../../../../data-access/user-lookup.service';
import { ParameterHistoryEntry } from '../../data-access/parameter-history.model';
import { ParameterHistoryService } from '../../data-access/parameter-history.service';
import { historyAuthorIds, withHistoryAuthors } from '../../data-access/parameter-history.view';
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
  providers: [UserLookupService],
  templateUrl: './parameter-history-page.component.html',
  styleUrl: './parameter-history-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterHistoryPageComponent {
  private readonly historyService = inject(ParameterHistoryService);
  private readonly userLookup = inject(UserLookupService);

  /** Parameter key from the `parameters/:key/history` route. */
  readonly key = input('');

  readonly historyResource = this.historyService.historyResource(() => this.key());

  // value() throws while a resource is in error, so it is only read once hasValue() says so.
  readonly historyEntries = computed<ParameterHistoryEntry[]>(() =>
    this.historyResource.hasValue() ? (this.historyResource.value() ?? []) : [],
  );
  /**
   * Asks users-service only for the authors of this history, one id each, instead of the whole
   * directory. The lookup skips the ids it already asked for, so a reload or another key only
   * sends what is new. It is optional: an author that cannot be read keeps its identifier.
   */
  private readonly lookUpAuthors = effect(() => {
    this.userLookup.request(historyAuthorIds(this.historyEntries()));
  });

  /** Newest version first with its author resolved; the first one is the value in force. */
  readonly versions = computed(() =>
    withHistoryAuthors(this.historyEntries(), {
      users: this.userLookup.users(),
      unknown: this.userLookup.unknown(),
      failed: this.userLookup.failed(),
    }),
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

  /**
   * Reads the history again. The names already resolved are kept; the authors whose lookup failed
   * (e.g. a network error) are asked for again, so a transient failure does not leave them by id.
   */
  reload(): void {
    this.historyResource.reload();
    this.userLookup.retryFailed();
  }
}
