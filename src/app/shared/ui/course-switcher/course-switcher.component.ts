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
 * Minimum width of the kit's dropdown menu (`.tpi-action-dropdown-menu` in `kit.css`). The
 * trigger never goes below it, so trigger and menu share one width.
 * TODO(ui-kit#174): read it from a kit token once the dropdown exposes one.
 */
const KIT_MENU_MIN_WIDTH_PX = 220;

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

    // The trigger takes the width of the longest course name, so it keeps one width whichever
    // course is current and the menu, as wide as the trigger, lines up with it.
    effect(() => {
      this.courses();
      this.currentName();
      if (this.pickerHost()) {
        afterNextRender(() => this.sizeTrigger(), { injector: this.injector });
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
        this.sizeTrigger();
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
   * Widens the trigger to the longest course name (its label in the trigger's own font and
   * spacing, plus the icon, chevron and padding around it) and to the kit's menu minimum, capped
   * to the viewport. The label is measured with no minimum set, so the result never feeds on the
   * last one.
   */
  private sizeTrigger(): void {
    const host = this.pickerHost()?.nativeElement as HTMLElement | undefined;
    const button = host?.querySelector('button');
    const label = button?.querySelector<HTMLElement>('.label');
    const style = label ? this.document.defaultView?.getComputedStyle(label) : undefined;
    // Built from the longhands: Chrome leaves the `font` shorthand empty when the label sets a
    // font feature the shorthand cannot express.
    const font = style?.fontFamily
      ? `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      : undefined;
    const context = font ? this.document.createElement('canvas').getContext('2d') : null;
    if (!button || !label || !context || !font) {
      return;
    }
    button.style.minWidth = '';
    const around = button.getBoundingClientRect().width - label.getBoundingClientRect().width;
    context.font = font;
    // The canvas reads spacing apart from the font. It cannot take `font-size-adjust`, which
    // dyslexia mode uses to shrink OpenDyslexic: there the measure errs wide, never short.
    const spacing = (value?: string): string => (value && value !== 'normal' ? value : '0px');
    context.letterSpacing = spacing(style?.letterSpacing);
    context.wordSpacing = spacing(style?.wordSpacing);
    const longest = Math.max(
      0,
      ...this.courses().map(course => context.measureText(course.name).width),
      context.measureText(this.currentName()).width,
    );
    const room = this.document.documentElement.clientWidth - 2 * VIEWPORT_GUTTER_PX;
    const width = Math.min(Math.max(Math.ceil(around + longest), KIT_MENU_MIN_WIDTH_PX), room);
    button.style.minWidth = `${width}px`;
  }

  /**
   * Makes the open menu exactly as wide as the trigger (never narrower than the kit's own
   * minimum), caps it to the viewport and lines its end up with the end of the trigger, kept on
   * screen; a name longer than that wraps.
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
    const matched = Math.min(Math.max(anchor.width, kitMinWidth || 0), room);
    menu.style.boxSizing = 'border-box';
    menu.style.minWidth = `${matched}px`;
    menu.style.maxWidth = `${matched}px`;

    // An offset, not a transform: the kit's opening animation drives `transform`. It is measured
    // from where the overlay left the menu, which may have kept its start when it narrowed.
    menu.style.position = 'relative';
    menu.style.left = '';
    const placed = menu.getBoundingClientRect();
    // While the end of the trigger is on screen the menu ends with it, even inside the gutter;
    // only a trigger cut by the viewport moves the menu in, to the gutter.
    const end = anchor.right <= viewport ? anchor.right : viewport - VIEWPORT_GUTTER_PX;
    const start = Math.max(end - placed.width, VIEWPORT_GUTTER_PX);
    const shift = Math.round(start - placed.left);
    menu.style.left = shift === 0 ? '' : `${shift}px`;
  }
}
