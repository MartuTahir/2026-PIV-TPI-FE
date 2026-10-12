import {
  ChangeDetectionStrategy,
  Component,
  Pipe,
  PipeTransform,
  computed,
  input,
} from '@angular/core';

import { GenericCodeBlock } from '@2026-p4-fe/ui';

import { splitStatement, statementText } from '../../data-access/statement-code';

/**
 * A statement read in full: the text and, when the professor added one, the code the student
 * reads to answer, shown as a code block. Use {@link StatementTextPipe} where only a one-line
 * summary fits.
 */
@Component({
  selector: 'app-statement-view',
  imports: [GenericCodeBlock],
  template: `
    @if (showText()) {
      <p class="statement-text">{{ prefix() }}{{ parts().text }}</p>
    }
    @if (parts().code; as code) {
      <generic-code-block [code]="code.source" [language]="code.language" />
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

  protected readonly parts = computed(() => splitStatement(this.statement()));
}

/** The text of a statement without its code block, for one-line summaries. */
@Pipe({ name: 'statementText' })
export class StatementTextPipe implements PipeTransform {
  transform(statement: string): string {
    return statementText(statement);
  }
}
