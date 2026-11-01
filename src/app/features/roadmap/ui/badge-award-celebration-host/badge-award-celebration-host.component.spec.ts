import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { type Observable, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSystemSettingsTesting } from '../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { BadgeAwardAnnouncer } from '../../data-access/badges/badge-award-announcer';
import { BadgeSpotlight } from '../../data-access/badges/badge-spotlight';
import { BadgesDataPort } from '../../data-access/badges/badges-data.port';
import type { StudentBadge, StudentBadges } from '../../data-access/badges/badges.models';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { SyncChannelService } from '../../data-access/roadmap/sync-channel.service';
import { BadgeAwardCelebrationHostComponent } from './badge-award-celebration-host.component';

interface HostInternals {
  queue: () => { courseId: string; badges: { badgeId: string }[] }[];
  viewBadges: () => void;
}

const badge = (badgeId: string, grantedIn: string): StudentBadge => ({
  badgeId,
  code: 'GENERIC_STAR',
  name: badgeId,
  description: '',
  type: 'CROSS_CUTTING',
  grantedIn,
});

describe('BadgeAwardCelebrationHostComponent', () => {
  let fixture: ComponentFixture<BadgeAwardCelebrationHostComponent>;
  let earnedOf: Record<string, StudentBadge[]>;
  let announcer: BadgeAwardAnnouncer;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    earnedOf = {};
    TestBed.configureTestingModule({
      providers: [
        provideSystemSettingsTesting(),
        provideSpanishI18n(),
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: signal({ id: 'student-1' }) } },
      ],
    });
    TestBed.overrideComponent(BadgeAwardCelebrationHostComponent, {
      set: {
        providers: [
          {
            provide: BadgesDataPort,
            useValue: {
              getStudentBadges: (courseId: string): Observable<StudentBadges> =>
                of<StudentBadges>({ earned: earnedOf[courseId] ?? [], pending: [] }),
            },
          },
          {
            provide: RoadmapDataPort,
            useValue: { getRoadmap: (): Observable<{ sections: never[] }> => of({ sections: [] }) },
          },
        ],
      },
    });
    announcer = TestBed.inject(BadgeAwardAnnouncer);
    fixture = TestBed.createComponent(BadgeAwardCelebrationHostComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const internals = (): HostInternals => fixture.componentInstance as unknown as HostInternals;

  it('announces a badge Kafka already granted by the first answer, with no history in the browser', () => {
    // A student who never visited «Mis insignias» finishes a challenge and wins a first badge:
    // the very first reading after the result already has it.
    const announce = vi.spyOn(announcer, 'announce');
    earnedOf['course-1'] = [badge('first', new Date().toISOString())];
    announcer.setActiveCourse('course-1');

    TestBed.inject(SyncChannelService).broadcast({ type: 'roadmap_updated' });
    vi.advanceTimersByTime(0);

    expect(announce).toHaveBeenCalledWith('course-1', ['first']);
  });

  it('still finds a badge that reaches the roadmap a while after the challenge', () => {
    // The result goes through Kafka and the grading can take a while: the watch lasts long enough.
    const announce = vi.spyOn(announcer, 'announce');
    announcer.setActiveCourse('course-1');
    TestBed.inject(SyncChannelService).broadcast({ type: 'roadmap_updated' });
    vi.advanceTimersByTime(45_000);
    expect(announce).not.toHaveBeenCalled();

    earnedOf['course-1'] = [badge('late', new Date().toISOString())];
    vi.advanceTimersByTime(30_000);

    expect(announce).toHaveBeenCalledWith('course-1', ['late']);
  });

  it('does not announce the badges the student had long before', () => {
    const announce = vi.spyOn(announcer, 'announce');
    earnedOf['course-1'] = [badge('old', '2026-01-01T10:00:00Z')];
    announcer.setActiveCourse('course-1');

    TestBed.inject(SyncChannelService).broadcast({ type: 'roadmap_updated' });
    vi.advanceTimersByTime(30_000);

    expect(announce).not.toHaveBeenCalled();
  });

  it('keeps the badges of each course with their own course', () => {
    const now = new Date().toISOString();
    earnedOf['course-A'] = [badge('a', now)];
    earnedOf['course-B'] = [badge('b', now)];

    announcer.announce('course-A', ['a']);
    fixture.detectChanges();
    announcer.announce('course-B', ['b']);
    fixture.detectChanges();

    expect(internals().queue()).toMatchObject([
      { courseId: 'course-A', badges: [{ badgeId: 'a' }] },
      { courseId: 'course-B', badges: [{ badgeId: 'b' }] },
    ]);
  });

  it('takes the student to the course of the celebration on screen, with only its badges', () => {
    const now = new Date().toISOString();
    earnedOf['course-A'] = [badge('a', now)];
    earnedOf['course-B'] = [badge('b', now)];
    const show = vi.spyOn(TestBed.inject(BadgeSpotlight), 'show');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    announcer.announce('course-A', ['a']);
    fixture.detectChanges();
    announcer.announce('course-B', ['b']);
    fixture.detectChanges();

    internals().viewBadges();

    expect(show).toHaveBeenCalledWith('course-A', ['a']);
    expect(String(navigate.mock.calls[0][0])).toContain('/roadmap/badges/course-A');
    // the other course's celebration is still waiting for its turn
    expect(internals().queue()).toMatchObject([{ courseId: 'course-B' }]);
  });
});
