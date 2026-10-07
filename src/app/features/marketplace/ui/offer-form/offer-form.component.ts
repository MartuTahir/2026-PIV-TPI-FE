import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  WritableSignal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericInput,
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
import { formatPublicationExpiry, isPublicationExpired } from '../../data-access/offer-publication';
import {
  CatalogOfferView,
  TYPE_KINDS,
  TYPE_TONES,
  spriteTier,
  toCatalogOfferView,
} from '../catalog-offer/catalog-offer-view';
import { OfferPreviewComponent } from '../offer-preview/offer-preview.component';
import {
  TemplateCard,
  TemplatePickerComponent,
} from '../template-picker/template-picker.component';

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

/** What each type does, for a template that comes without a description. */
const TYPE_BLURBS: Record<ItemType, string> = {
  SHIELD: 'Absorbe fallos en desafíos',
  BOOST_XP: 'Multiplica la XP por un tiempo',
  BOOST_COINS: 'Multiplica las monedas ganadas',
  LIFE: 'Devuelve vidas perdidas',
};

const MECHANICS_TITLES: Record<ItemType, string> = {
  SHIELD: 'Mecánica del escudo',
  BOOST_XP: 'Mecánica del potenciador',
  BOOST_COINS: 'Mecánica del potenciador',
  LIFE: 'Mecánica de la vida extra',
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

const MINUTES_PER_DAY = 24 * 60;
/** Ten years; keeps `days * MINUTES_PER_DAY` far below tpi-market's Integer TTL limit. */
const MAX_PUBLICATION_DAYS = 3650;

type StepId = 'template' | 'general' | 'pricing' | 'mechanics';

const STEPS: readonly { readonly id: StepId; readonly label: string }[] = [
  { id: 'template', label: 'Tipo' },
  { id: 'general', label: 'Información' },
  { id: 'pricing', label: 'Precio y stock' },
  { id: 'mechanics', label: 'Mecánica' },
];

const STEP_IDS: readonly StepId[] = STEPS.map(step => step.id);

/** Fields of each step, in the order they appear: validation, focus and server errors follow it. */
const STEP_FIELDS: Record<StepId, readonly string[]> = {
  template: ['templateId'],
  general: ['customName', 'customDescription'],
  pricing: ['coinPrice', 'totalStock', 'itemValidityDays', 'publicationTtlMinutes', 'active'],
  mechanics: [
    'charges',
    'applicableChallenges',
    'multiplier',
    'boostMode',
    'durationMinutes',
    'attempts',
    'consumptionRule',
    'livesGranted',
  ],
};

const NO_TYPE_MESSAGE = 'Elegí un tipo de ítem para seguir.';
const FOCUS_INVALID = '.offer-pane [aria-invalid="true"], .offer-pane input[type="radio"]';
const FOCUS_FIRST = '.offer-pane input:not(:disabled), .offer-pane textarea, .offer-pane select';

/** A template's default configuration as the offer configuration it would publish, to pick its art. */
function defaultsOf(template: BaseTemplate): CatalogOfferConfiguration {
  const config = template.defaultConfiguration;
  switch (template.itemType) {
    case 'SHIELD':
      return { itemType: 'SHIELD', charges: config.charges ?? 1, applicableChallenges: 'ALL' };
    case 'LIFE':
      return { itemType: 'LIFE', livesGranted: config.livesGranted ?? 1 };
    default:
      return {
        itemType: template.itemType,
        multiplier: config.multiplier ?? 1,
        boostMode: 'TTL',
      };
  }
}

/** Radio card of a template (or, editing, of the offer's type) as the type step draws it. */
function cardOf(
  id: string,
  name: string,
  description: string | undefined,
  type: ItemType,
  tier: number,
): TemplateCard {
  return {
    id,
    name,
    blurb: description?.trim() ? description : TYPE_BLURBS[type],
    typeLabel: describeItemType(type),
    tone: TYPE_TONES[type],
    kind: TYPE_KINDS[type],
    tier,
  };
}

/**
 * Four-step wizard (type, information, price and stock, mechanics) with a live
 * student-side card preview, to create and edit course catalog offers.
 * Presentational component: emits typed payloads and holds no HTTP dependencies.
 * In create mode, the professor first picks a base template (US-945); its
 * `templateId`, item type, default price, and default configuration seed the
 * rest of the form. In edit mode the template is immutable: the type step shows
 * it locked, the form opens on the information step and the offer's current
 * values pre-fill every field.
 */
@Component({
  selector: 'app-offer-form',
  standalone: true,
  imports: [
    GenericInput,
    GenericTextarea,
    GenericSelect,
    GenericSwitch,
    GenericButton,
    GenericStepper,
    GenericCallout,
    OfferPreviewComponent,
    TemplatePickerComponent,
  ],
  template: `
    <div class="offer-editor">
      <form class="offer-form tpi-card tpi-studs" novalidate (submit)="onNext($event)">
        <generic-stepper
          [steps]="formSteps()"
          [currentIndex]="activeStepIndex()"
          (stepClick)="onStepClick($event)"
        />

        @switch (activeStepId()) {
          @case ('template') {
            <fieldset class="offer-pane">
              <legend class="pane-title">Elegí qué vas a vender</legend>
              <p class="pane-sub">
                Cada tipo trae su mecánica. Después podés ajustar nombre, precio y efecto.
              </p>
              <app-template-picker
                [cards]="cards()"
                [selectedId]="templateId()"
                [disabled]="isEdit()"
                (templateSelect)="onTemplateChange($event)"
              />
            </fieldset>
          }

          @case ('general') {
            <fieldset class="offer-pane">
              <legend class="pane-title">Cómo la ven tus alumnos</legend>
              <p class="pane-sub">El nombre y la descripción aparecen tal cual en la tienda.</p>
              <div class="tpi-form-grid">
                <generic-input
                  class="tpi-full"
                  label="Nombre de la oferta"
                  placeholder="Por ejemplo: Escudo rúnico de laboratorio"
                  [required]="true"
                  [value]="customName()"
                  (valueChange)="onFieldChange('customName', customName, $event)"
                  [error]="visibleError('customName', customNameRawError())"
                />
                <generic-textarea
                  class="tpi-full"
                  label="Descripción"
                  placeholder="Contá qué hace este ítem cuando un alumno lo compra"
                  [required]="!isEdit()"
                  [rows]="4"
                  [maxLength]="500"
                  [showCount]="true"
                  [value]="customDescription()"
                  (valueChange)="onFieldChange('customDescription', customDescription, $event)"
                  [error]="visibleError('customDescription', customDescriptionRawError())"
                />
              </div>
            </fieldset>
          }

          @case ('pricing') {
            <fieldset class="offer-pane">
              <legend class="pane-title">Precio y disponibilidad</legend>
              <p class="pane-sub">Dejá vacío lo que no quieras limitar.</p>
              <div class="tpi-form-grid">
                <generic-input
                  label="Precio en monedas"
                  type="number"
                  [required]="true"
                  [value]="coinPrice()"
                  (valueChange)="onIntFieldChange('coinPrice', coinPrice, $event)"
                  (keydown)="preventIntegerKey($event)"
                  [error]="visibleError('coinPrice', coinPriceRawError())"
                />
                <generic-input
                  label="Unidades a la venta"
                  type="number"
                  placeholder="Sin límite"
                  hint="Opcional"
                  [value]="totalStock()"
                  (valueChange)="onIntFieldChange('totalStock', totalStock, $event)"
                  (keydown)="preventIntegerKey($event)"
                  [error]="visibleError('totalStock', totalStockRawError())"
                />
                @if (itemType() !== 'LIFE') {
                  <generic-input
                    label="Vigencia después de la compra (días)"
                    type="number"
                    placeholder="No vence"
                    [hint]="isEdit() ? 'No se puede cambiar después de publicar.' : 'Opcional'"
                    [disabled]="isEdit()"
                    [value]="itemValidityDays()"
                    (valueChange)="onIntFieldChange('itemValidityDays', itemValidityDays, $event)"
                    (keydown)="preventIntegerKey($event)"
                    [error]="visibleError('itemValidityDays', itemValidityDaysRawError())"
                  />
                }
                @if (!isEdit()) {
                  <generic-input
                    label="Publicación visible por (días)"
                    type="number"
                    placeholder="Sin fecha de fin"
                    hint="Opcional"
                    [value]="publicationDays()"
                    (valueChange)="
                      onIntFieldChange('publicationTtlMinutes', publicationDays, $event)
                    "
                    (keydown)="preventIntegerKey($event)"
                    [error]="visibleError('publicationTtlMinutes', publicationDaysRawError())"
                  />
                }
                @if (!isExpired()) {
                  <div class="active-field">
                    <generic-switch
                      label="Publicarla activa"
                      hint="Si la apagás, queda guardada pero no aparece en la tienda."
                      [checked]="active()"
                      (checkedChange)="active.set($event)"
                    />
                    @if (publicationExpiry(); as expiry) {
                      <p class="note">Publicada hasta el {{ expiry }}.</p>
                    }
                    @if (serverErrors()['active']; as activeError) {
                      <p class="toggle-error" role="alert">{{ activeError }}</p>
                    }
                  </div>
                }
              </div>

              @if (isEdit() && initialValue(); as offer) {
                @if (offer.unitsSold > 0) {
                  <generic-callout tone="info" title="Stock mínimo protegido">
                    <strong>
                      {{ offer.unitsSold }}
                      {{ offer.unitsSold === 1 ? 'unidad ya vendida' : 'unidades ya vendidas' }}.
                    </strong>
                    El stock total no puede quedar por debajo de lo ya vendido.
                  </generic-callout>
                }
                @if (isExpired()) {
                  <generic-callout tone="warning" title="Publicación vencida">
                    La publicación venció el {{ publicationExpiry() }} y ya no se muestra en la
                    vitrina. Una oferta vencida no puede reactivarse: publicá una oferta nueva.
                    Podés seguir editando el resto de los datos.
                  </generic-callout>
                }
              }
            </fieldset>
          }

          @case ('mechanics') {
            <fieldset class="offer-pane">
              <legend class="pane-title">{{ mechanicsTitle() }}</legend>
              <p class="pane-sub">Qué pasa en el juego cuando el alumno la usa.</p>

              @if (isEdit()) {
                <generic-callout tone="info" title="Mecánica fijada">
                  La mecánica quedó establecida al publicar y no se puede cambiar, para proteger la
                  coherencia de las compras.
                </generic-callout>
                <dl class="summary">
                  @switch (itemType()) {
                    @case ('SHIELD') {
                      <div>
                        <dt>Fallos que absorbe</dt>
                        <dd>{{ charges() }}</dd>
                      </div>
                      <div>
                        <dt>Dónde aplica</dt>
                        <dd>{{ applicableChallengesDisplay() }}</dd>
                      </div>
                    }
                    @case ('BOOST_XP') {
                      <div>
                        <dt>Multiplicador de XP</dt>
                        <dd>x{{ multiplier() }}</dd>
                      </div>
                      <div>
                        <dt>Modo y duración</dt>
                        <dd>{{ boostModeDisplay() }}</dd>
                      </div>
                    }
                    @case ('BOOST_COINS') {
                      <div>
                        <dt>Multiplicador de monedas</dt>
                        <dd>x{{ multiplier() }}</dd>
                      </div>
                      <div>
                        <dt>Modo y duración</dt>
                        <dd>{{ boostModeDisplay() }}</dd>
                      </div>
                    }
                    @case ('LIFE') {
                      <div>
                        <dt>Vidas que recupera</dt>
                        <dd>{{ livesGranted() }}</dd>
                      </div>
                    }
                  }
                </dl>
              } @else {
                <div class="tpi-form-grid">
                  @switch (itemType()) {
                    @case ('SHIELD') {
                      <generic-input
                        label="Fallos que absorbe"
                        type="number"
                        hint="Cada fallo cubierto no descuenta vida."
                        [required]="true"
                        [value]="charges()"
                        (valueChange)="onIntFieldChange('charges', charges, $event)"
                        (keydown)="preventIntegerKey($event)"
                        [error]="visibleError('charges', chargesRawError())"
                      />
                      <generic-select
                        label="Dónde aplica"
                        placeholder="Elegí dónde aplica"
                        [required]="true"
                        [options]="applicableChallengesOptions()"
                        [value]="selectsReady() ? applicableChallenges() : ''"
                        (valueChange)="
                          onFieldChange('applicableChallenges', applicableChallenges, $event)
                        "
                        [error]="
                          visibleError('applicableChallenges', applicableChallengesRawError())
                        "
                      />
                    }
                    @case ('LIFE') {
                      <generic-input
                        label="Vidas que recupera"
                        type="number"
                        hint="Nunca supera el máximo de vidas del curso."
                        [required]="true"
                        [value]="livesGranted()"
                        (valueChange)="onIntFieldChange('livesGranted', livesGranted, $event)"
                        (keydown)="preventIntegerKey($event)"
                        [error]="visibleError('livesGranted', livesGrantedRawError())"
                      />
                    }
                    @default {
                      <generic-input
                        [label]="
                          itemType() === 'BOOST_XP'
                            ? 'Multiplicador de XP'
                            : 'Multiplicador de monedas'
                        "
                        type="number"
                        [hint]="
                          itemType() === 'BOOST_XP' ? 'Por ejemplo 1.5 da 50% más de XP.' : ''
                        "
                        [required]="true"
                        [value]="multiplier()"
                        (valueChange)="onDecimalFieldChange('multiplier', multiplier, $event)"
                        (keydown)="preventDecimalKey($event)"
                        (focusout)="onDecimalFieldBlur(multiplier)"
                        [error]="visibleError('multiplier', multiplierRawError())"
                      />
                      <generic-select
                        label="Modo del potenciador"
                        placeholder="Elegí el modo"
                        [required]="true"
                        [options]="boostModeOptions()"
                        [value]="selectsReady() ? boostMode() : ''"
                        (valueChange)="onBoostModeChange($event)"
                        [error]="visibleError('boostMode', boostModeRawError())"
                      />
                      @if (boostMode() === 'TTL') {
                        <generic-input
                          label="Duración en minutos"
                          type="number"
                          [required]="true"
                          [value]="durationMinutes()"
                          (valueChange)="
                            onIntFieldChange('durationMinutes', durationMinutes, $event)
                          "
                          (keydown)="preventIntegerKey($event)"
                          [error]="visibleError('durationMinutes', durationMinutesRawError())"
                        />
                      }
                      @if (boostMode() === 'PER_EXAM') {
                        <generic-input
                          label="Intentos en los que aplica"
                          type="number"
                          [required]="true"
                          [value]="attempts()"
                          (valueChange)="onIntFieldChange('attempts', attempts, $event)"
                          (keydown)="preventIntegerKey($event)"
                          [error]="visibleError('attempts', attemptsRawError())"
                        />
                        <generic-select
                          label="Regla de consumo"
                          placeholder="Elegí la regla de consumo"
                          [required]="true"
                          [options]="consumptionRuleOptions()"
                          [value]="selectsReady() ? consumptionRule() : ''"
                          (valueChange)="onFieldChange('consumptionRule', consumptionRule, $event)"
                          [error]="visibleError('consumptionRule', consumptionRuleRawError())"
                        />
                      }
                    }
                  }
                </div>
              }
            </fieldset>
          }
        }

        <div class="offer-actions">
          <generic-button type="button" variant="ghost" [disabled]="saving()" (click)="onBack()">
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m12 19-7-7 7-7" />
              <path d="M19 12H5" />
            </svg>
            {{ backLabel() }}
          </generic-button>
          @if (footerError(); as message) {
            <span class="footer-err" role="alert">{{ message }}</span>
          }
          <generic-button
            class="next"
            type="submit"
            [variant]="isLastStep() ? 'success' : 'primary'"
            [disabled]="saving()"
          >
            {{ nextLabel() }}
            @if (!isLastStep()) {
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            }
          </generic-button>
        </div>
      </form>

      <app-offer-preview
        [offer]="previewView()"
        [paused]="!active()"
        [description]="customDescription().trim()"
      />
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }

      .offer-editor {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 21.25rem;
        gap: 1.5rem;
        align-items: start;
      }

      @media (max-width: 61.25rem) {
        .offer-editor {
          grid-template-columns: 1fr;
        }
      }

      .offer-form {
        min-width: 0;
        padding: 0;
        overflow: hidden;
      }

      .icon {
        flex: none;
        width: 1rem;
        height: 1rem;
        fill: none;
        stroke: currentcolor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }

      .offer-pane {
        min-width: 0;
        margin: 0;
        padding: 1.5rem 1.5rem 0.5rem;
        border: 0;
      }

      /* Floated so the legend sits inside the pane instead of on the fieldset border. */
      .pane-title {
        float: left;
        width: 100%;
        padding: 0;
        margin: 0 0 0.375rem;
        color: var(--text-primary);
        font-family: var(--font-retro);
        font-size: var(--fs-h2-px);
        font-weight: 400;
        line-height: 1.5;
      }

      :host-context([data-appearance='sober']) .pane-title {
        font-size: var(--fs-h2);
        font-weight: 700;
        line-height: 1.3;
      }

      .pane-sub {
        clear: both;
        margin: 0.375rem 0 1.25rem;
        font-size: var(--fs-small);
        color: var(--text-muted);
      }

      .tpi-form-grid > * {
        min-width: 0;
      }

      .active-field {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
      }

      .note {
        margin: 0;
        font-size: var(--fs-micro);
        color: var(--text-muted);
      }

      .toggle-error {
        margin: 0;
        font-size: var(--fs-micro);
        font-weight: 600;
        color: var(--urgent);
      }

      .offer-pane generic-callout,
      .summary {
        margin-top: 1rem;
      }

      .summary {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
        gap: 0.75rem;
        margin: 0;
      }

      .summary > div {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        padding: 0.75rem 1rem;
        background: var(--bg-surface-alt);
        border: 1px solid var(--border-subtle);
        border-radius: var(--radius-control);
      }

      .summary dt {
        font-size: var(--fs-micro);
        color: var(--text-muted);
      }

      .summary dd {
        margin: 0;
        font-size: var(--fs-ui);
        font-weight: 600;
        color: var(--text-primary);
      }

      .offer-actions {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 1rem 1.5rem;
        margin-top: 1rem;
        border-top: 1px solid var(--border-subtle);
      }

      .footer-err {
        flex: 1;
        text-align: right;
        font-size: var(--fs-small);
        font-weight: 600;
        color: var(--urgent);
      }

      .next {
        margin-left: auto;
      }

      @media (max-width: 37.5rem) {
        .offer-pane,
        .offer-actions {
          padding-inline: 1rem;
        }

        .offer-actions {
          flex-wrap: wrap;
        }

        .footer-err {
          flex-basis: 100%;
          order: -1;
          text-align: left;
        }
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
  /** A publish or save request is in flight: the final action waits for it. */
  readonly saving = input(false);
  /** The professor left the editor from the first step. */
  readonly cancelled = output<void>();
  /** Create mode: whether the offer should go live, emitted right before `formSubmit`. */
  readonly activeChosen = output<boolean>();
  readonly formSubmit = output<CatalogOfferPublishRequest | CatalogOfferUpdateRequest>();

  readonly isEdit = computed(() => this.mode() === 'edit');

  /**
   * tpi-market rejects `active: true` for an offer whose publication deadline
   * passed, and such an offer still reports `active = true`: the switch is
   * hidden and `active` is left out of the update so other edits still save.
   */
  readonly isExpired = computed(
    () => this.isEdit() && isPublicationExpired(this.initialValue()?.publicationExpiresAt),
  );
  readonly publicationExpiry = computed(() =>
    formatPublicationExpiry(this.initialValue()?.publicationExpiresAt),
  );

  readonly activeStepId = signal<StepId>('template');
  readonly activeStepIndex = computed(() => STEP_IDS.indexOf(this.activeStepId()));
  readonly isLastStep = computed(() => this.activeStepIndex() === STEP_IDS.length - 1);

  /** Done steps can be revisited; the ones still ahead are locked until "Siguiente" validates. */
  readonly formSteps = computed<GenericStep[]>(() =>
    STEPS.map((step, index) => ({
      id: step.id,
      label: step.label,
      locked: index > this.activeStepIndex(),
    })),
  );

  /** Step-level message of the footer: the type step has no field to flag. */
  readonly stepMessage = signal('');
  readonly footerError = computed(
    () =>
      this.stepMessage() ||
      (this.activeStepId() === 'template' ? (this.serverErrors()['templateId'] ?? '') : ''),
  );

  /** Editing opens past the type step, which cannot be changed: nothing to go back to before it. */
  private readonly firstReachableIndex = computed(() => (this.isEdit() ? 1 : 0));

  readonly backLabel = computed(() => {
    const index = this.activeStepIndex();
    return index <= this.firstReachableIndex()
      ? 'Cancelar'
      : `Volver a ${STEPS[index - 1].label.toLowerCase()}`;
  });

  readonly nextLabel = computed(() => {
    if (!this.isLastStep()) {
      return `Siguiente: ${STEPS[this.activeStepIndex() + 1].label.toLowerCase()}`;
    }
    if (this.saving()) {
      return this.isEdit() ? 'Guardando…' : 'Publicando…';
    }
    return this.isEdit() ? 'Guardar cambios' : 'Publicar oferta';
  });

  /** The radio cards of the type step: every template, or just the type of the offer being edited. */
  readonly cards = computed<TemplateCard[]>(() => {
    if (this.isEdit()) {
      const offer = this.initialValue();
      return offer
        ? [
            cardOf(
              offer.templateId,
              describeItemType(offer.itemType),
              undefined,
              offer.itemType,
              spriteTier(offer.configuration),
            ),
          ]
        : [];
    }
    return this.templates().map(t =>
      cardOf(t.templateId, t.name, t.description, t.itemType, spriteTier(defaultsOf(t))),
    );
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
  /** Publication length in days; sent as `publicationTtlMinutes` (create only). */
  readonly publicationDays = signal('');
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

  /** Whether there is something to preview: a type is picked, or the offer already has one. */
  readonly typeChosen = computed(() => this.isEdit() || !!this.templateId());

  readonly mechanicsTitle = computed(() => MECHANICS_TITLES[this.itemType()] ?? 'Mecánica');

  /**
   * The form state as the student's card draws it, resolved by the same view the
   * catalog uses so the preview cannot drift from it. Undefined until a type is chosen.
   */
  readonly previewView = computed<CatalogOfferView | undefined>(() => {
    if (!this.typeChosen()) {
      return undefined;
    }
    const offer = this.initialValue();
    const unitsSold = offer?.unitsSold ?? 0;
    const rawStock = this.totalStock().trim();
    const totalStock = rawStock ? Number(rawStock) : undefined;
    const validity = Number(this.itemValidityDays());
    return toCatalogOfferView(
      {
        id: offer?.id ?? 0,
        courseId: offer?.courseId ?? '',
        templateId: this.templateId(),
        itemType: this.itemType(),
        customName: this.customName().trim() || 'Oferta sin nombre',
        coinPrice: this.parsedCoinPrice(),
        totalStock,
        unitsSold,
        availableStock: totalStock === undefined ? undefined : Math.max(0, totalStock - unitsSold),
        active: true,
        itemValidityDays:
          this.itemType() !== 'LIFE' && Number.isInteger(validity) && validity > 0
            ? validity
            : undefined,
        configuration: this.buildConfiguration(),
        effectSummary: this.previewEffectSummary(),
      },
      'ACTIVE',
    );
  });

  readonly applicableChallengesDisplay = computed(() => {
    const val = this.applicableChallenges();
    const opt = APPLICABLE_CHALLENGES_OPTIONS.find(o => o.value === val);
    return opt?.label ?? (val || 'Todos los desafíos');
  });

  /** Read-only summary of the stored boost mode; shows only real values, never defaults. */
  readonly boostModeDisplay = computed(() => {
    if (this.boostMode() === 'TTL') {
      const mins = this.durationMinutes().trim();
      return mins ? `Por tiempo (${mins} min)` : 'Por tiempo';
    }
    if (this.boostMode() === 'PER_EXAM') {
      const atts = this.attempts().trim();
      const mode = atts ? `Por examen (${atts} intento${atts === '1' ? '' : 's'})` : 'Por examen';
      const rule = CONSUMPTION_RULE_OPTIONS.find(o => o.value === this.consumptionRule())?.label;
      return rule ? `${mode} · ${rule}` : mode;
    }
    return 'No especificado';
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

  readonly customDescriptionRawError = computed(() => {
    const value = this.customDescription().trim();
    // Required only on create: offers published before it became mandatory may have none.
    if (!value && !this.isEdit()) return 'La descripción es obligatoria.';
    if (value.length > 500) return 'La descripción puede tener hasta 500 caracteres.';
    return '';
  });

  readonly isGeneralStepValid = computed(
    () => !this.customNameRawError() && !this.customDescriptionRawError(),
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

  readonly publicationDaysRawError = computed(() => {
    if (this.isEdit()) return '';
    const raw = this.publicationDays().trim();
    if (!raw) return '';
    const value = Number(raw);
    if (!Number.isInteger(value) || value <= 0)
      return 'La duración tiene que ser una cantidad entera y positiva de días.';
    return value > MAX_PUBLICATION_DAYS
      ? `La duración puede ser de hasta ${MAX_PUBLICATION_DAYS} días.`
      : '';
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
      !this.publicationDaysRawError() &&
      !this.chargesRawError() &&
      !this.applicableChallengesRawError() &&
      !this.multiplierRawError() &&
      !this.boostModeRawError() &&
      !this.durationMinutesRawError() &&
      !this.attemptsRawError() &&
      !this.consumptionRuleRawError() &&
      !this.livesGrantedRawError(),
  );

  private readonly rawErrors = computed<Record<string, string>>(() => ({
    templateId: this.templateIdError(),
    customName: this.customNameRawError(),
    customDescription: this.customDescriptionRawError(),
    coinPrice: this.coinPriceRawError(),
    totalStock: this.totalStockRawError(),
    itemValidityDays: this.itemValidityDaysRawError(),
    publicationTtlMinutes: this.publicationDaysRawError(),
    charges: this.chargesRawError(),
    applicableChallenges: this.applicableChallengesRawError(),
    multiplier: this.multiplierRawError(),
    boostMode: this.boostModeRawError(),
    durationMinutes: this.durationMinutesRawError(),
    attempts: this.attemptsRawError(),
    consumptionRule: this.consumptionRuleRawError(),
    livesGranted: this.livesGrantedRawError(),
  }));

  /**
   * The kit's select sets its value before it has drawn its options, so a value known at
   * creation shows as the placeholder. The selects get theirs one render later.
   */
  readonly selectsReady = signal(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  constructor() {
    effect(() => {
      const offer = this.initialValue();
      if (!offer) return;
      untracked(() => this.applyInitialValue(offer));
    });

    // Edit mode opens on the information step: the type is already chosen and cannot change.
    effect(() => {
      const isEdit = this.isEdit();
      untracked(() => {
        if (isEdit && this.activeStepId() === 'template') {
          this.activate('general');
        }
      });
    });

    // A field the backend rejected may live on another step than the one on screen.
    effect(() => {
      const errors = this.serverErrors();
      untracked(() => {
        const step = STEP_IDS.find(id => STEP_FIELDS[id].some(field => errors[field]));
        if (step) {
          this.activate(step);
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
    this.stepMessage.set('');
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

  /** Fields of a step whose current value breaks a rule, in the order they appear. */
  private invalidFields(step: StepId): string[] {
    const errors = this.rawErrors();
    return STEP_FIELDS[step].filter(field => !!errors[field]);
  }

  private activate(step: StepId): void {
    this.stepMessage.set('');
    this.selectsReady.set(false);
    afterNextRender(() => this.selectsReady.set(true), { injector: this.injector });
    this.activeStepId.set(step);
  }

  private focus(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }

  /** Lands on a step whose fields are invalid and makes the problem visible: messages and focus. */
  private reveal(step: StepId): void {
    this.activate(step);
    this.invalidFields(step).forEach(field => this.touch(field));
    if (step === 'template') {
      this.stepMessage.set(NO_TYPE_MESSAGE);
    }
    this.focus(FOCUS_INVALID);
  }

  /**
   * Moves to a step. Going back is always allowed; going ahead stops at the first
   * step in between that is not valid yet, and shows what is wrong with it.
   */
  goToStep(target: StepId): void {
    const to = STEP_IDS.indexOf(target);
    for (let i = this.activeStepIndex(); i < to; i++) {
      if (this.invalidFields(STEP_IDS[i]).length) {
        this.reveal(STEP_IDS[i]);
        return;
      }
    }
    this.activate(target);
  }

  onStepClick(event: { step: GenericStep; index: number }): void {
    this.goToStep(event.step.id as StepId);
  }

  onBack(): void {
    const index = this.activeStepIndex();
    if (index <= this.firstReachableIndex()) {
      this.cancelled.emit();
      return;
    }
    this.activate(STEP_IDS[index - 1]);
  }

  /** "Siguiente" and Enter: validates the step on screen, then moves on or, on the last one, submits. */
  onNext(event: Event): void {
    event.preventDefault();
    if (this.saving()) {
      return;
    }
    const step = this.activeStepId();
    if (this.invalidFields(step).length) {
      this.reveal(step);
      return;
    }
    if (!this.isLastStep()) {
      this.activate(STEP_IDS[this.activeStepIndex() + 1]);
      this.focus(FOCUS_FIRST);
      return;
    }

    this.submitAttempted.set(true);
    const firstInvalid = STEP_IDS.find(id => this.invalidFields(id).length);
    if (firstInvalid) {
      this.reveal(firstInvalid);
      return;
    }
    if (this.isEdit()) {
      this.formSubmit.emit(this.buildUpdateRequest());
      return;
    }
    this.activeChosen.emit(this.active());
    this.formSubmit.emit(this.buildPublishRequest());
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
      publicationTtlMinutes: this.publicationDays().trim()
        ? Number(this.publicationDays()) * MINUTES_PER_DAY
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
      // Checked against the current time, not `isExpired()`: that computed has no clock
      // dependency, so it would miss a deadline reached while the form stayed open.
      ...(isPublicationExpired(this.initialValue()?.publicationExpiresAt)
        ? {}
        : { active: this.active() }),
    };
  }
}
