import {
  ChangeDetectionStrategy,
  Component,
  Pipe,
  PipeTransform,
  computed,
  input,
} from '@angular/core';

import { GenericCodeBlock } from '@2026-p4-fe/ui';

import { statementText } from '../../data-access/statement-code';
import { parseStatementSegments } from '../../data-access/statement-segments';

/**
 * A statement read in full: the text and the code blocks the professor fenced with ```, in the
 * order they are written. Each block is a code block, and the text is escaped, never HTML. Use
 * {@link StatementTextPipe} where only a one-line summary fits.
 */
@Component({
  selector: 'app-statement-view',
  imports: [GenericCodeBlock],
  template: `
    @for (segment of segments(); track $index; let index = $index) {
      @if (segment.kind === 'code') {
        <generic-code-block [code]="segment.value" [language]="segment.lang ?? ''" />
      } @else if (showText()) {
        <p class="statement-text">{{ textOf(index, segment.value) }}</p>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.75rem;
      min-width: 0;
    }

    .statement-text {
      margin: 0;
      font: inherit;
      white-space: pre-line;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatementViewComponent {
  /** The statement as the backend stores it. */
  readonly statement = input.required<string>();

  /** Goes before the text, e.g. the number of the question. */
  readonly prefix = input('');

  /** False where a heading already shows the text, so only the code is added. */
  readonly showText = input(true);

  /** The statement in the order it is written: prose and code blocks (O-3). */
  protected readonly segments = computed(() => parseStatementSegments(this.statement()));

  /** Where the prefix goes: the first prose segment, whatever comes before it. */
  protected readonly firstTextIndex = computed(() =>
    this.segments().findIndex(segment => segment.kind === 'text'),
  );

  /**
   * The words of a prose segment: the prefix goes before the first one, and nothing else is added.
   * @param index the segment's position in the statement
   * @param value the prose
   * @returns the text the paragraph shows
   */
  protected textOf(index: number, value: string): string {
    return index === this.firstTextIndex() ? `${this.prefix()}${value}` : value;
  }
}

/** The text of a statement without its code block, for one-line summaries. */
@Pipe({ name: 'statementText' })
export class StatementTextPipe implements PipeTransform {
  transform(statement: string): string {
    return statementText(statement);
  }
}
