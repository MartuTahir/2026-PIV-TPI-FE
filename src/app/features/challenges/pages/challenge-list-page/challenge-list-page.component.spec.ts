import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { vi } from 'vitest';

import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge } from '../../types/challenge-response';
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
  const navigate = vi.fn<(commands: unknown[], extras?: unknown) => Promise<boolean>>(() =>
    Promise.resolve(true),
  );

  beforeEach(() => {
    reload.mockClear();
    navigate.mockClear();
    TestBed.configureTestingModule({
      providers: [
        { provide: ChallengesService, useValue: { items: { reload } } },
        { provide: Router, useValue: { navigate } },
      ],
    });
    page = TestBed.runInInjectionContext(() => new ChallengeListPageComponent());
  });

  it('opens practical authoring with Motor challenge id and difficulty', () => {
    page.onChallengeCreated(createdChallenge);

    expect(reload).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/authoring'], {
      queryParams: { challengeId: 'challenge-1', difficulty: 'ADVANCED' },
    });
  });

  it('opens theoretical authoring with the Motor challenge id', () => {
    page.onChallengeCreated({ ...createdChallenge, type: 'THEORETICAL' });

    expect(reload).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/challenges/theoretical/authoring', 'challenge-1']);
  });
});
