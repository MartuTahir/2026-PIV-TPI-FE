import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericBreadcrumb,
  GenericBreadcrumbItem,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericDrawer,
  GenericPagination,
  GenericSearchField,
  GenericSpinner,
  GenericTitle,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge, ChallengeResponse } from '../../types/challenge-response';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

/** Read-only published library. Unsupported cloning deliberately has no handler. */
@Component({
  selector: 'app-challenge-library-page',
  imports: [
    OverlayFocusDirective,
    TPipe,
    GenericBadge,
    GenericBreadcrumb,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericDrawer,
    GenericPagination,
    GenericSearchField,
    GenericSpinner,
    GenericTitle,
    GenericTable,
    GenericTableCell,
  ],
  templateUrl: './challenge-library-page.component.html',
  styleUrl: './challenge-library-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeLibraryPageComponent {
  private readonly service = inject(ChallengesService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly heading = viewChild<unknown, ElementRef<HTMLElement>>('heading', {
    read: ElementRef,
  });
  readonly pageSize = 8;
  readonly page = signal(0);
  readonly query = signal('');
  readonly selected = signal<Challenge | null>(null);
  readonly resource = this.service.getChallengesResource(() => ({
    status: 'PUBLISHED',
    page: this.page(),
    size: this.pageSize,
  }));
  readonly snapshot = signal<ChallengeResponse | undefined>(undefined);
  readonly rows = computed(() => {
    const query = this.query().trim().toLocaleLowerCase();
    return (this.snapshot()?.content ?? []).filter(item =>
      item.title.toLocaleLowerCase().includes(query),
    );
  });
  readonly tableRows = computed<GenericTableRow[]>(() =>
    this.rows().map(item => ({ id: item.id })),
  );
  readonly rowMap = computed(() => new Map(this.rows().map(item => [item.id, item])));
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return ['challenge', 'actions'].map(key => ({
      key,
      header: this.i18n.t('challengeLibrary.columns.' + key),
    }));
  });
  readonly breadcrumbs = computed<GenericBreadcrumbItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'catalog', label: this.i18n.t('challengeLibrary.catalog') },
      { id: 'library', label: this.i18n.t('challengeLibrary.breadcrumb') },
    ];
  });
  readonly errorKey = computed(() =>
    this.resource.error() instanceof HttpErrorResponse &&
    (this.resource.error() as HttpErrorResponse).status === 403
      ? 'challengeLibrary.forbidden'
      : 'challengeLibrary.loadError',
  );

  constructor() {
    effect(() => {
      if (this.resource.hasValue() && !this.resource.error()) {
        this.snapshot.set(this.resource.value());
      }
    });
    afterNextRender(() => this.heading()?.nativeElement.focus());
  }

  rowFor(row: GenericTableRow): Challenge {
    return this.rowMap().get(String(row['id']))!;
  }

  typeLabel(item: Challenge): string {
    return item.type === 'THEORETICAL' || item.type === 'PRACTICAL'
      ? this.i18n.t('challengeLibrary.types.' + item.type)
      : this.i18n.t('challengeLibrary.unavailable');
  }

  difficultyLabel(item: Challenge): string {
    return ['BASIC', 'MEDIUM', 'ADVANCED'].includes(item.difficulty)
      ? this.i18n.t('challengeLibrary.difficulties.' + item.difficulty)
      : this.i18n.t('challengeLibrary.unavailable');
  }

  openPreview(item: Challenge): void {
    this.selected.set(item);
  }

  closePreview(): void {
    this.selected.set(null);
  }

  changePage(page: number): void {
    const snapshot = this.snapshot();
    if (
      !snapshot ||
      this.resource.isLoading() ||
      !Number.isInteger(page) ||
      page < 0 ||
      page >= snapshot.totalPages
    )
      return;
    this.selected.set(null);
    this.query.set('');
    this.page.set(page);
  }

  onBreadcrumbClick(item: GenericBreadcrumbItem): void {
    if (item.id === 'catalog') void this.router.navigate(['/challenges']);
  }
}
