import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDropdown,
  GenericMenuItem,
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

import { RowActionsMenuComponent } from '../../../../../../core/ui/row-actions-menu/row-actions-menu.component';
import { TPipe } from '../../../../../../core/i18n';
import { PermissionsService } from '../../../../../../core/services/permissions.service';

import { generateIdempotencyKey } from '../../../02-parameter-mutation/data-access/idempotency-key';
import {
  ParameterToEdit,
  UpdateParameterPayload,
} from '../../../02-parameter-mutation/data-access/parameter-mutation.models';
import { ParameterMutationService } from '../../../02-parameter-mutation/data-access/parameter-mutation.service';
import { ExportService } from '../../../07-admin-dashboard-shell/services/export.service';
import { ParameterEditModalComponent } from '../../../02-parameter-mutation/ui/parameter-edit-modal/parameter-edit-modal.component';
import { EXTERNAL_PARAMETERS, GlobalParameter } from '../../data-access/global-parameter.model';
import {
  PARAMETER_CSV_COLUMNS,
  parameterExportFilename,
  toExportRows,
} from '../../data-access/parameter-export';
import { ParametersService } from '../../data-access/parameters.service';
import { UserLookupService } from '../../../../data-access/user-lookup.service';
import { ParameterHistoryService } from '../../../04-parameter-history/data-access/parameter-history.service';
import {
  historyAuthorIds,
  withHistoryAuthors,
} from '../../../04-parameter-history/data-access/parameter-history.view';
import { ParameterHistoryPanelComponent } from '../../../04-parameter-history/ui/parameter-history-panel/parameter-history-panel.component';
import { ParameterValueComponent } from '../../ui/parameter-value/parameter-value.component';

/** Rows per page of the catalog table. */
const PAGE_SIZE = 8;

const COLUMNS: GenericTableColumn[] = [
  { key: 'key', header: 'Clave', width: '6rem' },
  { key: 'name', header: 'Parámetro', width: '42%' },
  { key: 'value', header: 'Valor vigente', width: '46%' },
  { key: 'actions', header: 'Acciones', align: 'right', width: '1%' },
];

const STATUS_LABELS: Record<string, string> = {
  CONFIRMED: 'Confirmado',
  CANDIDATE: 'Candidato',
};

