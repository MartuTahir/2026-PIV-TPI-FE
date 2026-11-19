import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericInput,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  DimensionScores,
  parseReferenceScore,
  TranscriptMessage,
} from '../../data-access/calibration.models';
import { ReviewDimension } from '../review-case-card/review-case-card.component';

/** One row of the card: a dimension with the reference score, the model's and the gap. */
interface ScoreRow {
  key: string;
  name: string;
  reference: number | null;
  model: number | null;
  gap: number | null;
}

/**
 * A test case of a finished run: what the teacher scored beside what the model scored, so a wrong
 * reference score can be fixed here. A case the model gave very different scores on is
 * highlighted ("revisalo"). It fixes nothing by itself: it says what the teacher asked for and the
 * page sends it (an edited score, "Aceptar las del modelo", "Reintentar este caso").
 */
@Component({
  selector: 'app-run-case-card',
  imports: [GenericBadge, GenericButton, GenericCallout, GenericCard, GenericInput, TPipe],
  templateUrl: './run-case-card.component.html',
  styleUrl: './run-case-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RunCaseCardComponent {
  /** Position of the case in the Golden Set, from 1. */
  readonly number = input.required<number>();
  readonly dimensions = input.required<readonly ReviewDimension[]>();
  readonly transcript = input<readonly TranscriptMessage[]>([]);
  readonly reference = input.required<DimensionScores>();
  /** What the model scored; empty when the case has no output (it failed). */
  readonly model = input<DimensionScores>({});
  /** The model gave very different scores across its repetitions. */
  readonly unstable = input(false);
  /** The teacher may fix scores (not read-only, active cohort). */
  readonly canWrite = input(false);
  /** An action of the page is running: nothing else is sent meanwhile. */
  readonly busy = input(false);

  /** Why the last attempt to save this case failed (a key of `calibrationFlow.run.cases.problem`). */
  readonly problem = input<string | null>(null);
  /** The dimension whose score the server rejected, when it says which. */
  readonly problemField = input<string | null>(null);

  /** The edited reference scores of the case, every dimension (the server reads the changed ones). */
  readonly correct = output<Record<string, number>>();
  readonly acceptModel = output<void>();
  readonly retry = output<void>();

  readonly editing = signal(false);
  private readonly typed = signal<Record<string, string>>({});

  readonly hasModel = computed(() => Object.keys(this.model()).length > 0);
  /** Only a case that failed or came out unstable can be evaluated again (the server says 409). */
  readonly retriable = computed(() => this.unstable() || !this.hasModel());

  readonly rows = computed<ScoreRow[]>(() =>
    this.dimensions().map(dimension => {
      const reference = this.reference()[dimension.key] ?? null;
      const model = this.model()[dimension.key] ?? null;
      return {
        key: dimension.key,
        name: dimension.name,
        reference,
        model,
        gap: reference !== null && model !== null ? Math.abs(reference - model) : null,
      };
    }),
  );

  /** @returns the text in the field of a dimension while editing */
  textOf(key: string): string {
    return this.typed()[key] ?? String(this.reference()[key] ?? '');
  }

  /** @returns whether what is typed for the dimension is not a whole score from 0 to 100 */
  invalid(key: string): boolean {
    return parseReferenceScore(this.textOf(key)) === null;
  }

  /** The scores as edited, or null while some field is not a valid score. */
  private readonly edited = computed<Record<string, number> | null>(() => {
    const scores: Record<string, number> = {};
    for (const { key } of this.dimensions()) {
      const value = parseReferenceScore(this.textOf(key));
      if (value === null) return null;
      scores[key] = value;
    }
    return scores;
  });

  readonly changed = computed(() => {
    const edited = this.edited();
    return !!edited && this.dimensions().some(({ key }) => edited[key] !== this.reference()[key]);
  });
  readonly canSave = computed(() => this.changed() && !this.busy());

  startEditing(): void {
    this.typed.set({});
    this.editing.set(true);
  }

  cancelEditing(): void {
    this.editing.set(false);
    this.typed.set({});
  }

  type(key: string, value: string): void {
    this.typed.update(current => ({ ...current, [key]: value }));
  }

  save(): void {
    const edited = this.edited();
    if (!edited || !this.canSave()) return;
    // The editor stays open with what was typed: if the server refuses it the note is not lost, and
    // on success the page moves to the derived run, whose cards start closed.
    this.correct.emit(edited);
  }
}
