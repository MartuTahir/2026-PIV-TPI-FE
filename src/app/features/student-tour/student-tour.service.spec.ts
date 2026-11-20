import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import type { Config, HookOpts, PopoverDOM } from 'driver.js';
import { Subject } from 'rxjs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { provideSpanishI18n as ProvideSpanishI18n } from '../../core/i18n/i18n-testing';
import type { MascotKind } from '../../core/mascot/mascot.models';
import type { MascotVisibilityService } from '../../core/mascot/mascot-visibility.service';
import type { OrganizationScopedStorageService } from '../../core/organization/organization-scoped-storage.service';
import type { StudentTourService } from './student-tour.service';

const drive = vi.fn();
const destroy = vi.fn();
const moveNext = vi.fn();
const moveTo = vi.fn();
const getActiveElement = vi.fn<() => Element | undefined>();
let config: Config | undefined;
vi.mock('driver.js', () => ({
  driver: (options: Config) => {
    config = options;
    return {
      drive,
      destroy,
      moveNext,
      movePrevious: vi.fn(),
      getActiveElement,
      getActiveIndex: vi.fn(() => 0),
      moveTo,
      refresh: vi.fn(),
    };
  },
}));

describe('StudentTourService', () => {
  // The service and what it injects are imported here, after the module registry is emptied, and
  // not at the top of the file. The test process is shared by many files (no isolation): any
  // earlier file that imports the service (a page that injects it) leaves it evaluated with the
  // real driver.js, and the mock above would never reach it, so `drive` would not be called and
  // the tour would run for real, leaving its document listeners behind.
  let tourModule: typeof StudentTourService;
  let mascotModule: typeof MascotVisibilityService;
  let storageModule: typeof OrganizationScopedStorageService;
  let spanishI18n: typeof ProvideSpanishI18n;

  beforeAll(async () => {
    vi.resetModules();
    ({ StudentTourService: tourModule } = await import('./student-tour.service'));
    ({ MascotVisibilityService: mascotModule } =
      await import('../../core/mascot/mascot-visibility.service'));
    ({ OrganizationScopedStorageService: storageModule } =
      await import('../../core/organization/organization-scoped-storage.service'));
    ({ provideSpanishI18n: spanishI18n } = await import('../../core/i18n/i18n-testing'));
  });

  // The next file gets the service evaluated again with whatever driver.js it has, not this one.
  afterAll(() => vi.resetModules());

  const events = new Subject<unknown>();
  const router = { url: '/', events, navigateByUrl: vi.fn().mockResolvedValue(true) };
  const mascot = signal<MascotKind>('ROBOT');
  const home =
    '<app-student-home><section aria-labelledby="student-courses-title"><ul class="track"><li><a href="/o/tup/courses/c1">Progra IV</a></li></ul></section></app-student-home>';
  const saved = new Map<string, string>();
  const session = new Map<string, string>();
  let tour: StudentTourService;

  beforeEach(() => {
    saved.clear();
    session.clear();
    config = undefined;
    drive.mockClear();
    moveNext.mockClear();
    TestBed.configureTestingModule({
      providers: [
        spanishI18n(),
        { provide: Router, useValue: router },
        { provide: mascotModule, useValue: { appMascot: mascot } },
        {
          provide: storageModule,
          useValue: {
            getItem: (_feature: string, key: string) => saved.get(key) ?? null,
            setItem: (_feature: string, key: string, value: string) => saved.set(key, value),
            removeItem: (_feature: string, key: string) => saved.delete(key),
            getSessionItem: (_feature: string, key: string) => session.get(key) ?? null,
            setSessionItem: (_feature: string, key: string, value: string) =>
              session.set(key, value),
            removeSessionItem: (_feature: string, key: string) => session.delete(key),
          },
        },
      ],
    });
    tour = TestBed.inject(tourModule);
  });

  afterEach(() => {
    // Ends each test's tour, so its document listeners do not reach the next test.
    config?.onDestroyed?.(undefined, {}, hookOpts);
    document.body.replaceChildren();
  });

  /** Hooks only read the element here: the rest of driver.js's options are not used. */
  const hookOpts = {} as HookOpts;
  const titles = (): string[] => (config?.steps ?? []).map(step => step.popover?.title ?? '');

  it('starts only once after the wizard queued it', () => {
    expect(tour.startIfPending(true)).toBe(false);

    tour.queueAfterOnboarding(null);
    expect(tour.startIfPending(true)).toBe(true);
    expect(drive).toHaveBeenCalledTimes(1);
    expect(tour.startIfPending(true)).toBe(false);
  });

  it('welcomes in the middle and skips the home parts the student does not have yet', () => {
    document.body.innerHTML = home;
    tour.start(false);
    const steps = config?.steps ?? [];

    expect(titles()[0]).toBe('¡Bienvenido a AulaQuest!');
    expect(steps[0].element).toBeUndefined();
    expect(titles()).toContain('Tus cursos');
    expect(titles()).not.toContain('Tu resumen');
  });

  it('opens the account menu for its step and closes it when leaving', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<button class="me-chip"></button>';
    const chip = document.querySelector<HTMLButtonElement>('.me-chip')!;
    const clicks = vi.fn();
    chip.addEventListener('click', () => {
      clicks();
      if (!document.querySelector('#account-menu'))
        chip.insertAdjacentHTML('afterend', '<div id="account-menu"></div>');
      else document.querySelector('#account-menu')?.remove();
    });
    tour.start(true);
    const account = (config?.steps ?? []).find(step => step.popover?.title === 'Tu cuenta')!;

    const element = account.element as () => Element | null;
    // Opened on the next turn, never inside the click that moved the tour.
    expect(element()).toBeNull();
    vi.runAllTimers();
    expect(element()?.id).toBe('account-menu');
    vi.runAllTimers();
    expect(clicks).toHaveBeenCalledTimes(1);

    account.onDeselected?.(undefined, account, hookOpts);
    expect(document.querySelector('#account-menu')).toBeNull();
    vi.useRealTimers();
  });

  it('keeps the menu open when another step is deselected', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<button class="me-chip"></button>' + home;
    const chip = document.querySelector<HTMLButtonElement>('.me-chip')!;
    chip.addEventListener('click', () =>
      chip.insertAdjacentHTML('afterend', '<div id="account-menu"></div>'),
    );
    tour.start(true);
    const steps = config?.steps ?? [];
    const account = steps.find(step => step.popover?.title === 'Tu cuenta')!;
    const go = steps.find(step => step.popover?.title === 'Entremos a un curso')!;

    // Coming back from the card step: the account step opens the menu, then driver.js deselects the
    // card step.
    (account.element as () => Element | null)();
    vi.runAllTimers();
    go.onDeselected?.(undefined, go, hookOpts);

    expect(document.querySelector('#account-menu')).not.toBeNull();
    vi.useRealTimers();
  });

  it('shows the course cards with courses and the empty list without them', () => {
    const bodies = (): unknown[] => (config?.steps ?? []).map(step => step.popover?.description);
    const cards = 'Tocá la tarjeta de un curso para entrar.';
    const empty =
      'Cuando te sumen a un curso, va a aparecer acá. Mientras, armá tu personaje desde tu cuenta.';
    document.body.innerHTML = home;

    tour.start(true);
    expect(bodies()).toContain(cards);
    expect(bodies()).not.toContain(empty);

    tour.start(false);
    expect(bodies()).toContain(empty);
    expect(bodies()).not.toContain(cards);
  });

  it('leaves the next and previous buttons to driver.js within the same page', () => {
    document.body.innerHTML = home;
    tour.start(true);
    const steps = config?.steps ?? [];

    expect(Object.keys(steps[0].popover ?? {})).not.toContain('onNextClick');
    expect(Object.keys(steps[1].popover ?? {})).not.toContain('onPrevClick');
  });

  it('never lets driver.js skip a home step, so the course does not look back to the menu', () => {
    document.body.innerHTML = home;
    tour.start(true);
    const steps = config?.steps ?? [];
    const card = steps.find(step => step.popover?.title === 'Entremos a un curso')!;
    const sections = steps.find(step => step.popover?.title === 'Secciones')!;

    expect(card.skipMissingElement).toBe(false);
    expect(sections.skipMissingElement).toBe(true);
  });

  it('takes Enter as a click on the next button', () => {
    tour.start(true);
    const next = document.createElement('button');
    const click = vi.fn();
    next.addEventListener('click', click);
    const wrapper = document.createElement('div');
    const popover = { wrapper, nextButton: next, arrow: document.createElement('div') };
    config?.onPopoverRender?.(popover as unknown as PopoverDOM, hookOpts);

    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    document.body.dispatchEvent(enter);

    expect(click).toHaveBeenCalledTimes(1);
    expect(enter.defaultPrevented).toBe(true);
  });

  it('puts the focus on the next button after driver.js moves it to the close button', async () => {
    tour.start(true);
    const next = document.createElement('button');
    const close = document.createElement('button');
    document.body.append(next, close);
    const popover = { wrapper: document.createElement('div'), nextButton: next, arrow: next };

    config?.onPopoverRender?.(popover as unknown as PopoverDOM, hookOpts);
    close.focus();
    await new Promise(resolve => requestAnimationFrame(resolve));

    expect(document.activeElement).toBe(next);
  });

  it('goes to the shop when the student clicks its entry in the side menu', () => {
    document.body.innerHTML =
      '<generic-app-shell><a href="/o/tup/courses/market">Tienda</a></generic-app-shell>';
    tour.start(true);
    const step = (config?.steps ?? []).find(s => s.popover?.title === 'Vamos a la tienda')!;
    const link = (step.element as () => HTMLElement)();

    step.onHighlighted?.(link, step, hookOpts);
    expect(link.classList.contains('student-tour-click-here')).toBe(true);

    link.addEventListener('click', event => event.preventDefault());
    link.click();
    expect(moveNext).toHaveBeenCalledTimes(1);
    expect(link.classList.contains('student-tour-click-here')).toBe(false);
  });

  it('goes back to the pages of the course the student opened', () => {
    router.url = '/o/tup/courses/c1/market';
    router.navigateByUrl.mockClear();
    tour.start(true);
    const steps = config?.steps ?? [];
    const shop = steps.find(step => step.popover?.title === 'La tienda')!;
    const hud = steps.find(step => step.popover?.title === 'Tus recursos')!;

    shop.popover?.onPrevClick?.(undefined, shop, hookOpts);
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/courses/c1/general');

    hud.popover?.onPrevClick?.(undefined, hud, hookOpts);
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/dashboard');

    // The backpack is a global page: the way back still knows the course.
    router.url = '/o/tup/accounting/inventory';
    const equip = steps.find(step => step.popover?.title === 'Equipate')!;
    equip.popover?.onPrevClick?.(undefined, equip, hookOpts);
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/courses/c1/market');
    router.url = '/';
  });

  it('lowers the card under the highlighted element so the robot does not cover it', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100);
    const target = document.createElement('div');
    target.getBoundingClientRect = () =>
      DOMRect.fromRect({ x: 100, y: 20, width: 200, height: 70 });
    document.body.append(target);
    getActiveElement.mockReturnValue(target);
    const wrapper = document.createElement('div');
    wrapper.getBoundingClientRect = () =>
      DOMRect.fromRect({ x: 0, y: 100, width: 400, height: 150 });
    tour.start(true);

    const popover = {
      wrapper,
      nextButton: document.createElement('button'),
      arrow: document.createElement('div'),
    };
    config?.onPopoverRender?.(popover as unknown as PopoverDOM, hookOpts);

    // Head = 80px; it must start under the element (bottom 90 + 8 margin), so the card goes 78px down.
    expect(wrapper.style.translate).toBe('0 78px');
    expect(popover.arrow.style.visibility).toBe('hidden');
    getActiveElement.mockReturnValue(undefined);
    vi.restoreAllMocks();
  });

  it('does not go back to a step whose page was left while the next one loads', () => {
    tour.start(true);
    const gone = document.createElement('div');
    getActiveElement.mockReturnValue(gone);
    const wrapper = document.createElement('div');
    document.body.append(wrapper);
    wrapper.style.display = 'none';
    const popover = {
      wrapper,
      nextButton: document.createElement('button'),
      arrow: document.createElement('div'),
    };

    config?.onPopoverRender?.(popover as unknown as PopoverDOM, hookOpts);

    expect(moveTo).not.toHaveBeenCalled();
    getActiveElement.mockReturnValue(undefined);
  });

  it('enters the course from the first card of the home, by click or by Enter', async () => {
    document.body.innerHTML = home;
    tour.start(true);
    const step = (config?.steps ?? []).find(s => s.popover?.title === 'Entremos a un curso')!;
    const card = (step.element as () => Element)();
    const link = card.querySelector('a')!;

    expect(card.tagName).toBe('LI');
    expect(step.popover?.showButtons).toEqual(['previous', 'close']);

    step.onHighlighted?.(card, step, hookOpts);
    await new Promise(resolve => requestAnimationFrame(resolve));
    expect(document.activeElement).toBe(link);
    link.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(moveNext).toHaveBeenCalledTimes(1);

    step.onHighlighted?.(card, step, hookOpts);
    link.addEventListener('click', event => event.preventDefault());
    link.click();
    expect(moveNext).toHaveBeenCalledTimes(2);
  });

  it('ends when the student leaves the pages of the tour', () => {
    tour.start(true);
    destroy.mockClear();

    events.next(new NavigationEnd(1, '/o/tup/courses/c1', '/o/tup/courses/c1/general'));
    events.next(new NavigationEnd(2, '/o/tup/accounting/inventory', '/o/tup/accounting/inventory'));
    expect(destroy).not.toHaveBeenCalled();

    events.next(new NavigationEnd(3, '/o/tup/profile', '/o/tup/profile'));
    expect(destroy).toHaveBeenCalledTimes(1);

    // Once driver.js is gone, later navigations are no longer watched.
    config?.onDestroyed?.(undefined, config.steps![0], hookOpts);
    events.next(new NavigationEnd(4, '/o/tup/login', '/o/tup/login'));
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('shows no robot when the organization has no mascot', () => {
    mascot.set('NONE');
    getActiveElement.mockReturnValue(document.body);
    tour.start(true);
    const popover = {
      wrapper: document.createElement('div'),
      nextButton: document.createElement('button'),
      arrow: document.createElement('div'),
    };
    config?.onPopoverRender?.(popover as unknown as PopoverDOM, hookOpts);

    expect(document.querySelector<HTMLElement>('.student-tour-robot')?.style.visibility).toBe(
      'hidden',
    );
    getActiveElement.mockReturnValue(undefined);
    mascot.set('ROBOT');
  });

  it('counts every step in Spanish', () => {
    tour.start(true);
    const steps = config?.steps ?? [];

    expect(steps[0].popover?.progressText).toBe(`1 de ${steps.length}`);
    expect(steps.at(-1)?.popover?.progressText).toBe(`${steps.length} de ${steps.length}`);
  });
});
