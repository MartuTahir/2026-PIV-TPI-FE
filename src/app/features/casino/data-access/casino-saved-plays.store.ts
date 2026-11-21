import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';

import { valueOr } from '../../../core/http';
import { I18nPort } from '../../../core/i18n';
import { extractMarketSlug } from '../../marketplace/data-access/market-api-error';
import { casinoErrorText } from './casino-errors';
import {
  CasinoSavedPlay,
  CasinoSavedPlayGame,
  CasinoSavedPlayPayload,
  RouletteBetDraft,
} from './casino-play.models';
import { CasinoSavedPlaysService } from './casino-saved-plays.service';
import { RouletteBetType, RouletteConfig } from './casino.models';

/** Maximum saved plays allowed per student, course and game. */
export const MAX_SAVED_PLAYS_PER_GAME = 20;

/** Maximum length of a trimmed saved-play name. */
export const MAX_SAVED_PLAY_NAME_LENGTH = 40;

/** Why a saved roulette play cannot be applied to the current room or chip balance. */
export type RouletteFitReason =
  | 'empty'
  | 'typeDisabled'
  | 'invalidSelection'
  | 'belowMinBet'
  | 'aboveTypeCap'
  | 'aboveSpinCap'
  | 'insufficientChips';

export interface FitRoulettePlayResult {
  readonly ok: boolean;
  readonly reason?: RouletteFitReason;
  readonly totalStake: number;
}

function isSelectionValid(type: RouletteBetType, selection: number | null | undefined): boolean {
  switch (type) {
    case 'STRAIGHT':
      return (
        typeof selection === 'number' &&
        Number.isInteger(selection) &&
        selection >= 0 &&
        selection <= 36
      );
    case 'DOZEN':
    case 'COLUMN':
      return (
        typeof selection === 'number' &&
        Number.isInteger(selection) &&
        selection >= 1 &&
        selection <= 3
      );
    default:
      return selection === undefined || selection === null;
  }
}

/**
 * Checks whether a list of roulette bets fits the room's limits and the student's current chips,
 * mirroring `RouletteEngine.validate` on the backend.
 */
export function fitRoulettePlay(
  bets: readonly RouletteBetDraft[],
  limits: RouletteConfig,
  chips: number,
): FitRoulettePlayResult {
  if (bets.length === 0) {
    return { ok: false, reason: 'empty', totalStake: 0 };
  }

  const payouts = limits.payoutByType ?? {};
  const caps = limits.maxBetByType ?? {};
  const stakeBySpot = new Map<string, number>();
  let totalStake = 0;

  for (const bet of bets) {
    if (payouts[bet.type] === undefined) {
      return { ok: false, reason: 'typeDisabled', totalStake };
    }
    if (!isSelectionValid(bet.type, bet.selection)) {
      return { ok: false, reason: 'invalidSelection', totalStake };
    }
    if (!Number.isInteger(bet.amount) || bet.amount < limits.minBet) {
      return { ok: false, reason: 'belowMinBet', totalStake };
    }
    totalStake += bet.amount;

    const spotKey = `${bet.type}:${bet.selection ?? ''}`;
    const stacked = (stakeBySpot.get(spotKey) ?? 0) + bet.amount;
    stakeBySpot.set(spotKey, stacked);

    const typeLimit = caps[bet.type];
    if (typeLimit !== undefined && stacked > typeLimit) {
      return { ok: false, reason: 'aboveTypeCap', totalStake };
    }
  }

  if (totalStake > limits.maxBetPerSpin) {
    return { ok: false, reason: 'aboveSpinCap', totalStake };
  }
  if (totalStake > chips) {
    return { ok: false, reason: 'insufficientChips', totalStake };
  }
  return { ok: true, totalStake };
}

function sortNewestFirst(plays: readonly CasinoSavedPlay[]): CasinoSavedPlay[] {
  return [...plays].sort(
    (left, right) => right.updatedAt.localeCompare(left.updatedAt) || right.playId - left.playId,
  );
}

/**
 * Signal store for the student's saved plays ("Mis jugadas") of one course and game, backed by
 * `CasinoSavedPlaysService`. Validates locally before calling the API, updates the list
 * immediately on success, and reloads on `not-found` or `version-conflict`.
 */
@Injectable({ providedIn: 'root' })
export class CasinoSavedPlaysStore {
  private readonly service = inject(CasinoSavedPlaysService);
  private readonly i18n = inject(I18nPort);

  private readonly courseId = signal<string | undefined>(undefined);
  private readonly game = signal<CasinoSavedPlayGame | undefined>(undefined);

  private readonly playsResource = this.service.plays(
    () => this.courseId(),
    () => this.game(),
  );

  private readonly items = linkedSignal<readonly CasinoSavedPlay[]>(() =>
    sortNewestFirst(valueOr(this.playsResource, undefined) ?? []),
  );

  private readonly mutating = signal(false);
  private readonly actionError = signal('');

  /** Saved plays of the bound course and game, newest updated first. */
  readonly plays = computed<readonly CasinoSavedPlay[]>(() => this.items());

  /** True while loading the list from the server. */
  readonly loading = computed(() => this.playsResource.isLoading());

  /** True while a create, rename or delete request is in flight. */
  readonly busy = computed(() => this.mutating());

  /**
   * The saved-plays endpoint is not deployed yet (404 or 501 on the list): the panel shows
   * "Disponible pronto" instead of a generic error.
   */
  readonly unavailable = computed(() => {
    const status = (this.playsResource.error() as { status?: unknown } | undefined)?.status;
    return status === 404 || status === 501;
  });

