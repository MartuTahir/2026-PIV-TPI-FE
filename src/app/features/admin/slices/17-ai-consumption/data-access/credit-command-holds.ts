import { Injectable, signal } from '@angular/core';

import type { Observable } from 'rxjs';

/** A form of the ADMIN credit economy panel that sends one command. */
export type CreditCommandForm = 'checkpoint' | 'activation' | 'source' | 'limit' | 'contribution';

/**
 * A command whose answer was lost. It keeps the request as it was sent, with its body and its
 * `Idempotency-Key`, so a retry replays the same operation instead of starting another one with the
 * versions read afterwards.
 */
export interface HeldCreditCommand {
  readonly command: Observable<unknown>;
  /** The values the form was sent with, shown again while the command waits. */
  readonly fields: readonly string[];
  /** Source and action a source command was prepared for; null for the other forms. */
  readonly pending: { readonly id: string; readonly action: string } | null;
}

/**
 * Held commands of the credit economy panel, by cohort and form. They live outside the panel so
 * that leaving it and coming back to the cohort neither forgets one nor sends it again with a new
 * key: a held command is dropped only on a known outcome or when the ADMIN discards it.
 */
@Injectable({ providedIn: 'root' })
export class CreditCommandHolds {
  private readonly entries = signal<ReadonlyMap<string, HeldCreditCommand>>(new Map());

  get(cohortId: string, form: CreditCommandForm): HeldCreditCommand | undefined {
    return this.entries().get(key(cohortId, form));
  }

  hold(cohortId: string, form: CreditCommandForm, held: HeldCreditCommand): void {
    this.entries.update(entries => new Map(entries).set(key(cohortId, form), held));
  }

  release(cohortId: string, form: CreditCommandForm): void {
    if (!this.entries().has(key(cohortId, form))) return;
    this.entries.update(entries => {
      const next = new Map(entries);
      next.delete(key(cohortId, form));
      return next;
    });
  }
}

function key(cohortId: string, form: CreditCommandForm): string {
  return JSON.stringify([cohortId, form]);
}
