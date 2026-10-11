import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ChallengesService } from '../../data-access/challenges.service';
import { ChallengeHistoryHeadingComponent } from '../../ui/challenge-history-heading/challenge-history-heading.component';
import {
  ChallengeHistoryRow,
  ChallengeHistoryTableComponent,
} from '../../ui/challenge-history-table/challenge-history-table.component';

/** Read-only history backed by Motor's existing challenge and versions endpoints. */
@Component({
  selector: 'app-challenge-history-page',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericSpinner,
    GenericTitle,
    TPipe,
    ChallengeHistoryHeadingComponent,
    ChallengeHistoryTableComponent,
  ],
  templateUrl: './challenge-history-page.component.html',
  styleUrl: './challenge-history-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeHistoryPageComponent {
  private readonly service = inject(ChallengesService);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly document = inject(DOCUMENT);
  private readonly i18n = inject(I18nPort);
  private detailTrigger: HTMLElement | null = null;

  readonly challengeId = input<string>();
  readonly challengeResource = this.service.getChallengeResource(() => this.challengeId());
  readonly versionsResource = this.service.getChallengeVersionsResource(() => this.challengeId());
  readonly isLoading = computed(
    () => this.challengeResource.isLoading() || this.versionsResource.isLoading(),
  );
  readonly hasError = computed(
    () => !!this.challengeResource.error() || !!this.versionsResource.error(),
  );
  readonly challenge = computed(() =>
    this.challengeResource.error() ? undefined : this.challengeResource.value(),
  );
  readonly versions = computed(() =>
    this.hasError() || this.isLoading()
      ? []
      : [...(this.versionsResource.value() ?? [])].sort(
          (a, b) => b.versionNumber - a.versionNumber,
        ),
  );
  /** The catalogue lookup carries no title: the owned version history does. */
  readonly challengeTitle = computed(() => this.versions()[0]?.title ?? '');
  readonly selectedId = linkedSignal<string | undefined>(() => {
    this.challengeId();
    return undefined;
  });
  readonly selectedVersion = computed(() =>
    this.versions().find(version => version.id === this.selectedId()),
  );
  readonly backHref = computed(() =>
    this.router.serializeUrl(
      this.router.createUrlTree(['/challenges'], {
        queryParams: { challenge: this.challengeId() },
      }),
    ),
  );
  readonly challengeType = computed(() => {
    this.i18n.lang();
    const type = this.challenge()?.type;
    return type ? this.i18n.t('challengeHistory.types.' + type) : '';
  });
  readonly rows = computed<ChallengeHistoryRow[]>(() => {
    const language = this.i18n.lang();
    return this.versions().map(version => ({
      id: version.id,
      version: `v${version.versionNumber}`,
      date: this.formatDate(version.createdAt, language),
      author: version.createdBy || this.i18n.t('challengeHistory.unknownAuthor'),
      summary: version.changedFields.length
        ? this.i18n.t('challengeHistory.updated', {
            fields: version.changedFields
              .map(field => this.i18n.t('challengeHistory.fields.' + field))
              .join(', '),
          })
        : this.i18n.t(
            version.versionNumber === 1 ? 'challengeHistory.initial' : 'challengeHistory.noChanges',
          ),
      current: version.versionNumber === this.challenge()?.currentVersion,
    }));
  });

  constructor() {
    effect(() => {
      this.i18n.lang();
      this.title.setTitle(this.i18n.t('challengeHistory.title'));
    });
  }

  private formatDate(value: string, language: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? '—'
      : new Intl.DateTimeFormat(language === 'es' ? 'es-AR' : 'en-GB', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        }).format(date);
  }

  openDetail(id: string): void {
    this.detailTrigger = this.document.activeElement as HTMLElement | null;
    this.selectedId.set(this.selectedId() === id ? undefined : id);
  }

  closeDetail(): void {
    this.selectedId.set(undefined);
    this.detailTrigger?.focus();
  }

  goCatalog(): void {
    void this.router.navigate(['/challenges']);
  }
  goBack(): void {
    void this.router.navigate(['/challenges'], { queryParams: { challenge: this.challengeId() } });
  }
  retry(): void {
    this.challengeResource.reload();
    this.versionsResource.reload();
  }
}
