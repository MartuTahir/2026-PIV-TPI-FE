import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CountBubbleDirective } from '../../../../shared/ui/count-bubble/count-bubble.directive';
import { PanelCourse } from '../../data-access/chat-panel.logic';

/**
 * Course picker for the floating chat panel: the kit GenericSelect in its listbox variant, with
 * the unread count of each course as an option badge, plus a "+N in others" badge for the unread
 * messages of the other courses. The kit owns the listbox keyboard and dismissal; the container
 * feeds the courses and reacts to the selection.
 */
@Component({
  selector: 'app-chat-panel-course-picker',
  standalone: true,
  imports: [GenericBadge, GenericSelect, CountBubbleDirective, TPipe],
  template: `
    <div class="picker">
      <generic-select
        class="picker-select"
        variant="listbox"
        [label]="'chat.panel.course.label' | t"
        [options]="options()"
        [value]="selectedId() ?? ''"
        (valueChange)="pick($event)"
      />
      @if (otherUnread() > 0) {
        <generic-badge class="picker-other" tone="danger" size="sm" appCountBubble>
          {{ 'chat.panel.course.otherUnread' | t: { count: otherUnread() } }}
        </generic-badge>
      }
    </div>
  `,
  styleUrl: './chat-panel-course-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPanelCoursePickerComponent {
  private readonly i18n = inject(I18nPort);

  readonly courses = input.required<readonly PanelCourse[]>();
  readonly selectedId = input<string | null>(null);
  readonly otherUnread = input(0);

  readonly courseSelect = output<string>();

  /** One option per course; the unread count rides as a badge that is also read aloud. */
  readonly options = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return this.courses().map(course => ({
      value: course.id,
      label: course.name,
      ...(course.unread > 0
        ? {
            badge: {
              label: String(course.unread),
              tone: 'primary' as const,
              ariaLabel: this.i18n.t('chat.panel.course.unread', { count: course.unread }),
            },
          }
        : {}),
    }));
  });

  /** Emits a course the user picked, ignoring the one already selected. */
  pick(courseId: string): void {
    if (courseId && courseId !== this.selectedId()) {
      this.courseSelect.emit(courseId);
    }
  }
}
