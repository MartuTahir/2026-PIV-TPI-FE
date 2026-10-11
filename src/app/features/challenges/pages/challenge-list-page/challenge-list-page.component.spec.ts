import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';

import { Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import { ChallengeMarketplaceService } from '../../data-access/challenge-marketplace.service';
import { ChallengesService } from '../../data-access/challenges.service';
import {
  Challenge,
  ChallengeResponse,
  ChallengeQueryFilters,
} from '../../types/challenge-response';
import { ChallengeListPageComponent } from './challenge-list-page.component';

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
  const publish = vi.fn<(id: string) => Observable<unknown>>();
  const withdraw = vi.fn<(id: string) => Observable<void>>();
  const navigate = vi.fn<(commands: unknown[], extras?: unknown) => Promise<boolean>>(() =>
    Promise.resolve(true),
  );

  const storedPreferences = new Map<string, string>();
  const storage = {
    getItem: (key: string): string | null => storedPreferences.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      storedPreferences.set(key, value);
    },
  };

  beforeEach(() => {
    storedPreferences.clear();
    vi.stubGlobal('localStorage', storage);
    reload.mockClear();
    navigate.mockClear();
    publish.mockReset();
    withdraw.mockReset();
    value.set(undefined);
    error.set(undefined);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ChallengesService,
          useValue: {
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
          },
        },
        provideSpanishI18n(),
        { provide: Router, useValue: { navigate } },
        { provide: ChallengeMarketplaceService, useValue: { publish, withdraw } },
      ],
    });
    page = TestBed.runInInjectionContext(() => new ChallengeListPageComponent());
  });

  afterEach(() => vi.unstubAllGlobals());

  it('uses the kit filter button and updates its expanded state and active count', async () => {
    const fixture = TestBed.createComponent(ChallengeListPageComponent);
    await fixture.whenStable();
    const toggle = fixture.debugElement.query(By.css('.filter-toggle'));
    expect(toggle.injector.get(GenericButtonStyle, null)).not.toBeNull();
    const button = toggle.nativeElement as HTMLButtonElement;
    expect(button.getAttribute('aria-expanded')).toBe('false');

    button.click();
    await fixture.whenStable();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector<HTMLElement>('#catalog-filters')?.hidden).toBe(false);

    element.querySelector<HTMLInputElement>('generic-switch input')!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.activeFilters().mandatoryOnly).toBe(true);
    expect(button.querySelector('generic-badge')?.textContent?.trim()).toBe('1');
  });

  it('defaults to grid and remembers the view without changing filters, page or data', () => {
    expect(page.viewMode()).toBe('cards');
    value.set({ content: [createdChallenge], page: 1, size: 4, totalElements: 5, totalPages: 2 });
    page.setPage(1);
    page.updateFilters({ search: 'challenge' });
    const filters = readFilters();

    page.setViewMode('list');

    expect(page.viewMode()).toBe('list');
    expect(readFilters()).toBe(filters);
    expect(page.filteredChallenges()).toEqual([createdChallenge]);
    expect(reload).not.toHaveBeenCalled();
    const nextVisit = TestBed.runInInjectionContext(() => new ChallengeListPageComponent());
    expect(nextVisit.viewMode()).toBe('list');
  });

  it('falls back to grid for an invalid stored preference or unavailable storage', () => {
    localStorage.setItem('tpi.view.challenges.catalog', 'invalid');
    const nextVisit = TestBed.runInInjectionContext(() => new ChallengeListPageComponent());
    expect(nextVisit.viewMode()).toBe('cards');
    const read = vi.spyOn(storage, 'getItem').mockImplementation(() => {
      throw new Error('Blocked storage');
    });
    const write = vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new Error('Blocked storage');
    });
    try {
      const blocked = TestBed.runInInjectionContext(() => new ChallengeListPageComponent());
      expect(blocked.viewMode()).toBe('cards');
      expect(() => blocked.setViewMode('list')).not.toThrow();
      expect(blocked.viewMode()).toBe('list');
    } finally {
      read.mockRestore();
      write.mockRestore();
    }
  });

  it('queries server pagination and includes archived challenges without inventing totals', () => {
    expect(readFilters()).toEqual({
      page: 0,
      size: 4,
      status: 'ALL',
      type: 'ALL',
      difficulty: 'ALL',
      includeArchived: true,
    });
    value.set({ content: [createdChallenge], page: 0, size: 4, totalElements: 12, totalPages: 3 });
    page.setPage(2);
    expect(readFilters().page).toBe(2);
    page.setStatus('ARCHIVED');
    expect(readFilters().status).toBe('ARCHIVED');
    expect(readFilters().page).toBe(0);
    expect(page.paginationInfo().totalElements).toBe(12);
    expect(page.tabs().every(tab => tab.count === undefined)).toBe(true);
  });

  it('keeps local search on the loaded page without changing the server query', () => {
    value.set({ content: [createdChallenge], page: 2, size: 4, totalElements: 12, totalPages: 3 });
    page.setPage(2);
    const before = readFilters();
    page.updateFilters({ search: ' CHALLENGE ' });
    expect(readFilters()).toBe(before);
    expect(page.filteredChallenges()).toEqual([createdChallenge]);
    page.updateFilters({ search: 'absent' });
    expect(page.filteredChallenges()).toEqual([]);
    expect(page.paginationInfo().totalPages).toBe(3);
  });

  it('filters material and mandatory state using returned data only', () => {
    value.set({
      content: [
        createdChallenge,
        {
          ...createdChallenge,
          id: 'with-material',
          contentReference: 'real-material',
          mandatory: false,
        },
      ],
      page: 0,
      size: 4,
      totalElements: 2,
      totalPages: 1,
    });
    page.material.set('WITH');
    expect(page.filteredChallenges().map(item => item.id)).toEqual(['with-material']);
    page.updateFilters({ mandatoryOnly: true });
    expect(page.filteredChallenges()).toEqual([]);
    page.material.set('WITHOUT');
    expect(page.filteredChallenges()).toEqual([createdChallenge]);
  });

  it('routes publication and editing to the existing detail, not a mock mutation', () => {
    page.openDetail(createdChallenge);
    expect(navigate).toHaveBeenCalledWith(['/challenges', createdChallenge.id]);
    expect(createdChallenge.status).toBe('DRAFT');
  });

  it('returns to the previous filtered page without firing a duplicate reload', () => {
    value.set({ content: [createdChallenge], page: 1, size: 4, totalElements: 5, totalPages: 2 });
    page.setPage(1);
    page.setStatus('DRAFT');
    page.setPage(1);
    page.openDelete(createdChallenge);
    expect(page.isDeleteModalOpen()).toBe(true);
    expect(reload).not.toHaveBeenCalled();
    page.onChallengeDeleted();
    expect(readFilters().page).toBe(0);
    expect(page.isDeleteModalOpen()).toBe(false);
    expect(page.selectedDeleteChallenge()).toBeNull();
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
      expect(status?.textContent).toContain('se retiró del marketplace de profesores');
    });
  });

  it('opens the routed creation page', () => {
    page.openCreatePage();
    expect(navigate).toHaveBeenCalledWith(['/challenges/new']);
  });

  it('opens the history page with the Motor challenge id', () => {
    page.onHistoryRequested(createdChallenge);
    expect(navigate).toHaveBeenCalledWith(['/challenges', 'challenge-1', 'versions']);
  });
});
