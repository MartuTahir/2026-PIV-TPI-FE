import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

import { LineRange } from '../../data-access/inline-attempt.models';

/** How a line of the code relates to the marked ranges. */
interface PickerLine {
  readonly number: number;
  readonly text: string;
  /** 1-based index of the range that holds the line, 0 when none does. */
  readonly range: number;
  /** Whether the line opens its range, where the range tag is shown. */
  readonly opensRange: boolean;
}

/**
 * Read-only code with one button per line number, used to mark line ranges
 * (bug hunting). It only reports which line was picked; the page decides what
 * a pick means. A marked line carries a text tag besides its color, so the
 * mark is never conveyed by color alone. Each line number is a native button
 * styled by the kit (`genericButton`), so focus, hover and disabled states
 * come from the UI kit.
 */
@Component({
  selector: 'app-code-line-picker',
  imports: [GenericButtonStyle, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="code" [attr.aria-label]="label()">
      @for (line of pickerLines(); track line.number) {
        <li
          class="code__line"
          [class.code__line--marked]="line.range > 0"
          [class.code__line--pending]="pendingStart() === line.number"
        >
          <button
            genericButton
            variant="quiet"
            size="sm"
            type="button"
            class="code__number"
            [disabled]="readonly()"
            [attr.aria-pressed]="line.range > 0 || pendingStart() === line.number"
            [attr.aria-label]="
              line.range > 0
                ? ('codeLines.lineInRange' | t: { line: line.number, range: line.range })
                : pendingStart() === line.number
                  ? ('codeLines.lineStart' | t: { line: line.number })
                  : ('codeLines.line' | t: { line: line.number })
            "
            (click)="pick.emit(line.number)"
          >
            {{ line.number }}
          </button>
          <code class="code__text">{{ line.text }}</code>
          @if (line.opensRange) {
            <span class="code__tag">{{ 'codeLines.rangeTag' | t: { range: line.range } }}</span>
          } @else if (pendingStart() === line.number) {
            <span class="code__tag">{{ 'codeLines.startTag' | t }}</span>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    .code {
      margin: 0;
      padding: var(--space-2) 0;
      list-style: none;
      overflow-x: auto;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
      font-family: var(--font-mono);
      font-size: var(--fs-ui);
    }
    .code__line {
      display: grid;
      grid-template-columns: 3.25rem 1fr auto;
      align-items: center;
      gap: var(--space-3);
      padding-right: var(--space-3);
      border-left: 4px solid transparent;
    }
    .code__line--marked {
      border-left-color: var(--tpi-warning);
      background: color-mix(in srgb, var(--tpi-warning) 14%, transparent);
    }
    .code__line--pending {
      border-left-color: var(--tpi-primary);
      background: color-mix(in srgb, var(--tpi-primary) 12%, transparent);
    }
    /* Only the gutter layout: the look and the states come from genericButton. */
    .code__number {
      justify-content: flex-end;
      width: 100%;
      font-family: inherit;
    }
    .code__text {
      white-space: pre;
      color: var(--tpi-text);
    }
    .code__tag {
      font-size: var(--fs-micro);
      font-weight: 600;
      color: var(--tpi-text);
      white-space: nowrap;
    }
    @media (prefers-reduced-motion: no-preference) {
      .code__line {
        transition: background-color 120ms ease;
      }
    }
  `,
})
export class CodeLinePickerComponent {
  /** Lines of the code. */
  readonly lines = input.required<readonly string[]>();
  /** Marked ranges, in the order they are numbered. */
  readonly ranges = input<readonly LineRange[]>([]);
  /** Line picked as the start of a range not closed yet. */
  readonly pendingStart = input<number | null>(null);
  /** Shows the code without letting lines be picked. */
  readonly readonly = input(false);
  /** Accessible name of the code list. */
  readonly label = input.required<string>();
  /** Emits the number of the line the user picked. */
  readonly pick = output<number>();

  readonly pickerLines = computed<PickerLine[]>(() => {
    const ranges = this.ranges();
    return this.lines().map((text, index) => {
      const number = index + 1;
      const rangeIndex = ranges.findIndex(range => range.from <= number && number <= range.to);
      return {
        number,
        text: text === '' ? ' ' : text,
        range: rangeIndex + 1,
        opensRange: rangeIndex >= 0 && ranges[rangeIndex].from === number,
      };
    });
  });
}
