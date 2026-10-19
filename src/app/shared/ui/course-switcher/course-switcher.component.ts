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
import { CdkScrollable } from '@angular/cdk/scrolling';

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
 * course and whose menu lists the other ones. With no other course to pick (a single course, or
 * a list that could not be read) it shows the name as text instead of a menu with no entry.
 * Callers render it once the list is loaded, so it never jumps from text to a dropdown.
 */
@Component({
  selector: 'app-course-switcher',
  imports: [CdkScrollable, GenericDropdown, GenericIcon, TPipe],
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

  /** A menu only when there is another course to pick. */
  protected readonly showMenu = computed(() => this.others().length > 0);

  /**
   * True while a long course name overflows the picker, which then scrolls and takes focus, so
   * a keyboard user can read the end of it. It also stays true while the picker has the focus,
   * so a resize never pulls the focus out of it.
   */
  protected readonly scrollable = signal(false);

  private readonly picker = viewChild(GenericDropdown);
  private readonly pickerHost = viewChild(GenericDropdown, { read: ElementRef });
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  /** Whether a menu update is already waiting for the next frame. */
  private sizePending = false;

  constructor() {
    // TODO(ui-kit#174): replace with the overlay's own `matchWidth`, `push` and `viewportMargin`.
    // The kit draws the menu in a CDK overlay with a fixed minimum width, anchored to the end of
    // the trigger and with no input to keep it on screen, so it is sized here once it renders.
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
        this.updateScrollable();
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
   * The picker scrolled with the menu open: the overlay follows the trigger (the picker is a
   * `cdkScrollable`), and the menu is kept on screen again, at most once per frame.
   */
  protected onPickerScroll(): void {
    if (!this.picker()?.open() || this.sizePending) {
      return;
    }
    this.sizePending = true;
    requestAnimationFrame(() => {
      this.sizePending = false;
      if (this.picker()?.open()) {
        this.sizeMenu();
      }
    });
  }

  /** Re-reads whether the picker overflows; called on resize and when it loses the focus. */
  protected updateScrollable(): void {
    const scroller = this.scroller()?.nativeElement;
    if (!scroller) {
      return;
    }
    // Both widths are rounded on their own, so at a fractional zoom an exact fit can read 1px over.
    const overflows = scroller.scrollWidth - scroller.clientWidth > 1;
    this.scrollable.set(overflows || this.document.activeElement === scroller);
  }

  /**
   * Makes the open menu at least as wide as the trigger (and never narrower than the kit's own
   * minimum), caps it to the viewport and keeps it on screen. The kit lines the end of the menu
   * up with the end of the trigger, so where the menu lands follows from the trigger alone: it
   * does not depend on whether the overlay has already placed it.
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
    const anchor = trigger.getBoundingClientRect();

    menu.style.minWidth = '';
    const kitMinWidth = parseFloat(
      this.document.defaultView?.getComputedStyle(menu).minWidth ?? '',
    );
    const minWidth = Math.min(Math.max(anchor.width, kitMinWidth || 0), room);
    menu.style.boxSizing = 'border-box';
    menu.style.minWidth = `${minWidth}px`;
    menu.style.maxWidth = `${room}px`;

    // An offset, not a transform: the kit's opening animation drives `transform`.
    const width = menu.getBoundingClientRect().width;
    const end = viewport - VIEWPORT_GUTTER_PX;
    const start = anchor.right - width;
    const shift = anchor.right > end ? end - anchor.right : Math.max(VIEWPORT_GUTTER_PX - start, 0);
    menu.style.position = 'relative';
    menu.style.left = shift === 0 ? '' : `${shift}px`;
  }
}
