import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericButton,
  GenericButtonStyle,
  GenericIcon,
  GenericInput,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { Criterion } from '../../data-access/authoring-criteria';
import {
  addMessage,
  CaseDraft,
  caseProblemCount,
  messageProblems,
  zoneOf,
} from '../../data-access/bundle-draft';
import { AUTHORING_LIMITS, TranscriptRole } from '../../data-access/rubric-authoring.models';
import { ScoreBarComponent } from '../score-bar/score-bar.component';

const HINT_ZONE = { LOW: 'low', MEDIUM: 'medium', HIGH: 'high' } as const;

/**
 * The test cases, master and detail: on the left the grid of every score (cases × criteria) and the
 * list of cases; on the right the conversation of the chosen case, editable message by message, and
 * the score the teacher gives it in each criterion with a short justification.
 *
 * TODO: the conversation belongs in GenericChat once it has an editing mode (issue 2 of
 * ISSUES-UI-KIT-CALIBRACION.md, not filed yet); meanwhile each message is a GenericTextarea.
 */
@Component({
  selector: 'app-cases-editor',
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericIcon,
    GenericInput,
    GenericTextarea,
    ScoreBarComponent,
    TPipe,
  ],
  templateUrl: './cases-editor.component.html',
  styleUrl: './cases-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasesEditorComponent {
  readonly criteria = input.required<readonly Criterion[]>();
  readonly cases = input.required<readonly CaseDraft[]>();
  readonly index = input(0);
  readonly selectCase = output<number>();
  readonly caseChange = output<{ index: number; value: CaseDraft }>();

  protected readonly limits = AUTHORING_LIMITS;
  protected readonly hintZone = HINT_ZONE;
  protected readonly position = computed(() =>
    Math.max(0, Math.min(this.index(), this.cases().length - 1)),
  );
  protected readonly current = computed(() => this.cases()[this.position()]);
  protected readonly messageProblems = computed(() => messageProblems(this.current()));
  protected readonly gridColumns = computed(
    () => `4.5rem repeat(${this.criteria().length}, minmax(2.75rem, 1fr))`,
  );
  protected readonly problemCount = caseProblemCount;

  /** @returns the zone of a score for the color of its grid cell, or `missing` */
  protected cellZone(score: number | null): string {
    return score === null ? 'missing' : zoneOf(score);
  }

  /** @returns the first word of a criterion, as the column header of the grid */
  protected shortName(name: string): string {
    const word = name.trim().split(/\s+/)[0] ?? '';
    return word.length > 8 ? `${word.slice(0, 7)}.` : word;
  }

  protected setMessage(position: number, text: string): void {
    this.emit({
      ...this.current(),
      messages: this.current().messages.map((message, at) =>
        at === position
          ? { ...message, text: text.slice(0, AUTHORING_LIMITS.messageMax) }
          : message,
      ),
    });
  }

  flipRole(position: number): void {
    this.emit({
      ...this.current(),
      messages: this.current().messages.map((message, at) =>
        at === position
          ? { ...message, role: message.role === 'TUTOR' ? 'STUDENT' : 'TUTOR' }
          : message,
      ),
    });
  }

  removeMessage(position: number): void {
    this.emit({
      ...this.current(),
      messages: this.current().messages.filter((_, at) => at !== position),
    });
  }

  protected add(role: TranscriptRole): void {
    this.emit(addMessage(this.current(), role));
  }

  protected setScore(criterion: number, value: number): void {
    this.emit({
      ...this.current(),
      scores: this.current().scores.map((score, at) => (at === criterion ? value : score)),
    });
  }

  protected setJustification(criterion: number, text: string): void {
    this.emit({
      ...this.current(),
      justifications: this.current().justifications.map((item, at) =>
        at === criterion ? text.slice(0, AUTHORING_LIMITS.justificationMax) : item,
      ),
    });
  }

  private emit(value: CaseDraft): void {
    this.caseChange.emit({ index: this.position(), value });
  }
}
