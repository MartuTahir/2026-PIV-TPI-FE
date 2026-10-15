import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';

import { BehaviorSubject, Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import { ChallengeMarketplaceService } from '../../data-access/challenge-marketplace.service';
import { ChallengesService } from '../../data-access/challenges.service';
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
  let readFilters: () => ChallengeQueryFilters;
  let readVersionIdFn: (() => string | undefined) | undefined;
  const publish = vi.fn<(id: string) => Observable<unknown>>();
  const withdraw = vi.fn<(id: string) => Observable<void>>();
  const updateChallenge =
    vi.fn<(id: string, payload: UpdateChallengeRequest) => Observable<unknown>>();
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
    versionsReload.mockClear();
    publish.mockReset();
    withdraw.mockReset();
    updateChallenge.mockReset();
    updateChallengeStatus.mockReset();
    teachingLoad.mockClear();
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
            getChallengesResource: (
              filters: () => ChallengeQueryFilters,
            ): {
              reload: typeof reload;
              value: typeof value;
              error: typeof error;
              isLoading: () => boolean;
            } => {
              readFilters = filters;
              return { reload, value, error, isLoading: () => false };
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
    element.querySelector<HTMLInputElement>('generic-checkbox input')!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.activeFilters().mandatoryOnly).toBe(true);
    expect(trigger.textContent).toContain('(1)');
    expect(element.querySelector('.reset-filters')?.textContent).toContain('(1)');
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
      const fillers = [1, 2, 3, 4, 5].map(index => ({
        ...publishedChallenge,
        id: 'filler-' + index,
      }));
      value.set({
        content: [publishedChallenge],
        page: 0,
        size: 5,
        totalElements: 6,
        totalPages: 2,
      });
      getOwnChallenges.mockReturnValue(
        of({ content: [...fillers, target], page: 0, size: 100, totalElements: 6, totalPages: 1 }),
      );
      queryParams.next(convertToParamMap({ challenge: 'challenge-far' }));

      TestBed.tick();

      expect(readFilters().page).toBe(1);

      value.set({ content: [target], page: 1, size: 5, totalElements: 6, totalPages: 2 });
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
        expect(sent.search).toBe('recursion');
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
      expect(sent.search).toBe('');
      expect(sent.mandatoryOnly).toBe(false);
      expect(sent.hasContent).toBeUndefined();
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
      size: 5,
      status: 'ALL',
      type: 'ALL',
      difficulty: 'ALL',
      includeArchived: true,
      search: '',
      mandatoryOnly: false,
    });
    value.set({ content: [createdChallenge], page: 0, size: 4, totalElements: 12, totalPages: 3 });
    page.setPage(2);
    expect(readFilters().page).toBe(2);
    page.setStatus('ARCHIVED');
    expect(readFilters().status).toBe('ARCHIVED');
    expect(readFilters().page).toBe(0);
    expect(page.paginationInfo().totalElements).toBe(12);
    expect(page.statusOptions().map(option => option.id)).toEqual([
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

    it('sends the search to Motor only after typing pauses, trimmed', () => {
      page.updateFilters({ search: ' Recursion ' });
      TestBed.tick();
      expect(readFilters().search).toBe('');

      vi.advanceTimersByTime(299);
      expect(readFilters().search).toBe('');

      vi.advanceTimersByTime(1);
      expect(readFilters().search).toBe('Recursion');
    });

    it('sends only the last text when typing continues inside the pause', () => {
      page.updateFilters({ search: 'rec' });
      TestBed.tick();
      vi.advanceTimersByTime(200);
      page.updateFilters({ search: 'recur' });
      TestBed.tick();
      vi.advanceTimersByTime(200);
      expect(readFilters().search).toBe('');

      vi.advanceTimersByTime(100);
      expect(readFilters().search).toBe('recur');
    });

    it('applies a cleared search at once instead of waiting for the pause', () => {
      page.updateFilters({ search: 'recursion' });
      TestBed.tick();
      vi.advanceTimersByTime(300);
      expect(readFilters().search).toBe('recursion');

      page.updateFilters({ search: '' });
      TestBed.tick();
      expect(readFilters().search).toBe('');
    });

    it('treats a blank search as no search', () => {
      page.updateFilters({ search: '    ' });
      TestBed.tick();
      vi.advanceTimersByTime(1000);
      expect(readFilters().search).toBe('');
    });

    it('resetFilters drops an applied search without waiting', () => {
      page.updateFilters({ search: 'recursion' });
      TestBed.tick();
      vi.advanceTimersByTime(300);
      expect(readFilters().search).toBe('recursion');

      page.resetFilters();
      TestBed.tick();
      expect(readFilters().search).toBe('');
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

      page.setPage(2);
      page.updateFilters({ search: 'challenge' });
      expect(readFilters().page).toBe(0);
    });

    it('shows what Motor returned without narrowing it again on the page', () => {
      const other = { ...createdChallenge, id: 'other', title: 'Unrelated', mandatory: false };
      value.set({
        content: [createdChallenge, other],
        page: 0,
        size: 4,
        totalElements: 2,
        totalPages: 1,
      });

      page.updateFilters({ search: 'does-not-match-any-title', mandatoryOnly: true });
      page.setMaterial('WITHOUT');

      expect(page.currentChallenges()).toEqual([createdChallenge, other]);
    });

    it('describes the global result, never a page-scoped count', () => {
      value.set({
        content: [createdChallenge],
        page: 0,
        size: 5,
        totalElements: 37,
        totalPages: 8,
      });
      page.updateFilters({ search: 'challenge' });

      expect(page.resultSummary()).toEqual({ from: 1, to: 1, total: 37 });
      expect(page.paginationInfo().totalElements).toBe(37);
    });
  });

  it('maps the pager summary from the global Motor response', () => {
    value.set({ content: [createdChallenge], page: 1, size: 4, totalElements: 12, totalPages: 3 });
    expect(page.resultSummary()).toEqual({ from: 5, to: 5, total: 12 });
  });

  describe('panel quick edit', () => {
    const payload: UpdateChallengeRequest = {
      title: 'Nuevo',
      description: '',
      difficulty: 'ADVANCED',
      mandatory: true,
      retries: 2,
      approvalThreshold: 70,
      baseVersion: 1,
    };

    beforeEach(() => {
      value.set({ content: [createdChallenge], page: 0, size: 5, totalElements: 1, totalPages: 1 });
      page.openPanelEdit(createdChallenge);
    });

    it('opens the panel in edit mode for the chosen challenge', () => {
      expect(page.selectedChallenge()).toEqual(createdChallenge);
      expect(page.activeDrawerTab()).toBe('details');
      expect(page.panelEditing()).toBe(true);
    });

    it('saves, leaves edit mode and reloads the catalog', () => {
      updateChallenge.mockReturnValue(of(createdChallenge));
      page.saveFromPanel(payload);

      expect(updateChallenge).toHaveBeenCalledWith('challenge-1', payload);
      expect(page.panelEditing()).toBe(false);
      expect(page.panelSaving()).toBe(false);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('keeps edit mode and shows the error when the save fails', () => {
      updateChallenge.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
      page.saveFromPanel(payload);

      expect(page.panelEditing()).toBe(true);
      expect(page.panelSaving()).toBe(false);
      expect(page.panelSaveError()).toBeTruthy();
      expect(reload).not.toHaveBeenCalled();
    });

    it('ignores a second save while one is in flight', () => {
      updateChallenge.mockReturnValue(new Subject<unknown>());
      page.saveFromPanel(payload);
      page.saveFromPanel(payload);

      expect(updateChallenge).toHaveBeenCalledTimes(1);
    });

    it('leaves another opened challenge alone when an earlier save returns', () => {
      const pending = new Subject<unknown>();
      updateChallenge.mockReturnValue(pending);
      page.saveFromPanel(payload);

      const other = { ...createdChallenge, id: 'challenge-2' };
      page.openPanelEdit(other);
      pending.error(new HttpErrorResponse({ status: 500 }));

      expect(page.panelEditing()).toBe(true);
      expect(page.panelSaving()).toBe(false);
      expect(page.panelSaveError()).toBeNull();
    });

    it('clears a previous save error when edit mode closes or reopens', () => {
      updateChallenge.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
      page.saveFromPanel(payload);

      page.setPanelEditing(false);
      expect(page.panelSaveError()).toBeNull();

      page.saveFromPanel(payload);
      page.setPanelEditing(true);
      expect(page.panelSaveError()).toBeNull();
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

      expect(updateChallengeStatus).toHaveBeenCalledWith('challenge-1', 'PUBLISHED');
      expect(value()?.content[0].status).toBe('PUBLISHED');
      expect(page.publishFeedback()?.tone).toBe('success');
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

    it('keeps the draft and explains a rejected publication', () => {
      updateChallengeStatus.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 409 })),
      );

      page.publishChallenge(createdChallenge);

      expect(value()?.content[0].status).toBe('DRAFT');
      expect(page.publishFeedback()?.tone).toBe('danger');
      expect(page.publishFeedback()?.message).toContain('contenido');
      expect(page.publishingChallengeId()).toBeNull();
      expect(reload).not.toHaveBeenCalled();
    });

    it('explains a rejected local proxy request as a connection problem', () => {
      updateChallengeStatus.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 403, error: 'Invalid CORS request' })),
      );

      page.publishChallenge(createdChallenge);

      expect(page.publishFeedback()?.message).toContain('conectar');
      expect(value()?.content[0].status).toBe('DRAFT');
    });

    it('ignores publication of a non-draft or a challenge owned by another author', () => {
      page.publishChallenge({ ...createdChallenge, status: 'PUBLISHED' });
      page.publishChallenge({ ...createdChallenge, authorId: 'other-professor' });

      expect(updateChallengeStatus).not.toHaveBeenCalled();
    });
  });

  describe('marketplace sharing', () => {
    const theoretical: Challenge = { ...createdChallenge, type: 'THEORETICAL' };

    it('shares a challenge, announces it and reloads the catalog', () => {
      publish.mockReturnValue(of({ sharingId: 'sharing-1' }));

      page.onShare(theoretical);

      expect(publish).toHaveBeenCalledWith('challenge-1');
      expect(reload).toHaveBeenCalledTimes(1);
      expect(page.sharingFeedback()).toEqual({
        tone: 'success',
        key: 'teacherCatalog.sharing.shared',
        title: 'Challenge',
      });
      expect(page.sharingBusyId()).toBeNull();
    });

    it('withdraws a challenge and reloads the catalog', () => {
      withdraw.mockReturnValue(of(undefined));

      page.onUnshare(theoretical);

      expect(withdraw).toHaveBeenCalledWith('challenge-1');
      expect(reload).toHaveBeenCalledTimes(1);
      expect(page.sharingFeedback()?.key).toBe('teacherCatalog.sharing.withdrawn');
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

    it('announces the outcome above the catalog', async () => {
      withdraw.mockReturnValue(of(undefined));
      const fixture = TestBed.createComponent(ChallengeListPageComponent);
      fixture.componentInstance.onUnshare(theoretical);
      await fixture.whenStable();

      const status = (fixture.nativeElement as HTMLElement).querySelector('.sharing-feedback');
      expect(status?.getAttribute('role')).toBe('status');
      expect(status?.textContent).toContain('se retiró del catálogo compartido');
    });
  });

  it('opens the routed creation page', () => {
    page.openCreatePage();
    expect(navigate).toHaveBeenCalledWith(['/challenges/new']);
  });

  it('opens the full challenge page', () => {
    page.openDetail({ id: 'c-9' } as Challenge);
    expect(navigate).toHaveBeenCalledWith(['/challenges', 'c-9']);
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

  it('opens the theoretical challenges area from the header button', async () => {
    const fixture = TestBed.createComponent(ChallengeListPageComponent);
    await fixture.whenStable();

    const actions = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        '.page-head .page-actions generic-button',
      ),
    );
    const theoretical = actions.find(button => button.textContent?.trim() === 'Teóricos') as
      HTMLElement | undefined;
    expect(theoretical).toBeDefined();
    theoretical!.click();

    expect(navigate).toHaveBeenCalledWith(['/challenges/theoretical']);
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
    expect(readVersionIdFn?.()).toBeUndefined();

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

  it('navigates directly to the challenge attempts page when openStudentAttempts is invoked', () => {
    page.openStudentAttempts(createdChallenge);
    expect(navigate).toHaveBeenCalledWith(['/challenges', 'challenge-1', 'attempts']);
  });
  describe('catalog view', () => {
    it('defaults to the dense list and remembers the cards choice', () => {
      expect(page.viewMode()).toBe('list');

      page.setViewMode('cards');
      expect(page.viewMode()).toBe('cards');
      expect(localStorage.getItem(CATALOG_VIEW_KEY)).toBe('cards');
    });

    it('keeps filters and page when the view changes', () => {
      value.set({ content: [createdChallenge], page: 1, size: 4, totalElements: 8, totalPages: 2 });
      page.setStatus('DRAFT');
      page.setPage(1);

      page.setViewMode('cards');

      expect(page.viewMode()).toBe('cards');
      expect(readFilters().page).toBe(1);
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
    expect(page.publishFeedback()?.tone).toBe('success');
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

    fixture.componentInstance.closeDrawer(true);
    await new Promise<void>(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    expect(document.activeElement).toBe(trigger);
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
