import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericDateField,
  GenericInput,
  GenericOptionCard,
  GenericOptionCards,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSelect,
  GenericSelectOption,
  GenericStep,
  GenericStepper,
  GenericSwitch,
  GenericTextarea,
  GenericTimeField,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { ApplicableChallenges, ItemType } from '../../data-access/catalog-manage.models';
import {
  LOT_ICON_CHOICE_AVAILABLE,
  MAX_ICON_SHAPE,
  pickableIconVariants,
} from '../../data-access/item-icon';
import {
  AUCTION_FORM_STEPS,
  AuctionFormErrors,
  AuctionFormValue,
  auctionFormErrors,
  durationOf,
  emptyAuctionForm,
  localDateTimeValue,
  toLaunchRequest,
} from '../../data-access/auction-form';
import {
  AUCTION_OPEN_NOW_AVAILABLE,
  auctionItemKind,
  formatAuctionDuration,
  toAuctionCardView,
} from '../../data-access/auction-manage-view';
import {
  AI_CREDITS_STEP,
  aiCreditsPackageOf,
  MAX_AI_CREDITS_PACKAGE,
} from '../../data-access/market-input-limits';
import { MARKETPLACE_HELP_TOPICS } from '../../help-topics';
import { FieldTipComponent } from '../field-tip/field-tip.component';
import { AuctionCardComponent } from '../auction-card/auction-card.component';
import { ItemIconPickerComponent } from '../item-icon-picker/item-icon-picker.component';

/** A base template the professor can auction (lives are left out by the page). */
export interface AuctionTemplateOption {
  readonly templateId: string;
  readonly itemType: ItemType;
  readonly name: string;
  readonly description?: string;
  /** Where the template's shield or boost applies; absent or null falls back to all challenges. */
  readonly defaultApplicableChallenges?: ApplicableChallenges | null;
  /** Exam eligibility the template starts a shield or boost from; absent or null: allowed. */
  readonly defaultUsableInExams?: boolean | null;
  /** Credits the template's AI credits package starts from. */
  readonly defaultCreditsQuantity?: number | null;
}

const AI_CREDITS_LIMITS = { step: AI_CREDITS_STEP, max: MAX_AI_CREDITS_PACKAGE };

const APPLIES = ['ALL', 'THEORETICAL_ONLY', 'PRACTICAL_ONLY'] as const;

/** Minutes between the time options of the opening. */
const START_MINUTE_STEP = 5;
/** Margin of the suggested opening, so it is still in the future when the form is sent. */
const START_LEAD_MINUTES = 10;

/** Today, `START_LEAD_MINUTES` ahead and rounded up to the next time option, in local time. */
function defaultStart(now: Date): string {
  const step = START_MINUTE_STEP * 60_000;
  const lead = now.getTime() + START_LEAD_MINUTES * 60_000;
  return localDateTimeValue(new Date(Math.ceil(lead / step) * step));
}

let nextLegendGroup = 0;

/**
 * Four-step editor of an auction (item type, details and mechanics, rules, opening) with the open
 * card as the students would see it. Presentational: it validates each step before moving on and
 * emits the whole form; the page turns it into requests.
 */
