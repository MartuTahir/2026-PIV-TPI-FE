import { Injectable, signal } from '@angular/core';

/** What the preparing screen shows while the attempt is being created. */
export interface PracticalLaunchProgress {
  readonly challengeId: string;
  /** `preparing` while the request is in flight; `failed` once it was refused. */
  readonly phase: 'preparing' | 'failed';
  /** Why it failed, in words for the student; null while preparing. */
  readonly failure: string | null;
}

/** What the starter of the attempt lets the screen do. */
export interface PracticalLaunchHandlers {
  /** Sends the request again after a failure. */
  readonly retry: () => void;
  /**
   * The screen was left. The request is NOT dropped (the attempt may already exist in the Motor,
   * with its life consumed): whoever started it keeps it alive and announces the attempt when it
   * arrives, see {@link PracticalLaunchHandoff.announceLate}.
   */
  readonly leave: () => void;
}

/** An attempt that was created after the student had already left the preparing screen. */
export interface LateAttempt {
  readonly attemptId: string;
  /** Query parameters the attempt page needs (challenge, student, way back). */
  readonly queryParams: Readonly<Record<string, string>>;
}

/**
 * Hand-over between whoever starts a practical attempt (the roadmap and the course entry points)
 * and the launch screens. The starter shows the preparing screen as soon as the student clicks,
 * while the attempt is still being created, and tells it how it ended; when the attempt id
 * arrives, the attempt screen learns that it must ask for the pairing code on its own, once.
 *
 * It lives in memory on purpose: after a reload there is nothing in flight, the preparing screen
 * says so, and the attempt screen never asks for a code the student did not expect (a new code
 * invalidates the previous one).
 */
@Injectable({ providedIn: 'root' })
export class PracticalLaunchHandoff {
  private readonly state = signal<PracticalLaunchProgress | null>(null);
  /** The attempt being created, or null when nothing is in flight. */
  readonly progress = this.state.asReadonly();

  private readonly lateState = signal<LateAttempt | null>(null);
  /** An attempt created after the student left the preparing screen, until opened or dismissed. */
  readonly lateAttempt = this.lateState.asReadonly();

  private handlers: PracticalLaunchHandlers | null = null;
  private codeRequestFor: string | null = null;

  /**
   * Starts showing the preparing screen for a challenge.
   * @param challengeId challenge whose attempt is being created
   * @param handlers how the screen retries or drops the request
   */
  begin(challengeId: string, handlers: PracticalLaunchHandlers): void {
    this.handlers = handlers;
    this.state.set({ challengeId, phase: 'preparing', failure: null });
  }

  /**
   * The gate named another challenge than the node's own: the screen follows it.
   * @param challengeId challenge the attempt is really being created for
   */
  rebind(challengeId: string): void {
    this.state.update(current => (current ? { ...current, challengeId } : current));
  }

  /** Goes back to preparing after the student retried. */
  resume(): void {
    this.state.update(current =>
      current ? { ...current, phase: 'preparing', failure: null } : current,
    );
  }

  /**
   * The request was refused.
   * @param failure the reason, in words
   */
  fail(failure: string): void {
    this.state.update(current => (current ? { ...current, phase: 'failed', failure } : current));
  }

  /**
   * The attempt exists: the preparing screen is done and the attempt screen asks for a code.
   * @param attemptId attempt that was created
   */
  finish(attemptId: string): void {
    this.handlers = null;
    this.state.set(null);
    this.codeRequestFor = attemptId;
  }

  /** The student asked to try again after a failure. */
  retry(): void {
    if (this.state()?.phase === 'failed') {
      this.handlers?.retry();
    }
  }

  /**
   * The preparing screen was left. Nothing is dropped: the starter keeps its request and, if the
   * attempt arrives later, announces it so the student can open it.
   */
  leave(): void {
    const handlers = this.handlers;
    this.handlers = null;
    this.state.set(null);
    handlers?.leave();
  }

  /**
   * The attempt was created after the student left: keeps it so a persistent notice can offer it.
   * @param attempt the attempt that exists now
   */
  announceLate(attempt: LateAttempt): void {
    this.lateState.set(attempt);
  }

  /** The student closed the notice without opening the attempt. */
  dismissLate(): void {
    this.lateState.set(null);
  }

  /**
   * The student chose to open the late attempt: the attempt page then asks for the pairing code
   * by itself, once, as it does after the normal flow.
   * @returns the attempt to open, or null when there is none
   */
  takeLate(): LateAttempt | null {
    const attempt = this.lateState();
    if (attempt === null) {
      return null;
    }
    this.lateState.set(null);
    this.codeRequestFor = attempt.attemptId;
    return attempt;
  }

  /**
   * Whether the attempt screen must request the pairing code by itself. True once per start.
   * @param attemptId attempt the screen was opened for
   * @returns true only for the attempt that was just created from the preparing screen
   */
  consumeCodeRequest(attemptId: string): boolean {
    if (this.codeRequestFor !== attemptId) {
      return false;
    }
    this.codeRequestFor = null;
    return true;
  }
}
