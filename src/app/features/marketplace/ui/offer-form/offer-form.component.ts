import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
  WritableSignal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import {
  ArcadeTone,
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCoinCounter,
  GenericIcon,
  GenericIconName,
  GenericInput,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSelect,
  GenericSelectOption,
  GenericStep,
  GenericStepper,
  GenericSwitch,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import {
  BaseTemplate,
  BoostConfiguration,
  CatalogOfferConfiguration,
  CatalogOfferPublishRequest,
  CatalogOfferUpdateRequest,
  CourseCatalogManageOffer,
  ItemType,
  ShieldConfiguration,
  TemplateParameter,
} from '../../data-access/catalog-manage.models';
import { describeItemType } from '../../data-access/offer-effect.text';
import { TemplateDetailsComponent } from '../template-details/template-details.component';

const APPLICABLE_CHALLENGES_OPTIONS: GenericSelectOption[] = [
  { value: 'ALL', label: 'Todos los desafíos' },
  { value: 'THEORETICAL_ONLY', label: 'Solo teóricos' },
  { value: 'PRACTICAL_ONLY', label: 'Solo prácticos' },
  { value: 'NO_EXAMS', label: 'Sin exámenes' },
];

const BOOST_MODE_OPTIONS: GenericSelectOption[] = [
  { value: 'TTL', label: 'Por tiempo (duración)' },
  { value: 'PER_EXAM', label: 'Por intento de examen' },
];

const CONSUMPTION_RULE_OPTIONS: GenericSelectOption[] = [
  { value: 'ALWAYS_CONSUME', label: 'Se gasta en cada intento' },
  { value: 'CONSUME_ON_PASS_ONLY', label: 'Solo se gasta si el alumno aprueba' },
];

const ITEM_ICON: Record<ItemType, GenericIconName> = {
  SHIELD: 'lock',
  BOOST_XP: 'star',
  BOOST_COINS: 'coin',
  LIFE: 'heart',
};

const ITEM_TONE: Record<ItemType, ArcadeTone> = {
  SHIELD: 'cyan',
  BOOST_XP: 'magenta',
  BOOST_COINS: 'gold',
  LIFE: 'green',
};

/**
 * Renders a value coming from the backend into the string a form field holds.
 * Templates send `null` for every field that does not apply to their item type,
 * so those must land as an empty field and never as the literal "null".
 *
 * @param value raw value from the template default configuration
 * @returns the value as text, or an empty string when it is null or undefined
 */
function toFieldValue(value: string | number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

/**
 * Shows a decimal field with at least one decimal, so a multiplier reads as a
 * factor: "2" and "2." become "2.0". Values that already have decimals, are
 * empty or are not numbers are returned unchanged.
 *
 * @param value decimal field text
 * @returns the text with at least one decimal
 */
function withOneDecimal(value: string): string {
  const match = /^(\d+)\.?$/.exec(value.trim());
  return match ? `${match[1]}.0` : value;
}

const CREATE_STEP_IDS = ['template', 'general', 'pricing', 'mechanics'] as const;
const EDIT_STEP_IDS = ['general', 'pricing', 'mechanics'] as const;

/**
 * Tabbed form and live card preview for creating and editing course catalog offers.
 * Presentational component: emits typed payloads and holds no HTTP dependencies.
 * In create mode, the professor first picks a base template (US-945); its
 * `templateId`, item type, default price, and default configuration seed the
 * rest of the form. In edit mode the template is immutable, so that step is
 * skipped and the offer's current values pre-fill every field.
 */
@Component({
  selector: 'app-offer-form',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    GenericInput,
    GenericSelect,
    GenericTextarea,
    GenericSwitch,
    GenericButton,
    GenericStepper,
    GenericRadioGroup,
    GenericCard,
    GenericBadge,
    GenericCallout,
    GenericCoinCounter,
    GenericIcon,
    TemplateDetailsComponent,
  ],
  template: `
    <div class="offer-builder-container">
      <!-- Left side: Interactive Stepped Form -->
      <generic-card tone="neutral" padding="md" class="form-card-wrapper">
        <generic-stepper
          [steps]="formSteps()"
          [currentIndex]="activeStepIndex()"
          (stepClick)="onStepClick($event)"
        />

        <form class="tabbed-form" (submit)="onSubmit($event)">
          <!-- Step: Base template (create only) -->
          @if (activeStepId() === 'template') {
            <div class="tab-pane">
              <div class="section-intro">
                <h3>Elegí una plantilla base</h3>
                <p>Cada oferta se arma a partir de una plantilla base de la plataforma.</p>
              </div>

              <generic-radio-group
                name="templateId"
                label="Plantilla base"
                [options]="templateOptions()"
                [value]="templateId()"
                (valueChange)="onTemplateChange($event)"
                [error]="visibleError('templateId', templateIdError())"
              />

              @if (selectedTemplate(); as template) {
                <app-template-details [template]="template" />
              }

              <div class="step-actions">
                <div class="spacer"></div>
                <generic-button
                  type="button"
                  variant="cyan"
                  [disabled]="!templateId()"
                  (click)="goToStep('general')"
                >
                  Siguiente: Información general →
                </generic-button>
              </div>
            </div>
          }

          <!-- Step: General Info -->
          @if (activeStepId() === 'general') {
            <div class="tab-pane">
              <div class="section-intro">
                <h3>Información básica</h3>
                <p>Definí el nombre y la descripción que van a ver los alumnos.</p>
              </div>

              <div class="item-type-row">
                <span class="item-type-label">Tipo de ítem</span>
                <generic-badge [tone]="previewTone()" appearance="solid" size="sm">
                  <generic-icon [name]="previewIcon()" [size]="14" />
                  {{ itemTypeLabel() }}
                </generic-badge>
              </div>

              <generic-input
                label="Nombre de la oferta"
                placeholder="Ej.: Escudo Rúnico de Laboratorio"
                [value]="customName()"
                (valueChange)="onFieldChange('customName', customName, $event)"
                [error]="visibleError('customName', customNameRawError())"
              />

              <generic-textarea
                label="Descripción para los alumnos"
                placeholder="Contá qué hace este ítem cuando un alumno lo compra..."
                [maxLength]="500"
                [showCount]="true"
                [value]="customDescription()"
                (valueChange)="onFieldChange('customDescription', customDescription, $event)"
                [error]="visibleError('customDescription', customDescriptionRawError())"
              />

              <div class="step-actions">
                @if (isEdit()) {
                  <div class="spacer"></div>
                } @else {
                  <generic-button type="button" variant="ghost" (click)="goToStep('template')">
                    ← Volver a la plantilla
                  </generic-button>
                }
                <generic-button type="button" variant="cyan" (click)="goToStep('pricing')">
                  Siguiente: Precio y stock →
                </generic-button>
              </div>
            </div>
          }

          <!-- Step: Pricing & Stock -->
          @if (activeStepId() === 'pricing') {
            <div class="tab-pane">
              <div class="section-intro">
                <h3>Precio y disponibilidad</h3>
                <p>Definí cuántas monedas cuesta, cuánto stock hay y si está activa.</p>
              </div>

              <div class="fields-grid">
                <generic-input
                  label="Precio (monedas)"
                  type="number"
                  placeholder="Ej.: 350"
                  [value]="coinPrice()"
                  (valueChange)="onIntFieldChange('coinPrice', coinPrice, $event)"
                  (keydown)="preventIntegerKey($event)"
                  [error]="visibleError('coinPrice', coinPriceRawError())"
                />

                <generic-input
                  label="Límite de stock"
                  type="number"
                  placeholder="Dejalo vacío para stock ilimitado"
                  [value]="totalStock()"
                  (valueChange)="onIntFieldChange('totalStock', totalStock, $event)"
                  (keydown)="preventIntegerKey($event)"
                  [error]="visibleError('totalStock', totalStockRawError())"
                />
              </div>

              @if (!isEdit() && itemType() !== 'LIFE') {
                <generic-input
                  label="Vigencia después de la compra (días, opcional)"
                  type="number"
                  placeholder="Dejalo vacío para que no venza"
                  [value]="itemValidityDays()"
                  (valueChange)="onIntFieldChange('itemValidityDays', itemValidityDays, $event)"
                  (keydown)="preventIntegerKey($event)"
                  [error]="visibleError('itemValidityDays', itemValidityDaysRawError())"
                />
              }

              @if (isEdit() && initialValue(); as offer) {
                <generic-callout tone="cyan" title="Stock mínimo">
                  <strong>{{ offer.unitsSold }} unidades ya vendidas.</strong>
                  El stock total no puede quedar por debajo de lo ya vendido.
                </generic-callout>
              }

              @if (isEdit()) {
                <div class="status-toggle-card">
                  <generic-switch
                    label="Oferta activa en el catálogo de alumnos"
                    [checked]="active()"
                    (checkedChange)="active.set($event)"
                  />
                  <p class="toggle-desc">
                    Si está inactiva, los alumnos no la ven, pero se conserva en el registro.
                  </p>
                </div>
              }

              <div class="step-actions">
                <generic-button type="button" variant="ghost" (click)="goToStep('general')">
                  ← Volver a la información
                </generic-button>
                <generic-button type="button" variant="cyan" (click)="goToStep('mechanics')">
                  Siguiente: Mecánica →
                </generic-button>
              </div>
            </div>
          }

          <!-- Step: Item Mechanics -->
          @if (activeStepId() === 'mechanics') {
            <div class="tab-pane">
              <div class="section-intro with-badge">
                <div>
                  <h3>Mecánica del ítem ({{ itemTypeLabel() }})</h3>
                  <p>Configurá el efecto en el juego y cuándo se activa.</p>
                </div>
                @if (isEdit()) {
                  <generic-badge tone="neutral" appearance="outline" size="sm">
                    <generic-icon name="lock" [size]="12" />
                    Bloqueado después de publicar
                  </generic-badge>
                }
              </div>

              @switch (itemType()) {
                @case ('SHIELD') {
                  <div class="fields-grid">
                    <generic-input
                      label="Cargas (defensas que otorga)"
                      type="number"
                      placeholder="Ej.: 2"
                      [value]="charges()"
                      (valueChange)="onIntFieldChange('charges', charges, $event)"
                      (keydown)="preventIntegerKey($event)"
                      [error]="visibleError('charges', chargesRawError())"
                      [disabled]="isEdit()"
                    />
                    <generic-select
                      label="Desafíos donde aplica"
                      placeholder="Elegí dónde aplica"
                      [options]="applicableChallengesOptions()"
                      [value]="applicableChallenges()"
                      (valueChange)="
                        onFieldChange('applicableChallenges', applicableChallenges, $event)
                      "
                      [error]="visibleError('applicableChallenges', applicableChallengesRawError())"
                      [disabled]="isEdit()"
                    />
                  </div>
                }

                @case ('BOOST_XP') {
                  <ng-container *ngTemplateOutlet="boostFields" />
                }
                @case ('BOOST_COINS') {
                  <ng-container *ngTemplateOutlet="boostFields" />
                }

                @case ('LIFE') {
                  <generic-input
                    label="Vidas que otorga"
                    type="number"
                    placeholder="Ej.: 1"
                    [value]="livesGranted()"
                    (valueChange)="onIntFieldChange('livesGranted', livesGranted, $event)"
                    (keydown)="preventIntegerKey($event)"
                    [error]="visibleError('livesGranted', livesGrantedRawError())"
                    [disabled]="isEdit()"
                  />
                }
              }

              <ng-template #boostFields>
                <div class="fields-grid">
                  <generic-input
                    label="Multiplicador"
                    type="number"
                    placeholder="Ej.: 1.5"
                    [value]="multiplier()"
                    (valueChange)="onDecimalFieldChange('multiplier', multiplier, $event)"
                    (keydown)="preventDecimalKey($event)"
                    (focusout)="onDecimalFieldBlur(multiplier)"
                    [error]="visibleError('multiplier', multiplierRawError())"
                    [disabled]="isEdit()"
                  />
                  <generic-select
                    label="Modo del potenciador"
                    placeholder="Elegí el modo"
                    [options]="boostModeOptions()"
                    [value]="boostMode()"
                    (valueChange)="onBoostModeChange($event)"
                    [error]="visibleError('boostMode', boostModeRawError())"
                    [disabled]="isEdit()"
                  />
                </div>

                @if (boostMode() === 'TTL') {
                  <generic-input
                    label="Duración en minutos"
                    type="number"
                    placeholder="Ej.: 120"
                    [value]="durationMinutes()"
                    (valueChange)="onIntFieldChange('durationMinutes', durationMinutes, $event)"
                    (keydown)="preventIntegerKey($event)"
                    [error]="visibleError('durationMinutes', durationMinutesRawError())"
                    [disabled]="isEdit()"
                  />
                }

                @if (boostMode() === 'PER_EXAM') {
                  <div class="fields-grid">
                    <generic-input
                      label="Intentos (por examen)"
                      type="number"
                      placeholder="Ej.: 3"
                      [value]="attempts()"
                      (valueChange)="onIntFieldChange('attempts', attempts, $event)"
                      (keydown)="preventIntegerKey($event)"
                      [error]="visibleError('attempts', attemptsRawError())"
                      [disabled]="isEdit()"
                    />
                    <generic-select
                      label="Regla de consumo"
                      placeholder="Elegí la regla de consumo"
                      [options]="consumptionRuleOptions()"
                      [value]="consumptionRule()"
                      (valueChange)="onFieldChange('consumptionRule', consumptionRule, $event)"
                      [error]="visibleError('consumptionRule', consumptionRuleRawError())"
                      [disabled]="isEdit()"
                    />
                  </div>
                }
              </ng-template>

              <div class="step-actions">
                <generic-button type="button" variant="ghost" (click)="goToStep('pricing')">
                  ← Volver a precio y stock
                </generic-button>
                <generic-button type="submit" variant="green">
                  {{ isEdit() ? 'Guardar cambios' : 'Publicar oferta' }}
                </generic-button>
              </div>
            </div>
          }
        </form>
      </generic-card>

      <!-- Right side: Real-Time Preview -->
      <aside class="preview-column">
        <div class="preview-sticky">
          <div class="preview-header">
            <generic-badge tone="magenta" appearance="outline" size="sm">
              VISTA PREVIA
            </generic-badge>
            <h4>Así la ve el alumno</h4>
            <p>Así se va a ver este ítem en la tienda</p>
          </div>

          <generic-card [tone]="previewTone()" padding="md" class="preview-card-item">
            <div class="preview-card-content">
              <div class="card-top-row">
                <div class="item-avatar-box">
                  <generic-icon [name]="previewIcon()" [size]="24" />
                </div>
                <div class="badges-row">
                  <generic-badge [tone]="previewTone()" appearance="solid" size="sm">
                    {{ itemTypeLabel() }}
                  </generic-badge>
                  <generic-badge [tone]="active() ? 'green' : 'red'" appearance="outline" size="sm">
                    {{ active() ? 'Activa' : 'Inactiva' }}
                  </generic-badge>
                </div>
              </div>

              <h3 class="preview-item-title">{{ customName() || 'Oferta sin nombre' }}</h3>
              <p class="preview-item-desc">
                {{
                  customDescription() ||
                    'Escribí una descripción para ver cómo la leen los alumnos...'
                }}
              </p>

              <div class="preview-meta-panel">
                <div class="meta-item">
                  <span class="meta-label">Precio</span>
                  <generic-coin-counter [count]="parsedCoinPrice()" size="sm" />
                </div>
                <div class="meta-item">
                  <span class="meta-label">Stock</span>
                  <span class="meta-val">
                    {{ totalStock() ? totalStock() + ' disponibles' : 'Ilimitado' }}
                  </span>
                </div>
              </div>

              @if (previewEffectSummary(); as effect) {
                <div class="effect-summary-box">
                  <generic-icon name="star" [size]="14" />
                  <span class="effect-text">{{ effect }}</span>
                </div>
              }

              <div class="preview-footer-action">
                <generic-button variant="cyan" size="sm" [disabled]="true">
                  Comprar por {{ parsedCoinPrice() }} monedas
                </generic-button>
              </div>
            </div>
          </generic-card>
        </div>
      </aside>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        font-family: var(--font-arcade), sans-serif;
      }
      .offer-builder-container {
        display: grid;
        grid-template-columns: 1fr;
        gap: 1.5rem;
      }
      @media (min-width: 1024px) {
        .offer-builder-container {
          grid-template-columns: 1fr 340px;
        }
      }
      .form-card-wrapper {
        display: block;
      }
      .tabbed-form {
        margin-top: 1.25rem;
      }
      .tab-pane {
        display: grid;
        gap: 1.25rem;
      }
      .section-intro h3 {
        margin: 0;
        font-size: 1.1rem;
        font-weight: 700;
        color: var(--text-primary);
      }
      .section-intro p {
        margin: 0.25rem 0 0;
        font-size: 0.85rem;
        color: var(--text-muted);
      }
      .section-intro.with-badge {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
      }
      .item-type-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }
      .item-type-label {
        font-size: 0.85rem;
        color: var(--text-muted);
      }
      .fields-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 1rem;
      }
      @media (min-width: 640px) {
        .fields-grid {
          grid-template-columns: 1fr 1fr;
        }
      }
      .status-toggle-card {
        background: var(--bg-surface-alt);
        border: 1px solid var(--border-subtle);
        border-radius: 4px;
        padding: 1rem;
      }
      .toggle-desc {
        margin: 0.35rem 0 0;
        font-size: 0.8rem;
        color: var(--text-muted);
      }
      .step-actions {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding-top: 1rem;
        border-top: 1px solid var(--border-subtle);
        margin-top: 0.5rem;
      }
      .spacer {
        flex: 1;
      }
      .preview-column {
        position: relative;
      }
      .preview-sticky {
        position: sticky;
        top: 1.5rem;
        display: grid;
        gap: 1rem;
      }
      .preview-header h4 {
        margin: 0.25rem 0 0;
        font-size: 1rem;
        font-weight: 700;
        color: var(--text-primary);
      }
      .preview-header p {
        margin: 0.125rem 0 0;
        font-size: 0.8rem;
        color: var(--text-muted);
      }
      .preview-card-content {
        display: flex;
        flex-direction: column;
        gap: 0.875rem;
      }
      .card-top-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .item-avatar-box {
        width: 2.75rem;
        height: 2.75rem;
        border-radius: 4px;
        background: var(--bg-surface-alt);
        border: 1px solid var(--border-subtle);
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .badges-row {
        display: flex;
        gap: 0.375rem;
      }
      .preview-item-title {
        margin: 0;
        font-size: 1.05rem;
        font-weight: 700;
        color: var(--text-primary);
      }
      .preview-item-desc {
        margin: 0;
        font-size: 0.85rem;
        color: var(--text-muted);
        line-height: 1.4;
        min-height: 2.5rem;
      }
      .preview-meta-panel {
        display: flex;
        justify-content: space-between;
        align-items: center;
        background: var(--bg-surface-alt);
        padding: 0.6rem 0.85rem;
        border-radius: 4px;
        border: 1px solid var(--border-subtle);
      }
      .meta-item {
        display: flex;
        flex-direction: column;
        gap: 0.125rem;
      }
      .meta-label {
        font-size: 0.7rem;
        text-transform: uppercase;
        color: var(--text-muted);
      }
      .meta-val {
        font-size: 0.85rem;
        font-weight: 600;
        color: var(--text-primary);
      }
      .effect-summary-box {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        background: color-mix(in srgb, var(--accent-primary) 12%, transparent);
        border: 1px solid var(--border-subtle);
        color: var(--accent-primary);
        padding: 0.5rem 0.75rem;
        border-radius: 4px;
        font-size: 0.8rem;
        font-weight: 600;
      }
      .preview-footer-action {
        display: flex;
        justify-content: flex-end;
        padding-top: 0.5rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferFormComponent {
  readonly mode = input<'create' | 'edit'>('create');
  readonly initialValue = input<CourseCatalogManageOffer | undefined>(undefined);
  /** Base templates to curate from; only used in create mode (US-945). */
  readonly templates = input<BaseTemplate[]>([]);
  /** Field errors mapped from the backend's last problem+json response. */
  readonly serverErrors = input<Record<string, string>>({});
  readonly formSubmit = output<CatalogOfferPublishRequest | CatalogOfferUpdateRequest>();

  readonly isEdit = computed(() => this.mode() === 'edit');

  readonly stepIds = computed<readonly string[]>(() =>
    this.isEdit() ? EDIT_STEP_IDS : CREATE_STEP_IDS,
  );
  readonly activeStepId = signal<string>('general');
  readonly activeStepIndex = computed(() =>
    Math.max(this.stepIds().indexOf(this.activeStepId()), 0),
  );

  readonly formSteps = computed<GenericStep[]>(() => {
    const labels: Record<string, string> = {
      template: 'Plantilla',
      general: 'Información general',
      pricing: 'Precio y stock',
      mechanics: 'Mecánica',
    };
    const errored = this.stepsWithErrors();
    return this.stepIds().map(id => ({
      id,
      label: errored.has(id) && this.submitAttempted() ? `${labels[id]} *` : labels[id],
    }));
  });

  readonly applicableChallengesOptions = computed<GenericSelectOption[]>(() => {
    const allowed = this.paramFor('applicableChallenges')?.allowedValues;
    return allowed
      ? APPLICABLE_CHALLENGES_OPTIONS.filter(option => allowed.includes(option.value))
      : APPLICABLE_CHALLENGES_OPTIONS;
  });
  readonly boostModeOptions = computed<GenericSelectOption[]>(() => {
    const allowed = this.paramFor('boostMode')?.allowedValues;
    return allowed
      ? BOOST_MODE_OPTIONS.filter(option => allowed.includes(option.value))
      : BOOST_MODE_OPTIONS;
  });
  readonly consumptionRuleOptions = computed<GenericSelectOption[]>(() => {
    const allowed = this.paramFor('consumptionRule')?.allowedValues;
    return allowed
      ? CONSUMPTION_RULE_OPTIONS.filter(option => allowed.includes(option.value))
      : CONSUMPTION_RULE_OPTIONS;
  });

  readonly templateOptions = computed<GenericRadioOption[]>(() =>
    this.templates().map(template => ({
      value: template.templateId,
      label: template.name,
      description: template.description,
    })),
  );
  readonly selectedTemplate = computed<BaseTemplate | undefined>(() =>
    this.templates().find(template => template.templateId === this.templateId()),
  );

  readonly templateId = signal('');
  readonly itemType = signal<ItemType>('SHIELD');
  readonly customName = signal('');
  readonly customDescription = signal('');
  readonly coinPrice = signal('');
  readonly totalStock = signal('');
  readonly itemValidityDays = signal('');
  readonly active = signal(true);

  readonly charges = signal('');
  readonly applicableChallenges = signal('');
  readonly multiplier = signal('');
  readonly boostMode = signal('');
  readonly durationMinutes = signal('');
  readonly attempts = signal('');
  readonly consumptionRule = signal('');
  readonly livesGranted = signal('');

  readonly touchedFields = signal<ReadonlySet<string>>(new Set());
  readonly submitAttempted = signal(false);

  readonly isBoost = computed(
    () => this.itemType() === 'BOOST_XP' || this.itemType() === 'BOOST_COINS',
  );

  readonly previewTone = computed<ArcadeTone>(() => ITEM_TONE[this.itemType()] ?? 'neutral');
  readonly previewIcon = computed<GenericIconName>(() => ITEM_ICON[this.itemType()] ?? 'chest');
  readonly itemTypeLabel = computed(() => describeItemType(this.itemType()));

  readonly parsedCoinPrice = computed(() => {
    const val = Number(this.coinPrice());
    return Number.isFinite(val) && val > 0 ? val : 0;
  });

  readonly previewEffectSummary = computed(() => {
    switch (this.itemType()) {
      case 'SHIELD': {
        const c = this.charges().trim() || '1';
        return `Absorbe hasta ${c} fallo(s) de pruebas`;
      }
      case 'BOOST_XP':
      case 'BOOST_COINS': {
        const m = withOneDecimal(this.multiplier().trim() || '1');
        let mode = '';
        if (this.boostMode() === 'TTL') {
          mode = ` (${this.durationMinutes().trim() || '?'} min)`;
        } else if (this.boostMode() === 'PER_EXAM') {
          mode = ` (${this.attempts().trim() || '?'} intentos)`;
        }
        const label = this.itemType() === 'BOOST_XP' ? 'XP' : 'monedas';
        return `Multiplicador de ${label} x${m}${mode}`;
      }
      case 'LIFE': {
        const l = this.livesGranted().trim() || '1';
        return `Restaura +${l} vida(s) del curso`;
      }
      default:
        return '';
    }
  });

  // --- Raw (client-side) validation, independent of touched/submitted state ---

  readonly templateIdError = computed(() =>
    !this.isEdit() && !this.templateId() ? 'Elegí una plantilla base para continuar.' : '',
  );

  readonly customNameRawError = computed(() => {
    const value = this.customName().trim();
    if (!value) return 'El nombre es obligatorio.';
    if (value.length > 150) return 'El nombre puede tener hasta 150 caracteres.';
    return '';
  });

  readonly customDescriptionRawError = computed(() =>
    this.customDescription().length > 500 ? 'La descripción puede tener hasta 500 caracteres.' : '',
  );

  readonly coinPriceRawError = computed(() => {
    const raw = this.coinPrice().trim();
    if (!raw) return 'El precio es obligatorio.';
    const value = Number(raw);
    return Number.isInteger(value) && value > 0
      ? ''
      : 'El precio tiene que ser un número entero positivo.';
  });

  readonly totalStockRawError = computed(() => {
    const raw = this.totalStock().trim();
    if (!raw) return '';
    const value = Number(raw);
    if (!Number.isInteger(value) || value <= 0)
      return 'El stock tiene que ser un número entero positivo.';
    const unitsSold = this.initialValue()?.unitsSold;
    if (this.isEdit() && unitsSold !== undefined && value < unitsSold) {
      return `El stock no puede ser menor que las ${unitsSold} unidades ya vendidas.`;
    }
    return '';
  });

  readonly itemValidityDaysRawError = computed(() => {
    if (this.itemType() === 'LIFE') return '';
    const raw = this.itemValidityDays().trim();
    if (!raw) return '';
    const value = Number(raw);
    return Number.isInteger(value) && value > 0
      ? ''
      : 'La vigencia tiene que ser una cantidad entera y positiva de días.';
  });

  readonly chargesRawError = computed(() => {
    if (this.isEdit() || this.itemType() !== 'SHIELD') return '';
    const raw = this.charges().trim();
    if (!raw) return 'Las cargas son obligatorias.';
    const value = Number(raw);
    const min = this.paramFor('charges')?.minValue ?? 1;
    return Number.isInteger(value) && value >= min
      ? ''
      : `Las cargas tienen que ser un número entero de al menos ${min}.`;
  });

  readonly applicableChallengesRawError = computed(() => {
    if (this.isEdit() || this.itemType() !== 'SHIELD') return '';
    return this.applicableChallenges() ? '' : 'Elegí dónde aplica.';
  });

  readonly multiplierRawError = computed(() => {
    if (this.isEdit() || !this.isBoost()) return '';
    const raw = this.multiplier().trim();
    if (!raw) return 'El multiplicador es obligatorio.';
    const value = Number(raw);
    // The template minValue is inclusive (tpi-market: "lowest accepted value", x1.10).
    const min = this.paramFor('multiplier')?.minValue;
    if (min === undefined) {
      return Number.isFinite(value) && value > 0
        ? ''
        : 'El multiplicador tiene que ser mayor que 0.';
    }
    return Number.isFinite(value) && value >= min
      ? ''
      : `El multiplicador tiene que ser de al menos ${withOneDecimal(String(min))}.`;
  });

  readonly boostModeRawError = computed(() => {
    if (this.isEdit() || !this.isBoost()) return '';
    return this.boostMode() ? '' : 'Elegí el modo del potenciador.';
  });

  readonly durationMinutesRawError = computed(() => {
    if (this.isEdit() || !this.isBoost() || this.boostMode() !== 'TTL') return '';
    const raw = this.durationMinutes().trim();
    if (!raw) return 'La duración es obligatoria.';
    const value = Number(raw);
    return Number.isInteger(value) && value > 0
      ? ''
      : 'La duración tiene que ser un número entero positivo.';
  });

  readonly attemptsRawError = computed(() => {
    if (this.isEdit() || !this.isBoost() || this.boostMode() !== 'PER_EXAM') return '';
    const raw = this.attempts().trim();
    if (!raw) return 'Los intentos son obligatorios.';
    const value = Number(raw);
    return Number.isInteger(value) && value > 0
      ? ''
      : 'Los intentos tienen que ser un número entero positivo.';
  });

  readonly consumptionRuleRawError = computed(() => {
    if (this.isEdit() || !this.isBoost() || this.boostMode() !== 'PER_EXAM') return '';
    return this.consumptionRule() ? '' : 'Elegí la regla de consumo.';
  });

  readonly livesGrantedRawError = computed(() => {
    if (this.isEdit() || this.itemType() !== 'LIFE') return '';
    const raw = this.livesGranted().trim();
    if (!raw) return 'Las vidas son obligatorias.';
    const value = Number(raw);
    return Number.isInteger(value) && value > 0
      ? ''
      : 'Las vidas tienen que ser un número entero positivo.';
  });

  readonly isValid = computed(
    () =>
      !this.templateIdError() &&
      !this.customNameRawError() &&
      !this.customDescriptionRawError() &&
      !this.coinPriceRawError() &&
      !this.totalStockRawError() &&
      !this.itemValidityDaysRawError() &&
      !this.chargesRawError() &&
      !this.applicableChallengesRawError() &&
      !this.multiplierRawError() &&
      !this.boostModeRawError() &&
      !this.durationMinutesRawError() &&
      !this.attemptsRawError() &&
      !this.consumptionRuleRawError() &&
      !this.livesGrantedRawError(),
  );

  /** Which step each field's raw validation belongs to, used to jump on submit. */
  private readonly fieldStep: Record<string, string> = {
    templateId: 'template',
    customName: 'general',
    customDescription: 'general',
    coinPrice: 'pricing',
    totalStock: 'pricing',
    itemValidityDays: 'pricing',
    charges: 'mechanics',
    applicableChallenges: 'mechanics',
    multiplier: 'mechanics',
    boostMode: 'mechanics',
    durationMinutes: 'mechanics',
    attempts: 'mechanics',
    consumptionRule: 'mechanics',
    livesGranted: 'mechanics',
  };

  readonly stepsWithErrors = computed<ReadonlySet<string>>(() => {
    const rawErrors: Record<string, string> = {
      templateId: this.templateIdError(),
      customName: this.customNameRawError(),
      customDescription: this.customDescriptionRawError(),
      coinPrice: this.coinPriceRawError(),
      totalStock: this.totalStockRawError(),
      itemValidityDays: this.itemValidityDaysRawError(),
      charges: this.chargesRawError(),
      applicableChallenges: this.applicableChallengesRawError(),
      multiplier: this.multiplierRawError(),
      boostMode: this.boostModeRawError(),
      durationMinutes: this.durationMinutesRawError(),
      attempts: this.attemptsRawError(),
      consumptionRule: this.consumptionRuleRawError(),
      livesGranted: this.livesGrantedRawError(),
    };
    const steps = new Set<string>();
    for (const [field, error] of Object.entries(rawErrors)) {
      if (error) steps.add(this.fieldStep[field]);
    }
    return steps;
  });

  constructor() {
    effect(() => {
      const offer = this.initialValue();
      if (!offer) return;
      untracked(() => this.applyInitialValue(offer));
    });

    // Create mode starts at the template step; edit mode has none (see EDIT_STEP_IDS).
    effect(() => {
      const isEdit = this.isEdit();
      untracked(() => {
        if (!isEdit && this.activeStepId() === 'general') {
          this.activeStepId.set('template');
        }
      });
    });
  }

  /** Shows a field's error only once it has been touched or a submit was attempted. */
  visibleError(field: string, rawError: string): string {
    const serverError = this.serverErrors()[field];
    if (this.submitAttempted() || this.touchedFields().has(field)) {
      return rawError || serverError || '';
    }
    return serverError ?? '';
  }

  private touch(field: string): void {
    if (this.touchedFields().has(field)) return;
    this.touchedFields.update(set => new Set(set).add(field));
  }

  onFieldChange(field: string, target: WritableSignal<string>, value: string): void {
    this.touch(field);
    target.set(value);
  }

  /** Keeps digits and a single `.` so a decimal typed into an integer field surfaces
   *  as a validation error instead of being silently rounded away (e.g. `2.5` -> `25`). */
  onIntFieldChange(field: string, target: WritableSignal<string>, value: string): void {
    this.touch(field);
    target.set(value.replace(/-/g, '').replace(/[^0-9.]/g, ''));
  }

  onDecimalFieldChange(field: string, target: WritableSignal<string>, value: string): void {
    this.touch(field);
    let clean = value
      .replace(/-/g, '')
      .replace(/[^0-9.,]/g, '')
      .replace(',', '.');
    const parts = clean.split('.');
    if (parts.length > 2) {
      clean = parts[0] + '.' + parts.slice(1).join('');
    }
    target.set(clean);
  }

  /** On leaving a decimal field, shows it with at least one decimal ("2" → "2.0"). */
  onDecimalFieldBlur(target: WritableSignal<string>): void {
    target.set(withOneDecimal(target()));
  }

  preventIntegerKey(event: KeyboardEvent): void {
    if (['-', 'Minus', 'e', 'E', '+', '.'].includes(event.key)) {
      event.preventDefault();
    }
  }

  preventDecimalKey(event: KeyboardEvent): void {
    if (['-', 'Minus', 'e', 'E', '+'].includes(event.key)) {
      event.preventDefault();
    }
  }

  onTemplateChange(templateId: string | undefined): void {
    this.touch('templateId');
    this.templateId.set(templateId ?? '');
    const template = this.templates().find(t => t.templateId === templateId);
    if (!template) return;

    this.itemType.set(template.itemType);
    this.coinPrice.set(String(template.defaultCoinPrice));
    this.applyDefaultConfiguration(template);
  }

  /**
   * Seeds the mechanics fields from the template defaults. The branch is taken
   * from the template item type, not from the configuration: the backend sends
   * `defaultConfiguration` without an `itemType` discriminator and fills every
   * field that does not apply with `null`.
   *
   * @param template base template the professor just picked
   */
  private applyDefaultConfiguration(template: BaseTemplate): void {
    const config = template.defaultConfiguration;

    switch (template.itemType) {
      case 'SHIELD':
        this.charges.set(toFieldValue(config.charges));
        this.applicableChallenges.set(toFieldValue(config.applicableChallenges));
        break;
      case 'LIFE':
        this.livesGranted.set(toFieldValue(config.livesGranted));
        break;
      case 'BOOST_XP':
      case 'BOOST_COINS':
        this.multiplier.set(withOneDecimal(toFieldValue(config.multiplier)));
        this.boostMode.set(toFieldValue(config.boostMode));
        this.durationMinutes.set(toFieldValue(config.durationMinutes));
        this.attempts.set(toFieldValue(config.attempts));
        this.consumptionRule.set(toFieldValue(config.consumptionRule));
        break;
    }
  }

  onBoostModeChange(mode: string): void {
    this.touch('boostMode');
    this.boostMode.set(mode);
    if (mode === 'TTL') {
      this.attempts.set('');
      this.consumptionRule.set('');
    } else if (mode === 'PER_EXAM') {
      this.durationMinutes.set('');
    }
  }

  goToStep(stepId: string): void {
    this.activeStepId.set(stepId);
  }

  onStepClick(event: { step: GenericStep; index: number }): void {
    this.activeStepId.set(event.step.id);
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    this.submitAttempted.set(true);

    if (!this.isValid()) {
      const firstErroredStep = this.stepIds().find(id => this.stepsWithErrors().has(id));
      if (firstErroredStep) {
        this.activeStepId.set(firstErroredStep);
      }
      return;
    }

    this.formSubmit.emit(this.isEdit() ? this.buildUpdateRequest() : this.buildPublishRequest());
  }

  private paramFor(name: string): TemplateParameter | undefined {
    return this.selectedTemplate()?.parameters.find(param => param.name === name);
  }

  private applyInitialValue(offer: CourseCatalogManageOffer): void {
    this.templateId.set(offer.templateId);
    this.itemType.set(offer.itemType);
    this.customName.set(offer.customName);
    this.customDescription.set(offer.customDescription ?? '');
    this.coinPrice.set(String(offer.coinPrice));
    this.totalStock.set(offer.totalStock !== undefined ? String(offer.totalStock) : '');
    this.itemValidityDays.set(
      offer.itemValidityDays !== undefined ? String(offer.itemValidityDays) : '',
    );
    this.active.set(offer.active);

    const config = offer.configuration;
    if (config.itemType === 'SHIELD') {
      this.charges.set(String(config.charges));
      this.applicableChallenges.set(config.applicableChallenges);
    } else if (config.itemType === 'LIFE') {
      this.livesGranted.set(String(config.livesGranted));
    } else {
      this.multiplier.set(withOneDecimal(String(config.multiplier)));
      this.boostMode.set(config.boostMode);
      this.durationMinutes.set(
        config.durationMinutes !== undefined ? String(config.durationMinutes) : '',
      );
      this.attempts.set(config.attempts !== undefined ? String(config.attempts) : '');
      this.consumptionRule.set(config.consumptionRule ?? '');
    }
  }

  buildConfiguration(): CatalogOfferConfiguration {
    const itemType = this.itemType();
    switch (itemType) {
      case 'SHIELD':
        return {
          itemType,
          charges: Number(this.charges()),
          applicableChallenges:
            this.applicableChallenges() as ShieldConfiguration['applicableChallenges'],
        };
      case 'LIFE':
        return { itemType, livesGranted: Number(this.livesGranted()) };
      case 'BOOST_XP':
      case 'BOOST_COINS': {
        const mode = this.boostMode() as BoostConfiguration['boostMode'];
        return {
          itemType,
          multiplier: Number(this.multiplier()),
          boostMode: mode,
          durationMinutes:
            mode === 'TTL' && this.durationMinutes().trim()
              ? Number(this.durationMinutes())
              : undefined,
          attempts:
            mode === 'PER_EXAM' && this.attempts().trim() ? Number(this.attempts()) : undefined,
          consumptionRule:
            mode === 'PER_EXAM'
              ? (this.consumptionRule() as BoostConfiguration['consumptionRule'])
              : undefined,
        };
      }
    }
  }

  buildPublishRequest(): CatalogOfferPublishRequest {
    return {
      templateId: this.templateId(),
      itemType: this.itemType(),
      customName: this.customName().trim(),
      customDescription: this.customDescription().trim() || undefined,
      coinPrice: Number(this.coinPrice()),
      totalStock: this.totalStock().trim() ? Number(this.totalStock()) : undefined,
      // Hidden for LIFE, but a value typed under another template stays in the
      // signal; tpi-market rejects any validity for lives, so it is never sent.
      itemValidityDays:
        this.itemType() !== 'LIFE' && this.itemValidityDays().trim()
          ? Number(this.itemValidityDays())
          : undefined,
      configuration: this.buildConfiguration(),
    };
  }

  buildUpdateRequest(): CatalogOfferUpdateRequest {
    const raw = this.totalStock().trim();
    return {
      customName: this.customName().trim(),
      // "" clears the description on the backend; `undefined` would leave it unchanged.
      customDescription: this.customDescription().trim(),
      coinPrice: Number(this.coinPrice()),
      ...(raw ? { totalStock: Number(raw), unlimitedStock: false } : { unlimitedStock: true }),
      active: this.active(),
    };
  }
}
