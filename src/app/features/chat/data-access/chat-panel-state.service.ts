import { Injectable, computed, signal } from '@angular/core';

import { ChatPanelTab, ChatPanelTarget, ChatPanelView } from './chat-panel.models';

/**
 * State of the floating chat panel: whether it is open, which course is selected,
 * the active tab and the conversation it is showing. Signals only, no HTTP.
 *
 * Closing the panel keeps the course, the tab and the target so the panel reopens
 * where the user left it; only `reset()` restores every default.
 */
@Injectable({ providedIn: 'root' })
export class ChatPanelStateService {
  private readonly isOpenState = signal(false);
  private readonly courseIdState = signal<string | null>(null);
  private readonly tabState = signal<ChatPanelTab>('individual');
  private readonly targetState = signal<ChatPanelTarget | null>(null);
  private readonly queryState = signal('');

  readonly isOpen = this.isOpenState.asReadonly();
  readonly courseId = this.courseIdState.asReadonly();
  readonly tab = this.tabState.asReadonly();
  readonly target = this.targetState.asReadonly();
  readonly query = this.queryState.asReadonly();
  readonly view = computed<ChatPanelView>(() =>
    this.targetState() === null ? 'list' : 'conversation',
  );

  open(): void {
    this.isOpenState.set(true);
  }

  close(): void {
    this.isOpenState.set(false);
  }

  toggle(): void {
    this.isOpenState.update(isOpen => !isOpen);
  }

  /** Selecting a different course clears the open conversation; the same one is a no-op. */
  selectCourse(courseId: string): void {
    if (this.courseIdState() === courseId) {
      return;
    }

    this.courseIdState.set(courseId);
    this.targetState.set(null);
  }

  selectTab(tab: ChatPanelTab): void {
    this.tabState.set(tab);
  }

  /** Opening a target switches the view to `'conversation'`. */
  openTarget(target: ChatPanelTarget): void {
    this.targetState.set(target);
  }

  /** Going back clears the target, so the view returns to `'list'`. */
  back(): void {
    this.targetState.set(null);
  }

  /** Stores the raw search text, spaces included; the consumers trim it. */
  setQuery(query: string): void {
    this.queryState.set(query);
  }

  reset(): void {
    this.isOpenState.set(false);
    this.courseIdState.set(null);
    this.tabState.set('individual');
    this.targetState.set(null);
    this.queryState.set('');
  }
}
