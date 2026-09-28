import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { Observable, of, Subject } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import { VerticalChallenge } from '../../domain/vertical-world/vertical-world.engine';
import { AvatarService } from '../../data-access/avatar/avatar.service';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { SectionMapPageComponent } from './section-map-page.component';

const challenge: VerticalChallenge = {
  id: 1,
  activityId: 'node-1',
  challengeId: 'challenge-1',
  title: 'Práctica',
  type: 'practical-challenge',
  difficulty: 'BASIC',
  minutes: 8,
  xp: 50,
  description: '',
  x: 50,
  y: 50,
};

describe('SectionMapPageComponent challenge attempt opening', () => {
  let fixture: ComponentFixture<SectionMapPageComponent>;
  let page: {
    openActivity: (challenge: VerticalChallenge) => void;
    attemptError: () => string | null;
  };
  const startAttempt = vi.fn();
  const navigate = vi.fn<(commands: unknown[], extras?: unknown) => Promise<boolean>>(() =>
    Promise.resolve(true),
  );

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: ChallengesService, useValue: { startAttempt } },
        {
          provide: AuthService,
          useValue: { currentUser: (): { id: string } => ({ id: 'student-1' }) },
        },
        { provide: Router, useValue: { navigate } },
        { provide: AvatarService, useValue: {} },
        {
          provide: RoadmapStore,
          useValue: {
            courseCohortId: (): string => 'course-1',
            sectionById: (): undefined => undefined,
            progress: (): undefined => undefined,
          },
        },
        {
          provide: RoadmapDataPort,
          useValue: { getProgress: (): Observable<undefined> => of(undefined) },
        },
      ],
    });
    fixture = TestBed.createComponent(SectionMapPageComponent);
    page = fixture.componentInstance as unknown as typeof page;
    fixture.componentRef.setInput('id', 'section-1');
  });

  it('navigates after Motor opens and provisions the attempt', () => {
    const opened = new Subject<{ attemptId: string; challengeId: string; status: string }>();
    startAttempt.mockReturnValue(opened.asObservable());

    page.openActivity(challenge);

    expect(startAttempt).toHaveBeenCalledWith('challenge-1', {
      courseId: 'course-1',
      nodeId: 'node-1',
      attemptType: 'NORMAL',
    });
    expect(navigate).not.toHaveBeenCalled();
    page.openActivity(challenge);
    expect(startAttempt).toHaveBeenCalledTimes(1);

    opened.next({ attemptId: 'attempt-1', challengeId: 'challenge-1', status: 'STARTED' });

    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/attempts', 'attempt-1'], {
      queryParams: { desafioId: 'challenge-1', alumnoId: 'student-1' },
    });
  });

  it('opens theoretical attempts in the theoretical workspace', () => {
    const opened = new Subject<{ attemptId: string; challengeId: string; status: string }>();
    startAttempt.mockReturnValue(opened.asObservable());

    page.openActivity({ ...challenge, type: 'theoretical-challenge' });

    expect(startAttempt).toHaveBeenCalledWith('challenge-1', {
      courseId: 'course-1',
      nodeId: 'node-1',
      attemptType: 'NORMAL',
    });
    expect(navigate).not.toHaveBeenCalled();
    opened.next({ attemptId: 'theory-attempt-1', challengeId: 'challenge-1', status: 'STARTED' });

    expect(navigate).toHaveBeenCalledWith(['/challenges/theoretical/attempts', 'theory-attempt-1']);
  });

  it('does not call Motor without a challenge linked to the node', () => {
    page.openActivity({ ...challenge, challengeId: undefined });

    expect(startAttempt).not.toHaveBeenCalled();
    expect(page.attemptError()).toBeTruthy();
  });

  it('keeps the student on the map when Motor rejects the attempt', () => {
    const opened = new Subject<{ attemptId: string; challengeId: string; status: string }>();
    startAttempt.mockReturnValue(opened.asObservable());

    page.openActivity(challenge);
    opened.error(new Error('Roadmap denied opening'));

    expect(navigate).not.toHaveBeenCalled();
    expect(page.attemptError()).toBeTruthy();
  });
});
