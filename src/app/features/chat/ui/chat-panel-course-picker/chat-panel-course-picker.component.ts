import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';

import { GenericBadge, GenericButtonStyle, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { courseAccent } from '../../data-access/chat-people-directory';
import { PanelCourse } from '../../data-access/chat-panel.logic';

/**
 * Course picker for the floating chat panel: a trigger that discloses a listbox with one
 * option per course (swatch, name and unread badge). It owns only the open/highlighted state;
 * the container feeds the courses and reacts to the selection.
 *
 * TODO(ui-kit#116): replace with GenericSelect once it supports a badge per option.
 *
 * The listbox follows the WAI-ARIA listbox pattern with roving `tabindex`: the highlighted
 * option is the only tab stop and the arrow keys move the highlight (and the focus).
 */
@Component({
  selector: 'app-chat-panel-course-picker',
  standalone: true,
  imports: [GenericBadge, GenericButtonStyle, GenericIcon, TPipe],
  templateUrl: './chat-panel-course-picker.component.html',
  styleUrl: './chat-panel-course-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(keydown)': 'onKeydown($event)',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class ChatPanelCoursePickerComponent {
  readonly courses = input.required<readonly PanelCourse[]>();
  readonly selectedId = input<string | null>(null);
  readonly otherUnread = input(0);

  readonly courseSelect = output<string>();

  readonly isOpen = signal(false);
  readonly activeIndex = signal(0);

  readonly selectedCourse = computed(() => {
    const id = this.selectedId();
    return this.courses().find(course => course.id === id) ?? null;
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly optionRefs = viewChildren<ElementRef<HTMLButtonElement>>('option');

  /** Swatch colour of a course, from the shared accent helper (a hex, so bound via style). */
  accent(courseId: string): string {
    return courseAccent(courseId);
  }

  /** Opens the listbox with the selected course highlighted, or closes it when already open. */
  toggle(): void {
    if (this.isOpen()) {
      this.close();
      return;
    }
    this.activeIndex.set(this.selectedIndex());
    this.isOpen.set(true);
  }

  /** Emits the picked course, closes the listbox and returns focus to the trigger. */
  select(course: PanelCourse): void {
    this.courseSelect.emit(course.id);
    this.close();
    this.trigger().nativeElement.focus();
  }

  /** Escape closes and refocuses the trigger; the arrow keys move the highlighted option. */
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.isOpen()) {
      event.preventDefault();
      this.close();
      this.trigger().nativeElement.focus();
      return;
    }
    if (!this.isOpen()) {
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.moveActive(event.key === 'ArrowDown' ? 1 : -1);
    }
  }

  /** Closes the listbox when the click lands outside the component. */
  onDocumentClick(event: MouseEvent): void {
    if (!this.isOpen()) {
      return;
    }
    const target = event.target as Node | null;
    if (target && this.host.nativeElement.contains(target)) {
      return;
    }
    this.close();
  }

  private close(): void {
    this.isOpen.set(false);
  }

  private moveActive(delta: number): void {
    const count = this.courses().length;
    if (count === 0) {
      return;
    }
    const next = (this.activeIndex() + delta + count) % count;
    this.activeIndex.set(next);
    this.optionRefs().at(next)?.nativeElement.focus();
  }

  private selectedIndex(): number {
    const id = this.selectedId();
    const index = this.courses().findIndex(course => course.id === id);
    return index >= 0 ? index : 0;
  }
}
