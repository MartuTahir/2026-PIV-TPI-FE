import { HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { EMPTY, Observable, Subscription, catchError, finalize, map, of, switchMap } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { ApiResponse } from '../../../../core/models/api-response.model';
import {
  SILENT_AUTH_CHECK,
  SKIP_ERROR_TOAST,
} from '../../../../core/interceptors/auth.interceptor';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { I18nPort } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { PracticalLaunchHandoff } from '../../../challenges/practical-challenges/data-access/practical-launch-handoff';
import {
  StartAttemptRequest,
  StartAttemptResponse,
} from '../../../challenges/types/challenge-response';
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
  'date_restricted',
  'origin_unavailable',
  'challenge_unavailable',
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
 * 1. asks the gate, with the student's session (HU-48), whether the student can start the node,
 *    showing its `reason` when blocked and never calling the Motor then;
 * 2. only when eligible, creates the attempt on the Motor with the snake_case body the backend
 *    expects (`{ course_id, node_id, attempt_type }`, `attempt_type` derived from the node's
 *    lives policy: by the gate when it answers, by the command's `livesPolicy` when it cannot be
 *    consulted) and moves to the attempt route in the same tab.
 *
 * The Motor takes several seconds to answer, so a practical node moves to the launch screen right
 * after the gate says yes (`launch/:desafioId`, in its `preparing` state) and the attempt route
 * replaces it when the attempt id arrives. A refusal is shown there, with a retry; leaving that
 * screen drops the request.
 *
 * The student comes from the existing session (`AuthService`), never from a parameter; the gate
 * reads it from the token.
 */
@Injectable({ providedIn: 'root' })
export class ChallengeAttemptService {
  private readonly i18n = inject(I18nPort);
  private readonly http = inject(HttpGenericService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly handoff = inject(PracticalLaunchHandoff);

  private readonly _opening = signal(false);
  /** True while the gate + attempt round-trip is in flight, so a double click opens one attempt. */
  readonly opening = this._opening.asReadonly();
  /** The round-trip in flight; dropped when the preparing screen is left. */
  private pending: Subscription | undefined;

  /** Opens (or resumes) the Motor attempt of a node, pre-checked by the gate. */
  open(command: OpenAttemptCommand): void {
    if (this._opening()) return;
    const studentId = this.auth.currentUser()?.id;
    if (!studentId) {
      this.toast.error(this.i18n.t('attemptGate.sessionRequired'));
      return;
    }
    this._opening.set(true);
    this.run(
      this.evaluateGate(command.courseId, command.nodeId).pipe(
        switchMap(eligibility => {
          if (eligibility && !eligibility.eligible) {
            this.showBlocked(eligibility.reason);
            return EMPTY;
          }
          const challengeId = eligibility?.challengeId ?? command.challengeId;
          const payload: StartAttemptRequest = {
            courseId: command.courseId,
            nodeId: command.nodeId,
            attemptType: eligibility?.attemptType ?? attemptKindOf(command.livesPolicy),
          };
          if (command.nodeType !== 'theoretical-challenge') {
            this.showPreparing(command, studentId, challengeId, payload);
          }
          return this.startAttempt(challengeId, payload);
        }),
      ),
      command,
      studentId,
    );
  }

  /** Subscribes to a round-trip, keeping it so leaving the preparing screen can drop it. */
  private run(
    source: Observable<StartAttemptResponse>,
    command: OpenAttemptCommand,
    studentId: string,
  ): void {
    this.pending = source.pipe(finalize(() => this._opening.set(false))).subscribe({
      next: attempt => {
        if (command.nodeType !== 'theoretical-challenge') {
          this.handoff.finish(attempt.attemptId);
        }
        void this.navigate(command, attempt, studentId);
      },
      error: (error: unknown) => this.onOpenFailure(command, error),
    });
  }

  /**
   * Moves to the launch screen while the Motor creates the attempt. Retrying sends only the Motor
   * request again: the gate already said yes.
   */
  private showPreparing(
    command: OpenAttemptCommand,
    studentId: string,
    challengeId: string,
    payload: StartAttemptRequest,
  ): void {
    this.handoff.begin(challengeId, {
      retry: () => {
        if (this._opening()) return;
        this._opening.set(true);
        this.handoff.resume();
        this.run(this.startAttempt(challengeId, payload), command, studentId);
      },
      cancel: () => {
        this.pending?.unsubscribe();
        this.pending = undefined;
      },
    });
    void this.router.navigate(['/challenges/practical/launch', challengeId], {
      queryParams: this.backParams(command),
    });
  }

  /** A refusal is shown on the preparing screen when it is open, and as a toast otherwise. */
  private onOpenFailure(command: OpenAttemptCommand, error: unknown): void {
    if (command.nodeType !== 'theoretical-challenge' && this.handoff.progress() !== null) {
      this.handoff.fail(this.describeOpenFailure(error));
      return;
    }
    this.showOpenFailure(error);
  }

  /**
   * Creates the attempt on the Motor (`POST /engine-challenge/challenges/{id}/intentos`, the same
   * call as `ChallengesService.startAttempt`). It lives here, and not in the challenges feature,
   * because the roadmap shows the refusal itself, with the gate reason: the global toast is off.
   */
  private startAttempt(
    challengeId: string,
    payload: StartAttemptRequest,
  ): Observable<StartAttemptResponse> {
    return this.http.post<StartAttemptResponse>(
      `/engine-challenge/challenges/${challengeId}/intentos`,
      payload,
      { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
    );
  }

  /** Tells the student why the node cannot be opened, in words (HU-15 CA5, HU-48). */
  private showBlocked(reason: GateReason | null): void {
    this.toast.info(
      this.i18n.t('attemptGate.blocked', {
        reason: this.i18n.t(`attemptGate.${reason ?? 'unknown'}`),
      }),
    );
  }

  /**
   * The Motor re-evaluates the gate and refuses with `403 student-not-eligible` plus the gate
   * `reason` (e.g. `origin_unavailable`): that reason is shown like the pre-check's. Any other
   * Motor error shows the message the silenced global toast would have; a network error, the
   * generic one.
   */
  private showOpenFailure(error: unknown): void {
    if (error instanceof ApiError && error.slug === 'student-not-eligible') {
      this.showBlocked(toGateReason(error.problem.reason) ?? 'unknown');
      return;
    }
    if (error instanceof ApiError) {
      this.toast.error(error.message);
      return;
    }
    this.toast.info(this.i18n.t('attemptGate.openFailed'));
  }

  /** The same messages as {@link showOpenFailure}, as text for the preparing screen. */
  private describeOpenFailure(error: unknown): string {
    if (error instanceof ApiError && error.slug === 'student-not-eligible') {
      const reason = toGateReason(error.problem.reason) ?? 'unknown';
      return this.i18n.t('attemptGate.blocked', {
        reason: this.i18n.t(`attemptGate.${reason}`),
      });
    }
    if (error instanceof ApiError) {
      return error.message;
    }
    return this.i18n.t('attemptGate.openFailed');
  }

  /**
   * Asks the gate with the student's own session (HU-48, T-31.6): the student pre-check endpoint
   * answers with the same `GateService`, reasons and order as the Motor's gate, for the student of
   * the token only. The pre-check is never a hard block: the Motor re-evaluates the gate when the
   * attempt is created, so if the pre-check cannot be consulted (network, a backend without the
   * endpoint) it returns `null` and the attempt is requested anyway, typed from the node's lives
   * policy. Its failures are silent: the Motor's answer is the one the student sees.
   */
  private evaluateGate(courseId: string, nodeId: string): Observable<ChallengeEligibility | null> {
    return this.http
      .get<ApiResponse<GateDecision>>(`/roadmap/courses/${courseId}/nodes/${nodeId}/eligibility`, {
        context: new HttpContext().set(SILENT_AUTH_CHECK, true).set(SKIP_ERROR_TOAST, true),
      })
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
    const back = this.backParams(command);
    return command.nodeType === 'theoretical-challenge'
      ? this.router.navigate(['/challenges/theoretical/attempts', attempt.attemptId], {
          queryParams: back,
        })
      : this.router.navigate(['/challenges/practical/attempts', attempt.attemptId], {
          queryParams: { desafioId: attempt.challengeId, alumnoId: studentId, ...back },
          // The preparing screen was only a stop on the way: back must not return to it.
          replaceUrl: true,
        });
  }

  private backParams(command: OpenAttemptCommand): Record<string, string> {
    return command.sectionId ? { courseId: command.courseId, sectionId: command.sectionId } : {};
  }
}
