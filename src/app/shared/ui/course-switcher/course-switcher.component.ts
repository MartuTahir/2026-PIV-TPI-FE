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
  signal,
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
 * course and whose menu lists the other ones. When the student is known to have a single course
 * there is nothing to pick, so it shows the name as text instead of a menu with no enabled entry.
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

  /**
   * Text only once the list is known to hold just the current course. An empty list means the
   * courses are still loading (or failed): the dropdown stays, so the picker does not jump.
   */
  protected readonly showMenu = computed(
    () => this.others().length > 0 || this.courses().length === 0,
  );

  /** True while a long course name overflows the picker, which then scrolls (and takes focus). */
  protected readonly scrollable = signal(false);

  private readonly picker = viewChild(GenericDropdown);
  private readonly pickerHost = viewChild(GenericDropdown, { read: ElementRef });
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  constructor() {
    // TODO(ui-kit#174): replace with the dropdown's own trigger-width option.
    // The kit draws the menu in a CDK overlay with a fixed minimum width and no input to match
    // the trigger, so it is sized here once it renders after opening.
    effect(() => {
      if (this.picker()?.open()) {
        afterNextRender(() => this.sizeMenu(), { injector: this.injector });
      }
    });

    // Any change of width of the trigger or of the room it has (viewport, sidebar, zoom, a new
    // course name) updates whether the picker scrolls and, while it is open, the menu.
    effect(onCleanup => {
      const trigger = this.pickerHost()?.nativeElement as HTMLElement | undefined;
      const scroller = this.scroller()?.nativeElement;
      if (!trigger || !scroller || typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(() => {
        this.scrollable.set(scroller.scrollWidth > scroller.clientWidth);
        if (this.picker()?.open()) {
          this.sizeMenu();
        }
      });
      observer.observe(trigger);
      observer.observe(scroller);
      onCleanup(() => observer.disconnect());
    });
  }

  /**
   * Gives the open menu the width of the trigger, capped to the viewport, and keeps it on screen:
   * the kit anchors it to the end of the trigger, which a long name can push off the screen.
   */
  private sizeMenu(): void {
    const picker = this.picker();
    const trigger = this.pickerHost()?.nativeElement as HTMLElement | undefined;
    const menu = picker ? this.document.getElementById(picker.menuId) : null;
    if (!trigger || !menu) {
      return;
    }
    const viewport = this.document.documentElement.clientWidth;
    const room = viewport - 2 * VIEWPORT_GUTTER_PX;
    const width = `${Math.min(trigger.getBoundingClientRect().width, room)}px`;
    menu.style.boxSizing = 'border-box';
    menu.style.minWidth = width;
    menu.style.width = width;

    menu.style.transform = '';
    const { left, right } = menu.getBoundingClientRect();
    const overflow = right - (viewport - VIEWPORT_GUTTER_PX);
    const shift = overflow > 0 ? -overflow : Math.max(VIEWPORT_GUTTER_PX - left, 0);
    if (shift !== 0) {
      menu.style.transform = `translateX(${shift}px)`;
    }
  }
}
