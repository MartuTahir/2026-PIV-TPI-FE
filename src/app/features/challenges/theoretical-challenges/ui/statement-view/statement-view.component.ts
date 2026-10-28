import {
  ChangeDetectionStrategy,
  Component,
  Pipe,
  PipeTransform,
  computed,
  input,
} from '@angular/core';

import { GenericCodeBlock } from '@2026-p4-fe/ui';

import { splitStatementBlocks, statementSummary } from '../../data-access/statement-code';

/**
 * A statement read in full: the text and, when the professor added one, the code the student
 * reads to answer, shown as a code block. Use {@link StatementTextPipe} where only a one-line
 * summary fits.
 */
@Component({
  selector: 'app-statement-view',
  imports: [GenericCodeBlock],
  template: `
    @for (block of blocks(); track $index) {
      @if (block.kind === 'code') {
        <generic-code-block [code]="block.source" [language]="block.language" />
      } @else if (block.kind === 'reading') {
        <!-- The text to read is always shown: a heading holds the statement's text, not this. -->
        <div class="statement-reading" [attr.lang]="block.lang || null">
          @for (paragraph of block.paragraphs; track $index) {
            <p>{{ paragraph }}</p>
          }
        </div>
      } @else if (showText()) {
        <p class="statement-text">{{ $first ? prefix() : '' }}{{ block.text }}</p>
      }
    }
  `,
  styles: `
    :host {
      display: grid;

      /* A wide line of code scrolls inside its block instead of stretching the whole statement. */
      grid-template-columns: minmax(0, 1fr);
      gap: 0.75rem;
      min-width: 0;
    }

    .statement-text {
      margin: 0;
      font: inherit;
      white-space: pre-line;
    }

    /*
     * A text to read, like a page of a book: a flat paper with its ink (the arcade gives the colors
     * of the scene, checked for contrast; elsewhere it is a light tint of the surface), a reading
     * font, a line no longer than 70 characters and room between lines and paragraphs.
     */
    .statement-reading {
      box-sizing: border-box;
      max-width: 70ch;
      padding: 1rem 1.25rem;
      color: var(--sign-paper-ink, inherit);
      font-family: Georgia, 'Iowan Old Style', 'Times New Roman', serif;
      font-size: 1.0625rem;
      line-height: 1.7;
      hyphens: auto;
      overflow-wrap: anywhere;
      background: var(--sign-paper, color-mix(in srgb, currentcolor 8%, transparent));
      border-left: 0.25rem solid var(--sign-accent, currentcolor);
    }

    .statement-reading p {
      margin: 0 0 0.9em;
    }

    .statement-reading p:last-child {
      margin-bottom: 0;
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

  /** The blocks in reading order; a text to read comes split into its paragraphs. */
  protected readonly blocks = computed(() =>
    splitStatementBlocks(this.statement()).map(block =>
      block.kind === 'reading'
        ? { ...block, paragraphs: block.text.split(/\n\s*\n/).map(paragraph => paragraph.trim()) }
        : block,
    ),
  );
}

/** The text of a statement without any code block, for headings and labels. */
@Pipe({ name: 'statementText' })
export class StatementTextPipe implements PipeTransform {
  transform(statement: string): string {
    return statementSummary(statement);
  }
}
