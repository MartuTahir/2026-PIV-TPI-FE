import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericIconButton,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { Challenge, ChallengeVersion } from '../../types/challenge-response';
import { CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';

/**
 * Side panel for challenge details and version history, next to the catalog table.
 * Follows the Backoffice drawer pattern: fixed header, scrollable body, keyboard accessibility.
 */
@Component({
  selector: 'app-challenge-side-panel',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericIconButton,
    GenericSegmented,
    GenericSpinner,
    TPipe,
  ],
  templateUrl: './challenge-side-panel.component.html',
  styleUrl: './challenge-side-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class ChallengeSidePanelComponent {
  private readonly i18n = inject(I18nPort);

  readonly challenge = input.required<Challenge>();
  readonly activeTab = model<'details' | 'history'>('details');
  readonly currentUserId = input<string | null>(null);
  readonly isAdmin = input(false);

  readonly versions = input<readonly ChallengeVersion[] | undefined>(undefined);
  readonly versionsLoading = input(false);
  readonly versionsError = input<string | null>(null);

  readonly closed = output<void>();
  readonly retryVersions = output<void>();
  readonly edit = output<Challenge>();
  readonly publish = output<Challenge>();
  readonly content = output<Challenge>();
  readonly remove = output<Challenge>();

  readonly tabOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'details', label: this.i18n.t('teacherCatalog.columns.title') || 'Detalles' },
      { value: 'history', label: this.i18n.t('teacherCatalog.history') || 'Historial' },
    ];
  });

  readonly sortedVersions = computed<readonly ChallengeVersion[]>(() => {
    const list = this.versions();
    if (!list) return [];
    return [...list].sort((a, b) => b.versionNumber - a.versionNumber);
  });

  onEscape(): void {
    this.closed.emit();
  }

  setTab(tab: string): void {
    if (tab === 'details' || tab === 'history') {
      this.activeTab.set(tab);
    }
  }

  canManage(item: Challenge): boolean {
    return this.isAdmin() || (!!this.currentUserId() && item.authorId === this.currentUserId());
  }

  scoreScale(item: Challenge): number {
    return item.settings?.maxScore ?? CHALLENGE_SETTINGS_DEFAULTS.maxScore;
  }

  versionSummary(version: ChallengeVersion): string {
    if (version.changedFields && version.changedFields.length > 0) {
      return this.i18n.t('challengeHistory.updated', {
        fields: version.changedFields
          .map(field => this.i18n.t('challengeHistory.fields.' + field))
          .join(', '),
      });
    }
    return this.i18n.t(
      version.versionNumber === 1 ? 'challengeHistory.initial' : 'challengeHistory.noChanges',
    );
  }

  rewardFacts(item: Challenge): { xp: string | null; coins: string | null } {
    const settings = item.settings;
    const xp = settings?.xpMultiplier;
    const coins = settings?.coins;
    return {
      xp:
        xp === null || xp === undefined
          ? null
          : this.i18n.t('teacherCatalog.xpValue', { value: xp }),
      coins:
        coins === null || coins === undefined
          ? null
          : this.i18n.t('teacherCatalog.coinsValue', { count: coins }),
    };
  }

  formatDate(value: string | null | undefined): string {
    if (!value) return this.i18n.t('teacherCatalog.noDueDate');
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return this.i18n.t('teacherCatalog.unavailableDate');
    return new Intl.DateTimeFormat(this.i18n.lang() === 'es' ? 'es-AR' : 'en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
}
