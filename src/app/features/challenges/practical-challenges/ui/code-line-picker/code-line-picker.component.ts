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
          class="code-line"
          [class.code-line-marked]="line.range > 0"
          [class.code-line-pending]="pendingStart() === line.number"
        >
          <button
            genericButton
            variant="quiet"
            size="sm"
            type="button"
            class="code-number"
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
          <code class="code-text">{{ line.text }}</code>
          @if (line.opensRange) {
            <span class="code-tag">{{ 'codeLines.rangeTag' | t: { range: line.range } }}</span>
          } @else if (pendingStart() === line.number) {
            <span class="code-tag">{{ 'codeLines.startTag' | t }}</span>
          }
        </li>
      }
    </ol>
  `,
  styleUrl: './code-line-picker.component.css',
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
