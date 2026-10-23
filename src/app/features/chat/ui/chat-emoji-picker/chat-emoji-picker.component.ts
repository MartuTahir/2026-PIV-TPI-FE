import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButtonStyle, GenericPopover } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  CHAT_EMOJI_GROUPS,
  ChatEmojiGroupId,
  displayEmoji,
} from '../../data-access/chat-emoji.catalog';

/** One emoji of the picker, with its place in the whole list and the range of its group. */
interface EmojiCell {
  readonly display: string;
  readonly index: number;
  readonly groupStart: number;
  readonly groupEnd: number;
}

/** One named block of the picker. */
interface EmojiGroupView {
  readonly id: ChatEmojiGroupId;
  readonly cells: readonly EmojiCell[];
}

/** Emojis per row of the grid; the arrow keys move by this much up and down. */
const COLUMNS = 8;

/** How far each arrow key moves the focus along the list. */
const ARROW_STEP: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowLeft: -1,
  ArrowDown: COLUMNS,
  ArrowUp: -COLUMNS,
};

/** Lays the agreed list out as the picker shows it, numbering every emoji once. */
function buildGroups(): readonly EmojiGroupView[] {
  let next = 0;
  return CHAT_EMOJI_GROUPS.map(group => {
    const groupStart = next;
    const groupEnd = groupStart + group.emojis.length - 1;
    const cells = group.emojis.map((emoji, offset) => ({
      display: displayEmoji(emoji),
      index: groupStart + offset,
      groupStart,
      groupEnd,
    }));
    next = groupEnd + 1;
    return { id: group.id, cells };
  });
}

/**
 * The emoji the person wants, out of the 103 the chat accepts.
 *
 * Presentational and keyboard complete: the button opens a popover with the four agreed groups, the
 * arrow keys walk the grid (one tab stop, not one per emoji), Enter or Space picks, Escape closes
 * and gives the focus back to the button. Picking emits the emoji in the form that renders as an
 * emoji and closes the picker, so the field the composer owns is ready to take it.
 */
@Component({
  selector: 'app-chat-emoji-picker',
  standalone: true,
  imports: [GenericButtonStyle, GenericPopover, TPipe],
  template: `
    <generic-popover
      [triggerLabel]="'chat.emoji.trigger' | t"
      [panelLabel]="'chat.emoji.panel' | t"
      [placement]="'bottom'"
      [alignment]="'end'"
      [gap]="6"
      [width]="308"
      [open]="open()"
      (openChange)="onOpenChange($event)"
      [disabled]="disabled()"
    >
      <!-- The kit draws the button; the glyph is only its picture, so it is not read twice. -->
      <span
        popoverTrigger
        class="tpi-btn tpi-btn-ghost tpi-btn-icon emoji-trigger"
        aria-hidden="true"
      >
        &#128578;
      </span>

      @if (open()) {
        <div class="picker">
          @for (group of groups; track group.id) {
            <div class="group" role="group" [attr.aria-label]="'chat.emoji.groups.' + group.id | t">
              <p class="group__title" aria-hidden="true">
                {{ 'chat.emoji.groups.' + group.id | t }}
              </p>
              <div class="grid">
                @for (cell of group.cells; track cell.index) {
                  <button
                    genericButton
                    variant="quiet"
                    size="sm"
                    type="button"
                    class="cell"
                    [attr.tabindex]="cell.index === active() ? 0 : -1"
                    (click)="pick(cell.display)"
                    (keydown)="onCellKeydown($event, cell)"
                  >
                    {{ cell.display }}
                  </button>
                }
              </div>
            </div>
          }
        </div>
      }
    </generic-popover>
  `,
  styleUrl: './chat-emoji-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatEmojiPickerComponent {
  /** True while the composer cannot take text, so it cannot take an emoji either. */
  readonly disabled = input(false);

  /** An emoji of the agreed list, in the form that renders as an emoji. */
  readonly emojiSelected = output<string>();

  protected readonly open = signal(false);

  /** The emoji that holds the single tab stop of the grid. */
  protected readonly active = signal(0);

  protected readonly groups = buildGroups();

  private readonly cellsInOrder = this.groups.flatMap(group => group.cells);

  protected onOpenChange(open: boolean): void {
    this.open.set(open);
    if (open) {
      this.active.set(0);
    }
  }

  /** Hands the emoji up and closes, so the focus the kit gives back ends up in the field. */
  protected pick(display: string): void {
    this.emojiSelected.emit(display);
    this.open.set(false);
  }

  protected onCellKeydown(event: KeyboardEvent, cell: EmojiCell): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.pick(cell.display);
    }
  }

  /**
   * Walks the grid with the arrow keys from the emoji in focus, or from the one holding the tab
   * stop when the focus is still on the dialog. A move never leaves its group, so each heading keeps
   * its meaning; at an edge the focus stays where it is. The kit renders the dialog in an overlay
   * and keeps the focus on it, so the keys are read at the document and kept to that dialog.
   */
  @HostListener('document:keydown', ['$event'])
  protected onPickerKeydown(event: KeyboardEvent): void {
    const step = ARROW_STEP[event.key];
    const dialog = event.target instanceof Element ? event.target.closest('[role="dialog"]') : null;
    if (step === undefined || !this.open() || dialog === null) {
      return;
    }
    event.preventDefault();
    const buttons = dialog.querySelectorAll<HTMLButtonElement>('.cell');
    const focused = Array.from(buttons).findIndex(button => button === document.activeElement);
    const from = this.cellsInOrder[focused === -1 ? this.active() : focused];
    const target = Math.min(Math.max(from.index + step, from.groupStart), from.groupEnd);
    this.active.set(target);
    buttons[target].focus();
  }
}
