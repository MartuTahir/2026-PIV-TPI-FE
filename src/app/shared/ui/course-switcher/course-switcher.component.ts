import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';

import { GenericDropdown, GenericIcon } from '@2026-p4-fe/ui';
import type { GenericMenuItem } from '@2026-p4-fe/ui';

import { TPipe } from '../../../core/i18n';

/** A course the student can switch to: its id (the cohort id) and its display name. */
export interface SwitchableCourse {
  readonly id: string;
  readonly name: string;
}

/** Space kept between the open menu and each side of the viewport. */
const VIEWPORT_GUTTER_PX = 16;

/**
 * Course picker of the economy and market screens: a dropdown whose trigger names the current
 * course and whose menu lists the other ones. With a single course there is nothing to pick,
 * so it shows the name as text instead of a menu with no enabled entry.
 */
@Component({
  selector: 'app-course-switcher',
  imports: [GenericDropdown, GenericIcon, TPipe],
  templateUrl: './course-switcher.component.html',
  styleUrl: './course-switcher.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseSwitcherComponent {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  /** Every course of the student, the current one included. */
  readonly courses = input.required<readonly SwitchableCourse[]>();

  /** Id of the current course. */
  readonly courseId = input.required<string>();

  /** Name shown on the trigger; it may differ from the listed one (e.g. while it loads). */
  readonly currentName = input.required<string>();

  /** Id of the course the student picked; never the current one. */
  readonly courseChange = output<string>();

  /** The other courses, as menu entries. */
  protected readonly others = computed((): GenericMenuItem[] =>
    this.courses()
      .filter(course => course.id !== this.courseId())
      .map(course => ({ id: course.id, label: course.name })),
  );

  private readonly picker = viewChild(GenericDropdown);
  private readonly pickerHost = viewChild(GenericDropdown, { read: ElementRef });

  constructor() {
    // TODO(ui-kit#174): replace with the dropdown's own trigger-width option.
    // The kit draws the menu in a CDK overlay with a fixed minimum width and no input to match
    // the trigger, so it is sized here: once per opening, and again on resize while it is open.
    effect(onCleanup => {
      if (!this.picker()?.open()) {
        return;
      }
      afterNextRender(() => this.sizeMenu(), { injector: this.injector });
      const view = this.document.defaultView;
      const onResize = (): void => this.sizeMenu();
      view?.addEventListener('resize', onResize);
      onCleanup(() => view?.removeEventListener('resize', onResize));
    });
  }

  /**
   * Gives the open menu the width of the trigger, capped to the viewport: on a phone a long
   * course name scrolls inside the picker, and a menu that wide would be cut off the screen.
   */
  private sizeMenu(): void {
    const picker = this.picker();
    const trigger = this.pickerHost()?.nativeElement as HTMLElement | undefined;
    const menu = picker ? this.document.getElementById(picker.menuId) : null;
    if (!trigger || !menu) {
      return;
    }
    const room = this.document.documentElement.clientWidth - 2 * VIEWPORT_GUTTER_PX;
    const width = `${Math.min(trigger.getBoundingClientRect().width, room)}px`;
    menu.style.boxSizing = 'border-box';
    menu.style.minWidth = width;
    menu.style.width = width;
  }
}
