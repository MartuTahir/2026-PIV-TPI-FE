import {
  ApplicationRef,
  ComponentRef,
  EnvironmentInjector,
  Injectable,
  createComponent,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { driver, type DriveStep, type Driver, type PopoverDOM } from 'driver.js';
import type { Subscription } from 'rxjs';

import { I18nPort } from '../../core/i18n';
import { OrganizationScopedStorageService } from '../../core/organization/organization-scoped-storage.service';
import { MascotVisibilityService } from '../../core/mascot/mascot-visibility.service';
import { PlatformMascotComponent } from '../../core/ui/mascot/platform-mascot.component';
import { STUDENT_TOUR_STEPS, StudentTourStep, TOUR_PAGE_URL, TourPage } from './student-tour.steps';

const FEATURE = 'student-tour';
/** Set by the onboarding wizard: the next home visit starts the tour on its own. */
const PENDING_KEY = 'pending';
const ROBOT_KEY = 'robot';
/** How long a step waits for its element: a course page loads its parts one by one. */
const WAIT_MS = 10000;
const FLIGHT_MS = 700;
/** What can take the focus inside the spot a step asks to click. */
const FOCUSABLE = 'a[href], button, [tabindex="0"]';
/** Space kept between the robot's head and the top of the screen. */
const HEAD_MARGIN_PX = 8;
/** Frames after a card shows before it is placed again: just past the 400 ms animation. */
const SETTLE_FRAMES = 30;

/** Screen box the robot flies from: where the wizard left it. */
export interface RobotHandoff {
  left: number;
  top: number;
  width: number;
}

/**
 * Guided tour of the student home and course list, on driver.js. The platform robot peeks over
 * every popover, in both appearances; after the wizard it first flies in from where it was.
 */
/** The pages the tour walks: the home, a course and the backpack. */
const TOUR_URL = /\/(dashboard|courses\/|accounting\/inventory)/;

@Injectable({ providedIn: 'root' })
export class StudentTourService {
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly storage = inject(OrganizationScopedStorageService);
  private readonly appRef = inject(ApplicationRef);
  private readonly mascot = inject(MascotVisibilityService).appMascot;
  private readonly injector = inject(EnvironmentInjector);

  /** Open while the tour runs: the home hides its own "how it works" button meanwhile. */
  readonly active = signal(false);

  private tour: Driver | null = null;
  private robot: ComponentRef<PlatformMascotComponent> | null = null;
  private course = '';
  private leaving: Subscription | null = null;
  private frame = 0;
  private handoff: RobotHandoff | null = null;
  private popover: PopoverDOM | null = null;
  private menuOpened = false;
  private clickWatch: AbortController | null = null;
  private marked: Element | null = null;
  private keys: AbortController | null = null;

  /**
   * Called when a student finishes the wizard: the home starts the tour on its own. Linking a
   * provider leaves the app and comes back through its callback, so the robot's last box is kept
   * for the session (see `rememberRobot`) and used when no fresher one is given.
   */
  queueAfterOnboarding(handoff: RobotHandoff | null = null): void {
    this.handoff = handoff ?? this.rememberedRobot();
    this.storage.removeSessionItem(FEATURE, ROBOT_KEY);
    this.storage.setItem(FEATURE, PENDING_KEY, '1');
  }

  /** Keeps where the wizard robot is right before the provider redirect. */
  rememberRobot(handoff: RobotHandoff | null): void {
    if (handoff) this.storage.setSessionItem(FEATURE, ROBOT_KEY, JSON.stringify(handoff));
  }

  private rememberedRobot(): RobotHandoff | null {
    const raw = this.storage.getSessionItem(FEATURE, ROBOT_KEY);
    try {
      return raw ? (JSON.parse(raw) as RobotHandoff) : null;
    } catch {
      return null;
    }
  }

  /** Starts the tour if the wizard queued it; true when it did. */
  startIfPending(hasCourses: boolean): boolean {
    if (this.storage.getItem(FEATURE, PENDING_KEY) !== '1') return false;
    this.storage.removeItem(FEATURE, PENDING_KEY);
    this.start(hasCourses);
    return true;
  }

  start(hasCourses: boolean): void {
    this.tour?.destroy();
    const steps = STUDENT_TOUR_STEPS.filter(
      step =>
        (step.courses === undefined || step.courses === hasCourses) &&
        // Home steps are known now; the others are looked for once their page is open.
        (step.page !== 'home' ||
          !step.element ||
          step.opensMenu === true ||
          this.find(step.element) !== null),
    );
    const t = (key: string): string => this.i18n.t(`studentTour.${key}`);

    this.tour = driver({
      steps: steps.map((step, index) =>
        this.toDriveStep(step, steps[index - 1], steps[index + 1], {
          current: index + 1,
          total: steps.length,
        }),
      ),
      popoverClass: 'student-tour',
      showProgress: true,
      nextBtnText: t('next'),
      prevBtnText: t('previous'),
      doneBtnText: t('done'),
      closeBtnLabel: t('close'),
      overlayClickBehavior: 'none',
      stagePadding: 6,
      stageRadius: 10,
      skipMissingElement: true,
      onPopoverRender: popover => {
        this.placeRobot(popover);
        this.focusNext(popover);
      },
      onDestroyed: () => this.stop(),
    });
    // Leaving the pages of the tour (the profile or the logout of the account menu, say) ends it:
    // its overlay and its robot must not follow the student there.
    this.leaving = this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd && !TOUR_URL.test(event.urlAfterRedirects)) {
        this.tour?.destroy();
      }
    });
    this.tour.drive();
    this.active.set(true);
    this.keys = new AbortController();
    // Capture phase: driver.js focuses the close button first, and Enter there would end the tour.
    document.addEventListener('keydown', event => this.onEnter(event), {
      capture: true,
      signal: this.keys.signal,
    });
  }

  private toDriveStep(
    step: StudentTourStep,
    previous: StudentTourStep | undefined,
    next: StudentTourStep | undefined,
    progress: { current: number; total: number },
  ): DriveStep {
    const key = `studentTour.steps.${step.id}`;
    const selector = step.element;
    return {
      // ponytail: driver.js types a function element as non-null, but it waits until one renders.
      element:
        selector && (() => (step.opensMenu ? this.openMenu(selector) : this.find(selector))!),
      // Coming back from another page, the home takes a moment to draw its parts again.
      waitForElement: selector ? WAIT_MS : undefined,
      // The first step of a page is not there yet when driver.js looks ahead: it must not count as
      // missing (driver.js would turn the previous step's button into "done").
      // Home steps were all found at the start, so none is skippable: from the course, driver.js
      // would otherwise look back past the course card to the account step and open its menu.
      skipMissingElement: step.page !== 'home' && previous?.page === step.page,
      onHighlighted: step.clickToContinue ? element => this.continueOnClick(element) : undefined,
      // Only the account step closes the menu: driver.js deselects a step after it has already
      // highlighted the next one, so a shared close would shut the menu the next step just opened.
      onDeselected: step.opensMenu ? () => this.closeMenu() : () => this.stopClickWatch(),
      popover: {
        ...(step.clickToContinue && { showButtons: ['previous', 'close'] }),
        title: this.i18n.t(`${key}.title`),
        description: this.i18n.t(`${key}.body`),
        // Counted here, not left to driver.js: a `{{current}}` param value loops Transloco forever.
        progressText: this.i18n.t('studentTour.progress', progress),
        side: step.side,
        align: step.align,
        // Crossing to another page: open it first, then let driver.js wait for the element. The
        // keys are left out otherwise: driver.js spreads the popover over its own buttons, so an
        // explicit `undefined` would wipe its default next/previous out.
        ...(next && next.page !== step.page && { onNextClick: () => this.goTo(next.page, 'next') }),
        ...(previous &&
          previous.page !== step.page && {
            onPrevClick: () => this.goTo(previous.page, 'previous'),
          }),
      },
    };
  }

  private goTo(page: TourPage, direction: 'next' | 'previous'): void {
    // The other page can take a few seconds: hide the old step at once, as driver.js does while it
    // waits for an element, so it neither looks stuck nor takes a second click.
    if (this.popover) this.popover.wrapper.style.display = 'none';
    void this.router
      .navigateByUrl(TOUR_PAGE_URL[page].replace(':course', this.openCourse()))
      .then(() => {
        if (direction === 'next') this.tour?.moveNext();
        else this.tour?.movePrevious();
      });
  }

  /**
   * The course the student opened during the tour. It is kept because the backpack is a global
   * page: going back from there, the URL no longer names a course.
   */
  private openCourse(): string {
    const id = /\/courses\/([^/?#]+)/.exec(this.router.url)?.[1];
    // `/courses/market` is the side menu's shortcut to the last course, not a course id.
    if (id && id !== 'market') this.course = id;
    return this.course;
  }

  /** The first selector of the list that matches, in the list's order (not the page's). */
  private find(selectors: string): Element | null {
    for (const selector of selectors.split(',')) {
      const element = document.querySelector(selector);
      if (element) return element;
    }
    return null;
  }

  /**
   * The account menu is the topbar's own: its button opens it. driver.js asks for the element
   * until it renders, so the button is clicked only once per visit to the step.
   */
  private openMenu(selector: string): Element | null {
    if (!this.menuOpened) {
      this.menuOpened = true;
      // Next turn: opened inside the "next" click, the menu would take that same click for one
      // outside it and close at once.
      setTimeout(() => document.querySelector<HTMLElement>('.me-chip')?.click());
    }
    return this.find(selector);
  }

  /**
   * The link navigates on its own (it is the app's real link); the tour hides the step and moves
   * on, and the next step waits for its page to draw.
   */
  private continueOnClick(element: Element | undefined): void {
    this.clickWatch = new AbortController();
    this.marked = element ?? null;
    this.marked?.classList.add('student-tour-click-here');
    const go = (): void => {
      // Read before the link navigates: the next page may not name the course.
      this.openCourse();
      this.stopClickWatch();
      if (this.popover) this.popover.wrapper.style.display = 'none';
      this.tour?.moveNext();
    };
    const signal = this.clickWatch.signal;
    element?.addEventListener('click', go, { signal });
    // The course card opens on Enter by itself, without a click event.
    element?.addEventListener(
      'keydown',
      event => {
        if (event instanceof KeyboardEvent && (event.key === 'Enter' || event.key === ' ')) go();
      },
      { signal },
    );
    // Focus on the spot to click, so Enter opens it (after driver.js focuses its close button).
    const spot = this.marked;
    requestAnimationFrame(() => {
      const focusable = spot?.matches(FOCUSABLE) ? spot : spot?.querySelector(FOCUSABLE);
      if (focusable instanceof HTMLElement) focusable.focus();
    });
  }

  private stopClickWatch(): void {
    this.clickWatch?.abort();
    this.clickWatch = null;
    this.marked?.classList.remove('student-tour-click-here');
    this.marked = null;
  }

  private closeMenu(): void {
    if (this.menuOpened && document.querySelector('#account-menu')) {
      document.querySelector<HTMLElement>('.me-chip')?.click();
    }
    this.menuOpened = false;
  }

  /**
   * The robot sits outside the popover, just under it, so the popover hides its lower edge as the
   * wizard card does. A frame loop keeps it on the popover while driver.js moves it around.
   */
  private placeRobot(popover: PopoverDOM): void {
    if (!this.robot) {
      this.robot = createComponent(PlatformMascotComponent, {
        environmentInjector: this.injector,
      });
      this.robot.setInput('kind', this.mascot());
      this.robot.setInput('mood', 'idle');
      this.appRef.attachView(this.robot.hostView);
      const host = this.robot.location.nativeElement as HTMLElement;
      host.classList.add('student-tour-robot');
      host.setAttribute('aria-hidden', 'true');
      document.body.append(host);
    }
    const host = this.robot.location.nativeElement as HTMLElement;
    this.popover = popover;
    cancelAnimationFrame(this.frame);
    let shift = 0;
    let lastTarget = '';
    let frames = 0;
    const follow = (): void => {
      // driver.js places the card while it still animates from the previous step (400 ms). Coming
      // from another page it measures too early and nothing changes afterwards, so place it once
      // more when the animation is over.
      if (++frames === SETTLE_FRAMES) this.tour?.refresh();
      // driver.js measures the element once. Pages that load in parts resize it, or Angular draws
      // it again: measure again then, or look for the new one.
      // Only while the step is on screen: a hidden card means driver.js is already waiting for the
      // next step (on another page, where the old element is gone for good).
      const showing = popover.wrapper.isConnected && popover.wrapper.style.display !== 'none';
      const active = this.tour?.getActiveElement();
      if (showing && active && !active.isConnected) {
        this.tour?.moveTo(this.tour.getActiveIndex() ?? 0);
        return;
      }
      const rect = active?.getBoundingClientRect();
      const target = rect ? `${rect.top} ${rect.left} ${rect.width} ${rect.height}` : '';
      if (lastTarget && target !== lastTarget) this.tour?.refresh();
      lastTarget = target;
      const box = popover.wrapper.getBoundingClientRect();
      // No robot without a mascot. A hidden popover (a page or an element still loading) hides
      // the robot too.
      const robot = this.mascot() !== 'NONE';
      host.style.visibility = box.width === 0 || !robot ? 'hidden' : '';
      const head = robot ? host.offsetHeight * 0.8 : 0;
      // The head must neither leave the screen nor cover what the step points at: when the card is
      // under the highlighted element (or at the top of the screen), the card moves down until the
      // whole head fits in between, and the arrow goes away.
      const top = box.top - shift;
      // Never past the bottom of the screen: a card with no room below keeps its place, and the
      // head overlaps what is above it instead of the card losing its buttons.
      const below = Math.max(0, window.innerHeight - HEAD_MARGIN_PX - (box.bottom - shift));
      const room = Math.min(
        below,
        Math.max(0, head + this.headroom(box, host.offsetWidth, top) - top),
      );
      if (box.width > 0 && room !== shift) {
        shift = room;
        popover.wrapper.style.translate = shift ? `0 ${shift}px` : '';
        popover.arrow.style.visibility = shift ? 'hidden' : '';
      }
      host.style.left = `${box.left + box.width / 2 - host.offsetWidth / 2}px`;
      host.style.top = `${top + shift - head}px`;
      // ponytail: per-frame sync, swap for a ResizeObserver plus scroll listener if it ever costs.
      this.frame = requestAnimationFrame(follow);
    };
    follow();
    this.flyIn(host);
  }

  /**
   * Lowest point the robot's head may reach from above: under the highlighted element when the
   * card sits below it and the robot would fall on it, otherwise a margin from the screen's top.
   */
  private headroom(card: DOMRect, robotWidth: number, cardTop: number): number {
    const target = this.tour?.getActiveElement()?.getBoundingClientRect();
    const middle = card.left + card.width / 2;
    const sharesColumn =
      target !== undefined &&
      target.left < middle + robotWidth / 2 &&
      target.right > middle - robotWidth / 2;
    return sharesColumn && target.top < cardTop
      ? Math.max(HEAD_MARGIN_PX, target.bottom + HEAD_MARGIN_PX)
      : HEAD_MARGIN_PX;
  }

  /** First popover after the wizard: the robot flies from where the wizard left it. */
  private flyIn(host: HTMLElement): void {
    const from = this.handoff;
    this.handoff = null;
    if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = host.getBoundingClientRect();
    const scale = from.width / to.width;
    host.animate(
      [
        {
          transformOrigin: 'top left',
          transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale})`,
        },
        { transformOrigin: 'top left', transform: 'none' },
      ],
      { duration: FLIGHT_MS, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  }

  /**
   * Focus goes where Enter moves the tour on: "next", or the link the student has to click.
   * driver.js focuses the close button right after this hook, so it waits for the next frame.
   */
  private focusNext(popover: PopoverDOM): void {
    requestAnimationFrame(() => {
      // Steps without "next" focus the spot to click instead (see continueOnClick).
      if (popover.nextButton.style.display !== 'none') popover.nextButton.focus();
    });
  }

  /** Enter does what clicking "next" (or "¡A jugar!" on the last step) does. */
  private onEnter(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.repeat) return;
    const next = this.popover?.nextButton;
    if (!next || next.style.display === 'none' || this.popover?.wrapper.style.display === 'none') {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    next.click();
  }

  private stop(): void {
    this.active.set(false);
    this.leaving?.unsubscribe();
    this.leaving = null;
    this.keys?.abort();
    this.keys = null;
    cancelAnimationFrame(this.frame);
    this.popover = null;
    this.stopClickWatch();
    this.closeMenu();
    if (this.robot) {
      this.appRef.detachView(this.robot.hostView);
      this.robot.destroy();
      this.robot = null;
    }
    this.tour = null;
  }
}
