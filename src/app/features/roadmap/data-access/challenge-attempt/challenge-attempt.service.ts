import { HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { EMPTY, Observable, catchError, finalize, map, of, switchMap } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { SILENT_AUTH_CHECK } from '../../../../core/interceptors/auth.interceptor';
import { AuthService } from '../../../../core/auth/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import { StartAttemptResponse } from '../../../challenges/types/challenge-response';
import { DEMO_STUDENT_ID } from '../mocks/seed';
import {
  AttemptKind,
  ChallengeEligibility,
  GateReason,
  OpenAttemptCommand,
} from './challenge-attempt.models';

/** Copy the student reads when the gate blocks the entry, one line per v3 reason. */
const GATE_REASON_MESSAGE: Record<GateReason, string> = {
  prerequisite_pending: 'Te falta completar un nodo previo',
  content_not_read: 'Te falta leer el material obligatorio de la unidad',
  no_lives: 'No tenés vidas disponibles',
  course_archived: 'El curso está archivado',
  not_enrolled: 'No estás inscripto en este curso',
  group_restricted: 'Tu comisión todavía no puede entrar a este desafío',
  unknown: 'No disponible por ahora',
};

const GATE_REASONS: ReadonlySet<string> = new Set<GateReason>([
  'not_enrolled',
  'course_archived',
  'content_not_read',
  'prerequisite_pending',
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
 *    expects (`{ course_id, node_id, attempt_type }`, `attempt_type` derived by the gate from the
 *    node's lives policy) and moves to the attempt route in the same tab.
 *
 * The student comes from the existing session (`AuthService`), never from a parameter.
 */
@Injectable({ providedIn: 'root' })
export class ChallengeAttemptService {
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
    const studentId = this.auth.currentUser()?.id ?? DEMO_STUDENT_ID;
    this._opening.set(true);
    this.evaluateGate(studentId, command.courseId, command.nodeId)
      .pipe(
        switchMap(eligibility => {
          if (eligibility && !eligibility.eligible) {
            this.toast.info(`🔒 ${GATE_REASON_MESSAGE[eligibility.reason ?? 'unknown']}`);
            return EMPTY;
          }
          return this.challenges.startAttempt(eligibility?.challengeId ?? command.challengeId, {
            courseId: command.courseId,
            nodeId: command.nodeId,
            attemptType: eligibility?.attemptType ?? 'NORMAL',
          });
        }),
        finalize(() => this._opening.set(false)),
      )
      .subscribe({
        next: attempt => void this.navigate(command.nodeType, attempt, studentId),
        error: () => this.toast.info('⚠️ No se pudo abrir el intento. Intentá nuevamente.'),
      });
  }

  /**
   * Consults the gate. The endpoint is service-to-service, so a student session can get 401/403
   * (or the service can be down): the pre-check is an optimisation, never a hard block, because the
   * Motor re-evaluates the gate when the attempt is created. On such a failure it returns `null`
   * and the attempt is requested anyway.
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

  /** Same tab: the theoretical attempt by id, the practical one with its challenge and student. */
  private navigate(
    nodeType: OpenAttemptCommand['nodeType'],
    attempt: StartAttemptResponse,
    studentId: string,
  ): Promise<boolean> {
    return nodeType === 'theoretical-challenge'
      ? this.router.navigate(['/challenges/theoretical/attempts', attempt.attemptId])
      : this.router.navigate(['/challenges/practical/attempts', attempt.attemptId], {
          queryParams: { desafioId: attempt.challengeId, alumnoId: studentId },
        });
  }
}
