import { HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { EMPTY, Observable, catchError, finalize, map, of, switchMap } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { SILENT_AUTH_CHECK } from '../../../../core/interceptors/auth.interceptor';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import { StartAttemptResponse } from '../../../challenges/types/challenge-response';
import {
  AttemptKind,
  attemptKindOf,
  ChallengeEligibility,
  GateReason,
  OpenAttemptCommand,
} from './challenge-attempt.models';

const GATE_REASONS: ReadonlySet<string> = new Set<GateReason>([
  'not_enrolled',
  'course_archived',
  'content_not_read',
  'prerequisite_pending',
  'unit_prerequisite_pending',
  'no_lives',
  'group_restricted',
  'unknown',
]);

/** Gate decision as it arrives after the wire/snake_case conversion; `reason` may be unknown. */
interface GateDecision {
  eligible: boolean;
  reason: string | null;
  challengeId: string | null;
  attemptType: AttemptKind;
}

/** Closes the backend's `GateReason` vocabulary, mapping anything unknown to `unknown`. */
function toGateReason(raw: string | null | undefined): GateReason | null {
  if (!raw) return null;
  return GATE_REASONS.has(raw) ? (raw as GateReason) : 'unknown';
}

/**
 * Single way in which the roadmap opens a Motor challenge. It unifies what used to be the
 * `HexWorldPageComponent.startChallengeAttempt` flow so every entry point (HU-48 T7) shares it:
 *
 * 1. asks the gate whether the student can start the node, showing its `reason` when blocked;
 * 2. only when eligible, creates the attempt on the Motor with the snake_case body the backend
 *    expects (`{ course_id, node_id, attempt_type }`, `attempt_type` derived from the node's
 *    lives policy: by the gate when it answers, by the command's `livesPolicy` when it cannot be
 *    consulted) and moves to the attempt route in the same tab.
 *
 * The student comes from the existing session (`AuthService`), never from a parameter.
 */
@Injectable({ providedIn: 'root' })
export class ChallengeAttemptService {
  private readonly i18n = inject(I18nPort);
  private readonly http = inject(HttpGenericService);
  private readonly challenges = inject(ChallengesService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  private readonly _opening = signal(false);
  /** True while the gate + attempt round-trip is in flight, so a double click opens one attempt. */
  readonly opening = this._opening.asReadonly();

  /** Opens (or resumes) the Motor attempt of a node, pre-checked by the gate. */
  open(command: OpenAttemptCommand): void {
    if (this._opening()) return;
    const studentId = this.auth.currentUser()?.id;
    if (!studentId) {
      this.toast.error(this.i18n.t('attemptGate.sessionRequired'));
      return;
    }
    this._opening.set(true);
    this.evaluateGate(studentId, command.courseId, command.nodeId)
      .pipe(
        switchMap(eligibility => {
          if (eligibility && !eligibility.eligible) {
            this.toast.info(
              this.i18n.t('attemptGate.blocked', {
                reason: this.i18n.t(`attemptGate.${eligibility.reason ?? 'unknown'}`),
              }),
            );
            return EMPTY;
          }
          return this.challenges.startAttempt(eligibility?.challengeId ?? command.challengeId, {
            courseId: command.courseId,
            nodeId: command.nodeId,
            attemptType: eligibility?.attemptType ?? attemptKindOf(command.livesPolicy),
          });
        }),
        finalize(() => this._opening.set(false)),
      )
      .subscribe({
        next: attempt => void this.navigate(command, attempt, studentId),
        error: () => this.toast.info(this.i18n.t('attemptGate.openFailed')),
      });
  }

  /**
   * Consults the gate. The endpoint is service-to-service, so a student session can get 401/403
   * (or the service can be down): the pre-check is an optimisation, never a hard block, because the
   * Motor re-evaluates the gate when the attempt is created. On such a failure it returns `null`
   * and the attempt is requested anyway, typed from the node's lives policy instead of the gate.
   */
  private evaluateGate(
    studentId: string,
    courseId: string,
    nodeId: string,
  ): Observable<ChallengeEligibility | null> {
    return this.http
      .get<ApiResponse<GateDecision>>(
        `/roadmap/courses/${courseId}/students/${studentId}/nodes/${nodeId}/eligibility`,
        { context: new HttpContext().set(SILENT_AUTH_CHECK, true) },
      )
      .pipe(
        map(response => ({
          eligible: response.data.eligible,
          reason: toGateReason(response.data.reason),
          challengeId: response.data.challengeId ?? null,
          attemptType: response.data.attemptType,
        })),
        catchError(() => of(null)),
      );
  }

  /**
   * Same tab: the theoretical attempt by id, the practical one with its challenge and student.
   * The course and unit travel as query params so the attempt can offer a way back to its unit.
   */
  private navigate(
    command: OpenAttemptCommand,
    attempt: StartAttemptResponse,
    studentId: string,
  ): Promise<boolean> {
    const back = command.sectionId
      ? { courseId: command.courseId, sectionId: command.sectionId }
      : {};
    return command.nodeType === 'theoretical-challenge'
      ? this.router.navigate(['/challenges/theoretical/attempts', attempt.attemptId], {
          queryParams: back,
        })
      : this.router.navigate(['/challenges/practical/attempts', attempt.attemptId], {
          queryParams: { desafioId: attempt.challengeId, alumnoId: studentId, ...back },
        });
  }
}
