import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { PermissionsService } from '../../../../../../core/services/permissions.service';

import { generateIdempotencyKey } from '../../../02-parameter-mutation/data-access/idempotency-key';
import {
  ParameterToEdit,
  UpdateParameterPayload,
} from '../../../02-parameter-mutation/data-access/parameter-mutation.models';
import { ParameterMutationService } from '../../../02-parameter-mutation/data-access/parameter-mutation.service';
import { ParameterEditModalComponent } from '../../../02-parameter-mutation/ui/parameter-edit-modal/parameter-edit-modal.component';
import { EXTERNAL_PARAMETERS, GlobalParameter } from '../../data-access/global-parameter.model';
import { ParametersService } from '../../data-access/parameters.service';
import { ParameterValueComponent } from '../../ui/parameter-value/parameter-value.component';

/** Tab filter of the catalog. */
export type CatalogTab = 'ALL' | 'CONFIRMED' | 'CANDIDATE' | 'EXTERNAL';

/**
 * Global parameters catalog (Slice 01, HU01): the Backoffice registry merged
 * with the external parameters, searchable and filterable by status. An ADMIN
 * edits a parameter through the Slice 02 modal; this page owns the PUT call.
 */
@Component({
  selector: 'app-parameter-catalog-page',
  standalone: true,
  imports: [
    FormsModule,
    GenericCard,
    GenericButton,
    GenericBadge,
    GenericCallout,
    GenericIcon,
    GenericSpinner,
    ParameterEditModalComponent,
    ParameterValueComponent,
  ],
  templateUrl: './parameter-catalog-page.component.html',
  styleUrl: './parameter-catalog-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterCatalogPageComponent {
  private readonly parametersService = inject(ParametersService);
  private readonly mutationService = inject(ParameterMutationService);
  private readonly permissions = inject(PermissionsService);
  private readonly router = inject(Router);

  readonly parametersResource = this.parametersService.parametersResource();

  readonly searchQuery = signal('');
  readonly selectedTab = signal<CatalogTab>('ALL');

  /** Parameter being edited; `null` keeps the modal closed. */
  readonly selectedParamForEdit = signal<ParameterToEdit | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal('');
  /** One Idempotency-Key per modal session, so a retry of the same change is a replay. */
  private idempotencyKey = '';

  readonly isReadOnly = computed(() => !this.permissions.can('editGlobalConfig'));

  readonly errorMessage = computed(() =>
    this.parametersResource.error()
      ? describeError(this.parametersResource.error(), 'No se pudieron cargar los parámetros.')
      : null,
  );

  readonly allParameters = computed<GlobalParameter[]>(() => {
    const combined = [...(this.parametersResource.value() ?? [])];
    // The backend holds the 14 confirmed and 4 candidate parameters; the 6 external ones are static.
    for (const external of EXTERNAL_PARAMETERS) {
      if (!combined.some(param => param.key === external.key)) {
        combined.push(external);
      }
    }
    // All 24 parameters are enabled in the unified catalog; normalize legacy external/suspended.
    return combined
      .map(param => ({
        ...param,
        status:
          param.status === 'SUSPENDED' || param.status === 'EXTERNAL' ? 'CONFIRMED' : param.status,
      }))
      .sort((a, b) => keyNumber(a.key) - keyNumber(b.key));
  });

  readonly filteredParameters = computed<GlobalParameter[]>(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const tab = this.selectedTab();
    return this.allParameters().filter(
      param => matchesTab(param, tab) && matchesQuery(param, query),
    );
  });

  readonly totalCount = computed(() => this.allParameters().length);
  readonly confirmedCount = computed(
    () => this.allParameters().filter(param => param.status === 'CONFIRMED').length,
  );
  readonly candidateCount = computed(
    () => this.allParameters().filter(param => param.status === 'CANDIDATE').length,
  );
  readonly externalCount = computed(
    () => this.allParameters().filter(param => isExternal(param)).length,
  );

  loadCatalog(): void {
    this.parametersResource.reload();
  }

  openEditModal(param: GlobalParameter): void {
    if (this.isReadOnly()) {
      return;
    }
    this.idempotencyKey = generateIdempotencyKey();
    this.saveError.set('');
    this.selectedParamForEdit.set({ key: param.key, value: param.value, version: param.version });
  }

  closeEditModal(): void {
    if (this.saving()) {
      return;
    }
    this.selectedParamForEdit.set(null);
  }

  saveParameter(payload: UpdateParameterPayload): void {
    if (this.isReadOnly()) {
      return;
    }
    const param = this.selectedParamForEdit();
    if (!param) {
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    this.mutationService.update(param.key, payload, this.idempotencyKey).subscribe({
      next: () => {
        this.saving.set(false);
        this.selectedParamForEdit.set(null);
        this.parametersResource.reload();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.saveError.set(describeError(error, 'No se pudo guardar el cambio.'));
      },
    });
  }

  viewHistory(key: string): void {
    void this.router.navigate(['/admin/parameters', key, 'history']);
  }
}

/** Numeric part of a key such as "PAR-07"; keys without digits sort first. */
function keyNumber(key: string): number {
  return parseInt(key.replace(/\D/g, ''), 10) || 0;
}

function isExternal(param: GlobalParameter): boolean {
  return param.status === 'EXTERNAL' || param.status === 'SUSPENDED';
}

function matchesTab(param: GlobalParameter, tab: CatalogTab): boolean {
  if (tab === 'ALL') {
    return true;
  }
  return tab === 'EXTERNAL' ? isExternal(param) : param.status === tab;
}

/** Searches key, name and description; the metadata may be missing on backend rows. */
export function matchesQuery(param: GlobalParameter, query: string): boolean {
  if (!query) {
    return true;
  }
  return [param.key, param.name, param.description].some(
    text => text?.toLowerCase().includes(query) ?? false,
  );
}

/** Message for the admin: the backend ErrorApi message when present, a fixed text otherwise. */
function describeError(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 403) {
      return 'No tenés permisos para modificar parámetros.';
    }
    const body = error.error as { message?: unknown } | null;
    if (typeof body?.message === 'string' && body.message) {
      return body.message;
    }
  }
  return fallback;
}
