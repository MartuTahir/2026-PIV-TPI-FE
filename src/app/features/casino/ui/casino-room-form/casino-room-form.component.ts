import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FormField, form, submit } from '@angular/forms/signals';

import {
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericSectionCard,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSelect,
  GenericSelectOption,
  GenericSwitch,
  GenericTimeField,
} from '@2026-p4-fe/ui';

import { FieldErrors, errorOf, focusFirstInvalid } from '../../../../core/forms';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { enumKey } from '../../data-access/casino-room-display';
import {
  ROOM_NAME_MAX_LENGTH,
  ROULETTE_BET_TYPES,
  RoomFormValue,
  roomFormSchema,
} from '../../data-access/casino-room-form';
import { CasinoGame } from '../../data-access/casino.models';

/** Fields of the form typed as a whole number. */
type NumberKey = {
  [K in keyof RoomFormValue]: RoomFormValue[K] extends string ? K : never;
}[keyof RoomFormValue];

interface NumberField {
  readonly key: NumberKey;
  /** Key under `casino.`: the same label the room detail gives the parameter. */
  readonly label: string;
  readonly unit?: 'coins' | 'chips' | 'seconds' | 'percent';
  /** Key under `casino.form.hint`, for a field with a closed range. */
  readonly hint?: string;
}

interface FieldGroup {
  /** Key under `casino.groups`. */
  readonly title: string;
  readonly fields: readonly NumberField[];
}

const BUY_IN: FieldGroup = {
  title: 'buyIn',
  fields: [
    { key: 'minBuyIn', label: 'config.minBuyIn', unit: 'coins' },
    { key: 'maxBuyIn', label: 'config.maxBuyIn', unit: 'coins' },
    { key: 'maxCashOut', label: 'config.maxCashOut', unit: 'coins' },
  ],
};

/** The parameters of each game, grouped as the room detail groups them. */
const GROUPS: Record<CasinoGame, readonly FieldGroup[]> = {
  ROULETTE: [
    BUY_IN,
    {
      title: 'bets',
      fields: [
        { key: 'minBet', label: 'config.minBet', unit: 'chips' },
        { key: 'maxBetPerSpin', label: 'config.maxBetPerSpin', unit: 'chips' },
      ],
    },
  ],
  BLACKJACK: [
    BUY_IN,
    {
      title: 'bets',
      fields: [
        { key: 'minBet', label: 'config.minBet', unit: 'chips' },
        { key: 'maxBet', label: 'config.maxBet', unit: 'chips' },
      ],
    },
    {
      title: 'table',
      fields: [
        { key: 'seats', label: 'config.seats', hint: 'seats' },
        { key: 'decks', label: 'config.decks', hint: 'decks' },
        {
          key: 'bettingWindowSeconds',
          label: 'config.bettingWindow',
          unit: 'seconds',
          hint: 'bettingWindow',
        },
      ],
    },
    { title: 'rules', fields: [] },
  ],
  TRUCO: [
    { title: 'match', fields: [] },
    {
      title: 'stake',
      fields: [
        { key: 'stake', label: 'config.stake', unit: 'coins', hint: 'stake' },
        {
          key: 'commissionPercent',
          label: 'config.commission',
          unit: 'percent',
          hint: 'commission',
        },
      ],
    },
    {
      title: 'waits',
      fields: [
        { key: 'waitSeconds', label: 'config.waitSeconds', unit: 'seconds', hint: 'waitSeconds' },
        {
          key: 'disconnectToleranceSeconds',
          label: 'config.disconnectTolerance',
          unit: 'seconds',
          hint: 'disconnectTolerance',
        },
      ],
    },
  ],
};

/**
 * The parameters of a room, the same for a new one and for an edit: name, schedule and limits, then
 * the configuration of its game. It starts from `initial` (a template or the saved room) and starts
 * over whenever `initial` changes. Errors show next to the field once it was left or on save.
 */
@Component({
  selector: 'app-casino-room-form',
  imports: [
    FormField,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericSectionCard,
    GenericSegmented,
    GenericSelect,
    GenericSwitch,
    GenericTimeField,
    TPipe,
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
  readonly editing = input(false);
  readonly saving = input(false);
  /** Why the last save failed, already translated. */
  readonly error = input('');
  /** The save failed because the room changed: offers to take its last version. */
  readonly conflict = input(false);

  readonly submitted = output<RoomFormValue>();
  readonly cancelled = output<void>();
  readonly reload = output<void>();

  protected readonly model = linkedSignal(() => this.initial());
  protected readonly roomForm = form(this.model, roomFormSchema);

  protected readonly nameMaxLength = ROOM_NAME_MAX_LENGTH;
  protected readonly betTypes = ROULETTE_BET_TYPES;
  protected readonly key = enumKey;
  protected readonly game = computed(() => this.model().game as CasinoGame);
  protected readonly groups = computed(() => GROUPS[this.game()]);
  protected readonly hasSchedule = computed(
    () => this.model().opensAt !== '' || this.model().closesAt !== '',
  );

  protected readonly payoutOptions = computed(() =>
    this.options('payout', ['THREE_TO_TWO', 'SIX_TO_FIVE']),
  );
  protected readonly modeOptions = computed(() =>
    this.options('mode', ['ONE_VS_ONE', 'TWO_VS_TWO', 'THREE_VS_THREE']),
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

  /** The error of a field in words, once it was left or the form was sent. */
  protected errorOf(field: FieldErrors): string {
    return errorOf(field, 'casino.form.errors', key => this.i18n.t(key));
  }

  protected clearSchedule(): void {
    this.model.update(value => ({ ...value, opensAt: '', closesAt: '' }));
  }

  protected save(event: Event): void {
    event.preventDefault();
    if (this.saving()) return;
    void submit(this.roomForm, {
      action: () => {
        this.submitted.emit(this.model());
        return Promise.resolve();
      },
      onInvalid: () => focusFirstInvalid(this.host.nativeElement, this.injector),
    });
  }

  private options(
    group: string,
    values: string[],
  ): (GenericSelectOption & GenericSegmentedOption)[] {
    this.i18n.lang();
    return values.map(value => ({
      value,
      label: this.i18n.t(`casino.${group}.${enumKey(value)}`),
    }));
  }
}
