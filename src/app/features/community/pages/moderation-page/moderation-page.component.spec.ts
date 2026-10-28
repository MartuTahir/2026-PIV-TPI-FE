import { HttpErrorResponse } from '@angular/common/http';
import { computed, signal, type Signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { NEVER, Observable } from 'rxjs';

import { vi } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { MiniProfileService } from '../../../../core/services/mini-profile.service';
import { ToastService } from '../../../../core/services/toast.service';
import type {
  CohortCommunity,
  CohortMe,
  CohortPermissions,
  ReportItem,
  ReportPage,
  ReportPageQuery,
} from '../../data-access/community.models';
import { CommunityService } from '../../data-access/community.service';
import { CommunityStore } from '../../data-access/community.store';
import { ModerationPageComponent } from './moderation-page.component';

/** Every permission granted; the cases that matter switch the two the tray reads. */
const PERMISSIONS: CohortPermissions = {
  canCreatePosts: true,
  canReply: true,
  canVote: true,
  canEditTagsAndTitles: true,
  canCloseQuestions: true,
  canMarkDuplicates: true,
  canHideContent: true,
  canManageReports: true,
  canValidateOfficially: true,
  canLockPosts: true,
  canFeaturePosts: true,
  canAssignModerators: true,
  canViewAudit: true,
  canCreateForums: true,
};

const me = (overrides: Partial<CohortMe> = {}): CohortMe => ({
  userId: 'user-1',
  cohortId: 'cohort-1',
  cohortRole: 'PROFESSOR',
  isCohortModerator: true,
  isReadOnly: false,
  permissions: PERMISSIONS,
  ...overrides,
});

const community = (overrides: Partial<CohortCommunity> = {}): CohortCommunity => ({
  id: 'community-1',
  cohortId: 'cohort-1',
  courseBaseId: 'course-1',
  name: 'Programación IV',
  status: 'ACTIVE',
  createdAt: '2026-03-01T10:00:00Z',
  archivedAt: null,
  ...overrides,
});

const report = (overrides: Partial<ReportItem> = {}): ReportItem => ({
  id: 'report-1',
  cohortId: 'cohort-1',
  targetType: 'POST',
  targetId: 'post-1',
  reason: 'SPAM',
  description: null,
  status: 'PENDING',
  reporterUserId: 'user-2',
  reporterDisplayName: 'Denunciante 2',
  reporterAvatarUrl: null,
  createdAt: '2026-10-19T14:05:00Z',
  reviewedByUserId: null,
  reviewedByDisplayName: null,
  reviewedAt: null,
  resolutionNotes: null,
  lastModifiedAt: null,
  targetAuthorUserId: 'user-3',
  targetAuthorDisplayName: 'Autor 3',
  targetAuthorAvatarUrl: null,
  targetExcerpt: 'texto reportado',
  targetPostId: 'post-1',
  targetHidden: false,
  ...overrides,
});

/** Stand-in of the members the page and its store read off an `httpResource`. */
interface FakeResource<T> {
  readonly value: Signal<T | undefined>;
  readonly isLoading: Signal<boolean>;
  readonly error: Signal<unknown>;
  hasValue: () => boolean;
  reload: ReturnType<typeof vi.fn>;
  set: (next: T | undefined) => void;
  fail: (next: unknown) => void;
  setLoading: (next: boolean) => void;
}

/**
 * Resource stand-in: the page and its store only read these members. Like the real one,
 * `value()` throws while the resource is in error, so a careless read breaks the render.
 */
function fakeResource<T>(): FakeResource<T> {
  const value = signal<T | undefined>(undefined);
  const isLoading = signal(false);
  const error = signal<unknown>(undefined);
  return {
    value: computed(() => {
      if (error() !== undefined) throw new Error('ResourceValueError: the resource failed');
      return value();
    }),
    isLoading: isLoading.asReadonly(),
    error: error.asReadonly(),
    hasValue: (): boolean => error() === undefined && value() !== undefined,
    reload: vi.fn(),
    set: (next: T | undefined): void => value.set(next),
    fail: (next: unknown): void => error.set(next),
    setLoading: (next: boolean): void => isLoading.set(next),
  };
}

type PageResource = ReturnType<typeof fakeResource<ReportPage>>;

describe('ModerationPageComponent', () => {
  let fixture: ComponentFixture<ModerationPageComponent>;
  let host: HTMLElement;
  let communityStore: CommunityStore;
  let pageResource: PageResource;
  let pageQuery: () => ReportPageQuery | undefined;
  let router: Router;
  let resolveReport: ReturnType<typeof vi.fn>;
  let moderate: ReturnType<typeof vi.fn>;

  // Only the search debounce runs on a timer; the rest of the page stays on real time.
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => vi.useRealTimers());

  beforeEach(async () => {
    pageResource = fakeResource<ReportPage>();
    pageQuery = (): ReportPageQuery | undefined => undefined;
    resolveReport = vi.fn();
    moderate = vi.fn();

    await TestBed.configureTestingModule({
      imports: [ModerationPageComponent],
      providers: [
        provideSpanishI18n(),
        provideSystemSettingsTesting(),
        provideRouter([]),
        {
          provide: CommunityService,
          useValue: {
            reportPage: vi.fn((source: () => ReportPageQuery | undefined) => {
              pageQuery = source;
              return pageResource;
            }),
            moderationAuditPage: vi.fn((): FakeResource<ReportPage> => fakeResource<ReportPage>()),
            resolveReport,
            moderate,
          },
        },
        {
          provide: MiniProfileService,
          useValue: {
            get: (): Observable<never> => NEVER,
          },
        },
      ],
    }).compileComponents();

    // The community access guard fills this store before the route activates; the page
    // starts while it is still resolving the caller view of the cohort.
    communityStore = TestBed.inject(CommunityStore);
    communityStore.setCohortId('cohort-1');
    communityStore.setLoading(true);

    fixture = TestBed.createComponent(ModerationPageComponent);
    fixture.detectChanges();
    host = fixture.nativeElement as HTMLElement;
    router = TestBed.inject(Router);
  });

  /** The screen waits for the permissions before it shows anything else. */
  function grant(overrides: Partial<CohortMe> = {}): void {
    communityStore.setMe(me(overrides));
    communityStore.setLoading(false);
    fixture.detectChanges();
  }

  function tabSelector(id: string): HTMLButtonElement {
    const tab = host.querySelector<HTMLButtonElement>(`[data-tab-id="${id}"]`);
    if (!tab) throw new Error(`Tab "${id}" not rendered`);
    return tab;
  }

  function callout(tone: string): HTMLElement | null {
    return host.querySelector(`generic-callout[tone="${tone}"]`);
  }

  it('ends the breadcrumb with Comunidad then Moderación, with no back link', () => {
    const bind = vi.spyOn(TestBed.inject(BreadcrumbService), 'bindPageCrumbs');
    TestBed.createComponent(ModerationPageComponent);

    const [crumbs, placement] = bind.mock.calls[0];
    expect(placement).toBeUndefined();
    expect(crumbs()).toEqual([
      { label: 'Comunidad', path: '/courses/cohort-1/community' },
      { label: 'Moderación' },
    ]);
    expect(host.querySelector('app-back-link')).toBeNull();
    expect(document.title).toBe('Moderación · Comunidad');
  });

  it('waits for the permissions with a skeleton instead of guessing', () => {
    expect(host.querySelector('generic-skeleton')).not.toBeNull();
    expect(host.querySelector('generic-callout')).toBeNull();
  });

  it('marks the tray as busy while a page is on the wire', () => {
    grant();
    pageResource.setLoading(true);
    fixture.detectChanges();

    expect(host.querySelector('.moderation-list')?.getAttribute('aria-busy')).toBe('true');
  });

  it('tells a reader without the permission why, without firing the report list', () => {
    grant({ permissions: { ...PERMISSIONS, canManageReports: false } });

    expect(callout('danger')?.textContent).toContain('No tenés permisos para moderar esta cohorte');
    expect(host.querySelector('app-community-moderation-table')).toBeNull();
    expect(pageQuery()).toBeUndefined();
  });

  it('tells a failed permission load apart from a denial, and offers to retry', () => {
    communityStore.setLoading(false);
    communityStore.setError('community.errorState');
    fixture.detectChanges();

    const text = callout('danger')?.textContent ?? '';
    expect(text).toContain('No pudimos cargar tus permisos en esta cohorte');
    expect(text).not.toContain('No tenés permisos para moderar esta cohorte');
    expect(
      Array.from(host.querySelectorAll<HTMLButtonElement>('generic-callout button')).some(
        button => button.textContent?.trim() === 'Reintentar',
      ),
    ).toBe(true);
    expect(pageQuery()).toBeUndefined();
  });

  it('links to the moderators panel only for who can assign moderators', () => {
    grant();

    const link = host.querySelector<HTMLAnchorElement>('.moderation-head a[genericButton]');
    expect(link?.textContent?.trim()).toBe('Gestionar moderadores');
    expect(link?.getAttribute('href')).toBe('/courses/cohort-1/community/moderators');
  });

  it('hides the moderators link from who cannot assign moderators', () => {
    grant({ permissions: { ...PERMISSIONS, canAssignModerators: false } });

    expect(host.querySelector('.moderation-head a[genericButton]')).toBeNull();
  });

  it('names the community of the cohort in the subtitle', () => {
    grant();
    communityStore.setCommunity(community());
    fixture.detectChanges();

    expect(host.querySelector('generic-subtitle')?.textContent).toContain('Programación IV');
  });

  it('wraps the tray in the tabpanel of the active tab, linked both ways', () => {
    grant();

    const panel = host.querySelector<HTMLElement>('[role="tabpanel"]');
    const tab = tabSelector('PENDING');

    expect(panel).not.toBeNull();
    expect(tab.getAttribute('aria-controls')).toBe(panel?.id ?? null);
    expect(panel?.getAttribute('aria-labelledby')).toBe(tab.id);
  });

  it('keeps the pager unwrapped so it takes the full width', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 24 });
    fixture.detectChanges();

    const pager = host.querySelector('generic-pagination');
    expect(pager).not.toBeNull();
    expect(pager?.parentElement?.classList.contains('moderation-pagination')).toBe(false);
  });

  it('offers the three statuses as tabs and asks for the pending one', () => {
    grant();

    expect(tabSelector('PENDING').getAttribute('aria-selected')).toBe('true');
    expect(tabSelector('RESOLVED')).not.toBeNull();
    expect(tabSelector('DISMISSED')).not.toBeNull();
    expect(pageQuery()?.status).toBe('PENDING');
  });

  it('switches the tab of the tray when the moderator picks another status', () => {
    grant();

    tabSelector('RESOLVED').click();
    fixture.detectChanges();

    expect(tabSelector('RESOLVED').getAttribute('aria-selected')).toBe('true');
    expect(pageQuery()?.status).toBe('RESOLVED');
  });

  it('offers the audit tab when the user has canViewAudit', () => {
    grant({ permissions: { ...PERMISSIONS, canViewAudit: true } });

    expect(tabSelector('AUDIT')).not.toBeNull();
  });

  it('hides the audit tab when canViewAudit is false', () => {
    grant({ permissions: { ...PERMISSIONS, canViewAudit: false } });

    expect(host.querySelector('[data-tab-id="AUDIT"]')).toBeNull();
  });

  it('switches to the audit tab and renders the audit table component', () => {
    grant();

    tabSelector('AUDIT').click();
    fixture.detectChanges();

    expect(tabSelector('AUDIT').getAttribute('aria-selected')).toBe('true');
    expect(host.querySelector('app-community-moderation-audit-table')).not.toBeNull();
    expect(host.querySelector('app-community-moderation-table')).toBeNull();
  });

  it('shows the reports of the current page', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    fixture.detectChanges();

    expect(host.querySelector('app-community-moderation-table')?.textContent).toContain(
      'texto reportado',
    );
  });

  it('hides the pager when every report fits on a single page', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    fixture.detectChanges();

    expect(host.querySelector('generic-pagination')).toBeNull();
  });

  it('offers the pager once the tray spills over one page', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 24 });
    fixture.detectChanges();

    expect(host.querySelector('generic-pagination')).not.toBeNull();
  });

  it('warns that an archived community takes no decisions, and drops the actions', () => {
    grant({ isReadOnly: true });
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    fixture.detectChanges();

    expect(callout('warning')?.textContent).toContain('La comunidad está archivada');
    const table = host.querySelector('app-community-moderation-table');
    table?.querySelector<HTMLButtonElement>('generic-dropdown button')?.click();
    fixture.detectChanges();

    expect(
      Array.from(document.querySelectorAll('.tpi-action-dropdown-item')).map(el =>
        el.textContent?.trim(),
      ),
    ).toEqual(['Ver hilo']);
  });

  it('keeps rendering, with the error callout, when a page that was on screen fails', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 24 });
    fixture.detectChanges();

    pageResource.fail(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();

    expect(callout('danger')?.textContent).toContain('Reintentar');
    expect(host.querySelector('app-community-moderation-table')?.textContent).not.toContain(
      'texto reportado',
    );
    expect(host.querySelector('generic-pagination')).toBeNull();
  });

  it('explains a failed list and offers to try again', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    pageResource.fail(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();

    expect(callout('danger')?.textContent).toContain(
      'El servidor tuvo un problema al leer los reportes',
    );

    const retry = Array.from(
      host.querySelectorAll<HTMLButtonElement>('generic-callout button'),
    ).find(candidate => candidate.textContent?.trim() === 'Reintentar');
    retry?.click();

    expect(pageResource.reload).toHaveBeenCalled();
  });

  it('runs a hide decision with the reason the moderator wrote, and re-reads the tray', () => {
    moderate.mockReturnValue({
      subscribe: (observer: { next: () => void }) => observer.next(),
    });
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    fixture.detectChanges();

    host
      .querySelector<HTMLButtonElement>('app-community-moderation-table generic-dropdown button')
      ?.click();
    fixture.detectChanges();
    Array.from(document.querySelectorAll<HTMLButtonElement>('.tpi-action-dropdown-item'))
      .find(item => item.textContent?.trim() === 'Ocultar')
      ?.click();
    fixture.detectChanges();

    const textarea = host.querySelector<HTMLTextAreaElement>(
      'app-community-moderation-decision-modal generic-textarea textarea',
    );
    if (!textarea) throw new Error('Reason textarea not rendered');
    textarea.value = 'insultos';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    Array.from(
      host.querySelectorAll<HTMLButtonElement>('app-community-moderation-decision-modal button'),
    )
      .find(button => button.textContent?.trim() === 'Ocultar contenido')
      ?.click();

    expect(moderate).toHaveBeenCalledWith('POST', 'post-1', {
      action: 'HIDE',
      reason: 'insultos',
      reportId: 'report-1',
    });
    expect(pageResource.reload).toHaveBeenCalled();
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .some(toast => toast.message.includes('Contenido oculto')),
    ).toBe(true);
  });

  it('closes a report as dismissed through the resolution endpoint, not the moderation one', () => {
    resolveReport.mockReturnValue({
      subscribe: (observer: { next: () => void }) => observer.next(),
    });
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    fixture.detectChanges();

    host
      .querySelector<HTMLButtonElement>('app-community-moderation-table generic-dropdown button')
      ?.click();
    fixture.detectChanges();
    Array.from(document.querySelectorAll<HTMLButtonElement>('.tpi-action-dropdown-item'))
      .find(item => item.textContent?.trim() === 'Desestimar')
      ?.click();
    fixture.detectChanges();

    const textarea = host.querySelector<HTMLTextAreaElement>(
      'app-community-moderation-decision-modal generic-textarea textarea',
    );
    if (!textarea) throw new Error('Reason textarea not rendered');
    textarea.value = 'no incumple';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    Array.from(
      host.querySelectorAll<HTMLButtonElement>('app-community-moderation-decision-modal button'),
    )
      .find(button => button.textContent?.trim() === 'Desestimar reporte')
      ?.click();

    expect(resolveReport).toHaveBeenCalledWith('report-1', {
      status: 'DISMISSED',
      resolutionNotes: 'no incumple',
    });
    expect(moderate).not.toHaveBeenCalled();
  });

  it('sends the moderator to the thread of the reported question', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    fixture.detectChanges();
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    host
      .querySelector<HTMLButtonElement>('app-community-moderation-table generic-dropdown button')
      ?.click();
    fixture.detectChanges();
    Array.from(document.querySelectorAll<HTMLButtonElement>('.tpi-action-dropdown-item'))
      .find(item => item.textContent?.trim() === 'Ver hilo')
      ?.click();

    expect(navigate).toHaveBeenCalledWith('/courses/cohort-1/community/posts/post-1');
  });

  describe('«Ver hilo» of an answer or a comment', () => {
    /** Opens the row menu of the only report and picks «Ver hilo»; returns where it navigated. */
    function viewThreadOf(item: ReportItem): unknown {
      grant();
      pageResource.set({ items: [item], page: 0, size: 10, total: 1 });
      fixture.detectChanges();
      const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      host
        .querySelector<HTMLButtonElement>('app-community-moderation-table generic-dropdown button')
        ?.click();
      fixture.detectChanges();
      Array.from(document.querySelectorAll<HTMLButtonElement>('.tpi-action-dropdown-item'))
        .find(entry => entry.textContent?.trim() === 'Ver hilo')
        ?.click();
      return navigate.mock.calls[0]?.[0];
    }

    it('opens the thread of the question at the reported answer', () => {
      const target = viewThreadOf(
        report({ targetType: 'ANSWER', targetId: 'answer-9', targetPostId: 'post-7' }),
      );

      expect(target).toBe('/courses/cohort-1/community/posts/post-7#answer-answer-9');
    });

    it('opens the thread of the question at the reported comment', () => {
      const target = viewThreadOf(
        report({ targetType: 'COMMENT', targetId: 'comment-3', targetPostId: 'post-7' }),
      );

      expect(target).toBe('/courses/cohort-1/community/posts/post-7#comment-comment-3');
    });

    it('falls back to the feed when the question of the content is gone', () => {
      const target = viewThreadOf(
        report({ targetType: 'COMMENT', targetId: 'comment-3', targetPostId: null }),
      );

      expect(target).toBe('/courses/cohort-1/community');
    });
  });

  it('filters by status through the paginated list of the backend, never in memory', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    fixture.detectChanges();

    tabSelector('DISMISSED').click();
    fixture.detectChanges();

    expect(pageQuery()).toEqual({
      cohortId: 'cohort-1',
      status: 'DISMISSED',
      page: 0,
      size: 10,
    });
  });

  /** Types into the search field without waiting: the term is still inside the debounce. */
  function type(text: string): void {
    const input = host.querySelector<HTMLInputElement>('generic-search-field input');
    if (!input) throw new Error('Search field not rendered');
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  /** Types into the search field the way a moderator does, and waits out the debounce. */
  function search(text: string): void {
    type(text);
    vi.advanceTimersByTime(ModerationPageComponent.SEARCH_DEBOUNCE_MS);
    fixture.detectChanges();
  }

  /** Presses Enter inside the search field with the current text. */
  function submit(): void {
    const input = host.querySelector<HTMLInputElement>('generic-search-field input');
    if (!input) throw new Error('Search field not rendered');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
  }

  it('starts searching from the second character, across the fields the backend holds', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    fixture.detectChanges();

    search('d');
    expect(pageQuery()?.search).toBeUndefined();
    expect(host.querySelector('.moderation-search-feedback')?.textContent?.trim()).toBe('');

    search('du');
    expect(pageQuery()?.search).toBe('du');

    search('duplicado');
    expect(pageQuery()?.search).toBe('duplicado');
    expect(host.querySelector('.moderation-search-feedback')?.textContent).toContain(
      'Reportes encontrados: 1',
    );
  });

  it('announces the search only to screen readers, never as text under the field', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    fixture.detectChanges();

    search('duplicado');

    const feedback = host.querySelector('.moderation-search-feedback');
    expect(feedback?.getAttribute('role')).toBe('status');
    expect(feedback?.classList.contains('tpi-sr-only')).toBe(true);
  });

  it('searches a short term when the moderator presses Enter', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    fixture.detectChanges();

    search('o');
    expect(pageQuery()?.search).toBeUndefined();

    submit();
    expect(pageQuery()?.search).toBe('o');
    expect(host.querySelector('.moderation-search-feedback')?.textContent).toContain(
      'Reportes encontrados: 1',
    );
  });

  it('goes back to the automatic rule when the moderator types after pressing Enter', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    fixture.detectChanges();

    search('o');
    submit();
    expect(pageQuery()?.search).toBe('o');

    search('x');
    expect(pageQuery()?.search).toBeUndefined();

    search('xy');
    expect(pageQuery()?.search).toBe('xy');
  });

  it('forgets a short term confirmed with Enter once the field is typed again', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    fixture.detectChanges();

    search('a');
    submit();
    expect(pageQuery()?.search).toBe('a');

    search('');
    search('a');

    expect(pageQuery()?.search).toBeUndefined();
  });

  it('waits for the moderator to stop typing before it searches', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    fixture.detectChanges();

    type('dup');
    type('dupl');
    expect(pageQuery()?.search).toBeUndefined();
    expect(host.querySelector('.moderation-search-feedback')?.textContent).toContain('Buscando');

    vi.advanceTimersByTime(ModerationPageComponent.SEARCH_DEBOUNCE_MS - 1);
    fixture.detectChanges();
    expect(pageQuery()?.search).toBeUndefined();

    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(pageQuery()?.search).toBe('dupl');
  });

  it('searches at once on Enter, without waiting for the debounce', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 1 });
    fixture.detectChanges();

    type('spam');
    submit();

    expect(pageQuery()?.search).toBe('spam');
  });

  it('returns to the first page when the term changes, never keeping the old offset', () => {
    grant();
    pageResource.set({ items: [report()], page: 0, size: 10, total: 24 });
    fixture.detectChanges();

    const next = Array.from(
      host.querySelectorAll<HTMLButtonElement>('generic-pagination button'),
    ).find(button => button.getAttribute('aria-label') === 'Página siguiente');
    next?.click();
    fixture.detectChanges();
    expect(pageQuery()?.page).toBe(1);

    search('punteros');

    expect(pageQuery()?.page).toBe(0);
    expect(pageQuery()?.search).toBe('punteros');
  });

  it('tells the filtered-out state from an empty tab, and offers to clear the search', () => {
    grant();
    pageResource.set({ items: [], page: 0, size: 10, total: 0 });
    fixture.detectChanges();

    search('inexistente');

    expect(host.querySelector('generic-empty-state')?.textContent).toContain('«inexistente»');
    expect(host.querySelector('app-community-moderation-table')).toBeNull();

    const clear = Array.from(
      host.querySelectorAll<HTMLButtonElement>('generic-empty-state button'),
    ).find(button => button.textContent?.trim() === 'Limpiar búsqueda');
    clear?.click();
    fixture.detectChanges();

    expect(pageQuery()?.search).toBeUndefined();
    expect(host.querySelector('app-community-moderation-table')).not.toBeNull();
  });

  it('keeps the status empty state when nothing is filtered', () => {
    grant();
    pageResource.set({ items: [], page: 0, size: 10, total: 0 });
    fixture.detectChanges();

    expect(host.querySelector('generic-empty-state')).toBeNull();
    expect(host.querySelector('app-community-moderation-table')).not.toBeNull();
  });
});
