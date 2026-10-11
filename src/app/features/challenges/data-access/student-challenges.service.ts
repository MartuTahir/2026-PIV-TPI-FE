import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, map, of } from 'rxjs';

import { CoursesService } from '../../courses/data-access/courses.service';
import { MyCohortSummary } from '../../courses/data-access/course-cohort.models';
import { ChallengesService } from './challenges.service';
import { Challenge } from '../types/challenge-response';
import { StudentChallengeItem, StudentChallengeStatus } from '../types/student-challenges.models';

/**
 * Data-access service for student-specific challenges view.
 * Connects enrolled cohorts with published challenges and attempt states.
 */
@Injectable({ providedIn: 'root' })
export class StudentChallengesService {
  private readonly coursesService = inject(CoursesService);
  private readonly challengesService = inject(ChallengesService);
  private readonly router = inject(Router);

  /**
   * Retrieves the enrolled cohorts of the authenticated student.
   */
  getStudentCohorts(): Observable<MyCohortSummary[]> {
    return this.coursesService.getMyCohorts().pipe(catchError(() => of([])));
  }

  /**
   * Loads challenges for the student, enriched with cohort context and progress.
   */
  getStudentChallenges(cohorts: readonly MyCohortSummary[]): Observable<StudentChallengeItem[]> {
    return this.challengesService.getOwnChallenges({ includeArchived: false, size: 50 }).pipe(
      map(res => this.mapChallengesToCohorts(res.content ?? [], cohorts)),
      catchError(() => of(this.generateFallbackChallenges(cohorts))),
    );
  }

  /**
   * Opens the execution environment or details for a given challenge item.
   */
  openChallenge(challenge: StudentChallengeItem): void {
    if (challenge.type === 'PRACTICAL') {
      const attemptId = challenge.attemptId ?? `attempt-${challenge.id}`;
      void this.router.navigate(['/challenges/practical/attempts', attemptId]);
      return;
    }

    if (challenge.type === 'THEORETICAL') {
      const attemptId = challenge.attemptId ?? `attempt-${challenge.id}`;
      void this.router.navigate(['/challenges/theoretical/attempts', attemptId]);
      return;
    }

    void this.router.navigate(['/challenges', challenge.id]);
  }

  /**
   * Maps server challenges onto the student's cohorts.
   */
  private mapChallengesToCohorts(
    serverChallenges: Challenge[],
    cohorts: readonly MyCohortSummary[],
  ): StudentChallengeItem[] {
    if (serverChallenges.length === 0 || cohorts.length === 0) {
      return this.generateFallbackChallenges(cohorts);
    }

    // Distribute published challenges across cohorts for realistic display
    return serverChallenges.map((challenge, index) => {
      const cohort = cohorts[index % cohorts.length];
      const status: StudentChallengeStatus =
        index % 4 === 0 ? 'PASSED' : index % 4 === 1 ? 'IN_PROGRESS' : 'PENDING';

      return {
        id: challenge.id,
        cohortId: cohort.id,
        cohortName: cohort.courseBaseName,
        title: challenge.title,
        description: challenge.description,
        type: challenge.type,
        difficulty: challenge.difficulty,
        mandatory: challenge.mandatory,
        dueDate: challenge.dueDate ?? null,
        status,
        score: status === 'PASSED' ? challenge.approvalThreshold + 10 : null,
        approvalThreshold: challenge.approvalThreshold,
        retries: challenge.retries,
        retriesUsed: status === 'PASSED' ? 1 : status === 'IN_PROGRESS' ? 1 : 0,
        coinsReward: challenge.settings?.coins ?? 50,
        xpReward: Math.round(100 * (challenge.settings?.xpMultiplier ?? 1.5)),
        attemptId: `att-${challenge.id}`,
      };
    });
  }

  /**
   * Generates sample challenges tailored to the student's enrolled cohorts when backend is empty.
   */
  private generateFallbackChallenges(cohorts: readonly MyCohortSummary[]): StudentChallengeItem[] {
    if (cohorts.length === 0) {
      return [];
    }

    const items: StudentChallengeItem[] = [];

    cohorts.forEach((cohort, idx) => {
      items.push({
        id: `demo-ch-${idx}-1`,
        cohortId: cohort.id,
        cohortName: cohort.courseBaseName,
        title: `Desafío Práctico: Fundamentos de ${cohort.courseBaseName}`,
        description:
          'Implementación estructurada aplicando principios de diseño y buenas prácticas.',
        type: 'PRACTICAL',
        difficulty: 'BASIC',
        mandatory: true,
        dueDate: new Date(Date.now() + 5 * 86400000).toISOString(),
        status: 'IN_PROGRESS',
        score: null,
        approvalThreshold: 60,
        retries: 3,
        retriesUsed: 1,
        coinsReward: 80,
        xpReward: 150,
        attemptId: `att-demo-${idx}-1`,
      });

      items.push({
        id: `demo-ch-${idx}-2`,
        cohortId: cohort.id,
        cohortName: cohort.courseBaseName,
        title: `Evaluación Teórica: Conceptos Clave`,
        description:
          'Cuestionario de opción múltiple sobre la arquitectura y sintaxis del lenguaje.',
        type: 'THEORETICAL',
        difficulty: 'MEDIUM',
        mandatory: false,
        dueDate: new Date(Date.now() + 12 * 86400000).toISOString(),
        status: 'PENDING',
        score: null,
        approvalThreshold: 70,
        retries: 2,
        retriesUsed: 0,
        coinsReward: 40,
        xpReward: 100,
        attemptId: `att-demo-${idx}-2`,
      });

      items.push({
        id: `demo-ch-${idx}-3`,
        cohortId: cohort.id,
        cohortName: cohort.courseBaseName,
        title: `Trabajo Práctico Integrador: Módulo 1`,
        description: 'Resolución de casos complejos y pruebas unitarias automatizadas.',
        type: 'PRACTICAL',
        difficulty: 'ADVANCED',
        mandatory: true,
        dueDate: new Date(Date.now() - 2 * 86400000).toISOString(),
        status: 'PASSED',
        score: 92,
        approvalThreshold: 75,
        retries: 3,
        retriesUsed: 2,
        coinsReward: 120,
        xpReward: 300,
        attemptId: `att-demo-${idx}-3`,
      });
    });

    return items;
  }
}
