import {
  ChangeDetectionStrategy,
  Component,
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
  GenericDateTimeField,
  GenericInput,
  GenericOptionCard,
  GenericOptionCards,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSelect,
  GenericSelectOption,
  GenericStep,
  GenericStepper,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ItemType } from '../../data-access/catalog-manage.models';
import {
  AUCTION_FORM_STEPS,
  AuctionFormErrors,
  AuctionFormValue,
  auctionFormErrors,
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
import { AuctionCardComponent } from '../auction-card/auction-card.component';

/** A base template the professor can auction (lives are left out by the page). */
export interface AuctionTemplateOption {
  readonly templateId: string;
  readonly itemType: ItemType;
  readonly name: string;
  readonly description?: string;
}

const APPLIES = ['ALL', 'THEORETICAL_ONLY', 'PRACTICAL_ONLY', 'NO_EXAMS'] as const;

/**
 * Four-step editor of an auction (item type, details and mechanics, rules, opening) with the open
 * card as the students would see it. Presentational: it validates each step before moving on and
 * emits the whole form; the page turns it into requests.
 */
@Component({
  selector: 'app-auction-form',
  imports: [
    AuctionCardComponent,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericDateTimeField,
    GenericInput,
    GenericOptionCards,
    GenericRadioGroup,
    GenericSelect,
    GenericStepper,
    GenericTextarea,
    TPipe,
  ],
  template: `
    <div class="editor">
      <generic-card class="form-card">
        <form class="form" novalidate (submit)="$event.preventDefault()">
          <generic-stepper
            [steps]="steps()"
            [currentIndex]="step()"
            (stepClick)="goTo($event.index)"
          />

          @switch (step()) {
            @case (0) {
              <fieldset class="pane" tabindex="-1">
                <legend class="pane-title">{{ t('typeTitle') }}</legend>
                <p class="pane-sub">{{ t('typeHint') }}</p>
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
              <fieldset class="pane" tabindex="-1">
                <legend class="pane-title">{{ t('infoTitle') }}</legend>
                <p class="pane-sub">{{ t('infoHint') }}</p>
                <p class="pane-sub">{{ t('requiredNote') }}</p>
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
                  @if (value().itemType === 'SHIELD') {
                    <generic-input
                      type="number"
                      [label]="t('charges')"
                      [min]="1"
                      [required]="true"
                      [error]="error('charges')"
                      [value]="value().charges"
                      (valueChange)="patch({ charges: $event })"
                    />
                    <generic-select
                      [label]="t('applies')"
                      [options]="appliesOptions()"
                      [value]="value().applies"
                      (valueChange)="patchApplies($event)"
                    />
                  } @else {
                    <generic-input
                      inputmode="decimal"
                      [label]="t('multiplier')"
                      [hint]="t('multiplierHint')"
                      [required]="true"
                      [error]="error('multiplier')"
                      [value]="value().multiplier"
                      (valueChange)="patch({ multiplier: $event })"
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
                        type="number"
                        [label]="t('boostDuration')"
                        [min]="1"
                        [required]="true"
                        [error]="error('boostDuration')"
                        [value]="value().boostDuration"
                        (valueChange)="patch({ boostDuration: $event })"
                      />
                    } @else {
                      <generic-input
                        type="number"
                        [label]="t('attempts')"
                        [min]="1"
                        [required]="true"
                        [error]="error('attempts')"
                        [value]="value().attempts"
                        (valueChange)="patch({ attempts: $event })"
                      />
                      <generic-select
                        [label]="t('consumption')"
                        [options]="consumptionOptions()"
                        [value]="value().consumption"
                        (valueChange)="patchConsumption($event)"
                      />
                    }
                  }
                </div>
              </fieldset>
            }
            @case (2) {
              <fieldset class="pane" tabindex="-1">
                <legend class="pane-title">{{ t('rulesTitle') }}</legend>
                <p class="pane-sub">{{ t('rulesHint') }}</p>
                <p class="pane-sub">{{ t('requiredNote') }}</p>
                <generic-option-cards
                  name="auction-mode"
                  [label]="t('modeLabel')"
                  [options]="modeOptions()"
                  [value]="value().mode"
                  (valueChange)="patch({ mode: $event === 'BLIND' ? 'BLIND' : 'VISIBLE' })"
                />
                <div class="grid">
                  <fieldset class="duration full">
                    <legend>{{ t('durationLegend') }}</legend>
                    <div class="duration-fields">
                      <generic-input
                        type="number"
                        [label]="t('days')"
                        [min]="0"
                        [max]="14"
                        [value]="value().days"
                        (valueChange)="patch({ days: $event })"
                      />
                      <generic-input
                        type="number"
                        [label]="t('hours')"
                        [min]="0"
                        [max]="23"
                        [value]="value().hours"
                        (valueChange)="patch({ hours: $event })"
                      />
                    </div>
                    <!-- TODO(ui-kit#pending): no kit duration field (days + hours) with one error. -->
                    @if (errors().duration) {
                      <p class="error" role="alert">{{ error('duration') }}</p>
                    } @else {
                      <p class="hint">{{ t('durationHint') }}</p>
                    }
                  </fieldset>
                  <generic-input
                    type="number"
                    [label]="t('base')"
                    [hint]="t('baseHint')"
                    [min]="0"
                    [error]="error('base')"
                    [value]="value().base"
                    (valueChange)="patch({ base: $event })"
                  />
                  @if (value().mode === 'VISIBLE') {
                    <generic-input
                      type="number"
                      [label]="t('increment')"
                      [hint]="t('incrementHint')"
                      [min]="1"
                      [error]="error('increment')"
                      [value]="value().increment"
                      (valueChange)="patch({ increment: $event })"
                    />
                    <generic-input
                      class="full"
                      type="number"
                      [label]="t('finalPhase')"
                      [hint]="t('finalPhaseHint')"
                      [min]="1"
                      [required]="true"
                      [error]="error('finalPhase')"
                      [value]="value().finalPhase"
                      (valueChange)="patch({ finalPhase: $event })"
                    />
                  }
                </div>
                <generic-callout tone="info" [title]="t('reservedTitle')" [live]="false">
                  <p>{{ t('reservedBody') }}</p>
                </generic-callout>
              </fieldset>
            }
            @default {
              <fieldset class="pane" tabindex="-1">
                <legend class="pane-title">{{ t('launchTitle') }}</legend>
                <p class="pane-sub">{{ t('launchHint') }}</p>
                <generic-radio-group
                  name="auction-launch"
                  [label]="t('launchLabel')"
                  [options]="launchOptions()"
                  [value]="value().launch"
                  (valueChange)="patchLaunch($event)"
                />
                @if (value().launch === 'SCHEDULED') {
                  <p class="pane-sub">{{ t('requiredNote') }}</p>
                  <generic-date-time-field
                    [label]="t('startLabel')"
                    [hint]="t('startHint')"
                    [required]="true"
                    [min]="minStart()"
                    [error]="error('start')"
                    [value]="value().start"
                    (valueChange)="patch({ start: $event })"
                  />
                }
              </fieldset>
            }
          }

          <div class="actions">
            <generic-button variant="ghost" [disabled]="saving()" (click)="back()">
              {{ t(step() === 0 ? 'cancel' : 'back') }}
            </generic-button>
            @if (last()) {
              <generic-button variant="success" [disabled]="saving()" (click)="submit()">
                {{ saving() ? t('saving') : submitLabel() }}
              </generic-button>
            } @else {
              <generic-button variant="primary" (click)="next()">{{ t('next') }}</generic-button>
            }
          </div>
        </form>
      </generic-card>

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
  private readonly i18n = inject(I18nPort);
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

  protected readonly last = computed(() => this.step() === AUCTION_FORM_STEPS.length - 1);

  protected t(key: string, params?: Record<string, string | number>): string {
    this.i18n.lang();
    return this.i18n.t(`marketplace.professor.auctions.form.${key}`, params);
  }

  protected error(field: keyof AuctionFormErrors): string {
    const key = this.errors()[field];
    return key ? this.t(`errors.${key}`) : '';
  }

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
    // Opening right away needs an endpoint tpi-market lacks (see `AUCTION_OPEN_NOW_AVAILABLE`).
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
    return toAuctionCardView(this.i18n, {
      id: 'preview',
      status: 'OPEN',
      mode: value.mode,
      lot: {
        templateId: value.templateId,
        itemType: value.itemType || undefined,
        name: value.name.trim() || this.templateName(),
        configuration: request.lot.configuration,
      },
      baseAmount: request.baseAmount ?? null,
      minIncrement: request.minIncrement ?? null,
      bestBid: null,
      inFinalPhase: false,
    });
  });

  protected readonly previewLeft = computed(() => {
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
    if (template) this.patch({ templateId: template.templateId, itemType: template.itemType });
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
    if (value === 'DRAFT' || value === 'SCHEDULED' || value === 'OPEN')
      this.patch({ launch: value });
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
