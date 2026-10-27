import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericBadge,
  GenericCallout,
  GenericConfirmModal,
  GenericDrawer,
  GenericEmptyState,
  GenericSpinner,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ParameterValueComponent } from '../../../admin/slices/01-parameters-catalog/ui/parameter-value/parameter-value.component';
import {
  ParameterValueDraft,
  ParameterValueSource,
  createParameterValueDraft,
} from '../../../admin/slices/02-parameter-mutation/data-access/parameter-value-draft';
import { ParameterValueEditorComponent } from '../../../admin/slices/02-parameter-mutation/ui/parameter-value-editor/parameter-value-editor.component';
import {
  CohortParameterState,
  CohortParametersConfiguration,
  CohortParametersPatchRequest,
  COURSE_PARAMETER_KEYS,
  COURSE_PARAMETER_METADATA,
  isCourseParameterKey,
} from '../../data-access/cohort-parameters.models';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';

/** Backoffice-like table and drawer editor for a cohort's effective parameters. */
@Component({
  selector: 'app-cohort-parameters-editor',
  standalone: true,
  imports: [
    CourseTabHeaderComponent,
    GenericButton,
    GenericBadge,
    GenericCallout,
    GenericConfirmModal,
    GenericDrawer,
    GenericEmptyState,
    GenericSpinner,
    GenericTable,
    GenericTableCell,
    OverlayFocusDirective,
    ParameterValueComponent,
    ParameterValueEditorComponent,
    TPipe,
  ],
  template: `
    <section class="parameters" aria-labelledby="cohort-parameters-title">
      <app-course-tab-header
        headingId="cohort-parameters-title"
        [heading]="'courses.parameters.title' | t"
        [description]="'courses.parameters.subtitle' | t"
      >
        <!-- The revision is metadata, not an action: a quiet badge next to the title. -->
        @if (configuration(); as current) {
          <generic-badge titleExtra tone="neutral" appearance="outline" size="sm">
            {{ 'courses.parameters.revision' | t: { revision: current.revision } }}
          </generic-badge>
        }
      </app-course-tab-header>

      @if (loading()) {
        <div class="loading" aria-live="polite">
          <generic-spinner size="sm" [label]="'courses.parameters.loading' | t" />
          <span>{{ 'courses.parameters.loading' | t }}</span>
        </div>
      } @else if (error()) {
        <generic-empty-state
          role="status"
          [title]="'courses.parameters.errorTitle' | t"
          [description]="error()!"
        >
          <generic-button action variant="secondary" size="sm" (click)="retryRequested.emit()">
            {{ 'courses.parameters.retry' | t }}
          </generic-button>
        </generic-empty-state>
      } @else if (configuration(); as current) {
        <generic-table
          [columns]="columns()"
          [rows]="rows(current)"
          [searchable]="true"
          [searchPlaceholder]="'courses.parameters.searchPlaceholder' | t"
          [emptyMessage]="'courses.parameters.empty' | t"
          [pageSize]="8"
          [attr.aria-label]="'courses.parameters.tableLabel' | t"
        >
          <ng-template genericTableCell="key" let-row>
            <span class="parameter-key">{{ row.key }}</span>
          </ng-template>

          <ng-template genericTableCell="name" let-row>
            <div class="parameter-title">
              <strong>{{ row.name }}</strong>
              <span class="parameter-description">{{ row.description }}</span>
            </div>
          </ng-template>

          <ng-template genericTableCell="value" let-row>
            <div class="value-cell">
              <generic-badge
                [tone]="row.overridden ? 'gold' : 'neutral'"
                appearance="soft"
                size="sm"
              >
                {{
                  (row.overridden ? 'courses.parameters.overridden' : 'courses.parameters.default')
                    | t
                }}
              </generic-badge>
              <app-parameter-value [value]="valueOf(current, row.key)" [parameterKey]="row.key" />
            </div>
          </ng-template>

          <ng-template genericTableCell="actions" let-row>
            <generic-button
              variant="ghost"
              size="sm"
              [ariaLabel]="'courses.parameters.editAria' | t: { name: row.name }"
              [disabled]="saving() || readOnly()"
              (click)="runRowAction(row.key, 'edit', $event.target)"
            >
              {{ 'courses.parameters.edit' | t }}
            </generic-button>
          </ng-template>
        </generic-table>
      }
    </section>

    @if (selectedKey(); as key) {
      @if (selectedParameter(); as parameter) {
        <generic-drawer
          [open]="true"
          side="right"
          size="lg"
          [title]="'courses.parameters.editTitle' | t"
          [subtitle]="key"
          [closeLabel]="'courses.common.close' | t"
          [dismissable]="!saving()"
          [confirmClose]="true"
          (closeRequested)="requestClose()"
        >
          <div class="drawer-content">
            @if (saveError()) {
              <generic-callout tone="danger" [title]="'courses.parameters.saveErrorTitle' | t">
                <p>{{ saveError() }}</p>
              </generic-callout>
            }

            <generic-callout tone="warning" [title]="'courses.parameters.nonRetroactiveTitle' | t">
              <p>{{ 'courses.parameters.nonRetroactiveDescription' | t }}</p>
            </generic-callout>

            <section class="value-section" aria-labelledby="current-value-title">
              <div class="value-section-heading">
                <h3 id="current-value-title">
                  {{
                    'courses.parameters.currentValueVersion'
                      | t: { version: parameter.globalVersion }
                  }}
                </h3>
                <generic-badge
                  [tone]="parameter.overridden ? 'gold' : 'neutral'"
                  appearance="soft"
                  size="sm"
                >
                  {{
                    (parameter.overridden
                      ? 'courses.parameters.overridden'
                      : 'courses.parameters.default'
                    ) | t
                  }}
                </generic-badge>
              </div>
              <div class="current-value-card">
                <app-parameter-value [value]="parameter.value" [parameterKey]="key" />
              </div>
            </section>

            <section class="value-section" aria-labelledby="new-value-title">
              <h3 id="new-value-title">{{ 'courses.parameters.newValue' | t }}</h3>
              <app-parameter-value-editor [draft]="valueDraft" [locked]="saving() || readOnly()" />
            </section>
          </div>

          <div footer class="drawer-actions">
            <generic-button variant="ghost" [disabled]="saving()" (click)="closeEditor()">
              {{ 'courses.common.cancel' | t }}
            </generic-button>
            @if (parameter.overridden) {
              <generic-button
                variant="secondary"
                [disabled]="saving() || readOnly()"
                (click)="restoreRequested.emit(key)"
              >
                {{ 'courses.parameters.restore' | t }}
              </generic-button>
            }
            <generic-button
              variant="primary"
              [disabled]="saving() || readOnly()"
              (click)="saveCurrent()"
            >
              {{ saving() ? ('courses.parameters.saving' | t) : ('courses.parameters.save' | t) }}
            </generic-button>
          </div>
        </generic-drawer>

        <generic-confirm-modal
          [open]="discardConfirmationOpen()"
          [title]="'courses.common.discardTitle' | t"
          [message]="'courses.common.discardBody' | t"
          [confirmLabel]="'courses.common.discardConfirm' | t"
          [cancelLabel]="'courses.common.keepEditing' | t"
          [destructive]="true"
          (confirmed)="confirmDiscard()"
          (cancelled)="discardConfirmationOpen.set(false)"
        />
      }
    }
  `,
  styleUrl: './cohort-parameters-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortParametersEditorComponent {
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);

  readonly configuration = input<CohortParametersConfiguration>();
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly readOnly = input(false);
  readonly saving = input(false);
  /** Incremented by the page after a successful save or restore so this drawer can close. */
  readonly mutationSuccessVersion = input(0);
  readonly saveRequested = output<CohortParametersPatchRequest>();
  readonly restoreRequested = output<string>();
  readonly retryRequested = output<void>();

  readonly keys = COURSE_PARAMETER_KEYS;
  readonly metadata = COURSE_PARAMETER_METADATA;
  readonly selectedKey = signal<string | null>(null);
  readonly saveError = signal('');
  private readonly showDraftErrors = signal(false);
  private readonly editSource = computed<ParameterValueSource>(() => {
    const key = this.selectedKey();
    const parameter = key ? this.configuration()?.parameters[key] : undefined;
    const name = parameter?.name?.trim();
    return {
      key: key ?? '',
      value: parameter?.value,
      name: name === undefined || name === '' ? (key ?? '') : name,
      isDynamic: key !== null && !key.startsWith('PAR-') && !key.startsWith('SYS-'),
      valueType: parameter?.valueType,
      constraints: parameter?.constraints,
    };
  });
  readonly valueDraft: ParameterValueDraft = createParameterValueDraft(
    this.editSource,
    this.showDraftErrors,
    this.i18n,
  );
  private rowActionOpener: HTMLElement | null = null;
  private readonly restoreFocusWhenDrawerCloses = effect(() => {
    if (this.selectedKey() === null) {
      untracked(() => this.restoreRowActionFocus());
    }
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'key', header: this.i18n.t('courses.parameters.tableKey'), width: '6rem' },
      { key: 'name', header: this.i18n.t('courses.parameters.tableParameter'), width: '42%' },
      { key: 'value', header: this.i18n.t('courses.parameters.tableValue'), width: '46%' },
      { key: 'actions', header: this.i18n.t('courses.parameters.tableActions'), align: 'right' },
    ];
  });

  readonly selectedParameter = computed<CohortParameterState | undefined>(() => {
    const key = this.selectedKey();
    return key ? this.configuration()?.parameters[key] : undefined;
  });

  /** Whether the value in the drawer differs from the one the course has. */
  readonly isDirty = computed(() => {
    const parameter = this.selectedParameter();
    return (
      parameter !== undefined &&
      canonicalJson(this.valueDraft.finalValue()) !== canonicalJson(parameter.value)
    );
  });
  protected readonly discardConfirmationOpen = signal(false);

  constructor() {
    effect(() => {
      this.configuration();
      this.selectedKey();
      this.showDraftErrors.set(false);
      this.saveError.set('');
    });
    effect(() => {
      if (this.mutationSuccessVersion() > 0) this.selectedKey.set(null);
    });
  }

  rows(configuration: CohortParametersConfiguration): GenericTableRow[] {
    const entries = Object.entries(configuration.parameters);
    return entries
      .sort(([a], [b]) => {
        const aIsPar = isCourseParameterKey(a);
        const bIsPar = isCourseParameterKey(b);
        if (aIsPar && bIsPar) {
          return COURSE_PARAMETER_KEYS.indexOf(a) - COURSE_PARAMETER_KEYS.indexOf(b);
        }
        if (aIsPar) return -1;
        if (bIsPar) return 1;
        return a.localeCompare(b);
      })
      .map(([key, parameter]) => {
        const isKnown = isCourseParameterKey(key);
        const metadata = isKnown ? this.metadata[key] : undefined;
        const name = metadata ? this.i18n.t(metadata.name) : (parameter.name ?? key);
        const description = metadata
          ? this.i18n.t(metadata.description)
          : (parameter.description ?? '');
        return {
          key,
          name,
          description,
          overridden: parameter.overridden,
        };
      });
  }

  valueOf(
    configuration: CohortParametersConfiguration,
    key: string | number | boolean | null,
  ): unknown {
    return typeof key === 'string' ? configuration.parameters[key]?.value : undefined;
  }

  select(key: string | number | boolean | null): void {
    const parameterKey = String(key);
    if (!parameterKey || this.readOnly()) return;
    this.selectedKey.set(parameterKey);
    this.showDraftErrors.set(false);
    this.saveError.set('');
  }

  /**
   * Runs a row action. `trigger` is the clicked element, so the focus can go back to the row
   * button once the drawer closes.
   */
  runRowAction(
    key: string | number | boolean | null,
    action: string,
    trigger: EventTarget | null = null,
  ): void {
    if (action === 'edit') {
      const parameterKey = String(key);
      if (!parameterKey || this.readOnly()) return;
      this.rowActionOpener =
        trigger instanceof HTMLElement ? trigger.closest<HTMLElement>('button') : null;
      this.select(key);
    }
  }

  private restoreRowActionFocus(): void {
    const opener = this.rowActionOpener;
    this.rowActionOpener = null;
    if (!opener) return;
    afterNextRender(
      () => {
        if (this.selectedKey() === null && opener.isConnected) {
          opener.focus();
        }
      },
      { injector: this.injector },
    );
  }

  closeEditor(): void {
    if (!this.saving()) this.selectedKey.set(null);
  }

  /** X, Escape or the backdrop: an edited value asks before it is thrown away. */
  requestClose(): void {
    if (this.saving()) return;
    if (this.isDirty()) {
      this.discardConfirmationOpen.set(true);
      return;
    }
    this.closeEditor();
  }

  confirmDiscard(): void {
    this.discardConfirmationOpen.set(false);
    this.closeEditor();
  }

  saveCurrent(): void {
    const key = this.selectedKey();
    const parameter = this.selectedParameter();
    if (!key || !parameter || this.readOnly()) return;
    this.showDraftErrors.set(true);
    if (this.valueDraft.hasValueError() || this.valueDraft.extrasError()) return;
    this.saveError.set('');
    this.saveRequested.emit({ parameters: { [key]: this.valueDraft.finalValue() } });
  }
}

/** JSON with the keys of every object sorted, so two equal values compare equal. */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    item !== null && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)),
        )
      : item,
  );
}
