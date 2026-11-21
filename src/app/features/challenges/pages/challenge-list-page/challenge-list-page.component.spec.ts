import { HttpErrorResponse } from '@angular/common/http';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';

import { BehaviorSubject, Observable, Subject, of, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { GenericDrawer, GenericPagination } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AuthService } from '../../../../core/auth/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import { ChallengeMarketplaceService } from '../../data-access/challenge-marketplace.service';
import { ChallengesService } from '../../data-access/challenges.service';
import { ChallengePoolCountService } from '../../practical-challenges/data-access/challenge-pool-count.service';
import {
  Challenge,
  ChallengeResponse,
  ChallengeQueryFilters,
  ChallengeVersion,
  UpdateChallengeRequest,
} from '../../types/challenge-response';
import { TeachingOptions } from '../../data-access/teaching-options.models';
import { TeachingOptionsService } from '../../data-access/teaching-options.service';
import { ChallengeListPageComponent } from './challenge-list-page.component';
import { CATALOG_VIEW_KEY } from './challenge-list-page.component';

/** Success announces through toasts; the spec asserts them instead of the callout DOM. */
const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };

const createdChallenge: Challenge = {
  id: 'challenge-1',
  authorId: 'professor-1',
  type: 'PRACTICAL',
  status: 'DRAFT',
  incomplete: true,
  currentVersion: 1,
  title: 'Challenge',
  description: '',
  difficulty: 'ADVANCED',
  mandatory: true,
  retries: 2,
  approvalThreshold: 70,
  createdAt: '2026-09-27T00:00:00Z',
};

