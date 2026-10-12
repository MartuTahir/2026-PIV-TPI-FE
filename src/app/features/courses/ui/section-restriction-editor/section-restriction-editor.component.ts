import {
  afterEveryRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
} from '@2026-p4-fe/ui';

import {
  CourseSectionItem,
  RestrictionCondition,
  RestrictionConditionType,
  RestrictionOnUnmet,
  RestrictionOperator,
  SectionRestrictionConfiguration,
} from '../../data-access/course-section.models';
import { CohortGroup } from '../../data-access/cohort-groups.models';

import { TPipe } from '../../../../core/i18n';
interface EditableRestrictionCondition extends RestrictionCondition {
  clientId: number;
  /** Group id originally loaded from persistence; it remains valid if later deactivated. */
  persistedGroupId?: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Reusable, presentational editor for a section restriction set. */
@Component({
  selector: 'app-section-restriction-editor',
  standalone: true,
  imports: [TPipe, GenericBadge, GenericButton, GenericCallout, GenericInput, GenericSelect],
  template: `
    <section class="restriction-editor" aria-labelledby="restriction-editor-title">
      <header class="restriction-head">
        <h2 id="restriction-editor-title">
          {{ 'courses.restrictionEditor.restriccionesDeAcceso' | t }}
        </h2>
        <p>{{ sectionTitle() }}</p>
      </header>
      <div class="restriction-body">
        @if (requestError()) {
          <generic-callout
            tone="red"
            [title]="'courses.restrictionEditor.noSePudieronGuardarLos' | t"
          >
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <div class="configuration-grid">
          <generic-select
            [label]="'courses.restrictionEditor.comoCombinarLasCondiciones' | t"
            [options]="operatorOptions"
            [value]="selectsReady() ? operator() : 'ALL'"
            [disabled]="readOnly() || saving()"
            (valueChange)="setOperator($event)"
          />
          <generic-select
            [label]="'courses.restrictionEditor.siElEstudianteNoCumple' | t"
            [options]="onUnmetOptions"
            [value]="selectsReady() ? onUnmet() : 'LOCKED'"
            [disabled]="readOnly() || saving()"
            (valueChange)="setOnUnmet($event)"
          />
        </div>

        <section class="conditions" aria-labelledby="conditions-title">
          <div class="conditions-header">
            <div>
              <h3 id="conditions-title">{{ 'courses.restrictionEditor.condiciones' | t }}</h3>
              <p>
                {{
                  'courses.restrictionEditor.lengthDe10Configuradas'
                    | t: { length: conditions().length }
                }}
              </p>
            </div>
            @if (!readOnly()) {
              <div class="add-actions">
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="conditions().length >= 10 || saving()"
                  (click)="addCondition('DATE')"
                >
                  {{ 'courses.restrictionEditor.fecha' | t }}
                </generic-button>
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="conditions().length >= 10 || saving()"
                  (click)="addCondition('GROUP')"
                >
                  {{ 'courses.restrictionEditor.comision' | t }}
                </generic-button>
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="conditions().length >= 10 || saving() || sectionsLoading()"
                  (click)="addCondition('SECTION_COMPLETED')"
                >
                  {{ 'courses.restrictionEditor.seccionPrevia' | t }}
                </generic-button>
              </div>
            }
          </div>

          @if (conditions().length === 0) {
            <div class="empty-conditions">
              <strong>{{ 'courses.restrictionEditor.sinRestriccionesPropias' | t }}</strong>
              <span>{{ 'courses.restrictionEditor.laSeccionEstaraDisponibleSegun' | t }}</span>
            </div>
          }

          @for (condition of conditions(); track condition.clientId; let index = $index) {
            <article class="condition-card">
              <div class="condition-title">
                <generic-badge [tone]="conditionTone(condition.type)" size="sm">
                  {{ conditionLabel(condition.type) }}
                </generic-badge>
                <span>
                  {{ 'courses.restrictionEditor.condicionIndex' | t: { index: index + 1 } }}
                </span>
                @if (!readOnly()) {
                  <generic-button
                    variant="ghost"
                    size="sm"
                    [disabled]="saving()"
                    (click)="removeCondition(condition.clientId)"
                  >
                    {{ 'courses.restrictionEditor.quitar' | t }}
                  </generic-button>
                }
              </div>

              @if (condition.type === 'DATE') {
                <div class="date-grid">
                  <generic-input
                    [label]="'courses.restrictionEditor.disponibleDesdeOpcional' | t"
                    type="datetime-local"
                    [value]="toLocalValue(condition.from)"
                    [disabled]="readOnly() || saving()"
                    (valueChange)="updateDate(condition.clientId, 'from', $event)"
                  />
                  <generic-input
                    [label]="'courses.restrictionEditor.disponibleHastaOpcional' | t"
                    type="datetime-local"
                    [value]="toLocalValue(condition.until)"
                    [disabled]="readOnly() || saving()"
                    (valueChange)="updateDate(condition.clientId, 'until', $event)"
                  />
                </div>
              } @else if (condition.type === 'GROUP') {
                <generic-select
                  [label]="'courses.restrictionEditor.comisionRequerida' | t"
                  [placeholder]="'courses.restrictionEditor.seleccionaUnaComision' | t"
                  [options]="groupOptions(condition.cohortGroupId)"
                  [value]="selectsReady() ? (condition.cohortGroupId ?? '') : ''"
                  [disabled]="readOnly() || saving() || groupsLoading() || !!groupsError()"
                  (valueChange)="updateGroup(condition.clientId, $event)"
                />
                @if (groupsLoading()) {
                  <p class="field-help">
                    {{ 'courses.restrictionEditor.cargandoComisionesDisponibles' | t }}
                  </p>
                } @else if (groupsError()) {
                  <p class="field-error">{{ groupsError() }}</p>
                } @else if (availableGroups().length === 0) {
                  <p class="field-help">
                    {{ 'courses.restrictionEditor.noHayComisionesActivasDisponibles' | t }}
                  </p>
                } @else {
                  <p class="field-help">
                    {{ 'courses.restrictionEditor.soloSeMuestranComisionesActivas' | t }}
                  </p>
                }
              } @else {
                <generic-select
                  [label]="'courses.restrictionEditor.seccionQueDebeCompletarPrimero' | t"
                  [placeholder]="'courses.restrictionEditor.seleccionaUnaSeccion' | t"
                  [options]="sectionOptions(condition.requiredSectionId)"
                  [value]="selectsReady() ? (condition.requiredSectionId ?? '') : ''"
                  [disabled]="readOnly() || saving() || sectionsLoading() || !!sectionsError()"
                  (valueChange)="updateRequiredSection(condition.clientId, $event)"
                />
                @if (sectionsLoading()) {
                  <p class="field-help">
                    {{ 'courses.restrictionEditor.cargandoSeccionesDisponibles' | t }}
                  </p>
                } @else if (sectionsError()) {
                  <p class="field-error">{{ sectionsError() }}</p>
                } @else if (availableSections().length === 0) {
                  <p class="field-help">
                    {{ 'courses.restrictionEditor.noHayOtraSeccionActiva' | t }}
                  </p>
                } @else {
                  <p class="field-help">
                    {{ 'courses.restrictionEditor.soloSeMuestranSeccionesActivas' | t }}
                  </p>
                }
              }
            </article>
          }
        </section>

        <section class="summary" aria-live="polite">
          <h3>{{ 'courses.restrictionEditor.resumen' | t }}</h3>
          <p>{{ summary() }}</p>
        </section>

        @if (validationError()) {
          <generic-callout
            tone="red"
            [title]="'courses.restrictionEditor.revisaLaConfiguracion' | t"
          >
            <p>{{ validationError() }}</p>
          </generic-callout>
        }
      </div>

      <div class="restriction-actions">
        <generic-button variant="ghost" [disabled]="saving()" (click)="cancelled.emit()">
          {{ 'courses.restrictionEditor.cancelar' | t }}
        </generic-button>
        @if (!readOnly()) {
          <generic-button variant="primary" [disabled]="saving()" (click)="submit()">
            {{ saving() ? 'Guardando…' : 'Guardar restricciones' }}
          </generic-button>
        }
      </div>
    </section>
  `,
  styles: `
    .restriction-editor {
      display: grid;
      gap: 1.25rem;
    }
    .restriction-head h2,
    .restriction-head p {
      margin: 0;
    }
    .restriction-body {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }
    .configuration-grid,
    .date-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
    }
    .conditions {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .conditions-header,
    .condition-title,
    .restriction-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }
    .conditions-header h3,
    .summary h3 {
      margin: 0;
      color: var(--text-primary);
      font-size: 1rem;
    }
    .conditions-header p,
    .field-help,
    .field-error {
      margin: 0.25rem 0 0;
      color: var(--text-muted);
      font-size: 0.78rem;
    }
    .field-error {
      color: var(--tpi-danger);
    }
    .add-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .condition-card,
    .empty-conditions,
    .summary {
      padding: 1rem;
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      background: var(--bg-surface-alt);
    }
    .condition-title {
      justify-content: flex-start;
      margin-bottom: 1rem;
    }
    .condition-title generic-button {
      margin-left: auto;
    }
    .empty-conditions {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      text-align: center;
      color: var(--text-muted);
    }
    .summary p {
      margin: 0.5rem 0 0;
      color: var(--text-muted);
      line-height: 1.5;
    }
    .restriction-actions {
      justify-content: flex-end;
    }
    @media (max-width: 680px) {
      .configuration-grid,
      .date-grid {
        grid-template-columns: 1fr;
      }
      .conditions-header {
        align-items: flex-start;
        flex-direction: column;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionRestrictionEditorComponent {
  readonly sectionTitle = input.required<string>();
  readonly configuration = input.required<SectionRestrictionConfiguration>();
  readonly availableGroups = input<readonly CohortGroup[]>([]);
  readonly groupsLoading = input(false);
  readonly groupsError = input('');
  readonly availableSections = input<readonly CourseSectionItem[]>([]);
  readonly sectionsLoading = input(false);
  readonly sectionsError = input('');
  readonly readOnly = input(false);
  readonly saving = input(false);
  readonly requestError = input('');
  readonly saved = output<SectionRestrictionConfiguration>();
  readonly cancelled = output<void>();

  readonly operator = signal<RestrictionOperator>('ALL');
  readonly onUnmet = signal<RestrictionOnUnmet>('LOCKED');
  readonly conditions = signal<EditableRestrictionCondition[]>([]);
  readonly validationError = signal('');
  /**
   * Gates every GenericSelect `[value]` binding. GenericSelect writes its native
   * `<select>` value before its `@for` options reach the DOM, so a value that is
   * already bound when the select mounts is never displayed and a persisted
   * configuration looks empty on reopen. The editor therefore mounts the selects
   * with their first option (placeholder) and only exposes the persisted values
   * after the next render, when the options already exist in the DOM.
   */
  readonly selectsReady = signal(false);
  private nextClientId = 0;
  private syncedConfiguration: SectionRestrictionConfiguration | null = null;

  constructor() {
    afterEveryRender(() => this.syncWithConfiguration());
  }

  private syncWithConfiguration(): void {
    const configuration = this.configuration();
    if (this.syncedConfiguration !== configuration) {
      this.syncedConfiguration = configuration;
      this.selectsReady.set(false);
      this.validationError.set('');
      this.operator.set(configuration.operator);
      this.onUnmet.set(configuration.onUnmet);
      this.conditions.set(
        configuration.conditions.map(condition => ({
          ...condition,
          clientId: this.nextClientId++,
          ...(condition.type === 'GROUP' && condition.cohortGroupId
            ? { persistedGroupId: condition.cohortGroupId }
            : {}),
        })),
      );
      return;
    }
    if (!this.selectsReady()) this.selectsReady.set(true);
  }

  readonly operatorOptions: GenericSelectOption[] = [
    { value: 'ALL', label: 'Todas' },
    { value: 'ANY', label: 'Alguna' },
  ];
  readonly onUnmetOptions: GenericSelectOption[] = [
    { value: 'LOCKED', label: 'Mostrar bloqueada' },
    { value: 'HIDDEN', label: 'Ocultar por completo' },
  ];

  readonly summary = computed(() => {
    const count = this.conditions().length;
    if (count === 0) return 'No hay condiciones propias para esta sección.';
    const combination = this.operator() === 'ALL' ? 'todas' : 'al menos una';
    const result = this.onUnmet() === 'LOCKED' ? 'se mostrará bloqueada' : 'se ocultará';
    return `El estudiante debe cumplir ${combination} de las ${count} condiciones. Si no cumple, la sección ${result}.`;
  });

  setOperator(value: string): void {
    if (value === 'ALL' || value === 'ANY') this.operator.set(value);
  }

  setOnUnmet(value: string): void {
    if (value === 'LOCKED' || value === 'HIDDEN') this.onUnmet.set(value);
  }

  addCondition(type: RestrictionConditionType): void {
    if (this.conditions().length >= 10) return;
    this.conditions.update(items => [...items, { type, clientId: this.nextClientId++ }]);
  }

  removeCondition(clientId: number): void {
    this.conditions.update(items => items.filter(item => item.clientId !== clientId));
  }

  updateDate(clientId: number, field: 'from' | 'until', value: string): void {
    this.conditions.update(items =>
      items.map(item =>
        item.clientId === clientId
          ? { ...item, [field]: value ? this.toOffsetDateTime(value) : undefined }
          : item,
      ),
    );
  }

  updateGroup(clientId: number, cohortGroupId: string): void {
    this.conditions.update(items =>
      items.map(item => (item.clientId === clientId ? { ...item, cohortGroupId } : item)),
    );
  }

  groupOptions(selectedGroupId?: string): GenericSelectOption[] {
    const options = this.availableGroups().map(group => ({
      value: group.id,
      label: group.name,
    }));
    if (selectedGroupId && !options.some(option => option.value === selectedGroupId)) {
      options.push({
        value: selectedGroupId,
        label: `Comisión configurada (${selectedGroupId})`,
      });
    }
    return options;
  }

  updateRequiredSection(clientId: number, requiredSectionId: string): void {
    this.conditions.update(items =>
      items.map(item => (item.clientId === clientId ? { ...item, requiredSectionId } : item)),
    );
  }

  sectionOptions(selectedSectionId?: string): GenericSelectOption[] {
    const options = this.availableSections().map(section => ({
      value: section.id,
      label: section.title,
    }));
    if (selectedSectionId && !options.some(option => option.value === selectedSectionId)) {
      options.push({
        value: selectedSectionId,
        label: `Sección configurada (${selectedSectionId})`,
      });
    }
    return options;
  }

  conditionLabel(type: RestrictionConditionType): string {
    if (type === 'DATE') return 'FECHA';
    if (type === 'GROUP') return 'COMISIÓN';
    return 'SECCIÓN PREVIA';
  }

  conditionTone(type: RestrictionConditionType): 'cyan' | 'magenta' | 'gold' {
    if (type === 'DATE') return 'cyan';
    if (type === 'GROUP') return 'magenta';
    return 'gold';
  }

  toLocalValue(value?: string): string {
    return value ? value.slice(0, 16) : '';
  }

  submit(): void {
    const error = this.validate();
    this.validationError.set(error);
    if (error) return;
    this.saved.emit({
      operator: this.operator(),
      onUnmet: this.onUnmet(),
      conditions: this.conditions().map(condition => this.toPayloadCondition(condition)),
    });
  }

  private toPayloadCondition(condition: EditableRestrictionCondition): RestrictionCondition {
    if (condition.type === 'DATE') {
      return { type: condition.type, from: condition.from, until: condition.until };
    }
    if (condition.type === 'GROUP') {
      return { type: condition.type, cohortGroupId: condition.cohortGroupId };
    }
    return { type: condition.type, requiredSectionId: condition.requiredSectionId };
  }

  private validate(): string {
    for (const condition of this.conditions()) {
      if (condition.type === 'DATE') {
        if (!condition.from && !condition.until)
          return 'Cada condición de fecha necesita apertura, cierre o ambos.';
        if (
          condition.from &&
          condition.until &&
          Date.parse(condition.from) >= Date.parse(condition.until)
        ) {
          return 'La fecha de apertura debe ser anterior a la fecha de cierre.';
        }
      } else if (condition.type === 'GROUP') {
        if (!condition.cohortGroupId || !UUID_PATTERN.test(condition.cohortGroupId)) {
          return 'Cada condición de comisión necesita un UUID válido.';
        }
        const isPersistedGroup = condition.cohortGroupId === condition.persistedGroupId;
        if (
          !isPersistedGroup &&
          !this.availableGroups().some(group => group.id === condition.cohortGroupId)
        ) {
          return 'La comisión debe estar activa y pertenecer a esta cohorte.';
        }
      } else if (!condition.requiredSectionId) {
        return 'Cada condición de sección previa necesita una sección.';
      } else if (!UUID_PATTERN.test(condition.requiredSectionId)) {
        return 'La sección previa seleccionada debe tener un UUID válido.';
      } else if (
        !this.availableSections().some(section => section.id === condition.requiredSectionId)
      ) {
        return 'La sección previa debe estar activa y pertenecer a esta cohorte.';
      }
    }
    return '';
  }

  private toOffsetDateTime(localValue: string): string {
    const localDate = new Date(localValue);
    const offsetMinutes = -localDate.getTimezoneOffset();
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absoluteMinutes = Math.abs(offsetMinutes);
    const hours = Math.floor(absoluteMinutes / 60)
      .toString()
      .padStart(2, '0');
    const minutes = (absoluteMinutes % 60).toString().padStart(2, '0');
    return `${localValue}:00${sign}${hours}:${minutes}`;
  }
}
