import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericEmptyState,
  GenericIcon,
  GenericInput,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CasinoSavedPlay } from '../../data-access/casino-play.models';
import { plainNumber, unitAmount } from '../../data-access/casino-room-display';
import {
  MAX_SAVED_PLAY_NAME_LENGTH,
  MAX_SAVED_PLAYS_PER_GAME,
} from '../../data-access/casino-saved-plays.store';

/**
 * Presentational "Mis jugadas" panel shared by roulette and blackjack sidebars:
 * lets the student save the current play under a name, apply any saved play in one tap,
 * rename inline, or delete after confirmation.
 */
@Component({
  selector: 'app-casino-saved-plays',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericEmptyState,
    GenericIcon,
    GenericInput,
    GenericSkeleton,
    GenericTitle,
    TPipe,
  ],
  templateUrl: './casino-saved-plays.component.html',
  styleUrl: './casino-saved-plays.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoSavedPlaysComponent {
  private readonly i18n = inject(I18nPort);

  readonly plays = input<readonly CasinoSavedPlay[]>([]);
  readonly canSave = input(false);
  readonly busy = input(false);
  readonly loading = input(false);
  readonly error = input('');
  /** The endpoint is not deployed yet: show "Disponible pronto" instead of the form and list. */
  readonly unavailable = input(false);

  readonly save = output<string>();
  readonly apply = output<CasinoSavedPlay>();
  readonly rename = output<{ id: number; name: string }>();
  readonly remove = output<number>();

  protected readonly draftName = signal('');
  protected readonly draftError = signal('');
  protected readonly editingId = signal<number | null>(null);
  protected readonly editingName = signal('');
  protected readonly editingError = signal('');
  protected readonly deletingPlay = signal<CasinoSavedPlay | null>(null);

  protected readonly atLimit = computed(() => this.plays().length >= MAX_SAVED_PLAYS_PER_GAME);
  protected readonly countLabel = computed(
    () => `${this.plays().length}/${MAX_SAVED_PLAYS_PER_GAME}`,
  );

  /** Emitted save/rename awaiting the store; the typed name is kept until it succeeds. */
  private pending: 'save' | 'rename' | null = null;

  constructor() {
    // Settled once the store is idle again: clear on success, keep the typed name on error.
    effect(() => {
      const busy = this.busy();
      const failed = this.error() !== '';
      untracked(() => {
        if (busy || !this.pending) return;
        if (!failed && this.pending === 'save') this.draftName.set('');
        if (!failed && this.pending === 'rename') this.cancelRename();
        this.pending = null;
      });
    });
  }

  protected summaryOf(play: CasinoSavedPlay): string {
    this.i18n.lang();
    if (play.game === 'BLACKJACK') {
      return unitAmount(this.i18n, 'chip', play.payload.bet);
    }
    const bets = play.payload.bets;
    const total = bets.reduce((sum, bet) => sum + bet.amount, 0);
    return this.i18n.t('casino.play.savedPlays.rouletteSummary', {
      count: plainNumber(this.i18n, bets.length),
      chips: unitAmount(this.i18n, 'chip', total),
    });
  }

  protected submitSave(event: Event): void {
    event.preventDefault();
    if (!this.canSave() || this.busy() || this.atLimit()) return;
    const trimmed = this.validateLocalName(this.draftName());
    if (!trimmed) return;
    this.draftError.set('');
    this.pending = 'save';
    this.save.emit(trimmed);
  }

  protected startRename(play: CasinoSavedPlay): void {
    if (this.busy()) return;
    this.editingId.set(play.playId);
    this.editingName.set(play.name);
    this.editingError.set('');
  }

  protected cancelRename(): void {
    this.editingId.set(null);
    this.editingName.set('');
    this.editingError.set('');
  }

  protected submitRename(event: Event, playId: number): void {
    event.preventDefault();
    if (this.busy()) return;
    const trimmed = this.validateLocalName(this.editingName(), playId);
    if (!trimmed) return;
    this.editingError.set('');
    this.pending = 'rename';
    this.rename.emit({ id: playId, name: trimmed });
  }

  protected askRemove(play: CasinoSavedPlay): void {
    if (this.busy()) return;
    this.deletingPlay.set(play);
  }

  protected closeRemove(): void {
    this.deletingPlay.set(null);
  }

  protected confirmRemove(): void {
    const play = this.deletingPlay();
    this.deletingPlay.set(null);
    if (!play) return;
    this.remove.emit(play.playId);
  }

  private validateLocalName(raw: string, excludePlayId?: number): string | null {
    const setError = (msg: string): void => {
      if (excludePlayId === undefined) this.draftError.set(msg);
      else this.editingError.set(msg);
    };
    const trimmed = raw.trim();
    if (!trimmed) {
      setError(this.i18n.t('casino.play.savedPlays.errors.nameRequired'));
      return null;
    }
    if (trimmed.length > MAX_SAVED_PLAY_NAME_LENGTH) {
      setError(
        this.i18n.t('casino.play.savedPlays.errors.nameTooLong', {
          max: MAX_SAVED_PLAY_NAME_LENGTH,
        }),
      );
      return null;
    }
    const key = trimmed.toLocaleLowerCase();
    const taken = this.plays().some(
      play => play.playId !== excludePlayId && play.name.trim().toLocaleLowerCase() === key,
    );
    if (taken) {
      setError(this.i18n.t('casino.play.errors.savedPlayNameTaken'));
      return null;
    }
    return trimmed;
  }
}