@Component({
  selector: 'app-auction-form',
  imports: [
    FieldTipComponent,
    HelpHintComponent,
    AuctionCardComponent,
    ItemIconPickerComponent,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericDateField,
    GenericInput,
    GenericOptionCards,
    GenericRadioGroup,
    GenericSelect,
    GenericStepper,
    GenericSwitch,
    GenericTextarea,
    GenericTimeField,
    TPipe,
  ],
  template: `
    <div class="editor">
      <generic-card class="form-card" padding="none">
        <form class="form" novalidate (submit)="$event.preventDefault()">
          <generic-stepper
            [steps]="steps()"
            [currentIndex]="step()"
            (stepClick)="goTo($event.index)"
          />

          @switch (step()) {
            @case (0) {
              <fieldset class="pane" tabindex="-1" [attr.aria-labelledby]="legendId('1')">
                <legend class="pane-title">
                  <span [id]="legendId('1')">{{ t('typeTitle') }}</span>
                  <app-help-hint [topic]="helpTopics.auctionType" />
                </legend>
                <!-- TODO(ui-kit#pending): GenericOptionCards has no disabled option, so the life
                     template is left out instead of shown as "No disponible". -->
                <generic-option-cards
                  name="auction-template"
                  [label]="t('templateLabel')"
                  [options]="templateOptions()"
                  [value]="value().templateId || undefined"
                  (valueChange)="pickTemplate($event)"
                />
                <!-- TODO(ui-kit#pending): GenericOptionCards has no error input; the message is a
                     local alert line under the cards. -->
                @if (errors().templateId) {
                  <p class="error" role="alert">{{ error('templateId') }}</p>
                }
              </fieldset>
            }
            @case (1) {
              <fieldset
                class="pane"
                tabindex="-1"
                [class.has-aside]="!!value().itemType"
                [attr.aria-labelledby]="legendId('2')"
              >
                <legend class="pane-title">
                  <span [id]="legendId('2')">{{ t('infoTitle') }}</span>
                  <app-help-hint [topic]="helpTopics.auctionInfo" />
                </legend>
                <p class="pane-sub">{{ t('requiredNote') }}</p>
                <!-- The icon tile sits in the pane's top corner, beside the title (as in the offer form). -->
                @if (iconChoice && value().itemType; as itemType) {
                  <app-item-icon-picker
                    class="pane-aside"
                    [kind]="itemKind()"
                    [maxShape]="maxIconShape(itemType)"
                    [variants]="iconVariants(itemType)"
                    [shape]="value().iconShape"
                    [variant]="value().iconVariant"
                    (shapeSelect)="patch({ iconShape: $event })"
                    (variantSelect)="patch({ iconVariant: $event })"
                  />
                }
                <div class="grid">
                  <generic-input
                    class="full"
                    [label]="t('name')"
                    [placeholder]="t('namePlaceholder', { name: templateName() })"
                    [hint]="t('nameHint')"
                    [maxlength]="150"
                    [error]="error('name')"
                    [value]="value().name"
                    (valueChange)="patch({ name: $event })"
                  />
                  <generic-textarea
                    class="full"
                    [label]="t('description')"
                    [placeholder]="t('descriptionPlaceholder')"
                    [maxLength]="500"
                    [showCount]="true"
                    [error]="error('description')"
                    [value]="value().description"
                    (valueChange)="patch({ description: $event })"
                  />
                </div>
                <!-- The item's mechanics in a block of their own, like the goal reward. -->
                <fieldset class="group mechanics-group">
                  <legend class="group-title">{{ t('mechanicsGroup') }}</legend>
                  <div class="grid group-body">
                    @if (value().itemType === 'AI_CREDITS') {
                      <!-- Same field, rules and texts as the AI credits offer. -->
                      <generic-input
                        type="text"
                        inputmode="numeric"
                        class="tpi-num"
                        [label]="i18n.t('marketplace.offerForm.aiCreditsTerm')"
                        [hint]="creditsHint()"
                        [required]="true"
                        [error]="error('credits')"
                        [value]="value().credits"
                        (valueChange)="patch({ credits: $event })"
                        (focusout)="touch('credits')"
                      />
                    } @else if (value().itemType === 'SHIELD') {
                      <generic-input
                        type="text"
                        inputmode="numeric"
                        class="tpi-num"
                        [label]="t('charges')"
                        [hint]="t('chargesHint')"
                        [required]="true"
                        [error]="error('charges')"
                        [value]="value().charges"
                        (valueChange)="patch({ charges: $event })"
                        (focusout)="touch('charges')"
                      />
                    } @else {
                      <generic-input
                        inputmode="decimal"
                        class="tpi-num"
                        [label]="t('multiplier')"
                        [hint]="t('multiplierHint')"
                        [required]="true"
                        [error]="error('multiplier')"
                        [value]="value().multiplier"
                        (valueChange)="patch({ multiplier: $event })"
                        (focusout)="touch('multiplier')"
                      />
                      <generic-radio-group
                        name="auction-boost-mode"
                        [label]="t('boostMode')"
                        [options]="boostModeOptions()"
                        [value]="value().boostMode"
                        (valueChange)="
                          patch({ boostMode: $event === 'PER_EXAM' ? 'PER_EXAM' : 'TTL' })
                        "
                      />
                      @if (value().boostMode === 'TTL') {
                        <generic-input
                          type="text"
                          inputmode="numeric"
                          class="tpi-num"
                          [label]="t('boostDuration')"
                          [hint]="t('boostDurationHint')"
                          [required]="true"
                          [error]="error('boostDuration')"
                          [value]="value().boostDuration"
                          (valueChange)="patch({ boostDuration: $event })"
                          (focusout)="touch('boostDuration')"
                        />
                      } @else {
                        <generic-input
                          type="text"
                          inputmode="numeric"
                          class="tpi-num"
                          [label]="t('attempts')"
                          [hint]="t('attemptsHint')"
                          [required]="true"
                          [error]="error('attempts')"
                          [value]="value().attempts"
                          (valueChange)="patch({ attempts: $event })"
                          (focusout)="touch('attempts')"
                        />
                        <generic-select
                          [label]="t('consumption')"
                          [options]="consumptionOptions()"
                          [value]="value().consumption"
                          (valueChange)="patchConsumption($event)"
                        />
                      }
                    }
                    @if (value().itemType !== 'AI_CREDITS') {
                      <!-- Shields and boosts both choose where they apply and whether in exams. -->
                      <generic-select
                        [label]="t('applies')"
                        [options]="appliesOptions()"
                        [value]="value().applies"
                        (valueChange)="patchApplies($event)"
                      />
                      <generic-switch
                        [label]="i18n.t('marketplace.offerForm.usableInExamsTerm')"
                        [hint]="i18n.t('marketplace.offerForm.usableInExamsHint')"
                        [checked]="value().usableInExams"
                        (checkedChange)="patch({ usableInExams: $event })"
                      />
                    }
                  </div>
                </fieldset>
              </fieldset>
            }
            @case (2) {
              <fieldset class="pane" tabindex="-1" [attr.aria-labelledby]="legendId('3')">
                <legend class="pane-title">
                  <span [id]="legendId('3')">{{ t('rulesTitle') }}</span>
                  <app-help-hint [topic]="helpTopics.auctionRules" />
                </legend>
                <p class="pane-sub">{{ t('requiredNote') }}</p>
                <!-- The two mode cards and the timing side by side: the kit grid leaves the rest
                     of the row empty, so the timing takes it instead of a row of its own. -->
                <div class="rules-top">
                  <generic-option-cards
                    class="mode-cards"
                    name="auction-mode"
                    [label]="t('modeLabel')"
                    [options]="modeOptions()"
                    [value]="value().mode"
                    (valueChange)="patch({ mode: $event === 'BLIND' ? 'BLIND' : 'VISIBLE' })"
                  />

                  <!-- Time first (how long it runs and when bids go blind), then the coin amounts. -->
                  <fieldset class="group timing-group">
                    <legend class="group-title">{{ t('timingGroup') }}</legend>
                    <!-- Close date and time, and the final phase, in three equal columns. The
                       duration tpi-market stores runs from the opening to this close. -->
                    <div class="timing-grid">
                      <fieldset class="duration">
                        <legend class="tpi-sr-only">{{ t('closesLegend') }}</legend>
                        <div class="duration-fields">
                          <generic-date-field
                            [label]="t('closesDate')"
                            [required]="true"
                            [min]="minStart().slice(0, 10)"
                            [error]="closesDateError()"
                            [placeholder]="'common.dateField.placeholder' | t"
                            [pickerLabel]="'common.dateField.picker' | t"
                            [previousMonthLabel]="'common.dateField.previousMonth' | t"
                            [nextMonthLabel]="'common.dateField.nextMonth' | t"
                            [invalidLabel]="'common.dateField.invalid' | t"
                            [outOfRangeLabel]="'common.dateField.outOfRange' | t"
                            [locale]="i18n.locale()"
                            [value]="closesDate()"
                            (input)="onClosesDateInput($event)"
                            (focusout)="closesDateTouched.set(true)"
                            (valueChange)="setCloses($event, closesTime())"
                          />
                          <generic-time-field
                            [label]="t('closesTime')"
                            [required]="true"
                            [minuteStep]="startMinuteStep"
                            [error]="errors().duration && !closesTime() ? error('duration') : ''"
                            [hourLabel]="t('hourLabel')"
                            [minuteLabel]="t('minuteLabel')"
                            [value]="closesTime()"
                            (valueChange)="setCloses(closesDate(), $event)"
                          />
                        </div>
                        <p class="hint" aria-live="polite">{{ durationSummary() }}</p>
                      </fieldset>
                      @if (value().mode === 'VISIBLE') {
                        <generic-input
                          type="text"
                          inputmode="numeric"
                          class="tpi-num"
                          [label]="t('finalPhase')"
                          [hint]="t('finalPhaseHint')"
                          [required]="true"
                          [error]="error('finalPhase')"
                          [value]="value().finalPhase"
                          (valueChange)="patch({ finalPhase: $event })"
                          (focusout)="touch('finalPhase')"
                        />
                      }
                    </div>
                  </fieldset>
                </div>

                <fieldset class="group">
                  <legend class="group-title">{{ t('amountsGroup') }}</legend>
                  <div class="group-grid">
                    <div class="tip-field">
                      <app-field-tip [label]="t('base')" [tip]="t('tips.base')" />
                      <generic-input
                        type="text"
                        inputmode="numeric"
                        class="tpi-num"
                        [label]="t('base')"
                        [labelHidden]="true"
                        [hint]="t('baseHint')"
                        [error]="error('base')"
                        [value]="value().base"
                        (valueChange)="patch({ base: $event })"
                        (focusout)="touch('base')"
                      />
                    </div>
                    @if (value().mode === 'VISIBLE') {
                      <div class="tip-field">
                        <app-field-tip [label]="t('increment')" [tip]="t('tips.increment')" />
                        <generic-input
                          type="text"
                          inputmode="numeric"
                          class="tpi-num"
                          [label]="t('increment')"
                          [labelHidden]="true"
                          [hint]="t('incrementHint')"
                          [error]="error('increment')"
                          [value]="value().increment"
                          (valueChange)="patch({ increment: $event })"
                          (focusout)="touch('increment')"
                        />
                      </div>
                    }
                  </div>
                  @if (value().mode === 'BLIND') {
                    <div class="switch-help">
                      <generic-switch
                        [label]="t('rebidAfterWithdrawalTerm')"
                        [checked]="value().allowRebidAfterWithdrawal"
                        (checkedChange)="patch({ allowRebidAfterWithdrawal: $event })"
                      />
                      <app-help-hint [topic]="helpTopics.auctionRebid" />
                    </div>
                  }
                  <generic-callout tone="info" [title]="t('reservedTitle')" [live]="false">
                    <p>{{ t('reservedBody') }}</p>
                  </generic-callout>
                </fieldset>
              </fieldset>
            }
            @default {
              <fieldset class="pane" tabindex="-1" [attr.aria-labelledby]="legendId('4')">
                <legend class="pane-title">
                  <span [id]="legendId('4')">{{ t('launchTitle') }}</span>
                  <app-help-hint [topic]="helpTopics.auctionLaunch" />
                </legend>
                <generic-radio-group
                  name="auction-launch"
                  [label]="t('launchLabel')"
                  [options]="launchOptions()"
                  [value]="value().launch"
                  (valueChange)="patchLaunch($event)"
                />
                @if (value().launch === 'SCHEDULED') {
                  <!-- Date always typed as dd/mm/aaaa and time in 24 h, whatever the browser locale. -->
                  <fieldset class="group">
                    <legend class="group-title tpi-req">{{ t('startLabel') }}</legend>
                    <div class="start-fields">
                      <generic-date-field
                        [label]="t('startDate')"
                        [required]="true"
                        [min]="minStart().slice(0, 10)"
                        [hint]="t('startHint')"
                        [error]="startDateError()"
                        [placeholder]="'common.dateField.placeholder' | t"
                        [pickerLabel]="'common.dateField.picker' | t"
                        [previousMonthLabel]="'common.dateField.previousMonth' | t"
                        [nextMonthLabel]="'common.dateField.nextMonth' | t"
                        [invalidLabel]="'common.dateField.invalid' | t"
                        [outOfRangeLabel]="'common.dateField.outOfRange' | t"
                        [locale]="i18n.locale()"
                        [value]="startDate()"
                        (input)="onStartDateInput($event)"
                        (focusout)="startDateTouched.set(true)"
                        (valueChange)="setStart($event, startTime())"
                      />
                      <generic-time-field
                        [label]="t('startTime')"
                        [required]="true"
                        [minuteStep]="startMinuteStep"
                        [error]="startErrorOn() === 'time' ? error('start') : ''"
                        [hourLabel]="t('hourLabel')"
                        [minuteLabel]="t('minuteLabel')"
                        [value]="startTime()"
                        (valueChange)="setStart(startDate(), $event)"
                      />
                    </div>
                  </fieldset>
                }
              </fieldset>
            }
          }

          <div class="actions">
            <generic-button variant="ghost" [disabled]="saving()" (click)="back()">
              {{ t(step() === 0 ? 'cancel' : 'back') }}
            </generic-button>
            @if (last()) {
              <generic-button variant="primary" [disabled]="saving()" (click)="submit()">
                {{ saving() ? t('saving') : submitLabel() }}
              </generic-button>
            } @else {
              <generic-button variant="primary" (click)="next()">{{ t('next') }}</generic-button>
            }
          </div>
        </form>
      </generic-card>

      <!-- Beside the form, as in the offer editor: the card starts on the form's top line and its
           heading sits above it. -->
      <aside class="preview" aria-labelledby="auction-preview-title">
        <header class="preview-heading">
          <h2 id="auction-preview-title">{{ t('previewTitle') }}</h2>
          <p class="pane-sub">{{ t('previewHint') }}</p>
        </header>
        <app-auction-card [auction]="preview()" [preview]="true" [previewLeft]="previewLeft()" />
      </aside>
    </div>
  `,
  styleUrl: './auction-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuctionFormComponent {
  private readonly legendPrefix = 'auction-form-legend-' + nextLegendGroup++;

  /** Id of the title of a group that has a help button: the group is named by it, not by the whole legend. */
  protected legendId(key: string): string {
    return this.legendPrefix + '-' + key;
  }

  protected readonly helpTopics = MARKETPLACE_HELP_TOPICS;
  protected readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Templates that can be auctioned (shields and boosters). */
  readonly templates = input<readonly AuctionTemplateOption[]>([]);
  /** Saved values when editing a draft or a scheduled auction. */
  readonly initial = input<AuctionFormValue | null>(null);
  /** Editing an existing auction: the last step saves instead of creating. */
  readonly editing = input(false);
  readonly saving = input(false);

  readonly submitted = output<AuctionFormValue>();
  readonly cancelled = output<void>();

  /** The values the form started with: the defaults, or the saved auction. */
  private readonly pristine = computed(() => this.initial() ?? emptyAuctionForm());
  readonly value = linkedSignal(() => this.pristine());
  /** True while the form differs from the values it started with. */
  readonly isDirty = computed(
    () => JSON.stringify(this.value()) !== JSON.stringify(this.pristine()),
  );
  readonly step = signal(0);
  /** Errors of the step the professor tried to leave; cleared when it passes. */
  readonly errors = signal<AuctionFormErrors>({});
  /** Fields blurred by the professor: their inline error shows immediately without waiting for Next. */
  private readonly touchedFields = signal<ReadonlySet<keyof AuctionFormErrors>>(new Set());
  /** Raw typed text in the date fields, so an impossible date like 31/02 shows the invalid-date message. */
  private readonly closesDateRaw = signal('');
  protected readonly closesDateTouched = signal(false);
  private readonly startDateRaw = signal('');
  protected readonly startDateTouched = signal(false);

  protected readonly startMinuteStep = START_MINUTE_STEP;

  protected readonly last = computed(() => this.step() === AUCTION_FORM_STEPS.length - 1);

  protected touch(field: keyof AuctionFormErrors): void {
    this.touchedFields.update(current => {
      const next = new Set(current);
      next.add(field);
      return next;
    });
  }

  protected t(key: string, params?: Record<string, string | number>): string {
    this.i18n.lang();
    return this.i18n.t(`marketplace.professor.auctions.form.${key}`, params);
  }

  protected error(field: keyof AuctionFormErrors): string {
    const key =
      this.errors()[field] ??
      (this.touchedFields().has(field) ? auctionFormErrors(this.value(), this.step())[field] : '');
    if (!key) return '';
    // The credits of a package share the offer form's texts.
    return field === 'credits'
      ? this.i18n.t(`marketplace.offerForm.error.${key}`, AI_CREDITS_LIMITS)
      : this.t(`errors.${key}`);
  }

  protected onClosesDateInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (target) this.closesDateRaw.set(target.value);
  }

  protected onStartDateInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (target) this.startDateRaw.set(target.value);
  }

  protected readonly closesDateError = computed(() => {
    this.i18n.lang();
    const invalidTyped = this.closesDateRaw().trim() !== '' && !this.closesDate();
    if (invalidTyped && (this.closesDateTouched() || !!this.errors().duration)) {
      return this.i18n.t('common.dateField.invalid');
    }
    return this.errors().duration && this.closesTime() ? this.error('duration') : '';
  });

  protected readonly startDateError = computed(() => {
    this.i18n.lang();
    const invalidTyped = this.startDateRaw().trim() !== '' && !this.startDate();
    if (invalidTyped && (this.startDateTouched() || !!this.errors().start)) {
      return this.i18n.t('common.dateField.invalid');
    }
    return this.startErrorOn() === 'date' ? this.error('start') : '';
  });

  /** What one purchase of the package gives the student, with the typed amount once valid. */
  protected readonly creditsHint = computed(() => {
    this.i18n.lang();
    const n = aiCreditsPackageOf(this.value().credits);
    return n === null
      ? this.i18n.t('marketplace.offerForm.aiCreditsHint', AI_CREDITS_LIMITS)
      : this.i18n.t('marketplace.offerForm.aiCreditsHintValue', { n, ...AI_CREDITS_LIMITS });
  });

  protected readonly steps = computed((): GenericStep[] =>
    AUCTION_FORM_STEPS.map(id => ({ id, label: this.t(`steps.${id}`) })),
  );

  protected readonly templateOptions = computed((): GenericOptionCard[] =>
    this.templates().map(template => ({
      value: template.templateId,
      title: template.name,
      description: template.description,
      item: auctionItemKind(template.itemType),
      itemTier: 2,
    })),
  );

  /** Kit sprite of the picked template's item type, whose shapes and colours the picker offers. */
  protected readonly itemKind = computed(() => auctionItemKind(this.value().itemType || undefined));
  /** Whether the lot icon can be picked; off until tpi-market stores it. */
  protected readonly iconChoice = LOT_ICON_CHOICE_AVAILABLE;

  protected maxIconShape(itemType: ItemType): number {
    return MAX_ICON_SHAPE[itemType];
  }
  protected iconVariants(itemType: ItemType): ReturnType<typeof pickableIconVariants> {
    return pickableIconVariants(itemType);
  }

  protected readonly templateName = computed(
    () =>
      this.templates().find(template => template.templateId === this.value().templateId)?.name ??
      '',
  );

  protected readonly appliesOptions = computed((): GenericSelectOption[] => {
    this.i18n.lang();
    return APPLIES.map(value => ({
      value,
      label: this.i18n.t(`marketplace.professor.auctions.lot.applies.${value}`),
    }));
  });

  protected readonly boostModeOptions = computed((): GenericRadioOption[] => [
    { value: 'TTL', label: this.t('boostTtl') },
    { value: 'PER_EXAM', label: this.t('boostPerExam') },
  ]);

  protected readonly consumptionOptions = computed((): GenericSelectOption[] => [
    { value: 'ALWAYS_CONSUME', label: this.t('consumptionAlways') },
    { value: 'CONSUME_ON_PASS_ONLY', label: this.t('consumptionOnPass') },
  ]);

  protected readonly modeOptions = computed((): GenericOptionCard[] => [
    {
      value: 'VISIBLE',
      title: this.i18n.t('marketplace.professor.auctions.mode.VISIBLE'),
      description: this.t('visibleDescription'),
      icon: 'eye',
    },
    {
      value: 'BLIND',
      title: this.i18n.t('marketplace.professor.auctions.mode.BLIND'),
      description: this.t('blindDescription'),
      icon: 'lock',
    },
  ]);

  protected readonly launchOptions = computed((): GenericRadioOption[] => [
    { value: 'DRAFT', label: this.t('launchDraft'), description: this.t('launchDraftDescription') },
    {
      value: 'SCHEDULED',
      label: this.t('launchScheduled'),
      description: this.t('launchScheduledDescription'),
    },
    // Opening right away hides with the rest of "Open now" (see `AUCTION_OPEN_NOW_AVAILABLE`).
    ...(AUCTION_OPEN_NOW_AVAILABLE
      ? [
          {
            value: 'OPEN',
            label: this.t('launchOpen'),
            description: this.t('launchOpenDescription'),
          },
        ]
      : []),
  ]);

  protected readonly submitLabel = computed(() => {
    const launch = this.value().launch;
    if (this.editing() && launch === 'DRAFT') return this.t('submitEdit');
    return this.t(
      launch === 'OPEN' ? 'submitOpen' : launch === 'SCHEDULED' ? 'submitScheduled' : 'submitDraft',
    );
  });

  /** Earliest opening offered: now in local time, to the minute, read again on every step change. */
  protected readonly minStart = linkedSignal({
    source: this.step,
    computation: () => localDateTimeValue(new Date()),
  });

  /** The open card the students would see, built from what is typed so far. */
  protected readonly preview = computed(() => {
    this.i18n.lang();
    const value = this.value();
    const request = toLaunchRequest(value);
    const hasItem = !!value.itemType;
    return toAuctionCardView(this.i18n, this.format, {
      id: 'preview',
      status: 'OPEN',
      mode: value.mode,
      lot: {
        templateId: value.templateId,
        itemType: value.itemType || undefined,
        name: hasItem ? value.name.trim() || this.templateName() : this.t('previewEmptyName'),
        configuration: hasItem ? request.lot.configuration : {},
        iconShape: value.iconShape,
        iconVariant: value.iconVariant,
      },
      baseAmount: request.baseAmount ?? null,
      minIncrement: request.minIncrement ?? null,
      allowRebidAfterWithdrawal: value.allowRebidAfterWithdrawal,
      bestBid: null,
      inFinalPhase: false,
    });
  });

  /** Ticks every 30 s: the duration a picked close makes shrinks while the form sits open. */
  private readonly clock = signal(Date.now());

  constructor() {
    const timer = setInterval(() => this.clock.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected readonly previewLeft = computed(() => {
    this.clock();
    const duration = toLaunchRequest(this.value()).durationMinutes;
    const text = formatAuctionDuration(this.i18n, duration);
    return text ? this.t('previewLeft', { duration: text }) : '';
  });

  patch(changes: Partial<AuctionFormValue>): void {
    this.value.update(current => ({ ...current, ...changes }));
    if (Object.keys(this.errors()).length > 0) {
      this.errors.set(auctionFormErrors(this.value(), this.step()));
    }
  }

  protected pickTemplate(templateId: string | undefined): void {
    const template = this.templates().find(candidate => candidate.templateId === templateId);
    if (template) {
      this.patch({
        templateId: template.templateId,
        itemType: template.itemType,
        iconShape: 1,
        iconVariant: 'default',
        applies: template.defaultApplicableChallenges ?? 'ALL',
        usableInExams: template.defaultUsableInExams ?? true,
        credits: template.defaultCreditsQuantity?.toString() ?? '',
      });
    }
  }

  protected patchApplies(value: string): void {
    const applies = APPLIES.find(candidate => candidate === value);
    if (applies) this.patch({ applies });
  }

  protected patchConsumption(value: string): void {
    this.patch({
      consumption: value === 'CONSUME_ON_PASS_ONLY' ? 'CONSUME_ON_PASS_ONLY' : 'ALWAYS_CONSUME',
    });
  }

  protected patchLaunch(value: string | undefined): void {
    if (value !== 'DRAFT' && value !== 'SCHEDULED' && value !== 'OPEN') return;
    // Scheduling starts from today, a few minutes ahead, so the professor only moves what differs.
    const start = value === 'SCHEDULED' && !this.value().start ? defaultStart(new Date()) : null;
    this.patch(start ? { launch: value, start } : { launch: value });
  }

  /**
   * Day (`yyyy-MM-dd`) and time (`HH:mm`) of the opening, read from the combined value. While one
   * half is missing the value is `''`, and each field keeps what was already picked in it.
   */
  protected readonly startDate = linkedSignal<string, string>({
    source: () => this.value().start,
    computation: (start, previous) => (start ? start.slice(0, 10) : (previous?.value ?? '')),
  });
  protected readonly startTime = linkedSignal<string, string>({
    source: () => this.value().start,
    computation: (start, previous) => (start ? start.slice(11, 16) : (previous?.value ?? '')),
  });

  /**
   * The field the opening error belongs to, so its message and `aria-invalid` sit on the control
   * to fix: the half that is missing, else the time when the day is today (an hour already gone),
   * else the day.
   */
  protected readonly startErrorOn = computed((): 'date' | 'time' | null => {
    if (!this.errors().start) return null;
    if (!this.startDate()) return 'date';
    if (!this.startTime()) return 'time';
    return this.startDate() === localDateTimeValue(new Date()).slice(0, 10) ? 'time' : 'date';
  });

  /** Day and time of the close, split like the opening's. */
  protected readonly closesDate = linkedSignal<string, string>({
    source: () => this.value().closes,
    computation: (closes, previous) => (closes ? closes.slice(0, 10) : (previous?.value ?? '')),
  });
  protected readonly closesTime = linkedSignal<string, string>({
    source: () => this.value().closes,
    computation: (closes, previous) => (closes ? closes.slice(11, 16) : (previous?.value ?? '')),
  });

  protected setCloses(date: string, time: string): void {
    if (date) this.closesDateRaw.set('');
    this.closesDate.set(date);
    this.closesTime.set(time);
    this.patch({ closes: date && time ? `${date}T${time}` : '' });
  }

  /** How long the picked close makes the auction last, with the allowed range. */
  protected readonly durationSummary = computed(() => {
    const text = formatAuctionDuration(this.i18n, durationOf(this.value(), this.clock()));
    return text ? this.t('closesDuration', { duration: text }) : this.t('durationHint');
  });

  /** Keeps each half while the other one is incomplete; the opening exists once both are set. */
  protected setStart(date: string, time: string): void {
    if (date) this.startDateRaw.set('');
    this.startDate.set(date);
    this.startTime.set(time);
    this.patch({ start: date && time ? `${date}T${time}` : '' });
  }

  /** Moves on only when the current step is valid. */
  next(): void {
    const errors = auctionFormErrors(this.value(), this.step());
    this.errors.set(errors);
    if (Object.keys(errors).length === 0) {
      this.step.update(step => Math.min(step + 1, AUCTION_FORM_STEPS.length - 1));
    }
    this.focusStep();
  }

  back(): void {
    this.errors.set({});
    if (this.step() === 0) {
      this.cancelled.emit();
    } else {
      this.step.update(step => step - 1);
      this.focusStep();
    }
  }

  /** A step header goes back freely; forward only through valid steps. */
  goTo(index: number): void {
    for (let step = this.step(); step < index; step++) {
      const errors = auctionFormErrors(this.value(), step);
      if (Object.keys(errors).length > 0) {
        this.step.set(step);
        this.errors.set(errors);
        this.focusStep();
        return;
      }
    }
    this.errors.set({});
    this.step.set(index);
    this.focusStep();
  }

  /** Checks every step and emits the form, or opens the first step with errors. */
  submit(): void {
    if (this.saving()) return;
    for (let step = 0; step < AUCTION_FORM_STEPS.length; step++) {
      const errors = auctionFormErrors(this.value(), step);
      if (Object.keys(errors).length > 0) {
        this.step.set(step);
        this.errors.set(errors);
        this.focusStep();
        return;
      }
    }
    this.submitted.emit(this.value());
  }

  /**
   * After the step changes or a check fails, the swapped content would leave the focus on a
   * removed button: it goes to the first invalid field of the step, or to the step itself.
   */
  private focusStep(): void {
    afterNextRender(
      () => {
        const pane = this.host.nativeElement.querySelector<HTMLElement>('.pane');
        (pane?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? pane)?.focus();
      },
      { injector: this.injector },
    );
  }
}
