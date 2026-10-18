import { DOCUMENT } from '@angular/common';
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
  GenericDrawer,
  GenericEmptyState,
  GenericMenuItem,
  GenericSpinner,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { RowActionsMenuComponent } from '../../../../core/ui/row-actions-menu/row-actions-menu.component';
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
  CourseParameterKey,
} from '../../data-access/cohort-parameters.models';

/** Backoffice-like table and drawer editor for a cohort's effective parameters. */
@Component({
  selector: 'app-cohort-parameters-editor',
  standalone: true,
  imports: [
    GenericButton,
    GenericBadge,
    GenericCallout,
    GenericDrawer,
    GenericEmptyState,
    GenericSpinner,
    GenericTable,
    GenericTableCell,
    RowActionsMenuComponent,
    OverlayFocusDirective,
    ParameterValueComponent,
    ParameterValueEditorComponent,
    TPipe,
  ],
  template: `
    <section class="parameters" aria-labelledby="cohort-parameters-title">
      <header class="section-header">
        <div>
          <h2 id="cohort-parameters-title">{{ 'courses.parameters.title' | t }}</h2>
          <p>{{ 'courses.parameters.subtitle' | t }}</p>
        </div>
        @if (configuration(); as current) {
          <span class="revision">
            {{ 'courses.parameters.revision' | t: { revision: current.revision } }}
          </span>
        }
      </header>

      @if (loading()) {
        <div class="loading" aria-live="polite">
          <generic-spinner size="sm" [label]="'courses.parameters.loading' | t" />
          <span>{{ 'courses.parameters.loading' | t }}</span>
        </div>
      } @else if (error()) {
        <generic-empty-state [title]="'courses.parameters.errorTitle' | t" [description]="error()!">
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
                appearance="solid"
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
            <app-row-actions-menu
              [label]="'courses.parameters.actionsFor' | t: { key: row.key }"
              [items]="rowActions()"
              [disabled]="saving() || readOnly()"
              (itemSelect)="runRowAction(row.key, $event.id)"
            />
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
          (closed)="closeEditor()"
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
                  appearance="solid"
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
                variant="danger"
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
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .parameters {
      display: grid;
      gap: 1rem;
    }
    .section-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }
    h2,
    h3,
    p {
      margin: 0;
    }
    h2 {
      color: var(--tpi-text);
      font-size: var(--fs-xl);
    }
    h3 {
      color: var(--tpi-text);
      font-size: var(--fs-sm);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .section-header p {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-sm);
    }
    .revision,
    .parameter-key {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-xs);
      font-family: var(--font-mono);
    }
    .parameter-key {
      white-space: nowrap;
    }
    .parameter-title {
      display: grid;
      gap: 0.2rem;
      min-width: 0;
    }
    .parameter-title strong {
      color: var(--tpi-text);
    }
    .parameter-description {
      overflow: hidden;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-xs);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .value-cell {
      display: grid;
      gap: var(--space-2);
      min-width: 0;
    }
    .value-section-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      flex-wrap: wrap;
    }
    .loading {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.6rem;
      color: var(--tpi-text-secondary);
      padding: 2rem;
    }
    .drawer-content {
      display: grid;
      gap: 1rem;
      min-height: 0;
      overflow-y: auto;
      padding: 0.25rem;
    }
    .value-section {
      display: grid;
      gap: 0.5rem;
    }
    .current-value-card {
      padding: 0.75rem;
      border: 1px solid var(--tpi-border);
      border-radius: 0.5rem;
      background: var(--tpi-bg);
    }
    .drawer-actions {
      display: flex;
      justify-content: flex-end;
      flex-wrap: wrap;
      gap: 0.75rem;
      padding-top: 0.75rem;
      border-top: 1px solid var(--tpi-border);
    }
    @media (max-width: 40rem) {
      .section-header {
        align-items: flex-start;
        flex-direction: column;
      }
      .drawer-actions {
        flex-direction: column-reverse;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortParametersEditorComponent {
  private readonly i18n = inject(I18nPort);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  readonly configuration = input<CohortParametersConfiguration>();
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly readOnly = input(false);
  readonly saving = input(false);
  readonly saveRequested = output<CohortParametersPatchRequest>();
  readonly restoreRequested = output<CourseParameterKey>();
  readonly retryRequested = output<void>();

  readonly keys = COURSE_PARAMETER_KEYS;
  readonly metadata = COURSE_PARAMETER_METADATA;
  readonly selectedKey = signal<CourseParameterKey | null>(null);
  readonly saveError = signal('');
  readonly rowActions = computed<readonly GenericMenuItem[]>(() => [
    { id: 'edit', label: this.i18n.t('courses.parameters.edit') },
  ]);
  private readonly showDraftErrors = signal(false);
  private readonly editSource = computed<ParameterValueSource>(() => {
    const key = this.selectedKey();
    const parameter = key ? this.configuration()?.parameters[key] : undefined;
    return { key: key ?? '', value: parameter?.value };
  });
  readonly valueDraft: ParameterValueDraft = createParameterValueDraft(
    this.editSource,
    this.showDraftErrors,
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

  constructor() {
    effect(() => {
      this.configuration();
      this.selectedKey();
      this.showDraftErrors.set(false);
      this.saveError.set('');
    });
  }

  rows(configuration: CohortParametersConfiguration): GenericTableRow[] {
    return this.keys.flatMap(key => {
      const parameter = configuration.parameters[key];
      const metadata = this.metadata[key];
      return parameter && metadata
        ? [
            {
              key,
              name: this.i18n.t(metadata.name),
              description: this.i18n.t(metadata.description),
              overridden: parameter.overridden,
            },
          ]
        : [];
    });
  }

  valueOf(
    configuration: CohortParametersConfiguration,
    key: string | number | boolean | null,
  ): unknown {
    return typeof key === 'string' && this.isCourseParameterKey(key)
      ? configuration.parameters[key]?.value
      : undefined;
  }

  select(key: string | number | boolean | null): void {
    const parameterKey = String(key);
    if (!this.isCourseParameterKey(parameterKey) || this.readOnly()) return;
    this.selectedKey.set(parameterKey);
    this.showDraftErrors.set(false);
    this.saveError.set('');
  }

  runRowAction(key: string | number | boolean | null, action: string): void {
    if (action === 'edit') {
      const parameterKey = String(key);
      if (!this.isCourseParameterKey(parameterKey) || this.readOnly()) return;
      this.rowActionOpener =
        this.document.activeElement
          ?.closest('app-row-actions-menu')
          ?.querySelector<HTMLElement>('button.kebab') ?? null;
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

  saveCurrent(): void {
    const key = this.selectedKey();
    const parameter = this.selectedParameter();
    if (!key || !parameter || this.readOnly()) return;
    this.showDraftErrors.set(true);
    if (this.valueDraft.valueError() || this.valueDraft.extrasError()) return;
    this.saveError.set('');
    this.saveRequested.emit({ parameters: { [key]: this.valueDraft.finalValue() } });
  }

  private isCourseParameterKey(value: string): value is CourseParameterKey {
    return (this.keys as readonly string[]).includes(value);
  }
}