/** Tab filter of the catalog. */
export type CatalogTab = 'ALL' | 'CONFIRMED' | 'CANDIDATE';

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
    GenericDropdown,
    GenericSearchField,
    GenericSegmented,
    GenericSpinner,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    ParameterEditModalComponent,
    ParameterHistoryPanelComponent,
    ParameterValueComponent,
    RowActionsMenuComponent,
    TPipe,
  ],
  providers: [UserLookupService],
  templateUrl: './parameter-catalog-page.component.html',
  styleUrl: './parameter-catalog-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterCatalogPageComponent {
  private readonly parametersService = inject(ParametersService);
  private readonly mutationService = inject(ParameterMutationService);
  private readonly permissions = inject(PermissionsService);
  private readonly exportService = inject(ExportService);
  private readonly historyService = inject(ParameterHistoryService);
  private readonly userLookup = inject(UserLookupService);
  private readonly destroyRef = inject(DestroyRef);

  readonly parametersResource = this.parametersService.parametersResource();

  /** Formats the catalog can be downloaded in. */
  readonly exportFormats: GenericMenuItem[] = [
    { id: 'json', label: 'JSON' },
    { id: 'csv', label: 'CSV' },
  ];

  /** Actions of every table row, in the three-dots menu. */
  readonly rowActions: GenericMenuItem[] = [
    { id: 'edit', label: 'Editar' },
    { id: 'history', label: 'Historial' },
  ];

  /** What a download contains: the registry the backend returned, without the static references. */
  readonly exportableRows = computed(() => toExportRows(this.parametersResource.value() ?? []));

  readonly columns = COLUMNS;
  readonly pageSize = PAGE_SIZE;

  readonly tableRef = viewChild(GenericTable);
  private readonly tableArea = viewChild<ElementRef<HTMLElement>>('tableArea');

  readonly searchQuery = signal('');
  readonly selectedTab = signal<CatalogTab>('ALL');

  constructor() {
    // The side panel is as tall as the table itself, not as the pager under it.
    afterNextRender(() => {
      const area = this.tableArea()?.nativeElement;
      if (!area || typeof ResizeObserver === 'undefined') {
        return;
      }
      let watchedWrap: HTMLElement | null = null;
      const sync = (): void => {
        const wrap = area.querySelector<HTMLElement>('.tpi-table-wrap');
        // The table box is recreated after loading or an error; follow the current one too.
        if (wrap && wrap !== watchedWrap) {
          observer.observe(wrap);
          watchedWrap = wrap;
        }
        area.parentElement?.style.setProperty(
          '--table-height',
          // Fractional height: offsetHeight rounds and leaves a 1px step against the panel.
          wrap ? `${wrap.getBoundingClientRect().height}px` : 'auto',
        );
      };
      const observer = new ResizeObserver(sync);
      observer.observe(area);
      sync();
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  /** Resets table pagination to page 1 whenever search query or tab filter changes. */
  private readonly resetPageOnFilterChange = effect(() => {
    this.searchQuery();
    this.selectedTab();
    this.tableRef()?.page.set(1);
  });

  /** Parameter being edited; `null` keeps the modal closed. */
  readonly selectedParamForEdit = signal<ParameterToEdit | null>(null);
  /** The edit panel while it is open, to ask it before its unsaved changes are replaced. */
  private readonly editPanel = viewChild(ParameterEditModalComponent);
  /** Parameter whose history is open in the side panel; `null` keeps it closed. */
  readonly historyKey = signal<string | null>(null);
  readonly historyResource = this.historyService.historyResource(() => this.historyKey() ?? '');
  /**
   * Versions of the history open in the side panel; none while it is closed. value() throws while
   * a resource is in error, so it is only read once hasValue() says so.
   */
  private readonly historyEntries = computed(() =>
    this.historyKey() && this.historyResource.hasValue()
      ? (this.historyResource.value() ?? [])
      : [],
  );
  /**
   * Asks users-service only for the authors of the history that is open, one id each, instead of
   * the whole directory. The lookup skips the ids it already asked for, so opening another history
   * only sends the authors that are new. It is optional: an author that cannot be read keeps its id.
   */
  private readonly lookUpHistoryAuthors = effect(() => {
    this.userLookup.request(historyAuthorIds(this.historyEntries()));
  });
  /** Newest version first with its author; the first one is the value in force. */
  readonly historyVersions = computed(() =>
    withHistoryAuthors(this.historyEntries(), {
      users: this.userLookup.users(),
      unknown: this.userLookup.unknown(),
      failed: this.userLookup.failed(),
    }),
  );
  readonly historyError = computed(() => {
    const error = this.historyResource.error();
    if (!error) {
      return null;
    }
    const body = error instanceof HttpErrorResponse ? (error.error as { message?: unknown }) : null;
    return typeof body?.message === 'string' && body.message
      ? body.message
      : 'No se pudo cargar el historial del parámetro.';
  });

  /** Key of the parameter open in the side panel, to edit or to read; marks its row in the table. */
  readonly editingKey = computed(() => this.selectedParamForEdit()?.key ?? this.historyKey());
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
    // The backend holds the confirmed and candidate parameters; the static ones fill the gaps.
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
  /** Rows of the table: the filtered parameters flattened for `generic-table`. */
  readonly rows = computed<GenericTableRow[]>(() =>
    this.filteredParameters().map(param => ({
      key: param.key,
      name: param.name ?? param.key,
      description: param.description ?? '',
      status: param.status,
    })),
  );

  readonly stateOptions = computed<GenericSegmentedOption[]>(() => [
    { value: 'ALL', label: 'Todos', count: this.totalCount() },
    { value: 'CONFIRMED', label: 'Confirmados', count: this.confirmedCount() },
    { value: 'CANDIDATE', label: 'Candidatos', count: this.candidateCount() },
  ]);

  selectTab(value: string): void {
    if (value === 'ALL' || value === 'CONFIRMED' || value === 'CANDIDATE') {
      this.selectedTab.set(value);
      this.tableRef()?.page.set(1);
    }
  }

  /** Current value of a parameter, looked up by key: table rows only carry simple values. */
  valueOf(key: unknown): unknown {
    return this.allParameters().find(param => param.key === key)?.value;
  }

  statusLabel(status: unknown): string {
    return STATUS_LABELS[String(status)] ?? String(status);
  }

  runRowAction(key: string, action: string): void {
    if (action === 'edit') {
      this.openEditByKey(key);
    } else if (action === 'history') {
      this.viewHistory(key);
    }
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

  /**
   * Opens a parameter in the side panel. If the panel already holds changes that were not
   * saved, it asks the admin first instead of replacing them without a word.
   */
  openEditModal(param: GlobalParameter): void {
    if (this.isReadOnly()) {
      return;
    }
    this.leaveOpenEditor(() => {
      this.historyKey.set(null);
      this.idempotencyKey = generateIdempotencyKey();
      this.saveError.set('');
      this.selectedParamForEdit.set({ key: param.key, value: param.value, version: param.version });
    });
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

  /** Opens the history in the side panel, in place of the edit form. */
  viewHistory(key: string): void {
    if (this.saving()) {
      return;
    }
    this.leaveOpenEditor(() => {
      this.selectedParamForEdit.set(null);
      this.historyKey.set(key);
    });
  }

  /** Runs `next` right away, or after the open edit panel lets its unsaved changes go. */
  private leaveOpenEditor(next: () => void): void {
    const panel = this.editPanel();
    if (panel) {
      panel.requestLeave(next);
    } else {
      next();
    }
  }

  closeHistory(): void {
    this.historyKey.set(null);
  }

  /** Reads the open history again, and asks again for the authors whose lookup failed. */
  reloadHistory(): void {
    this.historyResource.reload();
    this.userLookup.retryFailed();
  }

  /**
   * Downloads the registry in the chosen format; with nothing to export it does nothing.
   *
   * @param format id of the menu item picked: `json` or `csv`.
   */
  exportCatalog(format: string): void {
    const rows = this.exportableRows();
    if (rows.length === 0) {
      return;
    }
    const filename = parameterExportFilename(new Date());
    if (format === 'json') {
      this.exportService.exportToJson(rows, filename);
    } else if (format === 'csv') {
      this.exportService.exportToCsv(rows, filename, PARAMETER_CSV_COLUMNS);
    }
  }
}

/** Numeric part of a key such as "PAR-07"; keys without digits sort first. */
function keyNumber(key: string): number {
  return parseInt(key.replace(/\D/g, ''), 10) || 0;
}

function matchesTab(param: GlobalParameter, tab: CatalogTab): boolean {
  if (tab === 'ALL') {
    return true;
  }
  return param.status === tab;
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
