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
  INTEGER: 'Whole number',
  DECIMAL: 'Decimal number',
  ENUM: 'One of a list',
};

/**
 * Display labels for the closed value sets the templates expose. They repeat the
 * wording the offer form uses for its own selects; kept local so this panel does
 * not force a refactor of the form it is rendered inside.
 */
const ENUM_VALUE_LABELS: Record<string, string> = {
  ALL: 'All challenges',
  THEORETICAL_ONLY: 'Theoretical only',
  PRACTICAL_ONLY: 'Practical only',
  NO_EXAMS: 'No exams',
  TTL: 'Time-limited (TTL duration)',
  PER_EXAM: 'Per exam attempt',
  ALWAYS_CONSUME: 'Always consume on attempt',
  CONSUME_ON_PASS_ONLY: 'Consume only when passed',
};

/** Field names of a template's default configuration, as shown to the professor. */
const CONFIGURATION_FIELD_LABELS: Record<string, string> = {
  charges: 'Charges',
  applicableChallenges: 'Applicable challenges',
  multiplier: 'Multiplier',
  boostMode: 'Duration mode',
  durationMinutes: 'Duration (minutes)',
  attempts: 'Covered attempts',
  consumptionRule: 'Consumption rule',
  livesGranted: 'Lives granted',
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
  { key: 'parameter', header: 'Parameter' },
  { key: 'type', header: 'Type' },
  { key: 'required', header: 'Required', align: 'center' },
  { key: 'minimum', header: 'Minimum', align: 'center' },
  { key: 'allowed', header: 'Allowed values' },
  { key: 'appliesWhen', header: 'Applies when' },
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
        <h4>What you can configure</h4>
        <p>
          {{ template().name }} lets you set the values below. The offer keeps the item mechanics of
          its template.
        </p>
      </div>

      <generic-table
        [columns]="parameterColumns"
        [rows]="parameterRows()"
        [searchable]="false"
        [pageSize]="20"
        emptyMessage="This template exposes no configurable parameters"
      />

      @if (configurationEntries().length > 0) {
        <div class="section-intro">
          <h4>Typical configuration</h4>
          <p>A usual starting point for this template; every value stays editable.</p>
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
      required: parameter.required ? 'Yes' : 'No',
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
      return 'Always';
    }
    const referenced = template.parameters.find(item => item.name === condition.parameter);
    return `${referenced?.label ?? condition.parameter} = ${enumValueLabel(condition.value)}`;
  }
}
