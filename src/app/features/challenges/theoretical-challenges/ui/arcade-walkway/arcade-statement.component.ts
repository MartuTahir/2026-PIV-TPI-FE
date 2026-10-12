import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericCodeBlock } from '@2026-p4-fe/ui';

/** A question statement split into its text and optional trailing fenced code block. */
export interface ArcadeStatementParts {
  text: string;
  code: string | null;
  language: string;
}

/** Splits the single trailing fenced code block supported by theory statements. */
export const splitArcadeStatement = (statement: string): ArcadeStatementParts => {
  const match = /\n*```([\w#+-]*)\n([\s\S]*?)\n```\s*$/.exec(statement);
  if (match?.index === undefined) {
    return { text: statement, code: null, language: '' };
  }

  return {
    text: statement.slice(0, match.index).trimEnd(),
    code: match[2],
    language: match[1],
  };
};

@Component({
  selector: 'app-arcade-statement',
  imports: [GenericCodeBlock],
  template: `
    <p class="arcade-statement__text">{{ number() }}. {{ parts().text }}</p>
    @if (parts().code !== null) {
      <generic-code-block
        [code]="parts().code!"
        [language]="parts().language"
        [showCopyButton]="false"
      />
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .arcade-statement__text {
      margin: 0;
      white-space: pre-line;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArcadeStatementComponent {
  /** The question number, starting at one. */
  readonly number = input.required<number>();

  /** The question text, optionally ending in a fenced code block. */
  readonly statement = input.required<string>();

  /** Parsed question text and its optional code block. */
  readonly parts = computed(() => splitArcadeStatement(this.statement()));
}
