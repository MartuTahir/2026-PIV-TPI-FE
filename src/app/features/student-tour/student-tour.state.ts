import { Injectable, Injector, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { OrganizationScopedStorageService } from '../../core/organization/organization-scoped-storage.service';
import { TOUR_FEATURE, TOUR_RESUME_KEY, resumeFlag } from './student-tour.resume';

/** The practice nodes of the tour's practice unit. */
export type PracticeNodeId = 'theory' | 'practical';

/**
 * Where each practice node leads (`:course` is the course the student is in) and the step the tour
 * goes on from when they are back. The theory quiz is told the tour opened it (`tour`), so it
 * announces its end.
 */
export const PRACTICE_NODES: Record<PracticeNodeId, { url: string; resumeAt: string }> = {
  theory: {
    url: '/challenges/theoretical/attempts/practica?courseId=:course&tour=1',
    resumeAt: 'practical',
  },
  practical: { url: '/desktop-setup?courseId=:course', resumeAt: 'goShop' },
};

/**
 * What the course page and the tour share without loading driver.js: whether the practice unit is
 * drawn, and the way into a practice node. The tour itself (and driver.js) is loaded only for the
 * student who is in it.
 */
@Injectable({ providedIn: 'root' })
export class StudentTourState {
  private readonly injector = inject(Injector);

  /**
   * The practice unit is on the course page: while the tour runs, and from a node to the course
   * that picks the tour up again. Nothing of it is stored: it is only drawn.
   */
  readonly practiceUnit = signal(false);

  /** The tour is on screen: the course must not take the practice unit away meanwhile. */
  readonly running = signal(false);

  /**
   * Back in the course after a practice node: the tour goes on from the step it left. Loaded only
   * now, so the course page and its specs never carry the tour (nor driver.js).
   */
  resume(): void {
    void import('./student-tour.service').then(({ StudentTourService }) =>
      this.injector.get(StudentTourService).resumeIfPending(),
    );
  }

  /**
   * The practice quiz the tour opened is done: one card says so and brings the student back to
   * the course `course`. Loaded on demand like `resume`.
   */
  announce(id: string, course: string): void {
    void import('./student-tour.service').then(({ StudentTourService }) =>
      this.injector.get(StudentTourService).announce(id, course),
    );
  }

  /** Goes into a practice node, leaving the flag the course reads to go on with the tour. */
  enter(node: PracticeNodeId, courseId: string): void {
    const { url, resumeAt } = PRACTICE_NODES[node];
    this.injector
      .get(OrganizationScopedStorageService)
      .setSessionItem(TOUR_FEATURE, TOUR_RESUME_KEY, resumeFlag(resumeAt, courseId));
    void this.injector
      .get(Router)
      .navigateByUrl(url.replace(':course', encodeURIComponent(courseId)));
  }
}
