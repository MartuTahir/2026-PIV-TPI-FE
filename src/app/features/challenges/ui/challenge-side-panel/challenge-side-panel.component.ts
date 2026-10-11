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
import { canManageChallenge } from '../../utils/challenge-authoring.util';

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
    '(document:keydown.escape)': 'onEscape($event)',
  },
})
export class ChallengeSidePanelComponent {
  private readonly i18n = inject(I18nPort);

  readonly challenge = input.required<Challenge>();
  readonly activeTab = model<'details' | 'history'>('details');
  readonly currentUserId = input<string | null>(null);
  readonly isAdmin = input(false);
  readonly canViewHistory = input(false);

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
    const options: GenericSegmentedOption[] = [
      { value: 'details', label: this.i18n.t('teacherCatalog.detailsTab') },
    ];
    if (this.canViewHistory()) {
      options.push({ value: 'history', label: this.i18n.t('teacherCatalog.history') });
    }
    return options;
  });

  readonly sortedVersions = computed<readonly ChallengeVersion[]>(() => {
    const list = this.versions();
    if (!list) return [];
    return [...list].sort((a, b) => b.versionNumber - a.versionNumber);
  });

  onEscape(event: Event): void {
    if (event.defaultPrevented) {
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('input, textarea, select, generic-search-field, [role="searchbox"]')) {
      return;
    }
    if (document.querySelector('[role="dialog"], dialog[open]')) {
      return;
    }
    this.closed.emit();
  }

  setTab(tab: string): void {
    if (tab === 'details' || (tab === 'history' && this.canViewHistory())) {
      this.activeTab.set(tab);
    }
  }

  canManage(item: Challenge): boolean {
    return canManageChallenge(item, this.currentUserId(), this.isAdmin());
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

  formatDate(value: string | null | undefined): string {
    if (!value) return this.i18n.t('teacherCatalog.unavailableDate');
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
