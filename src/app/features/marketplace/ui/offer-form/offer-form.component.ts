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
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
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

import { I18nPort, TPipe } from '../../../../core/i18n';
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
import {
  isLegacyOfferPrice,
  isOfferPriceText,
  MAX_OFFER_COIN_PRICE,
} from '../../data-access/offer-price';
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

const APPLICABLE_CHALLENGES_VALUES = ['ALL', 'THEORETICAL_ONLY', 'PRACTICAL_ONLY', 'NO_EXAMS'];
const BOOST_MODE_VALUES = ['TTL', 'PER_EXAM'];
const CONSUMPTION_RULE_VALUES = ['ALWAYS_CONSUME', 'CONSUME_ON_PASS_ONLY'];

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

/** Mirrors tpi-market: an offer name holds 1 to 50 characters, counted as entered. */
const MAX_NAME_LENGTH = 50;
const MINUTES_PER_DAY = 24 * 60;
/** Ten years; keeps `days * MINUTES_PER_DAY` far below tpi-market's Integer TTL limit. */
const MAX_PUBLICATION_DAYS = 3650;
/** Mirrors tpi-market: a finite stock is a whole number from 1 to 500. */
const MAX_TOTAL_STOCK = 500;
/** Digits the stock field takes: as many as MAX_TOTAL_STOCK has. */
const MAX_STOCK_DIGITS = String(MAX_TOTAL_STOCK).length;
/** The only text a finite stock may hold: plain digits, at most MAX_STOCK_DIGITS of them. */
const STOCK_PATTERN = new RegExp(`^[0-9]{1,${MAX_STOCK_DIGITS}}$`);

type StepId = 'template' | 'general' | 'pricing' | 'mechanics';

