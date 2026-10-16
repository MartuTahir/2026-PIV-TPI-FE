import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericEmptyState,
  GenericInput,
  GenericSpinner,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  CohortParameterState,
  CohortParametersConfiguration,
  CohortParametersPatchRequest,
  COURSE_PARAMETER_KEYS,
  COURSE_PARAMETER_METADATA,
  CourseParameterKey,
} from '../../data-access/cohort-parameters.models';

interface ParameterField {
  readonly key: string;
  readonly value: unknown;
}

/** Backoffice-like editor for the effective parameters of one cohort. */
@Component({
  selector: 'app-cohort-parameters-editor',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericEmptyState,
    GenericInput,
    GenericSpinner,
    GenericTextarea,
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
        <div class="parameters-layout">
          <div
            class="parameter-list"
            role="list"
            [attr.aria-label]="'courses.parameters.listLabel' | t"
          >
            @for (key of keys; track key) {
              @if (current.parameters[key]; as parameter) {
                <generic-card padding="sm" [class.selected]="selectedKey() === key">
                  <div class="parameter-row" role="listitem">
                    <div class="parameter-copy">
                      <div class="parameter-heading">
                        <strong>{{ metadata[key].name | t }}</strong>
                        <span class="parameter-key">{{ key }}</span>
                      </div>
                      <p>{{ metadata[key].description | t }}</p>
                      <div class="parameter-meta">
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
                        <span>{{ displayValue(parameter.value) }}</span>
                      </div>
                    </div>
                    <generic-button
                      variant="secondary"
                      size="sm"
                      [disabled]="saving()"
                      (click)="select(key)"
                    >
                      {{ 'courses.parameters.edit' | t }}
                    </generic-button>
                  </div>
                </generic-card>
              }
            }
          </div>

          @if (selectedKey(); as key) {
            @if (selectedParameter(); as parameter) {
              <generic-card padding="md" class="editor-panel">
                <div class="editor-header">
                  <div>
                    <h3>{{ metadata[key].name | t }}</h3>
                    <p>{{ 'courses.parameters.editorHint' | t }}</p>
                  </div>
                  <span class="parameter-key">{{ key }}</span>
                </div>

                <div class="current-value" aria-live="polite">
                  <span class="field-caption">{{ 'courses.parameters.currentValue' | t }}</span>
                  <code>{{ displayValue(parameter.value) }}</code>
                </div>

                @if (isBoolean(parameter.value)) {
                  <generic-checkbox
                    [label]="'courses.parameters.booleanLabel' | t"
                    [checked]="booleanDraft()"
                    (checkedChange)="setBoolean($event)"
                    [disabled]="saving() || readOnly()"
                  />
                } @else if (isObject(parameter.value)) {
                  <div class="object-fields">
                    @for (field of fields(); track field.key) {
                      <generic-input
                        [label]="fieldLabel(key, field.key)"
                        [type]="isNumber(field.value) ? 'number' : 'text'"
                        [value]="fieldText(field.key)"
                        (valueChange)="setObjectField(field.key, $event)"
                        [disabled]="saving() || readOnly()"
                      />
                    }
                  </div>
                } @else if (isSimpleValue(parameter.value)) {
                  <generic-input
                    [label]="'courses.parameters.newValue' | t"
                    [type]="isNumber(parameter.value) ? 'number' : 'text'"
                    [value]="draftText()"
                    (valueChange)="setSimple($event)"
                    [disabled]="saving() || readOnly()"
                  />
                } @else {
                  <generic-textarea
                    [label]="'courses.parameters.jsonValue' | t"
                    [hint]="'courses.parameters.jsonHint' | t"
                    [rows]="5"
                    [value]="draftText()"
                    (valueChange)="draftText.set($event)"
                    [disabled]="saving() || readOnly()"
                  />
                }

                @if (validationError()) {
                  <generic-callout tone="danger" [title]="'courses.parameters.invalidTitle' | t">
                    <p>{{ validationError() }}</p>
                  </generic-callout>
                }

                <div class="editor-actions">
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
                    @if (saving()) {
                      {{ 'courses.parameters.saving' | t }}
                    } @else {
                      {{ 'courses.parameters.save' | t }}
                    }
                  </generic-button>
                </div>
              </generic-card>
            }
          } @else {
            <generic-card padding="md" class="editor-placeholder">
              <p>{{ 'courses.parameters.selectHint' | t }}</p>
            </generic-card>
          }
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .parameters {
      display: grid;
      gap: 1rem;
    }
    .section-header,
    .parameter-row,
    .editor-header,
    .editor-actions {
      display: flex;
      gap: 1rem;
      align-items: center;
    }
    .section-header,
    .editor-header {
      justify-content: space-between;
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
      font-size: var(--fs-lg);
    }
    .section-header p,
    .editor-header p,
    .parameter-copy p,
    .editor-placeholder p {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-sm);
    }
    .revision,
    .parameter-key {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-xs);
      font-family: var(--font-mono);
    }
    .parameters-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(20rem, 0.8fr);
      gap: 1rem;
      align-items: start;
    }
    .parameter-list {
      display: grid;
      gap: 0.6rem;
    }
    .parameter-row {
      justify-content: space-between;
      align-items: flex-start;
    }
    .parameter-copy {
      min-width: 0;
      display: grid;
      gap: 0.35rem;
    }
    .parameter-heading,
    .parameter-meta {
      display: flex;
      gap: 0.6rem;
      align-items: center;
      flex-wrap: wrap;
    }
    .parameter-heading strong {
      color: var(--tpi-text);
      font-size: var(--fs-md);
    }
    .parameter-meta {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-xs);
    }
    .editor-panel {
      display: grid;
      gap: 1rem;
      position: sticky;
      top: 1rem;
    }
    .current-value {
      display: grid;
      gap: 0.35rem;
      padding: 0.75rem;
      border: 1px solid var(--tpi-border);
      border-radius: 0.5rem;
      background: var(--tpi-bg);
    }
    .field-caption {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-xs);
    }
    code {
      color: var(--tpi-text);
      font-family: var(--font-mono);
      overflow-wrap: anywhere;
    }
    .object-fields {
      display: grid;
      gap: 0.75rem;
    }
    .editor-actions {
      justify-content: flex-end;
      flex-wrap: wrap;
    }
    .loading {
      display: flex;
      gap: 0.6rem;
      align-items: center;
      color: var(--tpi-text-secondary);
    }
    @media (max-width: 60rem) {
      .parameters-layout {
        grid-template-columns: 1fr;
      }
      .editor-panel {
        position: static;
      }
    }
    @media (max-width: 35rem) {
      .parameter-row {
        flex-direction: column;
      }
      .parameter-row generic-button {
        align-self: flex-start;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortParametersEditorComponent {
  private readonly i18n = inject(I18nPort);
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
  readonly draftText = signal('');
  readonly validationError = signal('');
  private readonly draftValue = signal<unknown>(undefined);

  readonly selectedParameter = computed<CohortParameterState | undefined>(() => {
    const key = this.selectedKey();
    return key ? this.configuration()?.parameters[key] : undefined;
  });
  readonly fields = computed<ParameterField[]>(() => {
    const value = this.draftValue();
    return isRecord(value)
      ? Object.entries(value).map(([key, fieldValue]) => ({ key, value: fieldValue }))
      : [];
  });
  readonly booleanDraft = computed(() => this.draftValue() === true);

  constructor() {
    effect(() => {
      const configuration = this.configuration();
      const key = this.selectedKey();
      if (!configuration || !key) return;
      const parameter = configuration.parameters[key];
      if (parameter) {
        this.draftValue.set(cloneValue(parameter.value));
        this.draftText.set(toEditorText(parameter.value));
        this.validationError.set('');
      }
    });
  }

  select(key: CourseParameterKey): void {
    const parameter = this.configuration()?.parameters[key];
    if (!parameter) return;
    this.selectedKey.set(key);
    this.draftValue.set(cloneValue(parameter.value));
    this.draftText.set(toEditorText(parameter.value));
    this.validationError.set('');
  }

  closeEditor(): void {
    this.selectedKey.set(null);
  }

  setBoolean(value: boolean): void {
    this.draftValue.set(value);
  }

  setSimple(value: string): void {
    const original = this.selectedParameter()?.value;
    this.draftText.set(value);
    this.draftValue.set(isNumber(original) ? Number(value) : value);
  }

  fieldText(key: string): string {
    const draft = this.draftValue();
    const value = isRecord(draft) ? draft[key] : undefined;
    return value === undefined ? '' : toDisplayText(value);
  }

  fieldLabel(parameterKey: CourseParameterKey, fieldKey: string): string {
    return `${this.i18nLabel(parameterKey, fieldKey)} (${fieldKey})`;
  }

  setObjectField(key: string, value: string): void {
    const current = this.draftValue();
    const original = this.selectedParameter()?.value;
    if (!isRecord(current) || !isRecord(original)) return;
    this.draftValue.set({ ...current, [key]: isNumber(original[key]) ? Number(value) : value });
  }

  saveCurrent(): void {
    const key = this.selectedKey();
    const parameter = this.selectedParameter();
    if (!key || !parameter) return;
    let value = this.draftValue();
    if (!isSimpleValue(parameter.value) && !isRecord(parameter.value)) {
      try {
        value = JSON.parse(this.draftText()) as unknown;
      } catch {
        this.validationError.set(this.i18n.t('courses.parameters.invalidJson'));
        return;
      }
    }
    if (isRecord(parameter.value) && !isRecord(value)) return;
    this.validationError.set('');
    this.saveRequested.emit({ parameters: { [key]: value } });
  }

  displayValue(value: unknown): string {
    return toDisplayText(value);
  }
  isBoolean(value: unknown): value is boolean {
    return typeof value === 'boolean';
  }
  isObject(value: unknown): boolean {
    return isRecord(value);
  }
  isNumber(value: unknown): value is number {
    return typeof value === 'number';
  }
  isSimpleValue(value: unknown): value is number | string {
    return isNumber(value) || typeof value === 'string';
  }

  private i18nLabel(parameterKey: string, fieldKey: string): string {
    const translated = this.i18n.t(`courses.parameters.fields.${fieldKey}`);
    return translated.startsWith('courses.parameters.fields.')
      ? `${parameterKey} ${fieldKey}`
      : translated;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isNumber(value: unknown): value is number {
  return typeof value === 'number';
}
function cloneValue(value: unknown): unknown {
  if (value === undefined || value === null || typeof value !== 'object') return value;
  return JSON.parse(JSON.stringify(value)) as unknown;
}
function toEditorText(value: unknown): string {
  return typeof value === 'string'
    ? value
    : isSimpleValue(value)
      ? String(value)
      : JSON.stringify(value, null, 2);
}
function toDisplayText(value: unknown): string {
  return typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value);
}
function isSimpleValue(value: unknown): value is number | string {
  return isNumber(value) || typeof value === 'string';
}
