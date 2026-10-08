import { Injectable, signal } from '@angular/core';

export interface PendingChallenge {
  challengeId: string;
  email: string;
  /** Validated destination used after the second authentication step. */
  returnUrl?: string | null;
  maskedEmail: string;
  channel: 'INSTITUTIONAL' | 'SECONDARY';
  alternateAvailable: boolean;
}

/** In-memory bridge between the password and verification-code login steps. */
@Injectable({ providedIn: 'root' })
export class LoginFlowState {
  private readonly pendingChallenge = signal<PendingChallenge | null>(null);

  readonly pending = this.pendingChallenge.asReadonly();

  set(challenge: PendingChallenge): void {
    this.pendingChallenge.set(challenge);
  }

  clear(): void {
    this.pendingChallenge.set(null);
  }
}
