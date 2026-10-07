import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { vi } from 'vitest';

import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge, ChallengeResponse } from '../../types/challenge-response';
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
  const navigate = vi.fn<(commands: unknown[], extras?: unknown) => Promise<boolean>>(() =>
    Promise.resolve(true),
  );

  beforeEach(() => {
    reload.mockClear();
    navigate.mockClear();
    value.set(undefined);
    error.set(undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: ChallengesService, useValue: { items: { reload, value, error } } },
        { provide: Router, useValue: { navigate } },
      ],
    });
    page = TestBed.runInInjectionContext(() => new ChallengeListPageComponent());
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

  it('opens practical authoring with the Motor challenge id', () => {
    page.onChallengeCreated(createdChallenge);

    expect(reload).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/authoring', 'challenge-1']);
  });

  it('opens the history page with the Motor challenge id', () => {
    page.onHistoryRequested(createdChallenge);
    expect(navigate).toHaveBeenCalledWith(['/challenges', 'challenge-1', 'versions']);
  });

  it('opens theoretical authoring with the Motor challenge id', () => {
    page.onChallengeCreated({ ...createdChallenge, type: 'THEORETICAL' });

    expect(reload).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/challenges/theoretical/authoring', 'challenge-1']);
  });
});
