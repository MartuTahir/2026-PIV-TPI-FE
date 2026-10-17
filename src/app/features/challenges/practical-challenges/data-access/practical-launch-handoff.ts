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
  /** Drops the request still in flight. */
  readonly cancel: () => void;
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

  /** The preparing screen was left: whatever is still in flight is dropped. */
  cancel(): void {
    const handlers = this.handlers;
    this.handlers = null;
    this.state.set(null);
    handlers?.cancel();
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
