import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericSearchField,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSpinner,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTitle,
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

/** Rows per page of the catalog table. */
const PAGE_SIZE = 8;

const COLUMNS: GenericTableColumn[] = [
  { key: 'key', header: 'Clave' },
  { key: 'name', header: 'Parámetro' },
  { key: 'status', header: 'Estado' },
  { key: 'value', header: 'Valor vigente' },
  { key: 'actions', header: 'Acciones' },
];

type StatusTone = 'success' | 'gold' | 'neutral' | 'danger';

const STATUS_VIEW: Record<string, { label: string; tone: StatusTone }> = {
  CONFIRMED: { label: 'Confirmado', tone: 'success' },
  CANDIDATE: { label: 'Candidato', tone: 'gold' },
  EXTERNAL: { label: 'Externo', tone: 'neutral' },
  SUSPENDED: { label: 'Suspendido', tone: 'danger' },
};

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
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericIcon,
    GenericSearchField,
    GenericSegmented,
    GenericSpinner,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    ParameterEditModalComponent,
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

  readonly columns = COLUMNS;
  readonly pageSize = PAGE_SIZE;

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
    // Natural order by key number (PAR-01..PAR-24).
    return combined.sort((a, b) => keyNumber(a.key) - keyNumber(b.key));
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

  /** Rows of the table: the filtered parameters flattened for `generic-table`. */
  readonly rows = computed<GenericTableRow[]>(() =>
    this.filteredParameters().map(param => ({
      key: param.key,
      name: param.name ?? param.key,
      description: param.description ?? '',
      consumers: param.consumers?.join(', ') ?? '',
      status: param.status,
      value: this.formatValue(param.value),
      external: isExternal(param),
      owner: param.sourceTeam ?? '',
    })),
  );

  readonly stateOptions = computed<GenericSegmentedOption[]>(() => [
    { value: 'ALL', label: 'Todos', count: this.totalCount() },
    { value: 'CONFIRMED', label: 'Confirmados', count: this.confirmedCount() },
    { value: 'CANDIDATE', label: 'Candidatos', count: this.candidateCount() },
    { value: 'EXTERNAL', label: 'Externos', count: this.externalCount() },
  ]);

  selectTab(value: string): void {
    if (value === 'ALL' || value === 'CONFIRMED' || value === 'CANDIDATE' || value === 'EXTERNAL') {
      this.selectedTab.set(value);
    }
  }

  statusLabel(status: unknown): string {
    return STATUS_VIEW[String(status)]?.label ?? String(status);
  }

  statusTone(status: unknown): StatusTone {
    return STATUS_VIEW[String(status)]?.tone ?? 'neutral';
  }

  openEditByKey(key: unknown): void {
    const param = this.allParameters().find(candidate => candidate.key === key);
    if (param) {
      this.openEditModal(param);
    }
  }

  loadCatalog(): void {
    this.parametersResource.reload();
  }

  openEditModal(param: GlobalParameter): void {
    if (this.isReadOnly() || isExternal(param)) {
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
    return JSON.stringify(value);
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
