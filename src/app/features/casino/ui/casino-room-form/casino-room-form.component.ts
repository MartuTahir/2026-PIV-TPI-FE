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
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FieldTree, FormField, form } from '@angular/forms/signals';

import {
  GenericButton,
  GenericCallout,
  GenericDataItem,
  GenericDataList,
  GenericIcon,
  GenericInput,
  GenericOptionCard,
  GenericOptionCards,
  GenericSegmented,
  GenericSegmentedOption,
  GenericStep,
  GenericStepper,
  GenericSwitch,
  GenericTimeField,
} from '@2026-p4-fe/ui';

import { FieldErrors, focusFirstInvalid } from '../../../../core/forms';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintBesideTitleDirective } from '../../../../core/ui/help-hint/help-hint-beside-title.directive';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { WholeNumberFieldDirective } from '../../../../core/ui/whole-number-field/whole-number-field.directive';
import { CASINO_HELP_TOPICS } from '../../help-topics';
import {
  durationText,
  enumKey,
  plainNumber,
  unitAmount,
} from '../../data-access/casino-room-display';
import {
  CASINO_DIFFICULTIES,
  CASINO_GAMES,
  ROOM_LIMITS,
  ROOM_NAME_MAX_LENGTH,
  ROOM_STEPS,
  ROOM_STEP_FIELDS,
  ROULETTE_BET_TYPES,
  RoomFieldKey,
  RoomFormValue,
  RoomLimitKey,
  RoomStep,
  maxRoundPayout,
  offeredBetTypes,
  previewRoom,
  roomFormSchema,
  stepOfField,
  trucoSplit,
  whole,
} from '../../data-access/casino-room-form';
import {
  BlackjackConfig,
  CasinoGame,
  CasinoRoomTemplate,
  RouletteBetType,
  RouletteConfig,
  TrucoConfig,
} from '../../data-access/casino.models';
import { CasinoRoomPreviewComponent } from '../casino-room-preview/casino-room-preview.component';

/** What the editor knows of the bank of the course, for the note of the coins step. */
export type CasinoBankState =
  | { readonly kind: 'loading' | 'missing' | 'unknown' }
  | { readonly kind: 'ready'; readonly budget: number };

/** Fields of the form typed as a whole number. */
type NumberKey = Exclude<
  {
    [K in keyof RoomFormValue]: RoomFormValue[K] extends string ? K : never;
  }[keyof RoomFormValue],
  | 'game'
  | 'template'
  | 'name'
  | 'opensAt'
  | 'closesAt'
  | 'blackjackPayout'
  | 'mode'
  | 'points'
  | 'withFlor'
>;

/** One number field of a pane. */
interface NumberField {
  readonly key: NumberKey & RoomLimitKey;
  /** Full dictionary key of the label. */
  readonly label: string;
  /** Full dictionary key of the (i). */
  readonly tip: string;
  readonly unit?: 'coins' | 'chips' | 'seconds' | 'percent';
  /** Shows the range under the field. */
  readonly rangeHint?: boolean;
  /** Full dictionary key of a hint of its own. */
  readonly hint?: string;
}

const field = (
  key: NumberField['key'],
  label: string,
  unit?: NumberField['unit'],
  extra: Partial<NumberField> = {},
): NumberField => ({ key, label, tip: `casino.form.tips.${key}`, unit, ...extra });

const STEP_HELP: Record<RoomStep, keyof typeof CASINO_HELP_TOPICS> = {
  game: 'roomGame',
  room: 'roomData',
  coins: 'roomCoins',
  rules: 'roomRules',
  review: 'roomReview',
};

/** Colour of the selected card of each game: the same accent its badge has across the casino. */
const GAME_COLOR: Record<CasinoGame, string> = {
  ROULETTE: 'var(--accent-primary-fill)',
  BLACKJACK: 'var(--accent-secondary-fill)',
  TRUCO: 'var(--accent-gold-fill)',
};

/**
 * The editor of a room, in steps like the item editor of the catalog: the game and its template,
 * the room, the coins, the rules and a review, with the card the students will see beside it.
 * "Siguiente" checks the step on screen; an error shows once its field was left or the step was
 * checked. Presentational: the page loads the templates and the bank, and saves.
 */
