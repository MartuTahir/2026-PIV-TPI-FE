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

import {
  ArcadeTone,
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericCoinCounter,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSwitch,
  GenericTabItem,
  GenericTabs,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import {
  BoostConfiguration,
  CatalogOfferConfiguration,
  CatalogOfferPublishRequest,
  CatalogOfferUpdateRequest,
  CourseCatalogManageOffer,
  ItemType,
  ShieldConfiguration,
} from '../../data-access/catalog-manage.models';

const ITEM_TYPE_OPTIONS: GenericSelectOption[] = [
  { value: 'SHIELD', label: 'Shield (Defense)' },
  { value: 'BOOST_XP', label: 'Boost XP (Experience)' },
  { value: 'BOOST_COINS', label: 'Boost Coins (Rewards)' },
  { value: 'LIFE', label: 'Life (Course Revival)' },
];

const APPLICABLE_CHALLENGES_OPTIONS: GenericSelectOption[] = [
  { value: 'ALL', label: 'All challenges' },
  { value: 'THEORETICAL_ONLY', label: 'Theoretical only' },
  { value: 'PRACTICAL_ONLY', label: 'Practical only' },
  { value: 'NO_EXAMS', label: 'No exams' },
];

const BOOST_MODE_OPTIONS: GenericSelectOption[] = [
  { value: 'TTL', label: 'Time-limited (TTL duration)' },
  { value: 'PER_EXAM', label: 'Per exam attempt' },
];

const CONSUMPTION_RULE_OPTIONS: GenericSelectOption[] = [
  { value: 'ALWAYS_CONSUME', label: 'Always consume on attempt' },
  { value: 'CONSUME_ON_PASS_ONLY', label: 'Consume only when passed' },
];

/**
 * Enhanced tabbed form and live card preview for creating and editing course catalog offers.
 * Presentational component: emits typed payloads and holds no HTTP dependencies.
 */
@Component({
  selector: 'app-offer-form',
  standalone: true,
  imports: [
    GenericInput,
    GenericSelect,
    GenericTextarea,
    GenericSwitch,
    GenericButton,
    GenericTabs,
    GenericCard,
    GenericBadge,
    GenericCoinCounter,
  ],
  template: `
    <div class="offer-builder-container">
      <!-- Left side: Interactive Tabbed Form -->
      <generic-card tone="neutral" padding="md" class="form-card-wrapper">
        <generic-tabs [tabs]="formTabs" [(activeId)]="activeTab" />

        <form class="tabbed-form" (submit)="onSubmit($event)">
          <!-- Tab 1: General Info -->
          @if (activeTab() === 'general') {
            <div class="tab-pane">
              <div class="section-intro">
                <h3>Basic Information</h3>
                <p>Configure identification and student-facing titles.</p>
              </div>

              <generic-select
                label="Item Category"
                placeholder="Select item category"
                [options]="itemTypeOptions"
                [value]="itemType()"
                (valueChange)="onItemTypeChange($event)"
                [error]="itemTypeError()"
                [disabled]="isEdit()"
              />

              <generic-input
                label="Offer Name"
                placeholder="e.g. Escudo Rúnico de Laboratorio"
                [value]="customName()"
                (valueChange)="customName.set($event)"
                [error]="customNameError()"
              />

              <generic-textarea
                label="Student Description"
                placeholder="Describe what this item does when purchased by students..."
                [maxLength]="500"
                [showCount]="true"
                [value]="customDescription()"
                (valueChange)="customDescription.set($event)"
                [error]="customDescriptionError()"
              />

              <div class="step-actions">
                <div class="spacer"></div>
                <generic-button type="button" variant="cyan" (click)="activeTab.set('pricing')">
                  Next: Pricing & Stock →
                </generic-button>
              </div>
            </div>
          }

          <!-- Tab 2: Pricing & Stock -->
          @if (activeTab() === 'pricing') {
            <div class="tab-pane">
              <div class="section-intro">
                <h3>Economics & Inventory</h3>
                <p>Define student coin cost, availability limits, and active status.</p>
              </div>

              <div class="fields-grid">
                <generic-input
                  label="Price (Coins)"
                  type="number"
                  placeholder="e.g. 350"
                  [value]="coinPrice()"
                  (valueChange)="onPositiveIntChange(coinPrice, $event)"
                  (keydown)="preventNegativeKey($event)"
                  [error]="coinPriceError()"
                />

                <generic-input
                  label="Stock Limit"
                  type="number"
                  placeholder="Leave empty for unlimited stock"
                  [value]="totalStock()"
                  (valueChange)="onPositiveIntChange(totalStock, $event)"
                  (keydown)="preventNegativeKey($event)"
                  [error]="totalStockError()"
                />
              </div>

              @if (isEdit() && initialValue(); as offer) {
                <div class="alert-box info-alert">
                  <span class="alert-icon">ℹ️</span>
                  <span>
                    <strong>{{ offer.unitsSold }} units already purchased.</strong>
                    Total stock cannot be reduced below the amount already sold.
                  </span>
                </div>
              }

              @if (isEdit()) {
                <div class="status-toggle-card">
                  <generic-switch
                    label="Offer is active in student catalog"
                    [checked]="active()"
                    (checkedChange)="active.set($event)"
                  />
                  <p class="toggle-desc">
                    When inactive, this offer is hidden from students but preserved in records.
                  </p>
                </div>
              }

              <div class="step-actions">
                <generic-button type="button" variant="ghost" (click)="activeTab.set('general')">
                  ← Back to Info
                </generic-button>
                <generic-button type="button" variant="cyan" (click)="activeTab.set('mechanics')">
                  Next: Mechanics →
                </generic-button>
              </div>
            </div>
          }

          <!-- Tab 3: Item Mechanics -->
          @if (activeTab() === 'mechanics') {
            <div class="tab-pane">
              <div class="section-intro with-badge">
                <div>
                  <h3>Item Mechanics ({{ itemType() }})</h3>
                  <p>Configure specific game effects and trigger conditions.</p>
                </div>
                @if (isEdit()) {
                  <span class="locked-badge">🔒 Locked after publish</span>
                }
              </div>

              @switch (itemType()) {
                @case ('SHIELD') {
                  <div class="fields-grid">
                    <generic-input
                      label="Charges (Defenses granted)"
                      type="number"
                      placeholder="e.g. 2"
                      [value]="charges()"
                      (valueChange)="onPositiveIntChange(charges, $event)"
                      (keydown)="preventNegativeKey($event)"
                      [error]="chargesError()"
                      [disabled]="isEdit()"
                    />
                    <generic-select
                      label="Applicable Challenges"
                      placeholder="Select applicability"
                      [options]="applicableChallengesOptions"
                      [value]="applicableChallenges()"
                      (valueChange)="applicableChallenges.set($event)"
                      [error]="applicableChallengesError()"
                      [disabled]="isEdit()"
                    />
                  </div>
                }

                @case ('BOOST_XP') {
                  <div class="fields-grid">
                    <generic-input
                      label="Multiplier factor"
                      type="number"
                      placeholder="e.g. 1.5"
                      [value]="multiplier()"
                      (valueChange)="onPositiveDecimalChange(multiplier, $event)"
                      (keydown)="preventNegativeKey($event)"
                      [error]="multiplierError()"
                      [disabled]="isEdit()"
                    />
                    <generic-select
                      label="Boost Mode"
                      placeholder="Select mode"
                      [options]="boostModeOptions"
                      [value]="boostMode()"
                      (valueChange)="onBoostModeChange($event)"
                      [error]="boostModeError()"
                      [disabled]="isEdit()"
                    />
                  </div>

                  @if (boostMode() === 'TTL') {
                    <generic-input
                      label="Duration in minutes (TTL)"
                      type="number"
                      placeholder="e.g. 120"
                      [value]="durationMinutes()"
                      (valueChange)="onPositiveIntChange(durationMinutes, $event)"
                      (keydown)="preventNegativeKey($event)"
                      [error]="durationMinutesError()"
                      [disabled]="isEdit()"
                    />
                  }

                  @if (boostMode() === 'PER_EXAM') {
                    <div class="fields-grid">
                      <generic-input
                        label="Attempts (Per Exam)"
                        type="number"
                        placeholder="e.g. 3"
                        [value]="attempts()"
                        (valueChange)="onPositiveIntChange(attempts, $event)"
                        (keydown)="preventNegativeKey($event)"
                        [error]="attemptsError()"
                        [disabled]="isEdit()"
                      />
                      <generic-select
                        label="Consumption Rule"
                        placeholder="Select consumption rule"
                        [options]="consumptionRuleOptions"
                        [value]="consumptionRule()"
                        (valueChange)="consumptionRule.set($event)"
                        [error]="consumptionRuleError()"
                        [disabled]="isEdit()"
                      />
                    </div>
                  }
                }

                @case ('BOOST_COINS') {
                  <div class="fields-grid">
                    <generic-input
                      label="Multiplier factor"
                      type="number"
                      placeholder="e.g. 2.0"
                      [value]="multiplier()"
                      (valueChange)="onPositiveDecimalChange(multiplier, $event)"
                      (keydown)="preventNegativeKey($event)"
                      [error]="multiplierError()"
                      [disabled]="isEdit()"
                    />
                    <generic-select
                      label="Boost Mode"
                      placeholder="Select mode"
                      [options]="boostModeOptions"
                      [value]="boostMode()"
                      (valueChange)="onBoostModeChange($event)"
                      [error]="boostModeError()"
                      [disabled]="isEdit()"
                    />
                  </div>

                  @if (boostMode() === 'TTL') {
                    <generic-input
                      label="Duration in minutes (TTL)"
                      type="number"
                      placeholder="e.g. 120"
                      [value]="durationMinutes()"
                      (valueChange)="onPositiveIntChange(durationMinutes, $event)"
                      (keydown)="preventNegativeKey($event)"
                      [error]="durationMinutesError()"
                      [disabled]="isEdit()"
                    />
                  }

                  @if (boostMode() === 'PER_EXAM') {
                    <div class="fields-grid">
                      <generic-input
                        label="Attempts (Per Exam)"
                        type="number"
                        placeholder="e.g. 3"
                        [value]="attempts()"
                        (valueChange)="onPositiveIntChange(attempts, $event)"
                        (keydown)="preventNegativeKey($event)"
                        [error]="attemptsError()"
                        [disabled]="isEdit()"
                      />
                      <generic-select
                        label="Consumption Rule"
                        placeholder="Select consumption rule"
                        [options]="consumptionRuleOptions"
                        [value]="consumptionRule()"
                        (valueChange)="consumptionRule.set($event)"
                        [error]="consumptionRuleError()"
                        [disabled]="isEdit()"
                      />
                    </div>
                  }
                }

                @case ('LIFE') {
                  <generic-input
                    label="Lives granted"
                    type="number"
                    placeholder="e.g. 1"
                    [value]="livesGranted()"
                    (valueChange)="onPositiveIntChange(livesGranted, $event)"
                    (keydown)="preventNegativeKey($event)"
                    [error]="livesGrantedError()"
                    [disabled]="isEdit()"
                  />
                }
              }

              <div class="step-actions">
                <generic-button type="button" variant="ghost" (click)="activeTab.set('pricing')">
                  ← Back to Pricing
                </generic-button>
                <generic-button type="submit" variant="green" [disabled]="!isValid()">
                  {{ isEdit() ? 'Save Changes' : 'Publish Offer' }}
                </generic-button>
              </div>
            </div>
          }
        </form>
      </generic-card>

      <!-- Right side: Real-Time Arcade Card Preview -->
      <aside class="preview-column">
        <div class="preview-sticky">
          <div class="preview-header">
            <span class="preview-badge">LIVE PREVIEW</span>
            <h4>Student Storefront View</h4>
            <p>How this item will look in the student marketplace</p>
          </div>

          <generic-card [tone]="previewTone()" padding="md" class="preview-card-item">
            <div class="preview-card-content">
              <div class="card-top-row">
                <div class="item-avatar-box">
                  <span class="avatar-emoji">{{ previewIcon() }}</span>
                </div>
                <div class="badges-row">
                  <generic-badge [tone]="previewTone()" appearance="solid" size="sm">
                    {{ itemType() }}
                  </generic-badge>
                  <generic-badge [tone]="active() ? 'green' : 'red'" appearance="outline" size="sm">
                    {{ active() ? 'Active' : 'Draft / Inactive' }}
                  </generic-badge>
                </div>
              </div>

              <h3 class="preview-item-title">{{ customName() || 'Untitled Offer' }}</h3>
              <p class="preview-item-desc">
                {{ customDescription() || 'Enter an offer description to preview student copy...' }}
              </p>

              <div class="preview-meta-panel">
                <div class="meta-item">
                  <span class="meta-label">Cost</span>
                  <generic-coin-counter [count]="parsedCoinPrice()" size="sm" />
                </div>
                <div class="meta-item">
                  <span class="meta-label">Stock</span>
                  <span class="meta-val">
                    {{ totalStock() ? totalStock() + ' available' : 'Unlimited' }}
                  </span>
                </div>
              </div>

              @if (previewEffectSummary(); as effect) {
                <div class="effect-summary-box">
                  <span class="effect-icon">✨</span>
                  <span class="effect-text">{{ effect }}</span>
                </div>
              }

              <div class="preview-footer-action">
                <generic-button variant="cyan" size="sm" [disabled]="true">
                  Buy for {{ parsedCoinPrice() }} coins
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
      .locked-badge {
        background: var(--bg-surface-alt);
        color: var(--text-muted);
        font-size: 0.75rem;
        font-weight: 600;
        padding: 0.25rem 0.5rem;
        border-radius: 4px;
        border: 1px solid var(--border-subtle);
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
      .alert-box {
        display: flex;
        align-items: flex-start;
        gap: 0.75rem;
        padding: 0.75rem 1rem;
        border-radius: 4px;
        font-size: 0.85rem;
      }
      .info-alert {
        background: color-mix(in srgb, var(--accent-secondary) 10%, transparent);
        color: var(--text-primary);
        border: 1px solid var(--border-subtle);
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
      .preview-badge {
        font-size: 0.65rem;
        font-weight: 700;
        background: color-mix(in srgb, var(--accent-secondary) 15%, transparent);
        color: var(--accent-secondary);
        padding: 0.15rem 0.4rem;
        border-radius: 2px;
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
        font-size: 1.5rem;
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
  readonly formSubmit = output<CatalogOfferPublishRequest | CatalogOfferUpdateRequest>();

  readonly isEdit = computed(() => this.mode() === 'edit');

  readonly formTabs: GenericTabItem[] = [
    { id: 'general', label: '1. General Info', icon: 'scroll' },
    { id: 'pricing', label: '2. Pricing & Stock', icon: 'coin' },
    { id: 'mechanics', label: '3. Item Mechanics', icon: 'fire' },
  ];
  readonly activeTab = signal<string>('general');

  readonly itemTypeOptions = ITEM_TYPE_OPTIONS;
  readonly applicableChallengesOptions = APPLICABLE_CHALLENGES_OPTIONS;
  readonly boostModeOptions = BOOST_MODE_OPTIONS;
  readonly consumptionRuleOptions = CONSUMPTION_RULE_OPTIONS;

  readonly templateId = signal('');
  readonly itemType = signal<ItemType>('SHIELD');
  readonly customName = signal('');
  readonly customDescription = signal('');
  readonly coinPrice = signal('');
  readonly totalStock = signal('');
  readonly active = signal(true);

  readonly charges = signal('');
  readonly applicableChallenges = signal('');
  readonly multiplier = signal('');
  readonly boostMode = signal('');
  readonly durationMinutes = signal('');
  readonly attempts = signal('');
  readonly consumptionRule = signal('');
  readonly livesGranted = signal('');

  readonly isBoost = computed(
    () => this.itemType() === 'BOOST_XP' || this.itemType() === 'BOOST_COINS',
  );

  readonly previewTone = computed<ArcadeTone>(() => {
    switch (this.itemType()) {
      case 'SHIELD':
        return 'cyan';
      case 'BOOST_XP':
        return 'magenta';
      case 'BOOST_COINS':
        return 'gold';
      case 'LIFE':
        return 'green';
      default:
        return 'neutral';
    }
  });

  readonly previewIcon = computed(() => {
    switch (this.itemType()) {
      case 'SHIELD':
        return '🛡️';
      case 'BOOST_XP':
        return '⚡';
      case 'BOOST_COINS':
        return '🪙';
      case 'LIFE':
        return '❤️';
      default:
        return '📦';
    }
  });

  readonly parsedCoinPrice = computed(() => {
    const val = Number(this.coinPrice());
    return Number.isFinite(val) && val > 0 ? val : 0;
  });

  readonly previewEffectSummary = computed(() => {
    switch (this.itemType()) {
      case 'SHIELD': {
        const c = this.charges().trim() || '1';
        return `Absorbs up to ${c} test failure(s)`;
      }
      case 'BOOST_XP': {
        const m = this.multiplier().trim() || '1.5';
        let mode = '';
        if (this.boostMode() === 'TTL') {
          mode = ` (${this.durationMinutes().trim() || '60'} min)`;
        } else if (this.boostMode() === 'PER_EXAM') {
          mode = ` (${this.attempts().trim() || '3'} attempts)`;
        }
        return `XP multiplier x${m}${mode}`;
      }
      case 'BOOST_COINS': {
        const m = this.multiplier().trim() || '2.0';
        let mode = '';
        if (this.boostMode() === 'TTL') {
          mode = ` (${this.durationMinutes().trim() || '60'} min)`;
        } else if (this.boostMode() === 'PER_EXAM') {
          mode = ` (${this.attempts().trim() || '3'} attempts)`;
        }
        return `Coin multiplier x${m}${mode}`;
      }
      case 'LIFE': {
        const l = this.livesGranted().trim() || '1';
        return `Restores +${l} course life/lives`;
      }
      default:
        return '';
    }
  });

  readonly autoTemplateId = computed(() => {
    if (this.isEdit()) {
      return this.templateId() || 'tpl-custom';
    }

    const typePrefix = this.itemType().toLowerCase().replace('_', '-');

    const cleanName =
      this.customName()
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 18)
        .replace(/^-+|-+$/g, '') || 'item';

    let mechanic = 'std';
    switch (this.itemType()) {
      case 'SHIELD':
        mechanic = `c${this.charges().trim() || '1'}`;
        break;
      case 'BOOST_XP':
      case 'BOOST_COINS': {
        const mult = this.multiplier().trim().replace(',', '.') || '1.5';
        const modeSuffix =
          this.boostMode() === 'TTL'
            ? `${this.durationMinutes().trim() || '60'}m`
            : `${this.attempts().trim() || '3'}a`;
        mechanic = `x${mult}-${modeSuffix}`;
        break;
      }
      case 'LIFE':
        mechanic = `l${this.livesGranted().trim() || '1'}`;
        break;
    }

    const raw = `${typePrefix}-${cleanName}-${mechanic}`;
    return raw.slice(0, 50).replace(/-+$/, '');
  });

  readonly templateIdError = computed(() => '');

  readonly itemTypeError = computed(() =>
    this.isEdit() || this.itemType() ? '' : 'Item type is required.',
  );

  readonly customNameError = computed(() => {
    const value = this.customName().trim();
    if (!value) return 'Name is required.';
    if (value.length > 150) return 'Name must be at most 150 characters.';
    return '';
  });

  readonly customDescriptionError = computed(() =>
    this.customDescription().length > 500 ? 'Description must be at most 500 characters.' : '',
  );

  readonly coinPriceError = computed(() => {
    const raw = this.coinPrice().trim();
    if (!raw) return 'Coin price is required.';
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 ? '' : 'Coin price must be a positive integer.';
  });

  readonly totalStockError = computed(() => {
    const raw = this.totalStock().trim();
    if (!raw) return '';
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 ? '' : 'Total stock must be a positive integer.';
  });

  readonly chargesError = computed(() => {
    if (this.isEdit() || this.itemType() !== 'SHIELD') return '';
    const raw = this.charges().trim();
    if (!raw) return 'Charges is required.';
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 ? '' : 'Charges must be a positive integer.';
  });

  readonly applicableChallengesError = computed(() => {
    if (this.isEdit() || this.itemType() !== 'SHIELD') return '';
    return this.applicableChallenges() ? '' : 'Applicable challenges is required.';
  });

  readonly multiplierError = computed(() => {
    if (this.isEdit() || !this.isBoost()) return '';
    const raw = this.multiplier().trim();
    if (!raw) return 'Multiplier is required.';
    return Number(raw) > 0 ? '' : 'Multiplier must be a positive number.';
  });

  readonly boostModeError = computed(() => {
    if (this.isEdit() || !this.isBoost()) return '';
    return this.boostMode() ? '' : 'Boost mode is required.';
  });

  readonly durationMinutesError = computed(() => {
    if (this.isEdit() || !this.isBoost() || this.boostMode() !== 'TTL') return '';
    const raw = this.durationMinutes().trim();
    if (!raw) return 'Duration in minutes is required.';
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 ? '' : 'Duration must be a positive integer.';
  });

  readonly attemptsError = computed(() => {
    if (this.isEdit() || !this.isBoost() || this.boostMode() !== 'PER_EXAM') return '';
    const raw = this.attempts().trim();
    if (!raw) return 'Attempts is required.';
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 ? '' : 'Attempts must be a positive integer.';
  });

  readonly consumptionRuleError = computed(() => {
    if (this.isEdit() || !this.isBoost() || this.boostMode() !== 'PER_EXAM') return '';
    return this.consumptionRule() ? '' : 'Consumption rule is required.';
  });

  readonly livesGrantedError = computed(() => {
    if (this.isEdit() || this.itemType() !== 'LIFE') return '';
    const raw = this.livesGranted().trim();
    if (!raw) return 'Lives granted is required.';
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 ? '' : 'Lives granted must be a positive integer.';
  });

  readonly isValid = computed(
    () =>
      !this.templateIdError() &&
      !this.itemTypeError() &&
      !this.customNameError() &&
      !this.customDescriptionError() &&
      !this.coinPriceError() &&
      !this.totalStockError() &&
      !this.chargesError() &&
      !this.applicableChallengesError() &&
      !this.multiplierError() &&
      !this.boostModeError() &&
      !this.durationMinutesError() &&
      !this.attemptsError() &&
      !this.consumptionRuleError() &&
      !this.livesGrantedError(),
  );

  constructor() {
    effect(() => {
      const offer = this.initialValue();
      if (!offer) return;
      untracked(() => this.applyInitialValue(offer));
    });
  }
  preventNegativeKey(event: KeyboardEvent): void {
    if (
      event.key === '-' ||
      event.key === 'Minus' ||
      event.key === 'e' ||
      event.key === 'E' ||
      event.key === '+'
    ) {
      event.preventDefault();
    }
  }

  onPositiveIntChange(field: WritableSignal<string>, value: string): void {
    const clean = value.replace(/-/g, '').replace(/[^0-9]/g, '');
    field.set(clean);
  }

  onPositiveDecimalChange(field: WritableSignal<string>, value: string): void {
    let clean = value
      .replace(/-/g, '')
      .replace(/[^0-9.,]/g, '')
      .replace(',', '.');
    const parts = clean.split('.');
    if (parts.length > 2) {
      clean = parts[0] + '.' + parts.slice(1).join('');
    }
    field.set(clean);
  }

  onItemTypeChange(value: string): void {
    this.itemType.set(value as ItemType);
  }

  onBoostModeChange(mode: string): void {
    this.boostMode.set(mode);
    if (mode === 'TTL') {
      this.attempts.set('');
      this.consumptionRule.set('');
    } else if (mode === 'PER_EXAM') {
      this.durationMinutes.set('');
    }
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    if (!this.isValid()) return;

    this.formSubmit.emit(this.isEdit() ? this.buildUpdateRequest() : this.buildPublishRequest());
  }

  private applyInitialValue(offer: CourseCatalogManageOffer): void {
    this.templateId.set(offer.templateId);
    this.itemType.set(offer.itemType);
    this.customName.set(offer.customName);
    this.customDescription.set(offer.customDescription ?? '');
    this.coinPrice.set(String(offer.coinPrice));
    this.totalStock.set(offer.totalStock !== undefined ? String(offer.totalStock) : '');
    this.active.set(offer.active);

    const config = offer.configuration;
    if (config.itemType === 'SHIELD') {
      this.charges.set(String(config.charges));
      this.applicableChallenges.set(config.applicableChallenges);
    } else if (config.itemType === 'LIFE') {
      this.livesGranted.set(String(config.livesGranted));
    } else {
      this.multiplier.set(String(config.multiplier));
      this.boostMode.set(config.boostMode);
      this.durationMinutes.set(
        config.durationMinutes !== undefined ? String(config.durationMinutes) : '',
      );
      this.attempts.set(config.attempts !== undefined ? String(config.attempts) : '');
      this.consumptionRule.set(config.consumptionRule ?? '');
    }
  }

  private buildConfiguration(): CatalogOfferConfiguration {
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
              ? ((this.consumptionRule() ||
                  'FIRST_ATTEMPT') as BoostConfiguration['consumptionRule'])
              : undefined,
        };
      }
    }
  }

  private buildPublishRequest(): CatalogOfferPublishRequest {
    return {
      templateId: this.autoTemplateId(),
      itemType: this.itemType(),
      customName: this.customName().trim(),
      customDescription: this.customDescription().trim() || undefined,
      coinPrice: Number(this.coinPrice()),
      totalStock: this.totalStock().trim() ? Number(this.totalStock()) : undefined,
      configuration: this.buildConfiguration(),
    };
  }

  private buildUpdateRequest(): CatalogOfferUpdateRequest {
    const raw = this.totalStock().trim();
    return {
      customName: this.customName().trim(),
      customDescription: this.customDescription().trim() || undefined,
      coinPrice: Number(this.coinPrice()),
      ...(raw ? { totalStock: Number(raw), unlimitedStock: false } : { unlimitedStock: true }),
      active: this.active(),
    };
  }
}
