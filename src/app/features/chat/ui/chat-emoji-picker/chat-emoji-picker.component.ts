import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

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
const COLUMNS = 9;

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
 * Inline emoji picker for chat. Renders inside the chat composer/dropdown so it stays within the
 * chat panel. Arrow keys walk the grid, Enter/Space picks, Escape closes.
 */
@Component({
  selector: 'app-chat-emoji-picker',
  standalone: true,
  imports: [GenericButtonStyle, TPipe],
  template: `
    <button
      genericButton
      variant="ghost"
      iconOnly
      type="button"
      class="tpi-btn-icon emoji-trigger"
      [disabled]="disabled()"
      [attr.aria-label]="'chat.emoji.trigger' | t"
      [attr.title]="'chat.emoji.trigger' | t"
      [attr.aria-expanded]="open()"
      (click)="toggle()"
    >
      &#128578;
    </button>

    @if (open()) {
      <div class="picker" [attr.aria-label]="'chat.emoji.panel' | t">
        @for (group of groups; track group.id) {
          <div class="group" role="group" [attr.aria-label]="'chat.emoji.groups.' + group.id | t">
            <p class="group-title" aria-hidden="true">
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
  `,
  styleUrl: './chat-emoji-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatEmojiPickerComponent {
  private readonly host = inject(ElementRef<HTMLElement>);

  /** True while the composer cannot take text, so it cannot take an emoji either. */
  readonly disabled = input(false);

  /** Whether the picker panel is open. */
  readonly open = model(false);

  /** An emoji of the agreed list, in the form that renders as an emoji. */
  readonly emojiSelected = output<string>();

  /** The emoji that holds the single tab stop of the grid. */
  protected readonly active = signal(0);

  protected readonly groups = buildGroups();

  private readonly cellsInOrder = this.groups.flatMap(group => group.cells);

  protected toggle(): void {
    if (this.disabled()) return;
    const next = !this.open();
    this.open.set(next);
    if (next) {
      this.active.set(0);
    }
  }

  /** Hands the emoji up and closes. */
  protected pick(display: string): void {
    this.emojiSelected.emit(display);
    this.open.set(false);
  }

  protected onCellKeydown(event: KeyboardEvent, cell: EmojiCell): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.pick(cell.display);
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.open.set(false);
    }
  }

  /**
   * Walks the grid with arrow keys while focus is inside this picker.
   */
  @HostListener('keydown', ['$event'])
  protected onPickerKeydown(event: KeyboardEvent): void {
    const step = ARROW_STEP[event.key];
    if (step === undefined || !this.open()) {
      return;
    }
    const root = this.host.nativeElement as HTMLElement;
    const picker = root.querySelector<HTMLElement>('.picker');
    const targetNode = event.target;
    if (!picker || !(targetNode instanceof Node) || !picker.contains(targetNode)) {
      return;
    }
    event.preventDefault();
    const buttons = Array.from(picker.querySelectorAll<HTMLButtonElement>('.cell'));
    const focused = buttons.findIndex(button => button === document.activeElement);
    const from = this.cellsInOrder[focused === -1 ? this.active() : focused];
    if (!from) return;
    const targetIndex = Math.min(Math.max(from.index + step, from.groupStart), from.groupEnd);
    this.active.set(targetIndex);
    buttons[targetIndex]?.focus();
  }
}
