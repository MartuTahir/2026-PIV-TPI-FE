import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  output,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericEmptyState,
  GenericInput,
  GenericOptionCards,
  GenericSegmented,
  GenericSpinner,
  type GenericOptionCard,
  type GenericSegmentedOption,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import type {
  ChallengePoolChoices,
  ChallengePoolItem,
  ChallengePoolType,
} from '../../data-access/challenge-pool/challenge-pool.models';

/** Filter values offered by the drawer's type switch. */
type ExistingChallengeFilter = 'ALL' | ChallengePoolType;

const DIFFICULTY_KEY_BY_ALIAS: Readonly<Record<string, string>> = {
  easy: 'BASIC',
  medium: 'MEDIUM',
  hard: 'ADVANCED',
  BASIC: 'BASIC',
  MEDIUM: 'MEDIUM',
  ADVANCED: 'ADVANCED',
};

let nextRadioGroupId = 0;

/** Normalizes text for case- and accent-insensitive title search. */
function normalizeSearchText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * Right-hand drawer for picking an existing Motor challenge in step 1 of the challenge-node
 * creation wizard. Supports client-side title search, modality filter, and deferred confirmation.
 */
@Component({
  selector: 'app-existing-challenge-drawer',
  imports: [
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericEmptyState,
    GenericInput,
    GenericOptionCards,
    GenericSegmented,
    GenericSpinner,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './existing-challenge-drawer.component.html',
  styleUrl: './existing-challenge-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExistingChallengeDrawerComponent {
  private readonly i18n = inject(I18nPort);

  /** Whether the drawer is open; two-way bound by the host. */
  readonly open = model(false);
  /** Existing challenges available in the course's Motor catalog. */
  readonly items = input.required<readonly ChallengePoolItem[]>();
  /** Current state of the challenge-pool read. */
  readonly status = input<ChallengePoolChoices['status']>('ready');
  /** Currently selected challenge id on the page, used to seed `pending` on open. */
  readonly value = input<string | null>(null);
  /** Resolves the XP reward shown for a challenge difficulty, or `null` when unknown. */
  readonly xpFor = input<(difficulty: string) => number | null>(() => null);

  /** Emits the confirmed `challengeId` only when the user confirms; never on cancel/dismiss. */
  readonly chosen = output<string>();
  /** Emits when the user triggers retry from the error state. */
  readonly retry = output<void>();

  protected readonly radioGroupName = `existing-challenge-${++nextRadioGroupId}`;

  /** Challenge id currently highlighted inside the drawer; resets to `value()` on open. */
  protected readonly pending = linkedSignal<boolean, string | null>({
    source: this.open,
    computation: isOpen => {
      if (!isOpen) return null;
      const current = untracked(() => this.value());
      return current && current.length > 0 ? current : null;
    },
  });

  /** Search query typed inside the drawer; resets to empty on open. */
  protected readonly query = linkedSignal<boolean, string>({
    source: this.open,
    computation: () => '',
  });

  /** Selected type filter inside the drawer; resets to `ALL` on open. */
  protected readonly filter = linkedSignal<boolean, ExistingChallengeFilter>({
    source: this.open,
    computation: () => 'ALL',
  });

  protected readonly filterOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'ALL', label: this.i18n.t('challengeNodeCreate.existing.filters.all') },
      {
        value: 'THEORETICAL',
        label: this.i18n.t('challengeNodeCreate.existingDrawer.theoretical'),
      },
      { value: 'PRACTICAL', label: this.i18n.t('challengeNodeCreate.existingDrawer.practical') },
    ];
  });

  protected readonly filteredItems = computed<readonly ChallengePoolItem[]>(() => {
    const activeFilter = this.filter();
    const normalizedQuery = normalizeSearchText(this.query());
    return this.items().filter(item => {
      if (activeFilter !== 'ALL' && item.type !== activeFilter) return false;
      if (!normalizedQuery) return true;
      return normalizeSearchText(item.title).includes(normalizedQuery);
    });
  });

  protected readonly challengeOptions = computed<GenericOptionCard[]>(() => {
    this.i18n.lang();
    return this.filteredItems().map(item => ({
      value: item.challengeId,
      title: item.title,
      description: this.formatMeta(item),
    }));
  });

  protected readonly canConfirm = computed(() => this.status() === 'ready' && !!this.pending());

  protected setFilter(value: string): void {
    if (value === 'ALL' || value === 'THEORETICAL' || value === 'PRACTICAL') {
      this.filter.set(value);
    }
  }

  protected selectChallenge(challengeId: string | undefined): void {
    this.pending.set(challengeId && challengeId.length > 0 ? challengeId : null);
  }

  protected cancel(): void {
    this.open.set(false);
  }

  protected confirm(): void {
    const selectedId = this.pending();
    if (!this.canConfirm() || !selectedId) return;
    this.chosen.emit(selectedId);
    this.open.set(false);
  }

  private formatMeta(item: ChallengePoolItem): string {
    const type = this.i18n.t(`teacherCatalog.types.${item.type}`);
    const difficulty = this.difficultyLabel(item.difficulty);
    const xp = this.xpFor()(item.difficulty);
    if (xp !== null && xp !== undefined) {
      return this.i18n.t('challengeNodeCreate.existingDrawer.meta', { type, difficulty, xp });
    }
    return this.i18n.t('challengeNodeCreate.existingDrawer.metaNoXp', { type, difficulty });
  }

  private difficultyLabel(difficulty: string): string {
    const trimmed = difficulty.trim();
    const mappedKey =
      DIFFICULTY_KEY_BY_ALIAS[trimmed] ??
      DIFFICULTY_KEY_BY_ALIAS[trimmed.toLowerCase()] ??
      DIFFICULTY_KEY_BY_ALIAS[trimmed.toUpperCase()];
    if (mappedKey) {
      return this.i18n.t(`teacherCatalog.difficulties.${mappedKey}`);
    }
    const key = `teacherCatalog.difficulties.${trimmed}`;
    if (this.i18n.has(key)) {
      return this.i18n.t(key);
    }
    return trimmed.replace(/[_-]+/g, ' ').replace(/\b\p{L}/gu, letter => letter.toUpperCase());
  }
}
