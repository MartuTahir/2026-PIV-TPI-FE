import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';

import { GenericEmptyState } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { ChatPanelDataService } from '../../data-access/chat-panel-data.service';
import { PanelRow, otherCoursesUnread, tabUnread } from '../../data-access/chat-panel.logic';
import { ChatPanelStateService } from '../../data-access/chat-panel-state.service';
import { ChatPanelCoursePickerComponent } from '../../ui/chat-panel-course-picker/chat-panel-course-picker.component';
import { ChatPanelListComponent } from '../../ui/chat-panel-list/chat-panel-list.component';
import { ChatPanelComponent } from '../../ui/chat-panel/chat-panel.component';

/** Status the list consumes: the data layer `'idle'` folds into `'loading'`. */
type ChatPanelListStatus = 'loading' | 'ready' | 'error';

/**
 * Container of the floating chat panel: pulls the course, the rows and the unread totals from
 * `ChatPanelDataService`, holds the view state in `ChatPanelStateService` and wires both children.
 */
@Component({
  selector: 'app-chat-panel-page',
  standalone: true,
  imports: [
    ChatPanelComponent,
    ChatPanelCoursePickerComponent,
    ChatPanelListComponent,
    GenericEmptyState,
    TPipe,
  ],
  templateUrl: './chat-panel-page.component.html',
  styleUrl: './chat-panel-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPanelPageComponent {
  readonly state = inject(ChatPanelStateService);
  readonly data = inject(ChatPanelDataService);

  readonly individualRows = computed<readonly PanelRow[]>(() => {
    const courseId = this.state.courseId();
    return courseId === null ? [] : this.data.rowsFor(courseId, 'individual');
  });

  readonly groupRows = computed<readonly PanelRow[]>(() => {
    const courseId = this.state.courseId();
    return courseId === null ? [] : this.data.rowsFor(courseId, 'group');
  });

  readonly individualUnread = computed(() => tabUnread(this.individualRows()));
  readonly groupUnread = computed(() => tabUnread(this.groupRows()));

  readonly otherUnread = computed(() =>
    otherCoursesUnread(this.state.courseId(), this.data.courses()),
  );

  readonly listStatus = computed<ChatPanelListStatus>(() => {
    const status = this.data.status();
    if (status === 'error' || this.data.conversationsFailed()) {
      return 'error';
    }
    return status === 'ready' ? 'ready' : 'loading';
  });

  readonly showsNoCourses = computed(
    () => this.listStatus() === 'ready' && this.data.courses().length === 0,
  );

  constructor() {
    effect(() => {
      if (!this.state.isOpen() || this.data.status() !== 'idle') {
        return;
      }
      untracked(() => this.data.load());
    });

    effect(() => {
      if (this.data.status() !== 'ready') {
        return;
      }
      const courses = this.data.courses();
      const current = this.state.courseId();
      const isAvailable = current !== null && courses.some(course => course.id === current);
      if (courses.length === 0 || isAvailable) {
        return;
      }
      untracked(() => this.state.selectCourse(courses[0].id));
    });
  }

  selectCourse(courseId: string): void {
    this.state.selectCourse(courseId);
  }

  reload(): void {
    this.data.reload();
  }
}