@Component({
  selector: 'app-casino-room-form',
  imports: [
    CasinoRoomPreviewComponent,
    FormField,
    GenericButton,
    GenericCallout,
    GenericDataList,
    GenericIcon,
    GenericInput,
    HelpHintBesideTitleDirective,
    GenericOptionCards,
    GenericSegmented,
    GenericStepper,
    GenericSwitch,
    GenericTimeField,
    HelpHintComponent,
    NgTemplateOutlet,
    TPipe,
    WholeNumberFieldDirective,
  ],
  templateUrl: './casino-room-form.component.html',
  styleUrl: './casino-room-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoRoomFormComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** A template (create) or the saved room (edit), as form values. */
  readonly initial = input.required<RoomFormValue>();
  /** The templates of the picked game, for the detail of each level. */
  readonly templates = input<readonly CasinoRoomTemplate[]>([]);
  /** Create only: the game and the template picked, ahead of the values they bring. */
  readonly pickedGame = input('');
  readonly pickedTemplate = input('');
  readonly editing = input(false);
  readonly saving = input(false);
  /** Why the last save failed, already translated. */
  readonly error = input('');
  /** The save failed because the room changed: offers to take its last version. */
  readonly conflict = input(false);
  /** Fields the backend rejected on the last save. */
  readonly serverFields = input<readonly RoomFieldKey[]>([]);
  readonly bank = input<CasinoBankState>({ kind: 'loading' });

  readonly gamePick = output<CasinoGame>();
  readonly templatePick = output<string>();
  readonly submitted = output<RoomFormValue>();
  readonly cancelled = output<void>();
  readonly reload = output<void>();

  protected readonly model = linkedSignal(() => this.initial());
  protected readonly roomForm = form(this.model, roomFormSchema);

  protected readonly helpTopics = CASINO_HELP_TOPICS;
  protected readonly nameMaxLength = ROOM_NAME_MAX_LENGTH;
  protected readonly betTypes = ROULETTE_BET_TYPES;
  protected readonly limits = ROOM_LIMITS;
  protected readonly key = enumKey;
  protected readonly game = computed(() => this.model().game as CasinoGame);

  // ---------- Steps ----------

  /** Editing opens on the room: the game and the template cannot change. */
  private readonly firstIndex = computed(() => (this.editing() ? 1 : 0));
  protected readonly stepIndex = linkedSignal<number>(() => this.firstIndex());
  protected readonly step = computed(() => ROOM_STEPS[this.stepIndex()]);
  /** Furthest step reached: a new room cannot jump ahead of it from the stepper. */
  private readonly furthest = linkedSignal<number, number>({
    source: this.stepIndex,
    computation: (index, previous) => Math.max(index, previous?.value ?? 0),
  });
  protected readonly isLast = computed(() => this.stepIndex() === ROOM_STEPS.length - 1);
  protected readonly steps = computed((): GenericStep[] => {
    this.i18n.lang();
    return ROOM_STEPS.map((id, index) => ({
      id,
      label: this.stepLabel(id),
      locked: !this.editing() && index > this.furthest(),
    }));
  });
  protected readonly stepHelp = computed(() => {
    const step = this.step();
    return CASINO_HELP_TOPICS[
      step === 'coins' && this.game() === 'TRUCO' ? 'roomCoinsTruco' : STEP_HELP[step]
    ];
  });
  /** Message of the footer when "Siguiente" found errors. */
  protected readonly stepMessage = signal('');

  protected readonly backLabel = computed(() => {
    this.i18n.lang();
    const index = this.stepIndex();
    return index <= this.firstIndex()
      ? this.i18n.t('casino.form.cancel')
      : this.i18n.t('casino.form.backTo', {
          step: this.stepLabel(ROOM_STEPS[index - 1]).toLowerCase(),
        });
  });
  protected readonly nextLabel = computed(() => {
    this.i18n.lang();
    if (!this.isLast()) {
      return this.i18n.t('casino.form.nextTo', {
        step: this.stepLabel(ROOM_STEPS[this.stepIndex() + 1]).toLowerCase(),
      });
    }
    if (this.saving()) return this.i18n.t('casino.form.saving');
    return this.i18n.t(this.editing() ? 'casino.form.save' : 'casino.form.create');
  });

  // ---------- Game step ----------

  protected readonly gameValue = computed(() => this.pickedGame() || this.model().game);
  protected readonly templateValue = computed(() => this.pickedTemplate() || this.model().template);
  protected readonly gameOptions = computed((): GenericOptionCard[] => {
    this.i18n.lang();
    return CASINO_GAMES.map(game => ({
      value: game,
      title: this.i18n.t(`casino.game.${enumKey(game)}`),
      description: this.i18n.t(`casino.form.gameCard.${enumKey(game)}`),
      tag: this.i18n.t(`casino.form.gameTag.${game === 'TRUCO' ? 'players' : 'banked'}`),
      tagTone: game === 'TRUCO' ? 'gold' : 'primary',
      color: GAME_COLOR[game],
      disabled: this.editing(),
    }));
  });
  protected readonly templateOptions = computed((): GenericOptionCard[] => {
    this.i18n.lang();
    return CASINO_DIFFICULTIES.map(level => {
      const key = enumKey(level);
      const template = this.templates().find(item => item.template === level);
      const facts = template ? ` ${this.tierFacts(template)}` : '';
      return {
        value: level,
        title: this.i18n.t(`casino.form.difficulty.${key}`),
        description: this.i18n.t(`casino.form.difficultyWhy.${key}`) + facts,
        disabled: this.editing(),
      };
    });
  });

  // ---------- Room step ----------

  protected readonly nameCount = computed(() => {
    this.i18n.lang();
    return this.i18n.t('casino.form.nameCount', {
      n: this.model().name.length,
      max: ROOM_NAME_MAX_LENGTH,
    });
  });

  // ---------- Coins step ----------

  protected readonly coinFields = computed((): NumberField[] => [
    field('minBuyIn', 'casino.config.minBuyIn', 'coins'),
    field('maxBuyIn', 'casino.config.maxBuyIn', 'coins'),
    field('maxCashOut', 'casino.config.maxCashOut', 'coins'),
  ]);
  protected readonly betFields = computed((): NumberField[] => [
    field('minBet', 'casino.config.minBet', 'chips'),
    this.game() === 'ROULETTE'
      ? field('maxBetPerSpin', 'casino.config.maxBetPerSpin', 'chips')
      : field('maxBet', 'casino.config.maxBet', 'chips'),
  ]);
  protected readonly trucoFields: readonly NumberField[] = [
    field('stake', 'casino.config.stake', 'coins', { hint: 'casino.form.hint.stake' }),
    field('commissionPercent', 'casino.config.commission', 'percent', { rangeHint: true }),
  ];

  /** The note of the bank under the bets: the rule tpi-market checks before publishing. */
  protected readonly bankNote = computed((): { tone: 'info' | 'warning'; text: string } | null => {
    this.i18n.lang();
    if (this.game() === 'TRUCO') return null;
    const bank = this.bank();
    if (bank.kind !== 'ready') {
      if (bank.kind === 'missing') {
        return { tone: 'warning', text: this.i18n.t('casino.form.bank.notConfigured') };
      }
      return bank.kind === 'unknown'
        ? { tone: 'info', text: this.i18n.t('casino.form.bank.unknown') }
        : null;
    }
    const need = maxRoundPayout(this.model());
    if (need === null) return null;
    const params = { need: this.num(need), budget: this.num(bank.budget) };
    return need > bank.budget
      ? { tone: 'warning', text: this.i18n.t('casino.form.bank.short', params) }
      : { tone: 'info', text: this.i18n.t('casino.form.bank.covered', params) };
  });

  // ---------- Rules step ----------

  protected readonly timeFields = computed((): NumberField[] => {
    const game = this.game();
    const turn = field('turnTimeoutSeconds', 'casino.config.turnTimeout', 'seconds', {
      tip: `casino.form.tips.turn${game === 'TRUCO' ? 'Truco' : 'Blackjack'}`,
    });
    const idle = field('idleTimeoutSeconds', 'casino.config.idleTimeout', 'seconds', {
      tip: game === 'TRUCO' ? 'casino.form.tips.idleTruco' : 'casino.form.tips.idleTimeoutSeconds',
    });
    switch (game) {
      // The roulette has no turns: only the session closes when idle.
      case 'ROULETTE':
        return [idle];
      case 'BLACKJACK':
        return [
          field('bettingWindowSeconds', 'casino.config.bettingWindow', 'seconds', {
            rangeHint: true,
          }),
          turn,
          idle,
        ];
      case 'TRUCO':
        return [
          turn,
          idle,
          field('waitSeconds', 'casino.config.waitSeconds', 'seconds', { rangeHint: true }),
          field('disconnectToleranceSeconds', 'casino.config.disconnectTolerance', 'seconds', {
            rangeHint: true,
          }),
        ];
    }
  });
  protected readonly tableFields: readonly NumberField[] = [
    field('seats', 'casino.config.seats', undefined, { rangeHint: true }),
    field('decks', 'casino.config.decks', undefined, { rangeHint: true }),
  ];
  protected readonly blackjackPayoutOptions = computed(() =>
    this.segmentOptions('payout', ['THREE_TO_TWO', 'SIX_TO_FIVE']),
  );
  protected readonly modeOptions = computed(() =>
    this.segmentOptions('mode', ['ONE_VS_ONE', 'TWO_VS_TWO', 'THREE_VS_THREE']),
  );
  protected readonly pointsOptions = computed((): GenericSegmentedOption[] => {
    this.i18n.lang();
    return ['15', '30'].map(value => ({
      value,
      label: this.i18n.t('casino.value.points', { n: value }),
    }));
  });
  protected readonly florOptions = computed((): GenericSegmentedOption[] => {
    this.i18n.lang();
    return ['yes', 'no'].map(value => ({
      value,
      label: this.i18n.t(`casino.form.flor.${value}`),
    }));
  });
  protected readonly plays = [
    'allowDouble',
    'allowSplit',
    'allowInsurance',
    'dealerHitsSoft17',
  ] as const;

  // ---------- Review and preview ----------

  protected readonly reviewGroups = computed((): { title: string; items: GenericDataItem[] }[] => {
    this.i18n.lang();
    const room = previewRoom(this.model());
    const value = this.model();
    const t = (key: string, params?: Record<string, string | number>): string =>
      this.i18n.t(key, params);
    const item = (label: string, text: string | number): GenericDataItem => ({
      label: t(label),
      value: text,
    });
    const seconds = (raw: string): string => durationText(this.i18n, whole(raw) || 0);
    const schedule = value.allDay
      ? t('casino.value.allDay')
      : t('casino.value.schedule', { from: value.opensAt, to: value.closesAt });
    const groups = [
      {
        title: t('casino.form.steps.game'),
        items: [
          item('casino.config.game', t(`casino.game.${enumKey(room.game)}`)),
          item(
            'casino.form.review.template',
            t(`casino.form.difficulty.${enumKey(value.template)}`),
          ),
        ],
      },
      {
        title: t('casino.form.steps.room'),
        items: [
          item('casino.form.review.name', value.name.trim() || '—'),
          item('casino.config.schedule', schedule),
          item('casino.form.sessionsPerDay', room.sessionsPerDay ?? 0),
        ],
      },
    ];
    switch (room.game) {
      case 'TRUCO': {
        const config = room.config;
        groups.push(
          {
            title: t('casino.form.steps.coins'),
            items: [
              item('casino.config.stake', unitAmount(this.i18n, 'coin', config.stake)),
              item(
                'casino.config.commission',
                t('casino.value.percent', { n: config.commissionPercent }),
              ),
            ],
          },
          {
            title: t('casino.form.steps.rules'),
            items: [
              item('casino.config.mode', t(`casino.mode.${enumKey(config.mode)}`)),
              item('casino.config.points', t('casino.value.points', { n: config.points })),
              item('casino.form.flor.label', t(`casino.form.flor.${value.withFlor}`)),
              item('casino.config.turnTimeout', seconds(value.turnTimeoutSeconds)),
              item('casino.config.idleTimeout', seconds(value.idleTimeoutSeconds)),
              item('casino.form.review.waitSeconds', seconds(value.waitSeconds)),
              item('casino.config.disconnectTolerance', seconds(value.disconnectToleranceSeconds)),
            ],
          },
        );
        break;
      }
      case 'ROULETTE':
      case 'BLACKJACK': {
        const config = room.config;
        const maxBet = 'maxBetPerSpin' in config ? config.maxBetPerSpin : config.maxBet;
        groups.push({
          title: t('casino.form.steps.coins'),
          items: [
            item(
              'casino.form.review.buyIn',
              t('casino.value.coinRange', {
                min: this.num(config.minBuyIn),
                max: this.num(config.maxBuyIn),
              }),
            ),
            item('casino.config.maxCashOut', unitAmount(this.i18n, 'coin', config.maxCashOut)),
            item(
              'casino.form.review.bet',
              t('casino.value.chipRange', {
                min: this.num(config.minBet),
                max: this.num(maxBet),
              }),
            ),
          ],
        });
        groups.push({ title: t('casino.form.steps.rules'), items: this.rulesReview(value) });
        break;
      }
    }
    return groups;
  });

  protected readonly preview = computed(() => previewRoom(this.model()));
  /** The numbers of the room in plain words, under the preview card. */
  protected readonly reading = computed((): string[] => {
    this.i18n.lang();
    const value = this.model();
    if (value.game === 'TRUCO') {
      const split = trucoSplit(value);
      if (!split) return [];
      return [
        this.i18n.t('casino.form.reading.truco', {
          stake: unitAmount(this.i18n, 'coin', split.stake),
          each: this.num(split.eachWinner),
        }),
        split.bank
          ? this.i18n.t('casino.form.reading.trucoBank', {
              coins: unitAmount(this.i18n, 'coin', split.bank),
            })
          : this.i18n.t('casino.form.reading.trucoNoBank'),
      ];
    }
    const maxBet = whole(value.game === 'ROULETTE' ? value.maxBetPerSpin : value.maxBet);
    const numbers = [value.minBuyIn, value.maxBuyIn, value.minBet, value.maxCashOut].map(whole);
    if ([...numbers, maxBet].some(Number.isNaN)) return [];
    const [minBuyIn, maxBuyIn, minBet, maxCashOut] = numbers;
    return [
      this.i18n.t('casino.form.reading.banked', {
        buyIn: this.i18n.t('casino.form.reading.buyInRange', {
          min: this.num(minBuyIn),
          max: this.num(maxBuyIn),
        }),
        bet: this.i18n.t('casino.form.reading.betRange', {
          min: this.num(minBet),
          max: this.num(maxBet),
        }),
        per: this.i18n.t(
          `casino.form.reading.${value.game === 'ROULETTE' ? 'perSpin' : 'perRound'}`,
        ),
      }),
      this.i18n.t('casino.form.reading.cashOut', {
        chips: unitAmount(this.i18n, 'chip', maxCashOut),
      }),
    ];
  });

  // ---------- Errors ----------

  /** Values of the fields the backend rejected, as they were sent: the error lasts until they change. */
  private readonly rejected = signal<ReadonlyMap<RoomFieldKey, unknown>>(new Map());

  constructor() {
    // A rejected save: mark the fields, keep what was sent and go to the first of them.
    effect(() => {
      const fields = this.serverFields();
      untracked(() => {
        const value = this.model();
        this.rejected.set(new Map(fields.map(key => [key, value[key]])));
        if (!fields.length) return;
        for (const key of fields) this.fieldTree(key)().markAsTouched();
        this.stepIndex.set(ROOM_STEPS.indexOf(stepOfField(fields[0])));
        this.focusInvalid();
      });
    });
  }

  /** The error of a field in words, once it was left or its step was checked. */
  protected errorOf(key: RoomFieldKey): string {
    const tree = this.fieldTree(key);
    const client = this.errorText(tree(), this.limitOf(key));
    if (client) return client;
    const rejected = this.rejected();
    return rejected.has(key) && rejected.get(key) === this.model()[key]
      ? this.i18n.t('casino.form.errors.server')
      : '';
  }

  /** The error of the payout or the cap of a bet type. */
  protected betErrorOf(type: RouletteBetType, part: 'payout' | 'maxBet'): string {
    return this.errorText(
      this.roomForm.betTypes[type][part](),
      part === 'payout' ? 'payout' : 'betCap',
    );
  }

  /** The error of the bet types as a whole (none offered), or the one the backend gave them. */
  protected readonly betTypesError = computed(() => {
    const own = this.errorText(this.roomForm.betTypes(), undefined, true);
    if (own) return own;
    const rejected = this.rejected();
    return rejected.has('betTypes') && rejected.get('betTypes') === this.model().betTypes
      ? this.i18n.t('casino.form.errors.server')
      : '';
  });

  /** Largest value a number field takes: the input refuses more while it is typed. */
  protected maxOf(item: NumberField): number {
    return ROOM_LIMITS[item.key][1];
  }

  protected hintOf(item: NumberField): string {
    if (item.hint) return this.i18n.t(item.hint);
    if (!item.rangeHint) return '';
    const [min, max] = ROOM_LIMITS[item.key];
    return item.unit && item.unit !== 'percent'
      ? this.i18n.t('casino.form.hint.rangeUnit', {
          min: this.num(min),
          max: this.num(max),
          unit: this.i18n.t(`casino.form.unit.${item.unit}`),
        })
      : this.i18n.t('casino.form.hint.range', {
          min: this.num(min),
          max: item.unit === 'percent' ? `${this.num(max)} %` : this.num(max),
        });
  }

  protected numberField(key: NumberKey): FieldTree<string> {
    return this.roomForm[key];
  }

  // ---------- Actions ----------

  protected pickGame(value: string | undefined): void {
    if (value && !this.editing()) this.gamePick.emit(value as CasinoGame);
  }

  protected pickTemplate(value: string | undefined): void {
    if (value && !this.editing()) this.templatePick.emit(value);
  }

  protected toggleBetType(type: RouletteBetType, on: boolean): void {
    this.roomForm.betTypes[type].on().value.set(on);
    this.roomForm.betTypes().markAsTouched({ skipDescendants: true });
  }

  protected onStepClick(event: { step: GenericStep; index: number }): void {
    this.goTo(event.index);
  }

  protected back(): void {
    const index = this.stepIndex();
    if (index <= this.firstIndex()) {
      this.cancelled.emit();
      return;
    }
    this.show(index - 1);
  }

  /** "Siguiente" and Enter: checks the step on screen, then moves on or, on the last one, saves. */
  protected next(event: Event): void {
    event.preventDefault();
    if (this.saving()) return;
    if (!this.isLast()) {
      this.goTo(this.stepIndex() + 1);
      return;
    }
    const invalid = ROOM_STEPS.findIndex(step => !this.checkStep(step));
    if (invalid >= 0) {
      this.stop(invalid);
      return;
    }
    this.submitted.emit(this.model());
  }

  /** Going back is always allowed; going ahead stops at the first step that is not valid yet. */
  private goTo(target: number): void {
    for (let index = this.stepIndex(); index < target; index++) {
      if (!this.checkStep(ROOM_STEPS[index])) {
        this.stop(index);
        return;
      }
    }
    this.show(target);
  }

  /** Marks every field of a step as touched, so their errors show; `true` when none has one. */
  private checkStep(step: RoomStep): boolean {
    let valid = true;
    for (const key of ROOM_STEP_FIELDS[step]) {
      const state = this.fieldTree(key)();
      state.markAsTouched();
      if (state.invalid()) valid = false;
    }
    return valid;
  }

  private stop(index: number): void {
    this.stepIndex.set(index);
    this.stepMessage.set(this.i18n.t('casino.form.stepInvalid'));
    this.focusInvalid();
  }

  private show(index: number): void {
    this.stepMessage.set('');
    this.stepIndex.set(index);
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('.pane-title [tabindex]')?.focus(),
      { injector: this.injector },
    );
  }

  private focusInvalid(): void {
    focusFirstInvalid(this.host.nativeElement, this.injector);
  }

  // ---------- Helpers ----------

  private fieldTree(key: RoomFieldKey): FieldTree<unknown> {
    return this.roomForm[key];
  }

  private limitOf(key: RoomFieldKey): RoomLimitKey | undefined {
    return key in ROOM_LIMITS ? (key as RoomLimitKey) : undefined;
  }

  /** The first error of a field in words, once touched; `range` names its bounds. */
  private errorText(state: FieldErrors, limit?: RoomLimitKey, own = false): string {
    if (!state.touched()) return '';
    const errors = state.errors();
    // A group shows only its own error: the ones of its fields show next to them.
    const first = own ? errors.find(error => error.kind === 'noTypes') : errors[0];
    if (!first) return '';
    if (first.kind === 'range' && limit) {
      const [min, max] = ROOM_LIMITS[limit];
      return this.i18n.t('casino.form.errors.range', { min: this.num(min), max: this.num(max) });
    }
    return this.i18n.t(`casino.form.errors.${first.kind}`);
  }

  private num(value: number): string {
    return plainNumber(this.i18n, value);
  }

  private stepLabel(step: RoomStep): string {
    return this.i18n.t(`casino.form.steps.${step}`);
  }

  private tierFacts(template: CasinoRoomTemplate): string {
    const config = template.config;
    if (template.game === 'TRUCO') {
      const truco = config as TrucoConfig;
      return this.i18n.t('casino.form.tierFactsTruco', {
        mode: this.i18n.t(`casino.mode.${enumKey(truco.mode)}`),
        stake: this.num(truco.stake),
        commission: truco.commissionPercent,
      });
    }
    const banked = config as RouletteConfig | BlackjackConfig;
    return this.i18n.t('casino.form.tierFacts', {
      min: this.num(banked.minBuyIn),
      max: this.num(banked.maxBuyIn),
      bet: this.num('maxBetPerSpin' in banked ? banked.maxBetPerSpin : banked.maxBet),
    });
  }

  private rulesReview(value: RoomFormValue): GenericDataItem[] {
    const t = (key: string, params?: Record<string, string | number>): string =>
      this.i18n.t(key, params);
    const seconds = (raw: string): string => durationText(this.i18n, whole(raw) || 0);
    if (value.game === 'ROULETTE') {
      const straight = value.betTypes.STRAIGHT;
      const cap = whole(straight.maxBet);
      return [
        { label: t('casino.config.idleTimeout'), value: seconds(value.idleTimeoutSeconds) },
        {
          label: t('casino.form.review.offered'),
          value: t('casino.form.review.offeredValue', {
            n: offeredBetTypes(value).length,
            total: ROULETTE_BET_TYPES.length,
          }),
        },
        {
          label: t('casino.betType.straight'),
          value: !straight.on
            ? t('casino.form.review.none')
            : Number.isNaN(cap)
              ? t('casino.value.payout', { n: straight.payout })
              : t('casino.value.payoutWithCap', { n: straight.payout, max: this.num(cap) }),
        },
      ];
    }
    const yes = (on: boolean): string => t(on ? 'casino.value.yes' : 'casino.value.no');
    return [
      { label: t('casino.config.bettingWindow'), value: seconds(value.bettingWindowSeconds) },
      { label: t('casino.config.turnTimeout'), value: seconds(value.turnTimeoutSeconds) },
      {
        label: t('casino.form.review.table'),
        value: t('casino.form.review.tableValue', { seats: value.seats, decks: value.decks }),
      },
      {
        label: t('casino.config.blackjackPayout'),
        value: t(`casino.payout.${enumKey(value.blackjackPayout)}`),
      },
      {
        label: t('casino.form.review.plays'),
        value: [value.allowDouble, value.allowSplit, value.allowInsurance].map(yes).join(' / '),
      },
      { label: t('casino.form.review.soft17'), value: yes(value.dealerHitsSoft17) },
    ];
  }

  private segmentOptions(group: string, values: string[]): GenericSegmentedOption[] {
    this.i18n.lang();
    return values.map(value => ({
      value,
      label: this.i18n.t(`casino.${group}.${enumKey(value)}`),
    }));
  }
}