const STEP_IDS: readonly StepId[] = ['template', 'general', 'pricing', 'mechanics'];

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
  i18n: I18nPort,
  id: string,
  name: string,
  description: string | undefined,
  type: ItemType,
  tier: number,
): TemplateCard {
  return {
    id,
    name,
    blurb: description?.trim() ? description : i18n.t(`marketplace.offerForm.blurb.${type}`),
    typeLabel: describeItemType(i18n, type),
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
    TPipe,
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
              <legend class="pane-title">{{ 'marketplace.offerForm.pickTitle' | t }}</legend>
              <p class="pane-sub">{{ 'marketplace.offerForm.pickSub' | t }}</p>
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
              <legend class="pane-title">{{ 'marketplace.offerForm.generalTitle' | t }}</legend>
              <p class="pane-sub">{{ 'marketplace.offerForm.generalSub' | t }}</p>
              <!-- Always rendered so the notice is announced when it fills in. -->
              <p class="sr-only" role="status" aria-live="polite">{{ nameLimitNotice() }}</p>
              <div class="tpi-form-grid">
                <generic-input
                  class="tpi-full"
                  [label]="'marketplace.offerForm.nameLabel' | t"
                  [placeholder]="'marketplace.offerForm.namePlaceholder' | t"
                  [required]="true"
                  [maxlength]="maxNameLength"
                  [value]="customName()"
                  (valueChange)="onFieldChange('customName', customName, $event)"
                  [error]="visibleError('customName', customNameRawError())"
                  [hint]="nameLimitNotice()"
                />
                <generic-textarea
                  class="tpi-full"
                  [label]="'marketplace.offerForm.descriptionLabel' | t"
                  [placeholder]="'marketplace.offerForm.descriptionPlaceholder' | t"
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
              <legend class="pane-title">{{ 'marketplace.offerForm.pricingTitle' | t }}</legend>
              <p class="pane-sub">{{ 'marketplace.offerForm.pricingSub' | t }}</p>
              <div class="tpi-form-grid">
                <div class="price-field">
                  <generic-input
                    #coinPriceInput
                    [label]="'marketplace.offerForm.priceLabel' | t"
                    type="text"
                    inputmode="numeric"
                    [required]="true"
                    [value]="coinPrice()"
                    [hint]="coinPriceError() ? '' : ('marketplace.offerForm.priceHelp' | t)"
                    (keydown)="onCoinPriceKeydown($event)"
                    (paste)="onCoinPricePaste($event)"
                    (beforeinput)="onCoinPriceBeforeInput($event)"
                    (input)="onCoinPriceInput($event)"
                    [error]="coinPriceError()"
                  />
                  <p class="sr-only" role="status" aria-live="polite">
                    {{ coinPriceRejection() }}
                  </p>
                  <p class="note" role="status" aria-live="polite">{{ coinPriceFeedback() }}</p>
                </div>
                <generic-input
                  [label]="'marketplace.offerForm.unitsLabel' | t"
                  type="text"
                  inputmode="numeric"
                  [placeholder]="'marketplace.offerForm.noLimit' | t"
                  [hint]="'marketplace.offerForm.optional' | t"
                  [value]="totalStock()"
                  (valueChange)="onStockChange($event)"
                  (keydown)="onStockKeydown($event)"
                  (paste)="onStockPaste($event)"
                  [error]="stockError()"
                />
                @if (itemType() !== 'LIFE') {
                  <generic-input
                    [label]="'marketplace.offerForm.validityLabel' | t"
                    type="number"
                    [placeholder]="'marketplace.offerForm.noExpiry' | t"
                    [hint]="
                      (isEdit()
                        ? 'marketplace.offerForm.validityLocked'
                        : 'marketplace.offerForm.optional'
                      ) | t
                    "
                    [disabled]="isEdit()"
                    [value]="itemValidityDays()"
                    (valueChange)="onIntFieldChange('itemValidityDays', itemValidityDays, $event)"
                    (keydown)="preventIntegerKey($event)"
                    [error]="visibleError('itemValidityDays', itemValidityDaysRawError())"
                  />
                }
                @if (!isEdit()) {
                  <generic-input
                    [label]="'marketplace.offerForm.publicationDaysLabel' | t"
                    type="number"
                    [placeholder]="'marketplace.offerForm.noEndDate' | t"
                    [hint]="'marketplace.offerForm.optional' | t"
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
                      [label]="'marketplace.offerForm.activeLabel' | t"
                      [hint]="'marketplace.offerForm.activeHint' | t"
                      [checked]="active()"
                      (checkedChange)="active.set($event)"
                    />
                    @if (publicationExpiry(); as expiry) {
                      <p class="note">
                        {{ 'marketplace.offerForm.publishedUntil' | t: { date: expiry } }}
                      </p>
                    }
                    @if (serverErrors()['active']; as activeError) {
                      <p class="toggle-error" role="alert">{{ activeError }}</p>
                    }
                  </div>
                }
              </div>

              @if (isEdit() && initialValue(); as offer) {
                @if (offer.unitsSold > 0) {
                  <generic-callout
                    tone="info"
                    [title]="'marketplace.offerForm.protectedStockTitle' | t"
                  >
                    <strong>
                      {{
                        (offer.unitsSold === 1
                          ? 'marketplace.offerForm.soldOne'
                          : 'marketplace.offerForm.soldMany'
                        ) | t: { n: offer.unitsSold }
                      }}.
                    </strong>
                    {{ 'marketplace.offerForm.protectedStockBody' | t }}
                  </generic-callout>
                }
                @if (isExpired()) {
                  <generic-callout
                    tone="warning"
                    [title]="'marketplace.offerForm.expiredTitle' | t"
                  >
                    {{ 'marketplace.offerForm.expiredBody' | t: { date: publicationExpiry() } }}
                  </generic-callout>
                }
              }
            </fieldset>
          }

          @case ('mechanics') {
            <fieldset class="offer-pane">
              <legend class="pane-title">{{ mechanicsTitle() }}</legend>
              <p class="pane-sub">{{ 'marketplace.offerForm.mechanicsSub' | t }}</p>

              @if (isEdit()) {
                <generic-callout tone="info" [title]="'marketplace.offerForm.lockedTitle' | t">
                  {{ 'marketplace.offerForm.lockedBody' | t }}
                </generic-callout>
                <dl class="summary">
                  @switch (itemType()) {
                    @case ('SHIELD') {
                      <div>
                        <dt>{{ 'marketplace.offerForm.chargesTerm' | t }}</dt>
                        <dd>{{ charges() }}</dd>
                      </div>
                      <div>
                        <dt>{{ 'marketplace.offerForm.whereTerm' | t }}</dt>
                        <dd>{{ applicableChallengesDisplay() }}</dd>
                      </div>
                    }
                    @case ('BOOST_XP') {
                      <div>
                        <dt>{{ 'marketplace.offerForm.xpMultiplierTerm' | t }}</dt>
                        <dd>x{{ multiplier() }}</dd>
                      </div>
                      <div>
                        <dt>{{ 'marketplace.offerForm.modeTerm' | t }}</dt>
                        <dd>{{ boostModeDisplay() }}</dd>
                      </div>
                    }
                    @case ('BOOST_COINS') {
                      <div>
                        <dt>{{ 'marketplace.offerForm.coinsMultiplierTerm' | t }}</dt>
                        <dd>x{{ multiplier() }}</dd>
                      </div>
                      <div>
                        <dt>{{ 'marketplace.offerForm.modeTerm' | t }}</dt>
                        <dd>{{ boostModeDisplay() }}</dd>
                      </div>
                    }
                    @case ('LIFE') {
                      <div>
                        <dt>{{ 'marketplace.offerForm.livesTerm' | t }}</dt>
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
                        [label]="'marketplace.offerForm.chargesTerm' | t"
                        type="number"
                        [hint]="'marketplace.offerForm.chargesHint' | t"
                        [required]="true"
                        [value]="charges()"
                        (valueChange)="onIntFieldChange('charges', charges, $event)"
                        (keydown)="preventIntegerKey($event)"
                        [error]="visibleError('charges', chargesRawError())"
                      />
                      <generic-select
                        [label]="'marketplace.offerForm.whereTerm' | t"
                        [placeholder]="'marketplace.offerForm.wherePlaceholder' | t"
                        [required]="true"
                        [options]="applicableChallengesOptions()"
                        [value]="applicableChallenges()"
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
                        [label]="'marketplace.offerForm.livesTerm' | t"
                        type="number"
                        [hint]="'marketplace.offerForm.livesHint' | t"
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
                          (itemType() === 'BOOST_XP'
                            ? 'marketplace.offerForm.xpMultiplierTerm'
                            : 'marketplace.offerForm.coinsMultiplierTerm'
                          ) | t
                        "
                        type="number"
                        [hint]="
                          itemType() === 'BOOST_XP'
                            ? ('marketplace.offerForm.multiplierHint' | t)
                            : ''
                        "
                        [required]="true"
                        [value]="multiplier()"
                        (valueChange)="onDecimalFieldChange('multiplier', multiplier, $event)"
                        (keydown)="preventDecimalKey($event)"
                        (focusout)="onDecimalFieldBlur(multiplier)"
                        [error]="visibleError('multiplier', multiplierRawError())"
                      />
                      <generic-select
                        [label]="'marketplace.offerForm.boostModeLabel' | t"
                        [placeholder]="'marketplace.offerForm.boostModePlaceholder' | t"
                        [required]="true"
                        [options]="boostModeOptions()"
                        [value]="boostMode()"
                        (valueChange)="onBoostModeChange($event)"
                        [error]="visibleError('boostMode', boostModeRawError())"
                      />
                      @if (boostMode() === 'TTL') {
                        <generic-input
                          [label]="'marketplace.offerForm.durationLabel' | t"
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
                          [label]="'marketplace.offerForm.attemptsLabel' | t"
                          type="number"
                          [required]="true"
                          [value]="attempts()"
                          (valueChange)="onIntFieldChange('attempts', attempts, $event)"
                          (keydown)="preventIntegerKey($event)"
                          [error]="visibleError('attempts', attemptsRawError())"
                        />
                        <generic-select
                          [label]="'marketplace.offerForm.ruleLabel' | t"
                          [placeholder]="'marketplace.offerForm.rulePlaceholder' | t"
                          [required]="true"
                          [options]="consumptionRuleOptions()"
                          [value]="consumptionRule()"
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

      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }

      .tpi-form-grid > * {
        min-width: 0;
      }

      .active-field {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
      }

      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
        border: 0;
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
  private readonly i18n = inject(I18nPort);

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
    formatPublicationExpiry(this.i18n.locale(), this.initialValue()?.publicationExpiresAt),
  );

  readonly activeStepId = signal<StepId>('template');
  readonly activeStepIndex = computed(() => STEP_IDS.indexOf(this.activeStepId()));
  readonly isLastStep = computed(() => this.activeStepIndex() === STEP_IDS.length - 1);

  /** Done steps can be revisited; the ones still ahead are locked until "Siguiente" validates. */
  readonly formSteps = computed<GenericStep[]>(() => {
    this.i18n.lang();
    return STEP_IDS.map((id, index) => ({
      id,
      label: this.stepLabel(index),
      locked: index > this.activeStepIndex(),
    }));
  });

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
    this.i18n.lang();
    const index = this.activeStepIndex();
    return index <= this.firstReachableIndex()
      ? this.i18n.t('marketplace.offerForm.cancel')
      : this.i18n.t('marketplace.offerForm.backTo', {
          step: this.stepLabel(index - 1).toLowerCase(),
        });
  });

  readonly nextLabel = computed(() => {
    this.i18n.lang();
    if (!this.isLastStep()) {
      return this.i18n.t('marketplace.offerForm.nextTo', {
        step: this.stepLabel(this.activeStepIndex() + 1).toLowerCase(),
      });
    }
    if (this.saving()) {
      return this.i18n.t(
        this.isEdit() ? 'marketplace.offerForm.saving' : 'marketplace.offerForm.publishing',
      );
    }
    return this.i18n.t(
      this.isEdit() ? 'marketplace.offerForm.saveChanges' : 'marketplace.offerForm.publish',
    );
  });

  private stepLabel(index: number): string {
    return this.i18n.t(`marketplace.offerForm.step.${STEP_IDS[index]}`);
  }

  /** The radio cards of the type step: every template, or just the type of the offer being edited. */
  readonly cards = computed<TemplateCard[]>(() => {
    this.i18n.lang();
    if (this.isEdit()) {
      const offer = this.initialValue();
      return offer
        ? [
            cardOf(
              this.i18n,
              offer.templateId,
              describeItemType(this.i18n, offer.itemType),
              undefined,
              offer.itemType,
              spriteTier(offer.configuration),
            ),
          ]
        : [];
    }
    return this.templates().map(t =>
      cardOf(this.i18n, t.templateId, t.name, t.description, t.itemType, spriteTier(defaultsOf(t))),
    );
  });

  readonly applicableChallengesOptions = computed(() =>
    this.optionsOf('applicable', APPLICABLE_CHALLENGES_VALUES, 'applicableChallenges'),
  );
  readonly boostModeOptions = computed(() =>
    this.optionsOf('boostMode', BOOST_MODE_VALUES, 'boostMode'),
  );
  readonly consumptionRuleOptions = computed(() =>
    this.optionsOf('consumption', CONSUMPTION_RULE_VALUES, 'consumptionRule'),
  );

  /**
   * The options of a select, in the active language, limited to the values the template allows.
   * @param group the dictionary group holding the labels (`marketplace.offerForm.<group>.<value>`)
   * @param values every value the select knows
   * @param param the template parameter that may restrict them
   * @returns the options to show
   */
  private optionsOf(
    group: string,
    values: readonly string[],
    param: string,
  ): GenericSelectOption[] {
    this.i18n.lang();
    const allowed = this.paramFor(param)?.allowedValues;
    return values
      .filter(value => !allowed || allowed.includes(value))
      .map(value => ({ value, label: this.i18n.t(`marketplace.offerForm.${group}.${value}`) }));
  }

  readonly selectedTemplate = computed<BaseTemplate | undefined>(() =>
    this.templates().find(template => template.templateId === this.templateId()),
  );

  readonly templateId = signal('');
  readonly itemType = signal<ItemType>('SHIELD');
  readonly customName = signal('');
  /** Native cap on the name field, so typing and paste stop at the backend maximum. */
  protected readonly maxNameLength = MAX_NAME_LENGTH;
  readonly customDescription = signal('');
  readonly coinPrice = signal('');
  private readonly coinPriceInput = viewChild<GenericInput>('coinPriceInput');
  readonly coinPriceRejectionCause = linkedSignal({
    source: this.coinPrice,
    computation: (): 'priceSpecialCharacters' | 'priceOverLimit' | null => null,
  });
  readonly legacyCoinPriceIntact = computed(() => {
    const original = this.initialValue()?.coinPrice;
    return this.isEdit() && isLegacyOfferPrice(original) && this.coinPrice() === String(original);
  });
  readonly coinPriceRejection = computed(() => {
    this.i18n.lang();
    const cause = this.coinPriceRejectionCause();
    return cause ? this.i18n.t(`marketplace.offerForm.error.${cause}`) : '';
  });
  readonly coinPriceError = computed(() =>
    [
      this.visibleError('coinPrice', this.coinPriceRawError()) ||
        (this.coinPrice() ? this.coinPriceRawError() : ''),
      this.coinPriceRejection(),
    ]
      .filter(Boolean)
      .join(' '),
  );
  readonly coinPriceFeedback = computed(() => {
    this.i18n.lang();
    if (this.coinPriceRejectionCause()) return '';
    return !this.coinPriceRawError() && Number(this.coinPrice()) === MAX_OFFER_COIN_PRICE
      ? this.i18n.t('marketplace.offerForm.priceMaxReached')
      : '';
  });
  readonly totalStock = signal('');
  /** Why the last keystroke or paste into the stock was refused; cleared on the next value. */
  readonly stockNotice = signal('');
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
    return this.legacyCoinPriceIntact() || isOfferPriceText(this.coinPrice())
      ? Number(this.coinPrice())
      : null;
  });

  readonly previewEffectSummary = computed(() => {
    this.i18n.lang();
    switch (this.itemType()) {
      case 'SHIELD': {
        const c = this.charges().trim() || '1';
        return this.i18n.t('marketplace.offerForm.summaryShield', { n: c });
      }
      case 'BOOST_XP':
      case 'BOOST_COINS': {
        const m = withOneDecimal(this.multiplier().trim() || '1');
        let mode = '';
        if (this.boostMode() === 'TTL') {
          mode = this.i18n.t('marketplace.offerForm.summaryMinutes', {
            n: this.durationMinutes().trim() || '?',
          });
        } else if (this.boostMode() === 'PER_EXAM') {
          mode = this.i18n.t('marketplace.offerForm.summaryAttempts', {
            n: this.attempts().trim() || '?',
          });
        }
        const target = this.i18n.t(
          this.itemType() === 'BOOST_XP'
            ? 'marketplace.offerForm.summaryXp'
            : 'marketplace.offerForm.summaryCoins',
        );
        return this.i18n.t('marketplace.offerForm.summaryBoost', { target, factor: m, mode });
      }
      case 'LIFE': {
        const l = this.livesGranted().trim() || '1';
        return this.i18n.t('marketplace.offerForm.summaryLife', { n: l });
      }
      default:
        return '';
    }
  });

  /** Whether there is something to preview: a type is picked, or the offer already has one. */
  readonly typeChosen = computed(() => this.isEdit() || !!this.templateId());

  readonly mechanicsTitle = computed(() => {
    this.i18n.lang();
    return this.i18n.t(`marketplace.offerForm.mechanicsTitle.${this.itemType()}`);
  });

  /**
   * The form state as the student's card draws it, resolved by the same view the
   * catalog uses so the preview cannot drift from it. Undefined until a type is chosen.
   */
  readonly previewView = computed<CatalogOfferView<number | null> | undefined>(() => {
    this.i18n.lang();
    if (!this.typeChosen()) {
      return undefined;
    }
    const offer = this.initialValue();
    const unitsSold = offer?.unitsSold ?? 0;
    const rawStock = this.totalStock().trim();
    // Only a stock that passed validation is drawn; anything else is flagged, never guessed.
    const stockInvalid = !!rawStock && !!this.totalStockRawError();
    const totalStock = rawStock && !stockInvalid ? Number(rawStock) : undefined;
    const validity = Number(this.itemValidityDays());
    const view = toCatalogOfferView(
      this.i18n,
      {
        id: offer?.id ?? 0,
        courseId: offer?.courseId ?? '',
        templateId: this.templateId(),
        itemType: this.itemType(),
        customName: this.customName().trim() || this.i18n.t('marketplace.offerForm.unnamed'),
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
    if (!stockInvalid) {
      return view;
    }
    const stock = { text: this.i18n.t('marketplace.offerForm.previewStockInvalid'), urgent: true };
    // Swapped by identity: toCatalogOfferView reuses its `stock` object as the stock fact.
    return { ...view, stock, facts: view.facts.map(fact => (fact === view.stock ? stock : fact)) };
  });

  readonly applicableChallengesDisplay = computed(() => {
    this.i18n.lang();
    const val = this.applicableChallenges();
    return val && APPLICABLE_CHALLENGES_VALUES.includes(val)
      ? this.i18n.t(`marketplace.offerForm.applicable.${val}`)
      : val || this.i18n.t('marketplace.offerForm.allChallenges');
  });

  /** Read-only summary of the stored boost mode; shows only real values, never defaults. */
  readonly boostModeDisplay = computed(() => {
    this.i18n.lang();
    if (this.boostMode() === 'TTL') {
      const mins = this.durationMinutes().trim();
      return mins
        ? this.i18n.t('marketplace.offerForm.byTimeMinutes', { minutes: mins })
        : this.i18n.t('marketplace.offerForm.byTime');
    }
    if (this.boostMode() === 'PER_EXAM') {
      const atts = this.attempts().trim();
      const mode = atts
        ? this.i18n.t(
            atts === '1'
              ? 'marketplace.offerForm.perExamAttemptsOne'
              : 'marketplace.offerForm.perExamAttemptsMany',
            { n: atts },
          )
        : this.i18n.t('marketplace.offerForm.perExam');
      const rule = CONSUMPTION_RULE_VALUES.includes(this.consumptionRule())
        ? this.i18n.t(`marketplace.offerForm.consumption.${this.consumptionRule()}`)
        : undefined;
      return rule ? `${mode} · ${rule}` : mode;
    }
    return this.i18n.t('marketplace.offerForm.unspecified');
  });

  // --- Raw (client-side) validation, independent of touched/submitted state ---

  readonly templateIdError = computed(() => {
    this.i18n.lang();
    return !this.isEdit() && !this.templateId()
      ? this.i18n.t('marketplace.offerForm.error.template')
      : '';
  });

  /** Edit mode: the name still matches the loaded offer, so it is neither checked nor sent. */
  readonly nameUnchanged = computed(() => {
    const offer = this.initialValue();
    return this.isEdit() && !!offer && this.customName() === offer.customName;
  });

  readonly customNameRawError = computed(() => {
    this.i18n.lang();
    const value = this.customName();
    if (!value.trim()) return this.i18n.t('marketplace.offerForm.error.nameRequired');
    // A legacy name above the cap stays valid until it is renamed. The length is the
    // entered text's: the trim only happens when the request is built.
    if (!this.nameUnchanged() && value.length > MAX_NAME_LENGTH) {
      return this.i18n.t('marketplace.offerForm.error.nameTooLong', { max: MAX_NAME_LENGTH });
    }
    return '';
  });

  /**
   * Informational, not an error: a valid name of exactly the cap, where the native maxlength
   * silently stops typing and paste, intact or edited. Above the cap there is none: it is either
   * the too-long error or an intact legacy name, which stays exempt.
   */
  readonly nameLimitNotice = computed(() => {
    this.i18n.lang();
    if (this.customName().length !== MAX_NAME_LENGTH || this.customNameRawError()) return '';
    return this.i18n.t('marketplace.offerForm.nameLimitReached', { max: MAX_NAME_LENGTH });
  });

  readonly customDescriptionRawError = computed(() => {
    this.i18n.lang();
    const value = this.customDescription().trim();
    // Required only on create: offers published before it became mandatory may have none.
    if (!value && !this.isEdit())
      return this.i18n.t('marketplace.offerForm.error.descriptionRequired');
    if (value.length > 500) return this.i18n.t('marketplace.offerForm.error.descriptionTooLong');
    return '';
  });

  readonly isGeneralStepValid = computed(
    () => !this.customNameRawError() && !this.customDescriptionRawError(),
  );

  readonly coinPriceRawError = computed(() => {
    this.i18n.lang();
    const raw = this.coinPrice();
    if (!raw) return this.i18n.t('marketplace.offerForm.error.priceRequired');
    return this.legacyCoinPriceIntact() || isOfferPriceText(raw)
      ? ''
      : this.i18n.t('marketplace.offerForm.error.priceRange');
  });

  /**
   * Editing, whether the stock still reads as the loaded offer's. An untouched stock is
   * not sent, so a legacy offer above the cap can keep it while other fields change.
   */
  readonly stockUnchanged = computed(() => {
    const offer = this.initialValue();
    if (!this.isEdit() || !offer) return false;
    const loaded = offer.totalStock !== undefined ? String(offer.totalStock) : '';
    return this.totalStock().trim() === loaded;
  });

  /**
   * The stock field's message: its validation or backend error stays visible, and a refused
   * keystroke or paste adds its reason after it instead of hiding it.
   */
  readonly stockError = computed(() =>
    [this.visibleError('totalStock', this.totalStockRawError()), this.stockNotice()]
      .filter(Boolean)
      .join(' '),
  );

  readonly totalStockRawError = computed(() => {
    this.i18n.lang();
    const raw = this.totalStock().trim();
    if (!raw || this.stockUnchanged()) return '';
    // Checked as text before `Number`: "1e2", "1.5" or "-1" must not pass as a valid number.
    if (!STOCK_PATTERN.test(raw)) return this.i18n.t('marketplace.offerForm.error.stockInvalid');
    const value = Number(raw);
    if (value < 1) return this.i18n.t('marketplace.offerForm.error.stockInvalid');
    if (value > MAX_TOTAL_STOCK) {
      return this.i18n.t('marketplace.offerForm.error.stockMax', { max: MAX_TOTAL_STOCK });
    }
    const unitsSold = this.initialValue()?.unitsSold;
    if (this.isEdit() && unitsSold !== undefined && value < unitsSold) {
      return this.i18n.t('marketplace.offerForm.error.stockBelowSold', { sold: unitsSold });
    }
    return '';
  });

  readonly itemValidityDaysRawError = computed(() => {
    this.i18n.lang();
    if (this.itemType() === 'LIFE') return '';
    const raw = this.itemValidityDays().trim();
    if (!raw) return '';
    const value = Number(raw);
    return Number.isInteger(value) && value > 0
      ? ''
      : this.i18n.t('marketplace.offerForm.error.validityInvalid');
  });

  readonly publicationDaysRawError = computed(() => {
    this.i18n.lang();
    if (this.isEdit()) return '';
    const raw = this.publicationDays().trim();
    if (!raw) return '';
    const value = Number(raw);
    if (!Number.isInteger(value) || value <= 0)
      return this.i18n.t('marketplace.offerForm.error.publicationInvalid');
    return value > MAX_PUBLICATION_DAYS
      ? this.i18n.t('marketplace.offerForm.error.publicationMax', { max: MAX_PUBLICATION_DAYS })
      : '';
  });

  readonly chargesRawError = computed(() => {
    this.i18n.lang();
    if (this.isEdit() || this.itemType() !== 'SHIELD') return '';
    const raw = this.charges().trim();
    if (!raw) return this.i18n.t('marketplace.offerForm.error.chargesRequired');
    const value = Number(raw);
    const min = this.paramFor('charges')?.minValue ?? 1;
    return Number.isInteger(value) && value >= min
      ? ''
      : this.i18n.t('marketplace.offerForm.error.chargesInvalid', { min });
  });

  readonly applicableChallengesRawError = computed(() => {
    this.i18n.lang();
    if (this.isEdit() || this.itemType() !== 'SHIELD') return '';
    return this.applicableChallenges()
      ? ''
      : this.i18n.t('marketplace.offerForm.error.whereRequired');
  });

  readonly multiplierRawError = computed(() => {
    this.i18n.lang();
    if (this.isEdit() || !this.isBoost()) return '';
    const raw = this.multiplier().trim();
    if (!raw) return this.i18n.t('marketplace.offerForm.error.multiplierRequired');
    const value = Number(raw);
    // The template minValue is inclusive (tpi-market: "lowest accepted value", x1.10).
    const min = this.paramFor('multiplier')?.minValue;
    if (min === undefined) {
      return Number.isFinite(value) && value > 0
        ? ''
        : this.i18n.t('marketplace.offerForm.error.multiplierPositive');
    }
    return Number.isFinite(value) && value >= min
      ? ''
      : this.i18n.t('marketplace.offerForm.error.multiplierMin', {
          min: withOneDecimal(String(min)),
        });
  });

  readonly boostModeRawError = computed(() => {
    this.i18n.lang();
    if (this.isEdit() || !this.isBoost()) return '';
    return this.boostMode() ? '' : this.i18n.t('marketplace.offerForm.error.modeRequired');
  });

  readonly durationMinutesRawError = computed(() => {
    this.i18n.lang();
    if (this.isEdit() || !this.isBoost() || this.boostMode() !== 'TTL') return '';
    const raw = this.durationMinutes().trim();
    if (!raw) return this.i18n.t('marketplace.offerForm.error.durationRequired');
    const value = Number(raw);
    return Number.isInteger(value) && value > 0
      ? ''
      : this.i18n.t('marketplace.offerForm.error.durationInvalid');
  });

  readonly attemptsRawError = computed(() => {
    this.i18n.lang();
    if (this.isEdit() || !this.isBoost() || this.boostMode() !== 'PER_EXAM') return '';
    const raw = this.attempts().trim();
    if (!raw) return this.i18n.t('marketplace.offerForm.error.attemptsRequired');
    const value = Number(raw);
    return Number.isInteger(value) && value > 0
      ? ''
      : this.i18n.t('marketplace.offerForm.error.attemptsInvalid');
  });

  readonly consumptionRuleRawError = computed(() => {
    this.i18n.lang();
    if (this.isEdit() || !this.isBoost() || this.boostMode() !== 'PER_EXAM') return '';
    return this.consumptionRule() ? '' : this.i18n.t('marketplace.offerForm.error.ruleRequired');
  });

  readonly livesGrantedRawError = computed(() => {
    this.i18n.lang();
    if (this.isEdit() || this.itemType() !== 'LIFE') return '';
    const raw = this.livesGranted().trim();
    if (!raw) return this.i18n.t('marketplace.offerForm.error.livesRequired');
    const value = Number(raw);
    return Number.isInteger(value) && value > 0
      ? ''
      : this.i18n.t('marketplace.offerForm.error.livesInvalid');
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

  /** Keep the previous text when a whole insertion is rejected; never coerce it into another price. */
  onCoinPriceInput(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    const value = event.target.value;
    const deleting = event instanceof InputEvent && event.inputType.startsWith('delete');
    this.touch('coinPrice');
    if (
      this.canInsertCoinPrice(value) ||
      (deleting && /^[0-9]*$/.test(value) && value.length < this.coinPrice().length)
    ) {
      this.coinPrice.set(value);
      this.coinPriceRejectionCause.set(null);
    } else {
      this.setCoinPriceRejection(value);
    }
    // GenericInput owns a model too: restore both it and the native input after a rejected input
    // event (autofill, IME, drop, or browsers without cancelable beforeinput).
    this.coinPriceInput()?.value.set(this.coinPrice());
    event.target.value = this.coinPrice();
  }

  onCoinPriceKeydown(event: KeyboardEvent): void {
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
    this.rejectCoinPriceInsertion(event, event.key);
  }

  onCoinPricePaste(event: ClipboardEvent): void {
    this.rejectCoinPriceInsertion(event, event.clipboardData?.getData('text') ?? '');
  }

  onCoinPriceBeforeInput(event: Event): void {
    if (
      !(event instanceof InputEvent) ||
      !event.inputType.startsWith('insert') ||
      event.data === null
    )
      return;
    this.rejectCoinPriceInsertion(event, event.data);
  }

  private setCoinPriceRejection(value: string): void {
    this.coinPriceRejectionCause.set(
      /[^0-9]/.test(value) ? 'priceSpecialCharacters' : 'priceOverLimit',
    );
  }

  private canInsertCoinPrice(value: string): boolean {
    return (
      /^[0-9]{0,6}$/.test(value) ||
      (this.isEdit() &&
        isLegacyOfferPrice(this.initialValue()?.coinPrice) &&
        value === String(this.initialValue()?.coinPrice))
    );
  }

  private rejectCoinPriceInsertion(event: Event, inserted: string): void {
    const target = event.target;
    const value = target instanceof HTMLInputElement ? target.value : this.coinPrice();
    const start =
      target instanceof HTMLInputElement ? (target.selectionStart ?? value.length) : value.length;
    const end = target instanceof HTMLInputElement ? (target.selectionEnd ?? start) : start;
    const next = value.slice(0, start) + inserted + value.slice(end);
    if (!this.canInsertCoinPrice(next)) {
      event.preventDefault();
      this.setCoinPriceRejection(next);
    }
  }

  /** Stores the stock exactly as written: a bad value is flagged by validation, never rewritten. */
  onStockChange(value: string): void {
    this.touch('totalStock');
    this.stockNotice.set('');
    this.totalStock.set(value);
  }

  /**
   * Refuses a keystroke that would put a non-digit, or more than MAX_STOCK_DIGITS digits, into
   * the stock, and says why. Editing keys (Backspace, arrows, Tab...) and shortcuts such as Ctrl+V pass.
   */
  onStockKeydown(event: KeyboardEvent): void {
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (!/^[0-9]$/.test(event.key)) {
      this.refuseStockInput(event, 'stockDigitsOnly');
      return;
    }
    if (this.stockAfterInsert(event.target, event.key).length > MAX_STOCK_DIGITS) {
      this.refuseStockInput(event, 'stockMaxDigits');
    }
  }

  /**
   * Rejects a paste whole when the stock it would leave has a non-digit or more than
   * MAX_STOCK_DIGITS digits: the previous value stays and the reason is shown. Nothing is trimmed to fit.
   */
  onStockPaste(event: ClipboardEvent): void {
    const pasted = event.clipboardData?.getData('text') ?? '';
    const next = this.stockAfterInsert(event.target, pasted);
    if (!/^[0-9]*$/.test(next) || next.length > MAX_STOCK_DIGITS) {
      this.refuseStockInput(event, 'stockPasteRejected');
    }
  }

  /** The stock text once `inserted` replaces the input's current selection (or is appended). */
  private stockAfterInsert(target: EventTarget | null, inserted: string): string {
    if (!(target instanceof HTMLInputElement)) {
      return this.totalStock() + inserted;
    }
    const value = target.value;
    const start = target.selectionStart ?? value.length;
    const end = target.selectionEnd ?? start;
    return value.slice(0, start) + inserted + value.slice(end);
  }

  private refuseStockInput(
    event: Event,
    reason: 'stockDigitsOnly' | 'stockMaxDigits' | 'stockPasteRejected',
  ): void {
    event.preventDefault();
    this.stockNotice.set(
      this.i18n.t(`marketplace.offerForm.error.${reason}`, {
        digits: MAX_STOCK_DIGITS,
        max: MAX_TOTAL_STOCK,
      }),
    );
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
      this.stepMessage.set(this.i18n.t('marketplace.offerForm.noType'));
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
      // An untouched name is left out so the backend keeps it (legacy names above 50 too).
      ...(this.nameUnchanged() ? {} : { customName: this.customName().trim() }),
      // "" clears the description on the backend; `undefined` would leave it unchanged.
      customDescription: this.customDescription().trim(),
      ...(this.legacyCoinPriceIntact() ? {} : { coinPrice: Number(this.coinPrice()) }),
      // An untouched stock is left out so the backend keeps it (legacy stocks above 500 too).
      ...(this.stockUnchanged()
        ? {}
        : raw
          ? { totalStock: Number(raw), unlimitedStock: false }
          : { unlimitedStock: true }),
      // Checked against the current time, not `isExpired()`: that computed has no clock
      // dependency, so it would miss a deadline reached while the form stayed open.
      ...(isPublicationExpired(this.initialValue()?.publicationExpiresAt)
        ? {}
        : { active: this.active() }),
    };
  }
}