describe('ChallengeListPageComponent', () => {
  let page: ChallengeListPageComponent;
  const reload = vi.fn();
  const value = signal<ChallengeResponse | undefined>(undefined);
  const error = signal<unknown>(undefined);
  const isLoading = signal(false);
  let readFilters: () => ChallengeQueryFilters;
  let readVersionIdFn: (() => string | undefined) | undefined;
  const publish = vi.fn<(id: string) => Observable<unknown>>();
  const withdraw = vi.fn<(id: string) => Observable<void>>();
  const updateChallenge =
    vi.fn<(id: string, payload: UpdateChallengeRequest) => Observable<unknown>>();
  /** Challenges whose publication waits for their baseline (#2951). */
  const baselinesWaiting = signal<ReadonlySet<string>>(new Set());
  const updateChallengeStatus =
    vi.fn<(id: string, status: Challenge['status']) => Observable<Challenge>>();
  const navigate = vi.fn<(commands: unknown[], extras?: unknown) => Promise<boolean>>(() =>
    Promise.resolve(true),
  );

  const versionsReload = vi.fn();
  const versionsValue = signal<ChallengeVersion[] | undefined>(undefined);
  const versionsError = signal<unknown>(undefined);

  /** Published challenge: only a published challenge can already have attempts. */
  const publishedChallenge: Challenge = {
    ...createdChallenge,
    id: 'challenge-2',
    title: 'Publicado',
    status: 'PUBLISHED',
    incomplete: false,
  };
  const teachingLoad = vi.fn();
  const poolSelect = vi.fn<(cohortIds: readonly string[]) => void>();
  const poolCounts = signal<ReadonlyMap<string, number>>(new Map());
  const poolEnabled = signal(false);
  const teachingReload = vi.fn();
  const teachingOptions = signal<TeachingOptions>({ courses: [], cohorts: [] });
  const teachingLoading = signal(false);
  const teachingError = signal<unknown>(undefined);
  const getOwnChallenges =
    vi.fn<(filters?: ChallengeQueryFilters) => Observable<ChallengeResponse>>();
  /** Capabilities the PermissionsService stub grants in the current test. */
  const granted = new Set<string>();
  let queryParams: BehaviorSubject<ParamMap>;

  beforeEach(() => {
    readVersionIdFn = undefined;
    reload.mockClear();
    navigate.mockClear();
    toast.success.mockClear();
    versionsReload.mockClear();
    publish.mockReset();
    withdraw.mockReset();
    updateChallenge.mockReset();
    updateChallengeStatus.mockReset();
    teachingLoad.mockClear();
    poolSelect.mockClear();
    poolCounts.set(new Map());
    poolEnabled.set(false);
    teachingReload.mockClear();
    getOwnChallenges.mockReset();
    teachingOptions.set({ courses: [], cohorts: [] });
    teachingLoading.set(false);
    teachingError.set(undefined);
    granted.clear();
    granted.add('authorChallenges');
    granted.add('listOwnCohorts');
    queryParams = new BehaviorSubject<ParamMap>(convertToParamMap({}));
    value.set(undefined);
    error.set(undefined);
    versionsValue.set(undefined);
    versionsError.set(undefined);
    isLoading.set(false);
    try {
      localStorage.removeItem(CATALOG_VIEW_KEY);
    } catch {
      // The catalog still works when browser storage is unavailable.
    }

    TestBed.configureTestingModule({
      providers: [
        {
          provide: ChallengesService,
          useValue: {
            updateChallenge,
            updateChallengeStatus,
            baselinesWaiting,
            getCatalogResource: (
              filters: () => ChallengeQueryFilters,
            ): {
              reload: typeof reload;
              value: typeof value;
              error: typeof error;
              isLoading: typeof isLoading;
            } => {
              readFilters = filters;
              return { reload, value, error, isLoading };
            },
            getOwnChallenges,
            getChallengeVersionsResource: (
              idFn?: () => string | undefined,
            ): {
              reload: typeof versionsReload;
              value: typeof versionsValue;
              error: typeof versionsError;
              isLoading: () => boolean;
            } => {
              readVersionIdFn = idFn;
              return {
                reload: versionsReload,
                value: versionsValue,
                error: versionsError,
                isLoading: () => false,
              };
            },
          },
        },
        provideSpanishI18n(),
        { provide: AuthService, useValue: { currentUser: signal({ id: 'professor-1' }) } },
        { provide: ToastService, useValue: toast },
        { provide: Router, useValue: { navigate } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParams.asObservable(),
            get snapshot(): { queryParamMap: ParamMap } {
              return { queryParamMap: queryParams.getValue() };
            },
          },
        },
        {
          provide: TokenStoreService,
          useValue: { role: signal('PROFESSOR'), isAdmin: signal(false) },
        },
        {
          provide: PermissionsService,
          useValue: { can: (capability: string): boolean => granted.has(capability) },
        },
        {
          provide: TeachingOptionsService,
          useValue: {
            load: teachingLoad,
            reload: teachingReload,
            options: teachingOptions,
            loading: teachingLoading,
            error: teachingError,
            enabled: signal(true),
          },
        },
        { provide: ChallengeMarketplaceService, useValue: { publish, withdraw } },
        {
          provide: ChallengePoolCountService,
          useValue: { select: poolSelect, variantCounts: poolCounts, enabled: poolEnabled },
        },
      ],
    });
    page = TestBed.runInInjectionContext(() => new ChallengeListPageComponent());
  });

  it('opens filters from a labelled button and shows the active count', async () => {
    const fixture = TestBed.createComponent(ChallengeListPageComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const trigger = element.querySelector<HTMLButtonElement>('.filters-trigger')!;
    const panel = element.querySelector<HTMLElement>('.filters-panel')!;
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hidden).toBe(true);
    expect(element.querySelector('.reset-filters')).toBeNull();

    trigger.click();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(panel.hidden).toBe(false);
    element.querySelector<HTMLInputElement>('generic-switch input')!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.activeFilters().mandatoryOnly).toBe(true);
    expect(trigger.textContent).toContain('(1)');
    expect(element.querySelector('.reset-filters')?.textContent).toContain('(1)');
  });

  it('labels the search field as a challenge-title search', async () => {
    const fixture = TestBed.createComponent(ChallengeListPageComponent);
    await fixture.whenStable();

    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'generic-search-field input',
    )!;
    expect(input.getAttribute('aria-label')).toBe('Buscar por título del desafío');
    expect(input.getAttribute('placeholder')).toBe('Escribí el título del desafío');
  });

  it('filters by status with a segmented control inside the page-owned scroll viewport', async () => {
    const fixture = TestBed.createComponent(ChallengeListPageComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const viewport = root.querySelector('.status-tabs-viewport');
    // Filtering is not a tab: the options are toggle buttons with aria-pressed.
    expect(viewport?.querySelector('generic-segmented')).not.toBeNull();
    expect(viewport?.querySelector('[role="tablist"]')).toBeNull();
    const options = viewport?.querySelectorAll<HTMLButtonElement>('button[aria-pressed]') ?? [];
    expect(options.length).toBe(4);

    options[1].click();
    fixture.detectChanges();

    expect(fixture.componentInstance.activeFilters().status).toBe('DRAFT');
  });

  it('shows the catalog subtitle in the same heading block as the title', async () => {
    const fixture = TestBed.createComponent(ChallengeListPageComponent);
    await fixture.whenStable();

    const heading = (fixture.nativeElement as HTMLElement).querySelector('.page-heading');
    expect(heading?.textContent).toContain('Catálogo de desafíos');
    expect(heading?.querySelector('.intro')?.textContent).toContain('Gestioná tus desafíos');
  });

  it('places the contextual help button beside the catalog title and never inside the heading', async () => {
    const fixture = TestBed.createComponent(ChallengeListPageComponent);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const trigger = host.querySelector<HTMLButtonElement>('.title-row app-help-hint button');
    expect(trigger).not.toBeNull();
    expect(trigger?.getAttribute('aria-label')).toBe('Ayuda: Catálogo de desafíos');
    expect(trigger?.closest('h1, h2, h3, h4, generic-title')).toBeNull();
  });

  it('keeps the visible page size on the pager while a title search aggregates the wider catalog', () => {
    const matches = Array.from({ length: 12 }, (_, index) => ({
      ...createdChallenge,
      id: 'match-' + index,
      title: 'Recursion ' + index,
    }));
    value.set({ content: matches, page: 0, size: 100, totalElements: 12, totalPages: 1 });

    const fixture = TestBed.createComponent(ChallengeListPageComponent);
    const component = fixture.componentInstance;
    vi.useFakeTimers();
    try {
      component.updateFilters({ search: 'recursion' });
      TestBed.tick();
      vi.advanceTimersByTime(300);
      TestBed.tick();
    } finally {
      vi.useRealTimers();
    }
    fixture.detectChanges();

    const pager = fixture.debugElement.query(By.directive(GenericPagination));
    const rendered = pager?.componentInstance as GenericPagination | undefined;
    expect(rendered).toBeDefined();
    expect(rendered!.pageSize()).toBe(10);
    expect(component.paginationInfo()).toEqual({ page: 0, totalElements: 12, totalPages: 2 });
  });

  it('keeps the catalog table mounted with the current page items during page navigation while loading the next page', () => {
    value.set({
      content: [createdChallenge],
      page: 0,
      size: 5,
      totalElements: 12,
      totalPages: 3,
    });

    const fixture = TestBed.createComponent(ChallengeListPageComponent);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('generic-skeleton')).toBeNull();
    expect(element.querySelector('app-teacher-catalog-table')).not.toBeNull();
    expect(element.textContent).toContain(createdChallenge.title);

    // Navigate to page 1: the request starts, resource value becomes temporarily undefined while loading.
    fixture.componentInstance.setPage(1);
    isLoading.set(true);
    value.set(undefined);
    fixture.detectChanges();

    // The table stays mounted with previous page items, aria-busy is true, and skeleton is NOT shown.
    expect(element.querySelector('generic-skeleton')).toBeNull();
    expect(element.querySelector('app-teacher-catalog-table')).not.toBeNull();
    expect(element.textContent).toContain(createdChallenge.title);
    expect(element.querySelector('[role="tabpanel"]')?.getAttribute('aria-busy')).toBe('true');

    // Next page arrives:
    value.set({
      content: [publishedChallenge],
      page: 1,
      size: 5,
      totalElements: 12,
      totalPages: 3,
    });
    isLoading.set(false);
    fixture.detectChanges();

    // The table now displays the new page items and aria-busy is cleared.
    expect(element.querySelector('generic-skeleton')).toBeNull();
    expect(element.textContent).toContain(publishedChallenge.title);
    expect(element.querySelector('[role="tabpanel"]')?.getAttribute('aria-busy')).toBe('false');
  });

  it('shows the skeleton when a filter changes and new data is loading', () => {
    value.set({
      content: [createdChallenge],
      page: 0,
      size: 5,
      totalElements: 12,
      totalPages: 3,
    });

    const fixture = TestBed.createComponent(ChallengeListPageComponent);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('generic-skeleton')).toBeNull();
    expect(element.querySelector('app-teacher-catalog-table')).not.toBeNull();

    // Change status filter to DRAFT:
    fixture.componentInstance.setStatus('DRAFT');
    isLoading.set(true);
    value.set(undefined);
    fixture.detectChanges();

    // Skeleton is displayed and table is unmounted while loading new filter data.
    expect(element.querySelector('generic-skeleton')).not.toBeNull();
    expect(element.querySelector('app-teacher-catalog-table')).toBeNull();
  });

  it('opens and closes the side drawer in details mode', () => {
    value.set({ content: [createdChallenge], page: 0, size: 4, totalElements: 1, totalPages: 1 });
    expect(page.selectedChallenge()).toBeNull();

    page.openDrawerDetails(createdChallenge);
    expect(page.selectedChallenge()).toEqual(createdChallenge);
    expect(page.activeDrawerTab()).toBe('details');

    page.closeDrawer();
    expect(page.selectedChallenge()).toBeNull();
  });

  it('opens the side drawer in history mode when history is requested', () => {
    value.set({ content: [createdChallenge], page: 0, size: 4, totalElements: 1, totalPages: 1 });
    page.openDrawerHistory(createdChallenge);
    expect(page.selectedChallenge()).toEqual(createdChallenge);
    expect(page.activeDrawerTab()).toBe('history');
  });

  describe('attempt tracking', () => {
    const algorithmsCohort = {
      value: 'cohort-9',
      label: 'Algoritmos — 2026',
      courseId: 'course-1',
    };

    it('opens the tracking entry in the panel for a published challenge', () => {
      value.set({
        content: [publishedChallenge],
        page: 0,
        size: 4,
        totalElements: 1,
        totalPages: 1,
      });

      page.openDrawerTracking(publishedChallenge);

      expect(page.selectedChallenge()).toEqual(publishedChallenge);
      expect(page.activeDrawerTab()).toBe('details');
      expect(page.trackingOpen()).toBe(true);
    });

    it('loads the professor cohorts only when the tracking entry is opened', () => {
      TestBed.tick();
      expect(teachingLoad).not.toHaveBeenCalled();

      page.openDrawerTracking(publishedChallenge);
      TestBed.tick();

      expect(teachingLoad).toHaveBeenCalledTimes(1);
    });

    it('ignores tracking on a draft, where no attempt can exist yet', () => {
      page.openDrawerTracking(createdChallenge);

      expect(page.selectedChallenge()).toBeNull();
      expect(page.trackingOpen()).toBe(false);
    });

    it('opens the tracking route with the challenge and the chosen cohort', () => {
      value.set({
        content: [publishedChallenge],
        page: 0,
        size: 4,
        totalElements: 1,
        totalPages: 1,
      });
      teachingOptions.set({ courses: [], cohorts: [algorithmsCohort] });
      page.openDrawerTracking(publishedChallenge);
      page.trackingSelection.set({ courseId: 'course-1', cohortId: 'cohort-9' });

      page.openTracking();

      expect(navigate).toHaveBeenCalledWith(['/challenges', 'challenge-2', 'tracking'], {
        queryParams: { cohortId: 'cohort-9' },
      });
    });

    it('never opens tracking without a chosen cohort', () => {
      page.openDrawerTracking(publishedChallenge);

      page.openTracking();

      expect(navigate).not.toHaveBeenCalled();
    });

    it('never opens tracking for a draft reached through the details panel', () => {
      value.set({ content: [createdChallenge], page: 0, size: 4, totalElements: 1, totalPages: 1 });
      teachingOptions.set({ courses: [], cohorts: [algorithmsCohort] });
      page.openDrawerDetails(createdChallenge);
      page.trackingSelection.set({ courseId: 'course-1', cohortId: 'cohort-9' });

      page.openTracking();

      expect(navigate).not.toHaveBeenCalled();
    });

    it('never opens tracking with a cohort the options no longer offer', () => {
      value.set({
        content: [publishedChallenge],
        page: 0,
        size: 4,
        totalElements: 1,
        totalPages: 1,
      });
      page.openDrawerTracking(publishedChallenge);
      page.trackingSelection.set({ courseId: 'course-1', cohortId: 'cohort-gone' });

      page.openTracking();

      expect(navigate).not.toHaveBeenCalled();
    });

    it('restores the challenge and cohort of the tracking back link without touching the filters', () => {
      teachingOptions.set({
        courses: [{ value: 'course-1', label: 'Algoritmos' }],
        cohorts: [algorithmsCohort],
      });
      page.setStatus('PUBLISHED');
      value.set({
        content: [publishedChallenge],
        page: 0,
        size: 4,
        totalElements: 1,
        totalPages: 1,
      });
      queryParams.next(convertToParamMap({ challenge: 'challenge-2', cohortId: 'cohort-9' }));

      TestBed.tick();

      expect(page.activeFilters().status).toBe('PUBLISHED');
      expect(page.selectedChallenge()).toEqual(publishedChallenge);
      expect(page.trackingSelection()).toEqual({ courseId: 'course-1', cohortId: 'cohort-9' });
    });

    it('restores the challenge of the back link when it lives on another page', () => {
      const target: Challenge = { ...publishedChallenge, id: 'challenge-far', title: 'Lejano' };
      // Ten fillers push the target past the first page of ten items.
      const fillers = Array.from({ length: 10 }, (_, index) => ({
        ...publishedChallenge,
        id: 'filler-' + index,
      }));
      value.set({
        content: [publishedChallenge],
        page: 0,
        size: 10,
        totalElements: 11,
        totalPages: 2,
      });
      getOwnChallenges.mockReturnValue(
        of({ content: [...fillers, target], page: 0, size: 100, totalElements: 11, totalPages: 1 }),
      );
      queryParams.next(convertToParamMap({ challenge: 'challenge-far' }));

      TestBed.tick();

      expect(readFilters().page).toBe(1);

      value.set({ content: [target], page: 1, size: 10, totalElements: 11, totalPages: 2 });
      TestBed.tick();

      expect(page.selectedChallenge()).toEqual(target);
    });

    it('looks for the back-link row under the same criteria as the visible list', () => {
      vi.useFakeTimers();
      try {
        page.setStatus('PUBLISHED');
        page.updateFilters({ search: ' recursion ', mandatoryOnly: true });
        page.setMaterial('WITH');
        TestBed.tick();
        vi.advanceTimersByTime(300);
        value.set({
          content: [publishedChallenge],
          page: 0,
          size: 5,
          totalElements: 6,
          totalPages: 2,
        });
        getOwnChallenges.mockReturnValue(
          of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 }),
        );

        queryParams.next(convertToParamMap({ challenge: 'challenge-far' }));
        TestBed.tick();

        expect(getOwnChallenges).toHaveBeenCalledTimes(1);
        const sent: ChallengeQueryFilters = getOwnChallenges.mock.calls[0][0] ?? {};
        expect(sent.status).toBe('PUBLISHED');
        expect(sent.search).toBeUndefined();
        expect(sent.mandatoryOnly).toBe(true);
        expect(sent.hasContent).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });

    it('does not send a search or a content criterion nobody asked for', () => {
      value.set({
        content: [publishedChallenge],
        page: 0,
        size: 5,
        totalElements: 6,
        totalPages: 2,
      });
      getOwnChallenges.mockReturnValue(
        of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 }),
      );

      queryParams.next(convertToParamMap({ challenge: 'challenge-far' }));
      TestBed.tick();

      const sent: ChallengeQueryFilters = getOwnChallenges.mock.calls[0][0] ?? {};
      expect(sent.search).toBeUndefined();
      expect(sent.mandatoryOnly).toBe(false);
      expect(sent.hasContent).toBeUndefined();
    });

    it('warns when the requested challenge cannot be located after a failed lookup', () => {
      value.set({
        content: [publishedChallenge],
        page: 0,
        size: 5,
        totalElements: 6,
        totalPages: 2,
      });
      getOwnChallenges.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
      queryParams.next(convertToParamMap({ challenge: 'challenge-far' }));
      TestBed.tick();
      expect(page.restoreWarning()).toBe(true);
      expect(page.currentChallenges()).toEqual([publishedChallenge]);
      expect(page.selectedChallengeId()).toBeNull();
    });

    it('stops scanning further pages once the component is gone', () => {
      const lookup = new Subject<ChallengeResponse>();
      getOwnChallenges.mockReturnValue(lookup);
      value.set({
        content: [publishedChallenge],
        page: 0,
        size: 5,
        totalElements: 300,
        totalPages: 60,
      });
      queryParams.next(convertToParamMap({ challenge: 'challenge-far' }));
      TestBed.tick();
      expect(getOwnChallenges).toHaveBeenCalledTimes(1);

      TestBed.resetTestingModule();
      lookup.next({ content: [], page: 0, size: 100, totalElements: 300, totalPages: 3 });

      expect(getOwnChallenges).toHaveBeenCalledTimes(1);
    });

    it('does not reopen the restored row once the teacher closes it', () => {
      value.set({
        content: [publishedChallenge],
        page: 0,
        size: 4,
        totalElements: 1,
        totalPages: 1,
      });
      queryParams.next(convertToParamMap({ challenge: 'challenge-2' }));
      TestBed.tick();
      expect(page.selectedChallenge()).toEqual(publishedChallenge);

      page.closeDrawer();
      TestBed.tick();

      expect(page.selectedChallenge()).toBeNull();
    });

    it('prefills a single own cohort without opening tracking by itself', () => {
      teachingOptions.set({
        courses: [{ value: 'course-1', label: 'Algoritmos' }],
        cohorts: [algorithmsCohort],
      });

      TestBed.tick();

      expect(page.trackingSelection()).toEqual({ courseId: 'course-1', cohortId: 'cohort-9' });
      expect(page.trackingOpen()).toBe(false);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('keeps the choice the teacher already made when more cohorts arrive', () => {
      teachingOptions.set({
        courses: [{ value: 'course-1', label: 'Algoritmos' }],
        cohorts: [algorithmsCohort],
      });
      TestBed.tick();
      page.trackingSelection.set({ courseId: 'course-1', cohortId: 'cohort-chosen' });

      teachingOptions.set({
        courses: [{ value: 'course-1', label: 'Algoritmos' }],
        cohorts: [
          algorithmsCohort,
          { value: 'cohort-chosen', label: 'Otro', courseId: 'course-1' },
        ],
      });
      TestBed.tick();

      expect(page.trackingSelection()).toEqual({ courseId: 'course-1', cohortId: 'cohort-chosen' });
    });

    it('drops a chosen cohort the fresh options no longer offer', () => {
      teachingOptions.set({
        courses: [{ value: 'course-1', label: 'Algoritmos' }],
        cohorts: [algorithmsCohort],
      });
      TestBed.tick();
      expect(page.trackingSelection()).toEqual({ courseId: 'course-1', cohortId: 'cohort-9' });

      // A retry brings other options: the chosen cohort was archived meanwhile.
      teachingOptions.set({
        courses: [{ value: 'course-2', label: 'Física' }],
        cohorts: [
          { value: 'cohort-7', label: 'Física — 2026', courseId: 'course-2' },
          { value: 'cohort-8', label: 'Física — 2025', courseId: 'course-2' },
        ],
      });
      TestBed.tick();

      expect(page.trackingSelection()).toBeUndefined();
    });

    it('replaces a dropped cohort with the only remaining option', () => {
      page.trackingSelection.set({ courseId: 'course-1', cohortId: 'cohort-gone' });
      teachingOptions.set({ courses: [], cohorts: [algorithmsCohort] });

      TestBed.tick();

      expect(page.trackingSelection()).toEqual({ courseId: 'course-1', cohortId: 'cohort-9' });
    });

    it('retries the cohort load after a failure', () => {
      page.retryTracking();

      expect(teachingReload).toHaveBeenCalledTimes(1);
    });

    it('offers no tracking without the own-cohorts capability', () => {
      granted.delete('listOwnCohorts');

      expect(page.canViewTracking()).toBe(false);
      page.openDrawerTracking(publishedChallenge);
      expect(page.trackingOpen()).toBe(false);
    });
  });

  it('queries server pagination and includes archived challenges without inventing totals', () => {
    expect(readFilters()).toEqual({
      page: 0,
      size: 10,
      status: 'ALL',
      type: 'ALL',
      difficulty: 'ALL',
      includeArchived: true,
      mandatoryOnly: false,
      hasContent: undefined,
    });
    value.set({ content: [createdChallenge], page: 0, size: 4, totalElements: 12, totalPages: 3 });
    page.setPage(2);
    expect(readFilters().page).toBe(2);
    page.setStatus('ARCHIVED');
    expect(readFilters().status).toBe('ARCHIVED');
    expect(readFilters().page).toBe(0);
    expect(page.paginationInfo().totalElements).toBe(12);
    expect(page.statusOptions().map(option => option.value)).toEqual([
      'ALL',
      'DRAFT',
      'PUBLISHED',
      'ARCHIVED',
    ]);
  });

  describe('server-side refinements', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('requests the wider catalog only after the title query pause', () => {
      page.updateFilters({ search: ' Recursion ' });
      TestBed.tick();
      expect(readFilters().search).toBeUndefined();
      expect(readFilters().size).toBe(10);

      vi.advanceTimersByTime(299);
      expect(readFilters().size).toBe(10);

      vi.advanceTimersByTime(1);
      expect(readFilters().search).toBeUndefined();
      expect(readFilters().page).toBe(0);
      expect(readFilters().size).toBe(100);
    });

    it('sends only the last text when typing continues inside the pause', () => {
      page.updateFilters({ search: 'rec' });
      TestBed.tick();
      vi.advanceTimersByTime(200);
      page.updateFilters({ search: 'recur' });
      TestBed.tick();
      vi.advanceTimersByTime(200);
      expect(readFilters().size).toBe(10);

      vi.advanceTimersByTime(100);
      expect(readFilters().search).toBeUndefined();
      expect(readFilters().size).toBe(100);
    });

    it('applies a cleared search at once instead of waiting for the pause', () => {
      page.updateFilters({ search: 'recursion' });
      TestBed.tick();
      vi.advanceTimersByTime(300);
      expect(readFilters().size).toBe(100);

      page.updateFilters({ search: '' });
      TestBed.tick();
      expect(readFilters().search).toBeUndefined();
      expect(readFilters().size).toBe(10);
    });

    it('treats a blank search as no search', () => {
      page.updateFilters({ search: '    ' });
      TestBed.tick();
      vi.advanceTimersByTime(1000);
      expect(readFilters().search).toBeUndefined();
      expect(readFilters().size).toBe(10);
    });

    it('resetFilters drops an applied search without waiting', () => {
      page.updateFilters({ search: 'recursion' });
      TestBed.tick();
      vi.advanceTimersByTime(300);
      expect(readFilters().size).toBe(100);

      page.resetFilters();
      TestBed.tick();
      expect(readFilters().search).toBeUndefined();
      expect(readFilters().size).toBe(10);
      expect(page.activeFilterCount()).toBe(0);
    });

    it('maps the material choice to the hasContent criterion', () => {
      expect(readFilters().hasContent).toBeUndefined();

      page.setMaterial('WITH');
      expect(readFilters().hasContent).toBe(true);

      page.setMaterial('WITHOUT');
      expect(readFilters().hasContent).toBe(false);

      page.setMaterial('ALL');
      expect(readFilters().hasContent).toBeUndefined();
    });

    it('sends mandatory-only to Motor and clears it with the reset', () => {
      page.updateFilters({ mandatoryOnly: true });
      expect(readFilters().mandatoryOnly).toBe(true);

      page.resetFilters();
      expect(readFilters().mandatoryOnly).toBe(false);
    });

    it('restarts from the first page when any refinement changes', () => {
      value.set({
        content: [createdChallenge],
        page: 2,
        size: 4,
        totalElements: 12,
        totalPages: 3,
      });

      page.setPage(2);
      page.updateFilters({ mandatoryOnly: true });
      expect(readFilters().page).toBe(0);

      page.setPage(2);
      page.setMaterial('WITH');
      expect(readFilters().page).toBe(0);

      // A typed title search defers its page reset to the debounce, so the pause never fires an
      // intermediate single-page request; the reset lands once the text is applied.
      page.setPage(2);
      vi.useFakeTimers();
      try {
        page.updateFilters({ search: 'challenge' });
        TestBed.tick();
        expect(readFilters().page).toBe(2);

        vi.advanceTimersByTime(300);
        TestBed.tick();
      } finally {
        vi.useRealTimers();
      }
      expect(readFilters().page).toBe(0);
    });

    it('searches across every catalog page when the teacher is past the first page', () => {
      vi.useFakeTimers();
      try {
        value.set({
          content: [createdChallenge],
          page: 2,
          size: 5,
          totalElements: 12,
          totalPages: 3,
        });
        page.setPage(2);
        expect(page.activeFilters().page).toBe(2);

        // While the title is still settling the query keeps the page the server already has.
        page.updateFilters({ search: 'other' });
        TestBed.tick();
        expect(readFilters().page).toBe(2);
        expect(readFilters().size).toBe(10);

        vi.advanceTimersByTime(300);
        TestBed.tick();

        // The applied search widens the request from the first page and searches the whole catalog.
        expect(readFilters().page).toBe(0);
        expect(readFilters().size).toBe(100);
        expect(page.activeFilters().page).toBe(0);

        // The aggregated response carries matches from any server page; the first ten are shown.
        const matches = Array.from({ length: 12 }, (_, index) => ({
          ...createdChallenge,
          id: 'match-' + index,
          title: 'Other challenge ' + index,
        }));
        value.set({ content: matches, page: 0, size: 100, totalElements: 12, totalPages: 1 });

        expect(page.currentChallenges().map(challenge => challenge.id)).toEqual([
          'match-0',
          'match-1',
          'match-2',
          'match-3',
          'match-4',
          'match-5',
          'match-6',
          'match-7',
          'match-8',
          'match-9',
        ]);
        expect(page.paginationInfo()).toEqual({ page: 0, totalElements: 12, totalPages: 2 });
      } finally {
        vi.useRealTimers();
      }
    });

    it('resets snapshot and page immediately when the teacher clears a search', () => {
      vi.useFakeTimers();
      try {
        // Eleven matches are two pages of ten: the second page exists while the search is on.
        const matches = Array.from({ length: 11 }, (_, index) => ({
          ...createdChallenge,
          id: 'match-' + index,
          title: 'Search match ' + index,
        }));
        value.set({ content: matches, page: 0, size: 100, totalElements: 11, totalPages: 1 });

        page.updateFilters({ search: 'Search' });
        TestBed.tick();
        vi.advanceTimersByTime(300);
        TestBed.tick();

        page.setPage(1);
        expect(page.page()).toBe(1);

        // Clearing the search resets page to 0 and invalidates snapshot
        page.updateFilters({ search: '' });
        TestBed.tick();
        vi.advanceTimersByTime(300);
        TestBed.tick();

        expect(page.page()).toBe(0);
        expect(readFilters().page).toBe(0);
        expect(readFilters().size).toBe(10);
        expect(page.snapshot()).toBeUndefined();
      } finally {
        vi.useRealTimers();
      }
    });

    it('allows changing page while loading', () => {
      value.set({
        content: [createdChallenge],
        page: 0,
        size: 5,
        totalElements: 15,
        totalPages: 3,
      });
      isLoading.set(true);

      page.setPage(1);
      expect(page.page()).toBe(1);

      page.setPage(2);
      expect(page.page()).toBe(2);
    });

    it('filters matching titles in the loaded catalog', () => {
      const other = { ...createdChallenge, id: 'other', title: 'Unrelated', mandatory: false };
      value.set({
        content: [createdChallenge, other],
        page: 0,
        size: 100,
        totalElements: 2,
        totalPages: 1,
      });

      page.updateFilters({ search: 'unrel' });
      TestBed.tick();
      vi.advanceTimersByTime(300);
      TestBed.tick();

      expect(page.currentChallenges()).toEqual([other]);
      expect(readFilters().search).toBeUndefined();
    });

    it('describes the matching title results', () => {
      value.set({
        content: [createdChallenge],
        page: 0,
        size: 100,
        totalElements: 37,
        totalPages: 8,
      });
      page.updateFilters({ search: 'challenge' });
      TestBed.tick();
      vi.advanceTimersByTime(300);
      TestBed.tick();

      expect(page.resultSummary()).toEqual({ from: 1, to: 1, total: 1 });
      expect(page.paginationInfo().totalElements).toBe(1);
    });
  });

  it('maps the pager summary from the server page size', () => {
    value.set({ content: [createdChallenge], page: 1, size: 4, totalElements: 12, totalPages: 3 });
    expect(page.resultSummary()).toEqual({ from: 5, to: 5, total: 12 });
  });

  describe('edit route', () => {
    it('opens the shared authoring form with the selected challenge in navigation state', () => {
      page.openPanelEdit(createdChallenge);

      expect(navigate).toHaveBeenCalledWith(['/challenges', 'challenge-1', 'edit'], {
        state: { challenge: createdChallenge },
      });
    });
  });

  it('returns to the previous filtered page and closes drawer if deleting the open challenge', () => {
    value.set({ content: [createdChallenge], page: 1, size: 4, totalElements: 5, totalPages: 2 });
    page.setPage(1);
    page.setStatus('DRAFT');
    page.setPage(1);
    page.openDrawerDetails(createdChallenge);
    expect(page.selectedChallenge()).not.toBeNull();

    page.openDelete(createdChallenge);
    expect(page.isDeleteModalOpen()).toBe(true);
    expect(reload).not.toHaveBeenCalled();

    page.onChallengeDeleted();
    expect(readFilters().page).toBe(0);
    expect(page.isDeleteModalOpen()).toBe(false);
    expect(page.selectedDeleteChallenge()).toBeNull();
    expect(page.selectedChallenge()).toBeNull();
    expect(reload).not.toHaveBeenCalled();
  });

  it('keeps the current page and reloads when archiving remains visible on the All tab', () => {
    value.set({ content: [createdChallenge], page: 1, size: 4, totalElements: 5, totalPages: 2 });
    page.setPage(1);
    page.openDelete(createdChallenge);

    page.onChallengeDeleted();

    expect(readFilters().page).toBe(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('steps back when a reload leaves the current page out of range', () => {
    value.set({ content: [createdChallenge], page: 1, size: 4, totalElements: 5, totalPages: 2 });
    page.setPage(1);
    TestBed.tick();
    expect(readFilters().page).toBe(1);

    value.set({ content: [], page: 1, size: 4, totalElements: 4, totalPages: 1 });
    TestBed.tick();

    expect(readFilters().page).toBe(0);
  });

  it('distinguishes an empty catalog from a filtered result with no matches', () => {
    expect(page.hasActiveFilters()).toBe(false);

    page.updateFilters({ search: 'missing' });
    expect(page.hasActiveFilters()).toBe(true);

    page.resetFilters();
    expect(page.hasActiveFilters()).toBe(false);

    page.material.set('WITH');
    expect(page.hasActiveFilters()).toBe(true);
  });

  it('counts the search and the status in the reset button, since reset clears them too', () => {
    page.updateFilters({ search: 'algo' });
    page.setStatus('DRAFT');
    page.setType('PRACTICAL');

    expect(page.activeFilterCount()).toBe(3);
  });

  it('ignores invalid statuses and out-of-range pages', () => {
    const before = readFilters();
    page.setStatus('UNSUPPORTED');
    page.setType('INVALID');
    page.setDifficulty('INVALID');
    page.setPage(-1);
    page.setPage(100);
    page.setPage(0.5);
    expect(readFilters()).toBe(before);
  });

  it('does not show fake challenges when Motor has no data or fails', () => {
    expect(page.currentChallenges()).toEqual([]);

    error.set(new Error('Motor unavailable'));
    expect(page.currentChallenges()).toEqual([]);
  });

  it('shows only challenges returned by Motor', () => {
    value.set({ content: [createdChallenge], page: 0, size: 10, totalElements: 1, totalPages: 1 });

    expect(page.currentChallenges()).toEqual([createdChallenge]);
  });

  describe('publishing from the catalog', () => {
    beforeEach(() => {
      value.set({
        content: [createdChallenge],
        page: 0,
        size: 5,
        totalElements: 1,
        totalPages: 1,
      });
    });

    it('publishes the draft in Motor, updates its row and stays on the catalog', () => {
      updateChallengeStatus.mockReturnValue(of({ ...createdChallenge, status: 'PUBLISHED' }));

      page.publishChallenge(createdChallenge);

      expect(updateChallengeStatus).toHaveBeenCalledWith(
        'challenge-1',
        'PUBLISHED',
        undefined,
        expect.anything(),
        // #2431: the service freezes only a practical challenge, so the catalog says which it is.
        'PRACTICAL',
      );
      expect(value()?.content[0].status).toBe('PUBLISHED');
      // Success is a toast; the callout above the catalog keeps only the failures.
      expect(toast.success).toHaveBeenCalledWith('«Challenge» se publicó correctamente.');
      expect(page.publishFeedback()).toBeNull();
      expect(reload).toHaveBeenCalledTimes(1);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('blocks a repeated publish while the first request is pending', () => {
      const pending = new Subject<Challenge>();
      updateChallengeStatus.mockReturnValue(pending);

      page.publishChallenge(createdChallenge);
      page.publishChallenge(createdChallenge);

      expect(updateChallengeStatus).toHaveBeenCalledTimes(1);
      expect(page.publishingChallengeId()).toBe('challenge-1');
      pending.next({ ...createdChallenge, status: 'PUBLISHED' });
      pending.complete();
      expect(page.publishingChallengeId()).toBeNull();
    });

    // Review of PR 2952: the wait for the baseline reads as a validation in the catalog too.
    it('says the challenge is being validated while its publication waits for the baseline', () => {
      const pending = new Subject<Challenge>();
      updateChallengeStatus.mockReturnValue(pending);

      page.publishChallenge(createdChallenge);
      expect(page.validatingBaseline()).toBe(false);
      baselinesWaiting.set(new Set(['another-challenge']));
      expect(page.validatingBaseline()).toBe(false);
      baselinesWaiting.set(new Set(['challenge-1']));
      expect(page.validatingBaseline()).toBe(true);

      baselinesWaiting.set(new Set());
      pending.next({ ...createdChallenge, status: 'PUBLISHED' });
      pending.complete();
      expect(page.validatingBaseline()).toBe(false);
    });

    it('keeps the draft and explains a rejected publication', () => {
      updateChallengeStatus.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 409 })),
      );

      page.publishChallenge(createdChallenge);

      expect(value()?.content[0].status).toBe('DRAFT');
      expect(page.publishFeedback()?.tone).toBe('danger');
      expect(page.publishFeedback()?.message).toContain('estado actual');
      expect(page.publishingChallengeId()).toBeNull();
      expect(reload).not.toHaveBeenCalled();
    });

    it('explains a rejected local proxy request as a connection problem', () => {
      updateChallengeStatus.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 403, error: 'Invalid CORS request' })),
      );

      page.publishChallenge(createdChallenge);

      expect(page.publishFeedback()?.message).toContain('Vuelve a intentarlo');
      expect(value()?.content[0].status).toBe('DRAFT');
    });

    it('ignores publication of a non-draft or a challenge owned by another author', () => {
      page.publishChallenge({ ...createdChallenge, status: 'PUBLISHED' });
      page.publishChallenge({ ...createdChallenge, authorId: 'other-professor' });

      expect(updateChallengeStatus).not.toHaveBeenCalled();
    });

    it('asks for confirmation before publishing and publishes only once confirmed', () => {
      updateChallengeStatus.mockReturnValue(of({ ...createdChallenge, status: 'PUBLISHED' }));

      page.requestPublish(createdChallenge);

      expect(page.publishCandidate()).toEqual(createdChallenge);
      expect(page.isPublishConfirmOpen()).toBe(true);
      expect(updateChallengeStatus).not.toHaveBeenCalled();

      page.confirmPublish();

      expect(updateChallengeStatus).toHaveBeenCalledWith(
        'challenge-1',
        'PUBLISHED',
        undefined,
        expect.anything(),
        'PRACTICAL',
      );
      expect(page.publishCandidate()).toBeNull();
      expect(page.isPublishConfirmOpen()).toBe(false);
    });

    it('keeps the side panel open when Esc cancels a confirmation opened from it', async () => {
      const fixture = TestBed.createComponent(ChallengeListPageComponent);
      const list = fixture.componentInstance;
      list.selectedChallengeId.set(createdChallenge.id);
      await fixture.whenStable();
      const drawer = (): GenericDrawer | undefined =>
        fixture.debugElement.query(By.directive(GenericDrawer))?.componentInstance as
          GenericDrawer | undefined;
      expect(drawer()?.dismissable()).toBe(true);

      list.requestPublish(createdChallenge);
      await fixture.whenStable();
      expect(drawer()?.dismissable()).toBe(false);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await fixture.whenStable();

      expect(list.publishCandidate()).toBeNull();
      expect(list.selectedChallengeId()).toBe(createdChallenge.id);
      expect(drawer()?.dismissable()).toBe(true);
    });

    it('keeps the draft when the publication confirmation is cancelled', () => {
      page.requestPublish(createdChallenge);
      page.dismissPublish();

      expect(page.publishCandidate()).toBeNull();
      expect(updateChallengeStatus).not.toHaveBeenCalled();
    });

    it('does not open the publication confirmation while a publication runs or for a non-draft', () => {
      updateChallengeStatus.mockReturnValue(new Subject<Challenge>());
      page.publishChallenge(createdChallenge);

      page.requestPublish({ ...createdChallenge, id: 'challenge-2' });
      expect(page.publishCandidate()).toBeNull();

      page.requestPublish({ ...createdChallenge, status: 'PUBLISHED' });
      expect(page.publishCandidate()).toBeNull();
    });

    it('routes the row publish action through a confirmation that explains the consequence', async () => {
      updateChallengeStatus.mockReturnValue(of({ ...createdChallenge, status: 'PUBLISHED' }));
      const fixture = TestBed.createComponent(ChallengeListPageComponent);
      await fixture.whenStable();
      const root = fixture.nativeElement as HTMLElement;

      fixture.debugElement
        .query(By.css('app-teacher-catalog-table'))
        .triggerEventHandler('publish', createdChallenge);
      await fixture.whenStable();

      const dialog = root.querySelector<HTMLElement>('generic-confirm-modal [role="alertdialog"]')!;
      expect(updateChallengeStatus).not.toHaveBeenCalled();
      expect(dialog.querySelector('h2')?.textContent).toContain('¿Publicar «Challenge»?');
      expect(dialog.textContent).toContain('Los alumnos van a poder verlo');
      expect(dialog.textContent).toContain('no vuelve a borrador');

      const confirm = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button')).find(
        button => button.textContent?.includes('Publicar desafío'),
      )!;
      confirm.click();
      await fixture.whenStable();

      expect(updateChallengeStatus).toHaveBeenCalledWith(
        'challenge-1',
        'PUBLISHED',
        undefined,
        expect.anything(),
        'PRACTICAL',
      );
      expect(root.querySelector('generic-confirm-modal [role="alertdialog"]')).toBeNull();
    });
  });

  describe('pool badge', () => {
    it('loads the teacher cohorts with the catalog when the badge is enabled', () => {
      poolEnabled.set(true);
      TestBed.tick();

      expect(teachingLoad).toHaveBeenCalled();
    });

    it('counts the pools of every teacher cohort without choosing one for tracking', () => {
      poolEnabled.set(true);
      teachingOptions.set({
        courses: [],
        cohorts: [
          { value: 'cohort-9', label: 'Algoritmos — 2026', courseId: 'course-1' },
          { value: 'cohort-4', label: 'Algoritmos — 2025', courseId: 'course-1' },
        ],
      });
      TestBed.tick();

      expect(poolSelect).toHaveBeenLastCalledWith(['cohort-9', 'cohort-4']);
    });

    it('counts nothing while the teacher cohorts are loading', () => {
      poolEnabled.set(true);
      teachingLoading.set(true);
      teachingOptions.set({
        courses: [],
        cohorts: [{ value: 'cohort-9', label: 'Algoritmos — 2026', courseId: 'course-1' }],
      });
      TestBed.tick();

      expect(poolSelect).toHaveBeenLastCalledWith([]);
    });

    it('neither loads the cohorts nor counts pools while the badge is disabled', () => {
      teachingOptions.set({
        courses: [],
        cohorts: [{ value: 'cohort-9', label: 'Algoritmos — 2026', courseId: 'course-1' }],
      });
      TestBed.tick();

      expect(teachingLoad).not.toHaveBeenCalled();
      expect(poolSelect).toHaveBeenLastCalledWith([]);
    });

    it('hands the merged counts to the catalog', () => {
      poolEnabled.set(true);
      TestBed.tick();

      poolCounts.set(new Map([['challenge-2', 3]]));
      expect(page.variantCounts().get('challenge-2')).toBe(3);
    });
  });

  describe('archiving from the catalog', () => {
    it('announces the archived challenge and clears the pending archive', () => {
      value.set({ content: [createdChallenge], page: 0, size: 5, totalElements: 1, totalPages: 1 });
      page.openDelete(createdChallenge);
      page.onArchiveStarted();
      expect(page.archivingChallengeId()).toBe('challenge-1');

      page.onChallengeDeleted();

      expect(page.archivingChallengeId()).toBeNull();
      // Success is a toast; the callout above the catalog keeps only the failures.
      expect(toast.success).toHaveBeenCalledWith(
        '«Challenge» se archivó. Lo encontrás en la pestaña Archivados.',
      );
      expect(page.archiveFeedback()).toBeNull();
    });

    it('does not open a second archive confirmation while one archive is running', () => {
      page.openDelete(createdChallenge);
      page.onArchiveStarted();

      page.openDelete({ ...createdChallenge, id: 'challenge-2' });

      expect(page.selectedDeleteChallenge()?.id).toBe('challenge-1');
    });

    it('announces a failed archive and frees the action again', () => {
      page.openDelete(createdChallenge);
      page.onArchiveStarted();

      page.onArchiveFailed('No se pudo archivar.');

      expect(page.archiveFeedback()).toEqual({ tone: 'danger', message: 'No se pudo archivar.' });
      expect(page.archivingChallengeId()).toBeNull();
      expect(page.selectedDeleteChallenge()).toBeNull();
      expect(reload).not.toHaveBeenCalled();
    });

    it('drops the selection when the archive confirmation is cancelled', () => {
      page.openDelete(createdChallenge);

      page.onArchiveCancelled();

      expect(page.isDeleteModalOpen()).toBe(false);
      expect(page.selectedDeleteChallenge()).toBeNull();
    });
  });

  describe('marketplace sharing', () => {
    const theoretical: Challenge = { ...createdChallenge, type: 'THEORETICAL' };

    it('shares a challenge, announces it and reloads the catalog', () => {
      publish.mockReturnValue(of({ sharingId: 'sharing-1' }));

      page.onShare(theoretical);

      expect(publish).toHaveBeenCalledWith('challenge-1');
      expect(reload).toHaveBeenCalledTimes(1);
      // Success is a toast; the callout above the catalog keeps only the failures.
      expect(toast.success).toHaveBeenCalledWith(
        '«Challenge» quedó publicado en el catálogo compartido.',
      );
      expect(page.sharingFeedback()).toBeNull();
      expect(page.sharingBusyId()).toBeNull();
    });

    it('withdraws a challenge and reloads the catalog', () => {
      withdraw.mockReturnValue(of(undefined));

      page.onUnshare(theoretical);

      expect(withdraw).toHaveBeenCalledWith('challenge-1');
      expect(reload).toHaveBeenCalledTimes(1);
      expect(toast.success).toHaveBeenCalledWith('«Challenge» se retiró del catálogo compartido.');
      expect(page.sharingFeedback()).toBeNull();
    });

    it('explains a 409 as content that cannot be shared and keeps the catalog', () => {
      publish.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

      page.onShare(theoretical);

      expect(reload).not.toHaveBeenCalled();
      expect(page.sharingFeedback()).toEqual({
        tone: 'danger',
        key: 'teacherCatalog.sharing.rejected',
        title: 'Challenge',
      });
      expect(page.sharingBusyId()).toBeNull();
    });

    it('names the cause of a refusal the interceptor turned into an ApiError', () => {
      publish.mockReturnValue(throwError(() => marketplaceRefusal('incomplete')));

      page.onShare(theoretical);

      expect(page.sharingFeedback()).toEqual({
        tone: 'danger',
        key: 'teacherCatalog.sharing.refusals.incomplete',
        title: 'Challenge',
      });
    });

    it('keeps the general refusal text for a 409 with an unknown cause', () => {
      publish.mockReturnValueOnce(throwError(() => marketplaceRefusal('future_rule')));
      page.onShare(theoretical);
      expect(page.sharingFeedback()?.key).toBe('teacherCatalog.sharing.rejected');

      publish.mockReturnValueOnce(throwError(() => marketplaceRefusal(undefined)));
      page.onShare(theoretical);
      expect(page.sharingFeedback()?.key).toBe('teacherCatalog.sharing.rejected');
    });

    it('distinguishes a 403 from other failures', () => {
      publish.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 403 })));
      page.onShare(theoretical);
      expect(page.sharingFeedback()?.key).toBe('teacherCatalog.sharing.forbidden');

      publish.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
      page.onShare(theoretical);
      expect(page.sharingFeedback()?.key).toBe('teacherCatalog.sharing.error');
    });

    it('ignores a second request while one is in flight', () => {
      const pending = new Subject<unknown>();
      publish.mockReturnValue(pending);

      page.onShare(theoretical);
      page.onUnshare(theoretical);

      expect(page.sharingBusyId()).toBe('challenge-1');
      expect(withdraw).not.toHaveBeenCalled();
      pending.next({});
      pending.complete();
      expect(page.sharingBusyId()).toBeNull();
    });

    it('asks for a destructive confirmation before withdrawing and withdraws only once confirmed', () => {
      withdraw.mockReturnValue(of(undefined));

      page.requestUnshare(theoretical);

      expect(page.unshareCandidate()).toEqual(theoretical);
      expect(page.isUnshareConfirmOpen()).toBe(true);
      expect(withdraw).not.toHaveBeenCalled();

      page.confirmUnshare();

      expect(withdraw).toHaveBeenCalledWith('challenge-1');
      expect(page.unshareCandidate()).toBeNull();
    });

    it('keeps the challenge shared when the withdrawal is cancelled or a request is running', () => {
      page.requestUnshare(theoretical);
      page.dismissUnshare();
      expect(page.unshareCandidate()).toBeNull();

      publish.mockReturnValue(new Subject<unknown>());
      page.onShare(theoretical);
      page.requestUnshare(theoretical);
      expect(page.unshareCandidate()).toBeNull();
      expect(withdraw).not.toHaveBeenCalled();
    });

    it('routes the row unshare action through a red confirmation that starts on cancel', async () => {
      const fixture = TestBed.createComponent(ChallengeListPageComponent);
      await fixture.whenStable();
      value.set({ content: [theoretical], page: 0, size: 5, totalElements: 1, totalPages: 1 });
      await fixture.whenStable();

      fixture.debugElement
        .query(By.css('app-teacher-catalog-table'))
        .triggerEventHandler('unshare', theoretical);
      await fixture.whenStable();

      const root = fixture.nativeElement as HTMLElement;
      const dialog = root.querySelector<HTMLElement>('generic-confirm-modal [role="alertdialog"]')!;
      expect(dialog.querySelector('h2')?.textContent).toContain('¿Dejar de compartir «Challenge»?');
      expect(dialog.textContent).toContain('otros profesores ya no lo van a encontrar');
      const [cancel, confirm] = Array.from(dialog.querySelectorAll<HTMLElement>('generic-button'));
      expect(cancel.hasAttribute('autofocus')).toBe(true);
      expect(confirm.textContent).toContain('Dejar de compartir');
      expect(withdraw).not.toHaveBeenCalled();
    });

    it('announces the outcome as a toast', async () => {
      withdraw.mockReturnValue(of(undefined));
      const fixture = TestBed.createComponent(ChallengeListPageComponent);
      fixture.componentInstance.onUnshare(theoretical);
      await fixture.whenStable();

      expect(toast.success).toHaveBeenCalledWith('«Challenge» se retiró del catálogo compartido.');
      // The live region above the catalog stays, now without a success message in it.
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('.sharing-feedback')?.textContent?.trim()).toBe('');
    });
  });

  it('opens the routed creation page', () => {
    page.openCreatePage();
    expect(navigate).toHaveBeenCalledWith(['/challenges/new']);
  });

  it('opens an existing practical challenge in the code editor', () => {
    page.openContent({ id: 'c-9' } as Challenge);
    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/edit', 'c-9']);
  });

  it('opens the shared catalog from the header button', async () => {
    const fixture = TestBed.createComponent(ChallengeListPageComponent);
    await fixture.whenStable();

    const actions = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        '.page-head .page-actions generic-button',
      ),
    );
    const marketplace = actions.find(button =>
      button.textContent?.includes('Catálogo compartido'),
    ) as HTMLElement | undefined;
    expect(marketplace).toBeDefined();
    marketplace!.click();

    expect(navigate).toHaveBeenCalledWith(['/challenges/marketplace']);
  });

  it('clears selectedChallengeId when the selected challenge is no longer in filtered list', async () => {
    value.set({
      content: [createdChallenge],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
    });
    const fixture = TestBed.createComponent(ChallengeListPageComponent);
    await fixture.whenStable();

    fixture.componentInstance.openDrawerDetails(createdChallenge);
    expect(fixture.componentInstance.selectedChallengeId()).toBe('challenge-1');
    expect(fixture.componentInstance.selectedChallenge()).not.toBeNull();

    // Filter by THEORETICAL when createdChallenge is PRACTICAL
    fixture.componentInstance.setType('THEORETICAL');
    await fixture.whenStable();

    expect(fixture.componentInstance.selectedChallengeId()).toBeNull();
    expect(fixture.componentInstance.selectedChallenge()).toBeNull();
  });

  it('loads versions when switching to history and preserves it when toggling back to details', () => {
    value.set({ content: [createdChallenge], page: 0, size: 10, totalElements: 1, totalPages: 1 });
    page.openDrawerDetails(createdChallenge);
    expect(readVersionIdFn?.()).toBe('challenge-1');

    page.setDrawerTab('history');
    expect(readVersionIdFn?.()).toBe('challenge-1');

    page.setDrawerTab('details');
    expect(readVersionIdFn?.()).toBe('challenge-1');

    page.setDrawerTab('history');
    expect(readVersionIdFn?.()).toBe('challenge-1');

    page.closeDrawer();
    expect(readVersionIdFn?.()).toBeUndefined();
  });

  it('clears selection when filters, page or search change', () => {
    value.set({ content: [createdChallenge], page: 0, size: 10, totalElements: 1, totalPages: 1 });
    page.openDrawerDetails(createdChallenge);
    expect(page.selectedChallengeId()).toBe('challenge-1');

    page.setStatus('DRAFT');
    expect(page.selectedChallengeId()).toBeNull();

    page.openDrawerDetails(createdChallenge);
    page.setDifficulty('ADVANCED');
    expect(page.selectedChallengeId()).toBeNull();

    page.openDrawerDetails(createdChallenge);
    page.setMaterial('WITH');
    expect(page.selectedChallengeId()).toBeNull();

    page.openDrawerDetails(createdChallenge);
    page.updateFilters({ search: 'other' });
    expect(page.selectedChallengeId()).toBeNull();

    page.openDrawerDetails(createdChallenge);
    page.resetFilters();
    expect(page.selectedChallengeId()).toBeNull();
  });

  describe('catalog view', () => {
    it('defaults to the dense list and remembers the cards choice', () => {
      expect(page.viewMode()).toBe('list');

      page.setViewMode('cards');
      expect(page.viewMode()).toBe('cards');
      expect(localStorage.getItem(CATALOG_VIEW_KEY)).toBe('cards');
    });

    it('keeps filters and the first visible row when the view changes', () => {
      value.set({ content: [createdChallenge], page: 1, size: 4, totalElements: 8, totalPages: 2 });
      page.setStatus('DRAFT');
      page.setPage(1);

      page.setViewMode('cards');

      expect(page.viewMode()).toBe('cards');
      // The cards page holds more rows: the page moves so the first visible row stays in place.
      expect(readFilters().page).toBe(0);
      expect(readFilters().size).toBe(12);
      expect(readFilters().status).toBe('DRAFT');
    });
  });

  it('closes the panel when publishing removes the draft from the DRAFT tab', () => {
    value.set({ content: [createdChallenge], page: 0, size: 5, totalElements: 1, totalPages: 1 });
    page.setStatus('DRAFT');
    page.openDrawerDetails(createdChallenge);
    expect(page.selectedChallengeId()).toBe('challenge-1');

    updateChallengeStatus.mockReturnValue(of({ ...createdChallenge, status: 'PUBLISHED' }));
    page.publishChallenge(createdChallenge);

    expect(page.selectedChallengeId()).toBeNull();
    expect(page.selectedChallenge()).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('«Challenge» se publicó correctamente.');
    expect(page.publishFeedback()).toBeNull();
  });

  it('exposes the panel relationship on the row trigger and returns focus on close', async () => {
    value.set({ content: [createdChallenge], page: 0, size: 5, totalElements: 1, totalPages: 1 });
    const fixture = TestBed.createComponent(ChallengeListPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    fixture.componentInstance.openDrawerDetails(createdChallenge);
    fixture.detectChanges();
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const trigger = element.querySelector<HTMLElement>('[data-challenge-trigger="challenge-1"]');
    expect(trigger?.getAttribute('aria-expanded')).toBe('true');
    expect(trigger?.getAttribute('aria-controls')).toBe('challenge-side-panel');
    expect(element.querySelector('#challenge-side-panel')).not.toBeNull();

    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    try {
      fixture.componentInstance.closeDrawer(true);
      vi.advanceTimersToNextFrame();
      expect(document.activeElement).toBe(trigger);
    } finally {
      vi.useRealTimers();
    }
  });

  describe('quiz edit action', () => {
    const theoretical: Challenge = {
      ...createdChallenge,
      id: 'quiz-1',
      type: 'THEORETICAL',
      incomplete: false,
    };

    const select = async (challenge: Challenge): Promise<void> => {
      value.set({ content: [challenge], page: 0, size: 10, totalElements: 1, totalPages: 1 });
      page.openDrawerDetails(challenge);
      TestBed.tick();
      await TestBed.inject(ApplicationRef).whenStable();
    };

    it('opens the action for a theoretical draft, whatever its attempts', async () => {
      await select(theoretical);

      expect(page.selectedQuizEdit()).toBe('available');
    });

    it('opens it for a published challenge too: its attempts keep their version', async () => {
      await select({ ...theoretical, status: 'PUBLISHED' });

      expect(page.selectedQuizEdit()).toBe('available');
    });

    it('closes it with the reason for an archived challenge', async () => {
      await select({ ...theoretical, status: 'ARCHIVED' });

      expect(page.selectedQuizEdit()).toBe('archived');
    });

    it('has no action for a practical challenge nor for a challenge of someone else', async () => {
      await select(createdChallenge);
      expect(page.selectedQuizEdit()).toBeNull();

      await select({ ...theoretical, authorId: 'someone-else' });
      expect(page.selectedQuizEdit()).toBeNull();
    });

    it('opens the composer on the quiz of the challenge and comes back to the courses', () => {
      page.openQuestionsEditor(theoretical);

      expect(navigate).toHaveBeenCalledWith(['/challenges/theoretical/authoring', 'quiz-1'], {
        // No course in the list's filter: the router drops a null, so the composer decides by role.
        queryParams: { edit: 1, returnUrl: '/courses', courseCohortId: null },
        // The composer names the challenge with the title it already has.
        state: { challenge: theoretical },
      });
    });
  });
});

/** A refused publication as the auth interceptor hands it over: an `ApiError`, not the raw response. */
function marketplaceRefusal(reason: string | undefined): ApiError {
  const problem = {
    type: 'https://tpi.utn.frc/errors/marketplace-publication-rejected',
    title: 'Marketplace publication rejected',
    status: 409,
    detail: 'Challenge challenge-1 cannot be shared in the marketplace',
    instance: '/api/engine-challenge/challenges/challenge-1/sharing',
    requestId: 'request-1',
    ...(reason === undefined ? {} : { reason }),
  };
  return new ApiError(problem, null);
}
