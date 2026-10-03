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
    GenericCard,
    GenericBadge,
    GenericCallout,
    GenericCoinCounter,
    GenericIcon,
  ],
  template: `
    <div class="offer-builder-container">
      <!-- Left side: Interactive Stepped Form -->
      <generic-card tone="neutral" padding="md" class="form-card-wrapper">
        @if (isEdit() && initialValue(); as offer) {
          <div class="edit-context-banner">
            <div class="context-main">
              <span class="context-pill">Modo Edición · Oferta #{{ offer.id }}</span>
              <h4 class="context-title">{{ offer.customName }}</h4>
            </div>
            <div class="context-badges">
              <generic-badge [tone]="previewTone()" appearance="solid" size="sm">
                <generic-icon [name]="previewIcon()" [size]="12" />
                {{ itemTypeLabel() }}
              </generic-badge>
              @if (offer.unitsSold > 0) {
                <generic-badge tone="cyan" appearance="outline" size="sm">
                  {{ offer.unitsSold }} {{ offer.unitsSold === 1 ? 'vendida' : 'vendidas' }}
                </generic-badge>
              }
            </div>
          </div>
        }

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
                <p>Seleccioná una plantilla para definir la dinámica y el tipo de ítem de la oferta.</p>
              </div>

              <div class="template-selector-container">
                <div class="template-cards-grid" role="radiogroup" aria-label="Plantilla base">
                  @for (template of templates(); track template.templateId) {
                    <button
                      type="button"
                      role="radio"
                      class="template-card"
                      [class.selected]="templateId() === template.templateId"
                      [attr.data-tone]="templateTone(template)"
                      [attr.aria-checked]="templateId() === template.templateId"
                      (click)="onTemplateChange(template.templateId)"
                    >
                      <div class="template-card-top">
                        <span class="template-card-icon-box">
                          <generic-icon [name]="templateIcon(template)" [size]="28" />
                        </span>
                        @if (templateId() === template.templateId) {
                          <span class="template-check-pill" aria-hidden="true">
                            <generic-icon name="check" [size]="12" />
                          </span>
                        }
                      </div>

                      <div class="template-card-body">
                        <span class="template-card-title">{{ template.name }}</span>
                        <generic-badge [tone]="templateTone(template)" appearance="solid" size="sm">
                          {{ describeTemplateType(template.itemType) }}
                        </generic-badge>
                      </div>
                    </button>
                  }
                </div>

                @if (visibleError('templateId', templateIdError()); as error) {
                  <p class="field-error-text" role="alert">{{ error }}</p>
                }
              </div>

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
                <h3>Información de la oferta</h3>
                <p>
                  {{
                    isEdit()
                      ? 'Actualizá el nombre y la descripción con la que los alumnos verán este ítem en la vitrina.'
                      : 'Definí el nombre y la descripción que van a ver los alumnos.'
                  }}
                </p>
              </div>

              <div class="item-type-row">
                <span class="item-type-label">Tipo de ítem:</span>
                <generic-badge [tone]="previewTone()" appearance="solid" size="sm">
                  <generic-icon [name]="previewIcon()" [size]="14" />
                  {{ itemTypeLabel() }}
                </generic-badge>
                @if (isEdit()) {
                  <span class="item-type-locked-hint">(Inmutable tras la publicación)</span>
                }
              </div>

              <generic-input
                label="Nombre de la oferta *"
                placeholder="Ej.: Escudo Rúnico de Laboratorio"
                [value]="customName()"
                (valueChange)="onFieldChange('customName', customName, $event)"
                [error]="visibleError('customName', customNameRawError())"
              />

              <generic-textarea
                label="Descripción para los alumnos *"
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
                @if (offer.unitsSold > 0) {
                  <generic-callout tone="cyan" title="Stock mínimo protegido">
                    <strong>{{ offer.unitsSold }} {{ offer.unitsSold === 1 ? 'unidad ya vendida' : 'unidades ya vendidas' }}.</strong>
                    El stock total no puede quedar por debajo de lo ya vendido.
                  </generic-callout>
                }
              }

              @if (isEdit()) {
                <div class="status-toggle-card">
                  <generic-switch
                    label="Oferta activa en la vitrina de alumnos"
                    [checked]="active()"
                    (checkedChange)="active.set($event)"
                  />
                  <p class="toggle-desc">
                    {{
                      active()
                        ? 'La oferta está visible y disponible para ser comprada por los alumnos.'
                        : 'La oferta está pausada: los alumnos no la verán en el catálogo.'
                    }}
                  </p>
                </div>
              }

              <div class="step-actions">
                <generic-button type="button" variant="ghost" (click)="goToStep('general')">
                  ← Volver a información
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
                  <p>
                    {{
                      isEdit()
                        ? 'Mecánica fijada al publicar la oferta para proteger la coherencia de las compras.'
                        : 'Configurá el efecto en el juego y cuándo se activa.'
                    }}
                  </p>
                </div>
                @if (isEdit()) {
                  <generic-badge tone="neutral" appearance="outline" size="sm">
                    <generic-icon name="lock" [size]="12" />
                    Inmutable tras publicar
                  </generic-badge>
                }
              </div>

              @if (isEdit()) {
                <div class="immutable-mechanics-panel">
                  <div class="immutable-banner">
                    <generic-icon name="lock" [size]="18" />
                    <div class="immutable-banner-text">
                      <strong>Configuración fijada</strong>
                      <span>La mecánica quedó establecida en la creación y no puede alterarse.</span>
                    </div>
                  </div>

                  <div class="immutable-params-grid">
                    @switch (itemType()) {
                      @case ('SHIELD') {
                        <div class="param-summary-card">
                          <span class="param-label">Cargas protectoras</span>
                          <span class="param-value">{{ charges() }} defensas de fallo</span>
                        </div>
                        <div class="param-summary-card">
                          <span class="param-label">Desafíos donde aplica</span>
                          <span class="param-value">{{ applicableChallengesDisplay() }}</span>
                        </div>
                      }
                      @case ('BOOST_XP') {
                        <div class="param-summary-card">
                          <span class="param-label">Multiplicador de XP</span>
                          <span class="param-value">x{{ multiplier() }}</span>
                        </div>
                        <div class="param-summary-card">
                          <span class="param-label">Modo y duración</span>
                          <span class="param-value">{{ boostModeDisplay() }}</span>
                        </div>
                      }
                      @case ('BOOST_COINS') {
                        <div class="param-summary-card">
                          <span class="param-label">Multiplicador de Monedas</span>
                          <span class="param-value">x{{ multiplier() }}</span>
                        </div>
                        <div class="param-summary-card">
                          <span class="param-label">Modo y duración</span>
                          <span class="param-value">{{ boostModeDisplay() }}</span>
                        </div>
                      }
                      @case ('LIFE') {
                        <div class="param-summary-card">
                          <span class="param-label">Vidas que otorga</span>
                          <span class="param-value">+{{ livesGranted() }} vidas</span>
                        </div>
                      }
                    }
                  </div>
                </div>
              } @else {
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
                    />
                    <generic-select
                      label="Modo del potenciador"
                      placeholder="Elegí el modo"
                      [options]="boostModeOptions()"
                      [value]="boostMode()"
                      (valueChange)="onBoostModeChange($event)"
                      [error]="visibleError('boostMode', boostModeRawError())"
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
                      />
                      <generic-select
                        label="Regla de consumo"
                        placeholder="Elegí la regla de consumo"
                        [options]="consumptionRuleOptions()"
                        [value]="consumptionRule()"
                        (valueChange)="onFieldChange('consumptionRule', consumptionRule, $event)"
                        [error]="visibleError('consumptionRule', consumptionRuleRawError())"
                      />
                    </div>
                  }
                </ng-template>
              }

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

      <!-- Right side: Real-Time Preview matching Student Vitrina -->
      <aside class="preview-column">
        <div class="preview-sticky">
          <div class="preview-header">
            <generic-badge tone="gold" appearance="solid" size="sm">
              <span class="badge-content">
                <generic-icon name="chest" [size]="12" />
                VISTA PREVIA EN VIVO
              </span>
            </generic-badge>
            <h4>Así la ve el alumno</h4>
            <p>Así se muestra la tarjeta en la vitrina del mercado</p>
          </div>

          <div
            class="vitrina-card-preview"
            [attr.data-tone]="previewTone()"
            [style.--offer-accent]="previewAccentColor()"
          >
            <div class="offer-art" aria-hidden="true">
              <span class="icon-frame">
                <generic-icon [name]="previewIcon()" [size]="42" />
              </span>
            </div>

            <div class="offer-body">
              <div class="offer-eyebrow">
                <generic-badge [tone]="previewTone()" appearance="solid" size="sm">
                  {{ itemTypeLabel() }}
                </generic-badge>
                <generic-badge
                  class="administrative-status"
                  [tone]="active() ? 'green' : 'red'"
                  appearance="outline"
                  size="sm"
                >
                  {{ active() ? 'Activa' : 'Inactiva' }}
                </generic-badge>
                <span class="stock" [class.stock-empty]="isOutOfStock()">
                  {{ previewStockLabel() }}
                </span>
              </div>

              <h3 class="preview-item-title">{{ customName() || 'Oferta sin nombre' }}</h3>

              <p class="effect">
                <span class="effect-label">Efecto</span>
                {{ previewEffectSummary() || customDescription() || 'Escribí una descripción o configurá la mecánica...' }}
              </p>

              <footer class="offer-footer">
                <generic-coin-counter [count]="parsedCoinPrice()" size="md" />

                <div class="actions">
                  <generic-button
                    class="catalog-action"
                    variant="cyan"
                    size="sm"
                    [disabled]="true"
                  >
                    Comprar
                  </generic-button>
                </div>
              </footer>
            </div>
          </div>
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
          grid-template-columns: 1fr 380px;
        }
      }
      .form-card-wrapper {
        display: block;
      }

      /* Edit Context Banner */
      .edit-context-banner {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.75rem;
        padding: 0.85rem 1rem;
        margin-bottom: 1.25rem;
        background: var(--bg-surface-alt);
        border: 1px solid var(--border-subtle);
        border-left: 4px solid var(--accent-secondary);
        border-radius: 4px;
      }
      .context-main {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
      }
      .context-pill {
        font-size: 0.7rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: var(--accent-secondary);
      }
      .context-title {
        margin: 0;
        font-size: 1.05rem;
        font-weight: 700;
        color: var(--text-primary);
        font-family: var(--font-retro), sans-serif;
      }
      .context-badges {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }

      .tabbed-form {
        margin-top: 1.25rem;
      }
      .tab-pane {
        display: grid;
        gap: 1.25rem;
      }

      /* Template cards grid */
      .template-selector-container {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
      }
      .template-cards-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
        gap: 1rem;
      }
      .template-card {
        --card-tone: var(--accent-secondary);
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        align-items: center;
        aspect-ratio: 1 / 1;
        min-height: 140px;
        padding: 0.85rem 0.5rem;
        background: var(--bg-surface-alt);
        border: 2px solid var(--border-subtle);
        border-radius: 6px;
        cursor: pointer;
        position: relative;
        text-align: center;
        font-family: inherit;
        transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
      }
      .template-card[data-tone='cyan'] {
        --card-tone: var(--accent-secondary);
      }
      .template-card[data-tone='magenta'] {
        --card-tone: var(--accent-primary);
      }
      .template-card[data-tone='gold'] {
        --card-tone: var(--accent-gold);
      }
      .template-card[data-tone='green'] {
        --card-tone: var(--accent-success);
      }
      .template-card:hover {
        border-color: var(--card-tone);
        background: color-mix(in srgb, var(--card-tone) 8%, var(--bg-surface-alt));
        transform: translateY(-2px);
      }
      .template-card:focus-visible {
        outline: 2px solid var(--card-tone);
        outline-offset: 2px;
      }
      .template-card.selected {
        border-color: var(--card-tone);
        background: color-mix(in srgb, var(--card-tone) 16%, var(--bg-surface));
        box-shadow: 0 0 12px color-mix(in srgb, var(--card-tone) 35%, transparent);
      }
      .template-card-top {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        position: relative;
      }
      .template-card-icon-box {
        display: grid;
        place-items: center;
        width: 2.85rem;
        height: 2.85rem;
        border-radius: 4px;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        color: var(--card-tone);
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
      }
      .template-card.selected .template-card-icon-box {
        border-color: var(--card-tone);
        box-shadow: 0 0 8px color-mix(in srgb, var(--card-tone) 40%, transparent);
      }
      .template-check-pill {
        position: absolute;
        top: -0.25rem;
        right: 0.25rem;
        display: grid;
        place-items: center;
        width: 1.25rem;
        height: 1.25rem;
        border-radius: 50%;
        background: var(--card-tone);
        color: var(--bg-surface);
      }
      .template-card-body {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.35rem;
        width: 100%;
      }
      .template-card-title {
        font-family: var(--font-retro), sans-serif;
        font-size: 0.8rem;
        font-weight: 700;
        color: var(--text-primary);
        line-height: 1.2;
        overflow: hidden;
        text-overflow: ellipsis;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
      }
      .field-error-text {
        margin: 0.25rem 0 0;
        font-size: 0.8rem;
        color: var(--accent-danger);
      }
      .section-intro h3 {
        margin: 0;
        font-size: 1.1rem;
        font-weight: 700;
        color: var(--text-primary);
        font-family: var(--font-retro), sans-serif;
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
      .item-type-locked-hint {
        font-size: 0.75rem;
        color: var(--text-muted);
        font-style: italic;
      }
      .fields-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 1.25rem 1rem;
        align-items: start;
      }
      @media (min-width: 640px) {
        .fields-grid {
          grid-template-columns: 1fr 1fr;
        }
      }

      /* Enhanced ComboBox / Select styling */
      generic-select {
        display: block;
        width: 100%;
      }

      generic-select ::ng-deep label,
      generic-select ::ng-deep .label {
        display: block;
        font-family: var(--font-arcade), sans-serif;
        font-size: 0.82rem;
        font-weight: 600;
        letter-spacing: 0.04em;
        color: var(--text-primary);
        margin-bottom: 0.35rem;
      }

      generic-select ::ng-deep select {
        width: 100%;
        height: 2.75rem;
        min-height: 2.75rem;
        padding: 0.55rem 2.5rem 0.55rem 0.85rem;
        background-color: var(--bg-surface-alt, #151522);
        color: var(--text-primary, #ffffff);
        border: 1px solid var(--border-subtle, #33334d);
        border-radius: 4px;
        font-family: var(--font-arcade), sans-serif;
        font-size: 0.875rem;
        font-weight: 500;
        line-height: 1.5;
        cursor: pointer;
        appearance: none;
        -webkit-appearance: none;
        -moz-appearance: none;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2300f2fe' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E");
        background-repeat: no-repeat;
        background-position: right 0.85rem center;
        background-size: 1.1rem;
        transition: border-color 0.2s cubic-bezier(0.4, 0, 0.2, 1),
                    box-shadow 0.2s cubic-bezier(0.4, 0, 0.2, 1),
                    background-color 0.2s cubic-bezier(0.4, 0, 0.2, 1);
      }

      generic-select ::ng-deep select:hover:not(:disabled) {
        border-color: var(--accent-secondary, #00f2fe);
        background-color: color-mix(in srgb, var(--accent-secondary, #00f2fe) 6%, var(--bg-surface-alt, #151522));
        box-shadow: 0 0 8px color-mix(in srgb, var(--accent-secondary, #00f2fe) 20%, transparent);
      }

      generic-select ::ng-deep select:focus {
        outline: none;
        border-color: var(--accent-secondary, #00f2fe);
        background-color: color-mix(in srgb, var(--accent-secondary, #00f2fe) 10%, var(--bg-surface-alt, #151522));
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent-secondary, #00f2fe) 25%, transparent),
                    0 0 12px color-mix(in srgb, var(--accent-secondary, #00f2fe) 30%, transparent);
      }

      generic-select ::ng-deep select option {
        background-color: var(--bg-surface, #12121a);
        color: var(--text-primary, #ffffff);
        padding: 0.6rem 0.85rem;
      }

      generic-select ::ng-deep select:disabled {
        opacity: 0.55;
        cursor: not-allowed;
      }

      generic-select ::ng-deep .error,
      generic-select ::ng-deep .error-message,
      generic-select ::ng-deep [role="alert"] {
        display: block;
        font-size: 0.78rem;
        color: var(--accent-danger, #ff4d4f);
        margin-top: 0.35rem;
        font-family: var(--font-arcade), sans-serif;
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

      /* Immutable mechanics panel */
      .immutable-mechanics-panel {
        display: flex;
        flex-direction: column;
        gap: 1rem;
      }
      .immutable-banner {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 0.75rem 1rem;
        background: color-mix(in srgb, var(--accent-secondary) 10%, var(--bg-surface-alt));
        border: 1px solid var(--border-subtle);
        border-left: 3px solid var(--accent-secondary);
        border-radius: 4px;
        color: var(--text-primary);
      }
      .immutable-banner-text {
        display: flex;
        flex-direction: column;
        gap: 0.15rem;
      }
      .immutable-banner-text strong {
        font-size: 0.85rem;
        color: var(--accent-secondary);
      }
      .immutable-banner-text span {
        font-size: 0.8rem;
        color: var(--text-muted);
      }
      .immutable-params-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 0.75rem;
      }
      @media (min-width: 640px) {
        .immutable-params-grid {
          grid-template-columns: 1fr 1fr;
        }
      }
      .param-summary-card {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        padding: 0.75rem 1rem;
        background: var(--bg-surface-alt);
        border: 1px solid var(--border-subtle);
        border-radius: 4px;
      }
      .param-label {
        font-size: 0.72rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--text-muted);
      }
      .param-value {
        font-size: 0.95rem;
        font-weight: 600;
        color: var(--text-primary);
      }

      /* Preview column */
      .preview-column {
        position: relative;
      }
      .preview-sticky {
        position: sticky;
        top: 1.5rem;
        display: grid;
        gap: 1rem;
      }
      .preview-header {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
      }
      .badge-content {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
      }
      .preview-header h4 {
        margin: 0.25rem 0 0;
        font-size: 1rem;
        font-weight: 700;
        color: var(--text-primary);
        font-family: var(--font-retro), sans-serif;
      }
      .preview-header p {
        margin: 0;
        font-size: 0.8rem;
        color: var(--text-muted);
      }

      /* Real-Time Preview Card matching student vitrina */
      .vitrina-card-preview {
        --offer-accent: var(--accent-secondary);
        display: grid;
        grid-template-columns: minmax(4.5rem, 24%) minmax(0, 1fr);
        min-height: 18.5rem;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: 4px;
        overflow: hidden;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
        font-family: var(--font-arcade), sans-serif;
      }
      .vitrina-card-preview[data-tone='magenta'] {
        --offer-accent: var(--accent-primary);
      }
      .vitrina-card-preview[data-tone='gold'] {
        --offer-accent: var(--accent-gold);
      }
      .vitrina-card-preview[data-tone='green'] {
        --offer-accent: var(--accent-success);
      }
      .vitrina-card-preview[data-tone='red'] {
        --offer-accent: var(--accent-danger);
      }

      .offer-art {
        display: grid;
        place-items: center;
        border-right: 1px solid var(--border-subtle);
        background:
          radial-gradient(
            circle at center,
            color-mix(in srgb, var(--offer-accent) 20%, transparent),
            transparent 65%
          ),
          var(--bg-surface-alt);
      }
      .icon-frame {
        display: grid;
        width: 3.75rem;
        height: 3.75rem;
        place-items: center;
        color: var(--offer-accent);
        border: 1px solid var(--border-subtle);
        border-radius: 4px;
        background: var(--bg-surface);
        box-shadow: 0 0 1rem color-mix(in srgb, var(--offer-accent) 15%, transparent);
      }
      .offer-body {
        display: grid;
        grid-template-rows: auto auto minmax(4rem, auto) auto;
        align-content: start;
        gap: 0.75rem;
        min-width: 0;
        padding: 0.9rem;
      }
      .offer-eyebrow {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
        min-height: 1.75rem;
      }
      .preview-item-title {
        margin: 0;
        color: var(--text-primary);
        font-family: var(--font-retro), sans-serif;
        font-size: 0.95rem;
        line-height: 1.35;
        overflow-wrap: anywhere;
      }
      .effect {
        margin: 0;
        padding: 0.55rem 0.65rem;
        color: var(--text-primary);
        border: 1px solid var(--border-subtle);
        border-left: 2px solid var(--offer-accent);
        background: color-mix(in srgb, var(--offer-accent) 10%, transparent);
        font-family: var(--font-arcade), sans-serif;
        font-size: 0.8rem;
        line-height: 1.35;
      }
      .effect-label {
        display: block;
        margin-bottom: 0.2rem;
        color: var(--offer-accent);
        font-size: 0.68rem;
        font-weight: 800;
        letter-spacing: 0.14em;
        text-transform: uppercase;
      }
      .stock {
        min-width: 0;
        color: var(--text-muted);
        font-size: 0.75rem;
        text-align: right;
      }
      .stock-empty {
        color: var(--accent-danger);
      }
      .offer-footer {
        display: grid;
        align-self: end;
        gap: 0.65rem;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem;
      }
      .catalog-action {
        min-width: 0;
        width: 100%;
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

  templateIcon(template: BaseTemplate): GenericIconName {
    return ITEM_ICON[template.itemType] ?? 'chest';
  }

  templateTone(template: BaseTemplate): ArcadeTone {
    return ITEM_TONE[template.itemType] ?? 'neutral';
  }

  describeTemplateType(type: ItemType): string {
    return describeItemType(type);
  }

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

  readonly previewAccentColor = computed(() => {
    switch (this.previewTone()) {
      case 'cyan':
        return 'var(--accent-secondary)';
      case 'magenta':
        return 'var(--accent-primary)';
      case 'gold':
        return 'var(--accent-gold)';
      case 'green':
        return 'var(--accent-success)';
      case 'red':
        return 'var(--accent-danger)';
      default:
        return 'var(--accent-secondary)';
    }
  });

  readonly isOutOfStock = computed(() => {
    const rawStock = this.totalStock().trim();
    if (!rawStock) return false;
    const stock = Number(rawStock);
    if (!Number.isFinite(stock) || stock <= 0) return true;
    const sold = this.initialValue()?.unitsSold ?? 0;
    return stock - sold <= 0;
  });

  readonly previewStockLabel = computed(() => {
    const rawStock = this.totalStock().trim();
    if (!rawStock) {
      return 'Stock ilimitado';
    }
    const stock = Number(rawStock);
    if (!Number.isFinite(stock) || stock <= 0) {
      return 'Agotado';
    }
    const sold = this.initialValue()?.unitsSold ?? 0;
    const remaining = Math.max(0, stock - sold);
    if (remaining === 0) {
      return 'Agotado (0 disp.)';
    }
    return `${remaining} disponible${remaining === 1 ? '' : 's'}`;
  });

  readonly applicableChallengesDisplay = computed(() => {
    const val = this.applicableChallenges();
    const opt = APPLICABLE_CHALLENGES_OPTIONS.find(o => o.value === val);
    return opt?.label ?? (val || 'Todos los desafíos');
  });

  readonly boostModeDisplay = computed(() => {
    if (this.boostMode() === 'TTL') {
      const mins = this.durationMinutes().trim() || '60';
      return `Por tiempo (${mins} min)`;
    }
    if (this.boostMode() === 'PER_EXAM') {
      const atts = this.attempts().trim() || '1';
      return `Por examen (${atts} intento${atts === '1' ? '' : 's'})`;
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
    if (!value) return 'La descripción es obligatoria.';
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
    const targetIndex = this.stepIds().indexOf(stepId);
    const generalIndex = this.stepIds().indexOf('general');

    // Advancing past the 'general' step requires both name and description to be valid
    if (targetIndex > generalIndex && !this.isGeneralStepValid()) {
      this.touch('customName');
      this.touch('customDescription');
      return;
    }

    // In create mode, a base template must be chosen before advancing past 'template'
    if (!this.isEdit()) {
      const templateIndex = this.stepIds().indexOf('template');
      if (targetIndex > templateIndex && this.templateIdError()) {
        this.touch('templateId');
        return;
      }
    }

    this.activeStepId.set(stepId);
  }

  onStepClick(event: { step: GenericStep; index: number }): void {
    this.goToStep(event.step.id);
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
