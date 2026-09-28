import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge, GenericTable, GenericTableColumn, GenericTableRow } from '@2026-p4-fe/ui';

import { BaseTemplate, TemplateParameter } from '../../data-access/catalog-manage.models';

/** One field of a template's typical configuration, ready to display. */
interface ConfigurationEntry {
  label: string;
  value: string;
}

/** Shown wherever a parameter does not define a value. */
const EMPTY_CELL = '—';

/** Kind of value a configurable parameter accepts, as shown to the professor. */
const PARAMETER_TYPE_LABELS: Record<TemplateParameter['type'], string> = {
  INTEGER: 'Número entero',
  DECIMAL: 'Número decimal',
  ENUM: 'Opción de una lista',
};

/**
 * Display labels for the closed value sets the templates expose. They repeat the
 * wording the offer form uses for its own selects; kept local so this panel does
 * not force a refactor of the form it is rendered inside.
 */
const ENUM_VALUE_LABELS: Record<string, string> = {
  ALL: 'Todos los desafíos',
  THEORETICAL_ONLY: 'Solo teóricos',
  PRACTICAL_ONLY: 'Solo prácticos',
  NO_EXAMS: 'Sin exámenes',
  TTL: 'Por tiempo (duración)',
  PER_EXAM: 'Por intento de examen',
  ALWAYS_CONSUME: 'Se gasta en cada intento',
  CONSUME_ON_PASS_ONLY: 'Solo se gasta si el alumno aprueba',
};

/** Field names of a template's default configuration, as shown to the professor. */
const CONFIGURATION_FIELD_LABELS: Record<string, string> = {
  charges: 'Cargas',
  applicableChallenges: 'Desafíos donde aplica',
  multiplier: 'Multiplicador',
  boostMode: 'Modo de duración',
  durationMinutes: 'Duración (minutos)',
  attempts: 'Intentos cubiertos',
  consumptionRule: 'Regla de consumo',
  livesGranted: 'Vidas que otorga',
};

/** Resolves a raw enum value, falling back to it when the backend adds a new one. */
function enumValueLabel(value: string): string {
  return ENUM_VALUE_LABELS[value] ?? value;
}

/** Resolves a configuration field name, falling back to it when unmapped. */
function configurationFieldLabel(field: string): string {
  return CONFIGURATION_FIELD_LABELS[field] ?? field;
}

/** Columns of the configurable parameters table. */
const PARAMETER_COLUMNS: GenericTableColumn[] = [
  { key: 'parameter', header: 'Parámetro' },
  { key: 'type', header: 'Tipo' },
  { key: 'required', header: 'Obligatorio', align: 'center' },
  { key: 'minimum', header: 'Mínimo', align: 'center' },
  { key: 'allowed', header: 'Valores permitidos' },
  { key: 'appliesWhen', header: 'Aplica cuando' },
];

/**
 * Read-only breakdown of a base template: what the professor can configure on
 * it, which values each parameter accepts, and the typical configuration the
 * Market suggests (US-945).
 *
 * Presentational only: it renders the template it is handed and owns no state.
 */
@Component({
  selector: 'app-template-details',
  standalone: true,
  imports: [GenericBadge, GenericTable],
  template: `
    <div class="template-details">
      <div class="section-intro">
        <h4>Qué podés configurar</h4>
        <p>
          {{ template().name }} te deja definir los valores de abajo. La oferta mantiene la mecánica
          de su plantilla.
        </p>
      </div>

      <generic-table
        [columns]="parameterColumns"
        [rows]="parameterRows()"
        [searchable]="false"
        [pageSize]="20"
        emptyMessage="Esta plantilla no tiene parámetros configurables"
      />

      @if (configurationEntries().length > 0) {
        <div class="section-intro">
          <h4>Configuración sugerida</h4>
          <p>Un buen punto de partida para esta plantilla; podés cambiar cualquier valor.</p>
        </div>

        <ul class="chips">
          @for (entry of configurationEntries(); track entry.label) {
            <li>
              <generic-badge tone="neutral" size="sm">
                {{ entry.label }}: {{ entry.value }}
              </generic-badge>
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: [
    `
      .template-details {
        display: grid;
        gap: 0.75rem;
        margin-top: 1rem;
      }

      .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplateDetailsComponent {
  /** Base template whose configurable surface is described. */
  readonly template = input.required<BaseTemplate>();

  readonly parameterColumns = PARAMETER_COLUMNS;

  /**
   * Configurable parameters flattened into table rows: `GenericTableRow` only
   * holds primitives, so allowed values and conditions are resolved here
   * instead of in the markup.
   */
  readonly parameterRows = computed<GenericTableRow[]>(() => {
    const template = this.template();
    return template.parameters.map(parameter => ({
      parameter: parameter.label,
      type: PARAMETER_TYPE_LABELS[parameter.type],
      required: parameter.required ? 'Sí' : 'No',
      minimum: parameter.minValue ?? EMPTY_CELL,
      allowed: this.allowedValuesText(parameter),
      appliesWhen: this.appliesWhenText(template, parameter),
    }));
  });

  /** Typical configuration of the template, without the fields it leaves empty. */
  readonly configurationEntries = computed<ConfigurationEntry[]>(() => {
    const configuration = this.template().defaultConfiguration;
    return Object.entries(configuration)
      .filter(
        ([field, value]) => field !== 'effectSummary' && value !== null && value !== undefined,
      )
      .map(([field, value]) => ({
        label: configurationFieldLabel(field),
        value: typeof value === 'string' ? enumValueLabel(value) : String(value),
      }));
  });

  /** Accepted values of an enum parameter, translated and joined. */
  private allowedValuesText(parameter: TemplateParameter): string {
    const allowedValues = parameter.allowedValues;
    if (!allowedValues || allowedValues.length === 0) {
      return EMPTY_CELL;
    }
    return allowedValues.map(value => enumValueLabel(value)).join(' · ');
  }

  /**
   * Condition under which a parameter applies, written with the label of the
   * parameter it depends on so it reads as plain language.
   */
  private appliesWhenText(template: BaseTemplate, parameter: TemplateParameter): string {
    const condition = parameter.appliesWhen;
    if (!condition) {
      return 'Siempre';
    }
    const referenced = template.parameters.find(item => item.name === condition.parameter);
    return `${referenced?.label ?? condition.parameter} = ${enumValueLabel(condition.value)}`;
  }
}