  /** Translated validation, load or command error, empty when clean. */
  readonly error = computed(() => {
    this.i18n.lang();
    const local = this.actionError();
    if (local) return local;
    const loadFailure = this.playsResource.error();
    return loadFailure && !this.unavailable() ? casinoErrorText(this.i18n, loadFailure) : '';
  });

  /** Binds the store to a course and game, loading its saved plays. */
  bind(courseId: string, game: CasinoSavedPlayGame): void {
    this.actionError.set('');
    this.courseId.set(courseId);
    this.game.set(game);
  }

  /** Reloads the list from the server. */
  reload(): void {
    this.actionError.set('');
    this.playsResource.reload();
  }

  /** Clears the current error message. */
  clearError(): void {
    this.actionError.set('');
  }

  /** Saves a new play after client-side validation. */
  save(name: string, payload: CasinoSavedPlayPayload): void {
    const course = this.courseId();
    const game = this.game();
    if (!course || !game || this.rejectWhileMutating()) return;

    const trimmed = this.validateName(name);
    if (!trimmed) return;
    if (this.items().length >= MAX_SAVED_PLAYS_PER_GAME) {
      this.actionError.set(
        this.i18n.t('casino.play.savedPlays.errors.limitReached', {
          max: MAX_SAVED_PLAYS_PER_GAME,
        }),
      );
      return;
    }

    this.actionError.set('');
    this.mutating.set(true);
    this.service.create(course, { game, name: trimmed, payload }).subscribe({
      next: created => {
        this.mutating.set(false);
        this.items.update(list =>
          sortNewestFirst([created, ...list.filter(item => item.playId !== created.playId)]),
        );
      },
      error: (failure: unknown) => this.handleMutationError(failure),
    });
  }

  /** Renames an existing saved play (accepts either the play object or its id). */
  rename(playOrId: CasinoSavedPlay | number, name: string): void {
    const course = this.courseId();
    if (!course || this.rejectWhileMutating()) return;
    const target =
      typeof playOrId === 'number' ? this.items().find(item => item.playId === playOrId) : playOrId;
    if (!target) return;

    const trimmed = this.validateName(name, target.playId);
    if (!trimmed) return;

    this.actionError.set('');
    this.mutating.set(true);
    this.service
      .update(course, target.playId, {
        name: trimmed,
        payload: target.payload,
        version: target.version,
      })
      .subscribe({
        next: updated => {
          this.mutating.set(false);
          this.items.update(list =>
            sortNewestFirst(list.map(item => (item.playId === updated.playId ? updated : item))),
          );
        },
        error: (failure: unknown) => this.handleMutationError(failure),
      });
  }

  /** Deletes a saved play (accepts either the play object or its id). */
  remove(playOrId: CasinoSavedPlay | number): void {
    const course = this.courseId();
    if (!course || this.rejectWhileMutating()) return;
    const playId = typeof playOrId === 'number' ? playOrId : playOrId.playId;

    this.actionError.set('');
    this.mutating.set(true);
    this.service.remove(course, playId).subscribe({
      next: () => {
        this.mutating.set(false);
        this.items.update(list => list.filter(item => item.playId !== playId));
      },
      error: (failure: unknown) => this.handleMutationError(failure),
    });
  }

  /** True (with a visible error) when another create/rename/delete is still in flight. */
  private rejectWhileMutating(): boolean {
    if (!this.mutating()) return false;
    this.actionError.set(this.i18n.t('casino.play.savedPlays.errors.busy'));
    return true;
  }

  private validateName(rawName: string, excludePlayId?: number): string | null {
    const trimmed = rawName.trim();
    if (trimmed.length === 0) {
      this.actionError.set(this.i18n.t('casino.play.savedPlays.errors.nameRequired'));
      return null;
    }
    if (trimmed.length > MAX_SAVED_PLAY_NAME_LENGTH) {
      this.actionError.set(
        this.i18n.t('casino.play.savedPlays.errors.nameTooLong', {
          max: MAX_SAVED_PLAY_NAME_LENGTH,
        }),
      );
      return null;
    }
    const key = trimmed.toLocaleLowerCase();
    const duplicate = this.items().some(
      item => item.playId !== excludePlayId && item.name.trim().toLocaleLowerCase() === key,
    );
    if (duplicate) {
      this.actionError.set(this.i18n.t('casino.play.errors.savedPlayNameTaken'));
      return null;
    }
    return trimmed;
  }

  private handleMutationError(failure: unknown): void {
    this.mutating.set(false);
    const slug = extractMarketSlug(failure);
    if (slug === 'casino-saved-play-name-taken') {
      this.actionError.set(this.i18n.t('casino.play.errors.savedPlayNameTaken'));
      return;
    }
    if (slug === 'casino-limit-reached') {
      this.actionError.set(
        this.i18n.t('casino.play.savedPlays.errors.limitReached', {
          max: MAX_SAVED_PLAYS_PER_GAME,
        }),
      );
      return;
    }
    if (slug === 'casino-saved-play-not-found') {
      this.actionError.set(this.i18n.t('casino.play.errors.savedPlayNotFound'));
      this.playsResource.reload();
      return;
    }
    if (slug === 'casino-version-conflict') {
      this.actionError.set(this.i18n.t('casino.play.errors.savedPlayVersionConflict'));
      this.playsResource.reload();
      return;
    }
    this.actionError.set(casinoErrorText(this.i18n, failure));
  }
}
