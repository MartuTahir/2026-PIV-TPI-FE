import { DOCUMENT } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';

import { GenericDropdown } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { FakeResizeObserver } from '../../../core/testing/fake-resize-observer';
import { CourseSwitcherComponent, SwitchableCourse } from './course-switcher.component';

const PROGRAMMING: SwitchableCourse = { id: 'c-1', name: 'Programación IV' };
const DATABASES: SwitchableCourse = { id: 'c-2', name: 'Bases de Datos' };
const TESTING: SwitchableCourse = { id: 'c-3', name: 'Testing QA' };

describe('CourseSwitcherComponent', () => {
  let fixture: ComponentFixture<CourseSwitcherComponent>;

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function dropdown(): GenericDropdown | undefined {
    return fixture.debugElement.query(By.directive(GenericDropdown))?.componentInstance as
      GenericDropdown | undefined;
  }

  function trigger(): HTMLButtonElement {
    return element().querySelector<HTMLButtonElement>('generic-dropdown button')!;
  }

  function scroller(): HTMLElement {
    return element().querySelector<HTMLElement>('.picker')!;
  }

  function openMenu(): HTMLElement {
    trigger().click();
    fixture.detectChanges();
    return document.getElementById(dropdown()!.menuId)!;
  }

  async function render(courses: readonly SwitchableCourse[], courseId = 'c-1'): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [CourseSwitcherComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(CourseSwitcherComponent);
    fixture.componentRef.setInput('courses', courses);
    fixture.componentRef.setInput('courseId', courseId);
    fixture.componentRef.setInput(
      'currentName',
      courses.find(course => course.id === courseId)?.name ?? 'Curso',
    );
    fixture.detectChanges();
  }

  /**
   * Makes the trigger `width` px wide, ending at `right` (by default it starts at x=16), and the
   * viewport `viewport` px wide.
   */
  function measure(width: number, viewport = 1280, right = 16 + width): void {
    const host = element().querySelector('generic-dropdown')!;
    vi.spyOn(host, 'getBoundingClientRect').mockReturnValue({ width, right } as DOMRect);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(viewport);
    triggerRight = right;
  }

  /** End of the trigger the last `measure` set, where the overlay ends the menu. */
  let triggerRight = 0;

  /**
   * Makes the menu render `width` px wide once open, ending where the overlay anchors it: the
   * end of the trigger, or `endOffset` px before it when the overlay kept the start of a wider
   * menu.
   */
  function menuWidth(width: number, endOffset = 0): void {
    vi.spyOn(HTMLUListElement.prototype, 'getBoundingClientRect').mockImplementation(() => {
      const right = triggerRight - endOffset;
      return { width, right, left: right - width } as DOMRect;
    });
  }

  beforeEach(() => {
    FakeResizeObserver.latest = undefined;
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('names the current course on the trigger and lists only the other ones', async () => {
    await render([PROGRAMMING, DATABASES, TESTING]);

    expect(dropdown()?.label()).toBe('Programación IV');
    expect(dropdown()?.items()).toEqual([
      { id: 'c-2', label: 'Bases de Datos' },
      { id: 'c-3', label: 'Testing QA' },
    ]);
    expect(element().querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('Curso');
  });

  it('emits the picked course', async () => {
    await render([PROGRAMMING, DATABASES]);
    const picked: string[] = [];
    fixture.componentInstance.courseChange.subscribe(id => picked.push(id));

    dropdown()?.itemSelect.emit({ id: 'c-2', label: 'Bases de Datos' });

    expect(picked).toEqual(['c-2']);
  });

  it('shows a single course as text, with no menu to open', async () => {
    await render([PROGRAMMING]);

    expect(dropdown()).toBeUndefined();
    expect(element().querySelector('.single')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Curso: Programación IV',
    );
  });

  it('shows the name as text when no course could be listed, never an empty menu', async () => {
    await render([]);

    expect(dropdown()).toBeUndefined();
    expect(element().querySelector('.single')?.textContent).toContain('Curso');
  });

  it('opens the menu exactly as wide as the trigger, in place', async () => {
    await render([PROGRAMMING, DATABASES]);
    measure(312);

    menuWidth(312);
    const menu = openMenu();
    await fixture.whenStable();

    expect(menu.style.minWidth).toBe('312px');
    expect(menu.style.maxWidth).toBe('312px');
    expect(menu.style.left).toBe('');
  });

  it('lines the menu up with the trigger when the overlay kept its start as it narrowed', async () => {
    await render([PROGRAMMING, DATABASES]);
    measure(220, 1280, 900);

    // The overlay placed a 234px menu by its start; narrowed to 220px it ends 14px early.
    menuWidth(220, 14);
    const menu = openMenu();
    await fixture.whenStable();

    expect(menu.style.left).toBe('14px');
  });

  describe('trigger width', () => {
    /**
     * Gives the trigger label a font, measures every name at 8px per character, and makes the
     * trigger `around` px wider than its label (icon, chevron and padding). A `letterSpacing`
     * adds that many px per character, as the canvas does once it is set.
     */
    function measureNames(around: number, viewport = 1280, letterSpacing = 'normal'): void {
      const view = TestBed.inject(DOCUMENT).defaultView!;
      vi.spyOn(view, 'getComputedStyle').mockReturnValue({
        font: '',
        fontStyle: 'normal',
        fontWeight: '600',
        fontSize: '14px',
        fontFamily: 'sans-serif',
        letterSpacing,
        wordSpacing: 'normal',
        minWidth: '220px',
      } as CSSStyleDeclaration);
      const context = {
        font: '',
        letterSpacing: '0px',
        wordSpacing: '0px',
        measureText: (text: string) => ({
          width: text.length * (8 + parseFloat(context.letterSpacing)),
        }),
      };
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
        context as unknown as CanvasRenderingContext2D,
      );
      const label = trigger().querySelector<HTMLElement>('.label')!;
      vi.spyOn(label, 'getBoundingClientRect').mockReturnValue({ width: 100 } as DOMRect);
      vi.spyOn(trigger(), 'getBoundingClientRect').mockReturnValue({
        width: 100 + around,
      } as DOMRect);
      vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(viewport);
    }

    it('takes the width of the longest course name, whichever course is current', async () => {
      const longName = { id: 'c-4', name: 'Arquitectura de Sistemas Operativos' };
      await render([PROGRAMMING, longName]);
      measureNames(60);

      FakeResizeObserver.latest?.report();

      // 35 characters * 8px + 60px around the label.
      expect(trigger().style.minWidth).toBe('340px');
    });

    it('counts the letter spacing of the label, so a spaced name is not cut', async () => {
      const longName = { id: 'c-4', name: 'Arquitectura de Sistemas Operativos' };
      await render([PROGRAMMING, longName]);
      measureNames(60, 1280, '2px');

      FakeResizeObserver.latest?.report();

      // 35 characters * (8px + 2px) + 60px around the label.
      expect(trigger().style.minWidth).toBe('410px');
    });

    it('never goes below the kit menu minimum, so short names line up with the menu', async () => {
      await render(
        [
          { id: 'b453bf09', name: 'ACC 1' },
          { id: '67fdba2e', name: 'ACC 2' },
        ],
        'b453bf09',
      );
      measureNames(60);

      FakeResizeObserver.latest?.report();

      expect(trigger().style.minWidth).toBe('220px');
    });

    it('never grows past the viewport on a small screen', async () => {
      const longName = { id: 'c-4', name: 'Arquitectura de Sistemas Operativos' };
      await render([PROGRAMMING, longName]);
      measureNames(60, 320);

      FakeResizeObserver.latest?.report();

      expect(trigger().style.minWidth).toBe('288px');
    });
  });

  it('keeps the kit minimum width when the trigger is narrower', async () => {
    await render([PROGRAMMING, DATABASES]);
    measure(90, 1280, 600);
    const kitStyle = { minWidth: '220px' } as CSSStyleDeclaration;
    const documentView = TestBed.inject(DOCUMENT).defaultView!;
    const computedStyle = vi.spyOn(documentView, 'getComputedStyle').mockReturnValue(kitStyle);

    menuWidth(220);
    const menu = openMenu();
    await fixture.whenStable();

    expect(computedStyle).toHaveBeenCalledWith(menu);
    expect(menu.style.minWidth).toBe('220px');
    expect(menu.style.left).toBe('');
  });

  it('keeps the menu inside the viewport when the trigger is wider', async () => {
    await render([PROGRAMMING, DATABASES]);
    measure(340, 320, 304);

    menuWidth(288);
    const menu = openMenu();
    await fixture.whenStable();

    expect(menu.style.minWidth).toBe('288px');
    expect(menu.style.maxWidth).toBe('288px');
    expect(menu.style.left).toBe('');
  });

  it('moves the menu back on screen when the trigger end is off it', async () => {
    await render([PROGRAMMING, DATABASES]);
    // A 400px trigger starting at x=16: the kit anchors the menu to its end, at x=416.
    measure(400, 320, 416);

    menuWidth(288);
    const menu = openMenu();
    await fixture.whenStable();

    // Its end must not pass 320 - 16 = 304, with no transform the opening animation would undo.
    expect(menu.style.left).toBe('-112px');
    expect(menu.style.position).toBe('relative');
    expect(menu.style.transform).toBe('');
  });

  it('keeps the menu lined up with a trigger that ends inside the gutter but on screen', async () => {
    await render([PROGRAMMING, DATABASES]);
    // Ends at 1270 of 1280: past the 16px gutter, yet fully visible.
    measure(220, 1280, 1270);

    menuWidth(220);
    const menu = openMenu();
    await fixture.whenStable();

    expect(menu.style.left).toBe('');
  });

  it('moves the menu right when anchoring it to a trigger near the start would clip it', async () => {
    await render([PROGRAMMING, DATABASES]);
    measure(90, 320, 120);

    menuWidth(220);
    const menu = openMenu();
    await fixture.whenStable();

    // It would start at 120 - 220 = -100; it must start at 16.
    expect(menu.style.left).toBe('116px');
  });

  it('measures the open menu again when the trigger changes width', async () => {
    await render([PROGRAMMING, DATABASES]);
    measure(312);
    const menu = openMenu();
    await fixture.whenStable();

    measure(250);
    FakeResizeObserver.latest?.report();

    expect(menu.style.minWidth).toBe('250px');
  });

  it('keeps the menu on screen again when the picker scrolls with it open', async () => {
    await render([PROGRAMMING, DATABASES]);
    measure(400, 320, 304);
    menuWidth(288);
    const menu = openMenu();
    await fixture.whenStable();
    expect(menu.style.left).toBe('');
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      frames.push(callback),
    );

    // Scrolled back to the start, the end of the trigger is off screen again.
    measure(400, 320, 416);
    scroller().dispatchEvent(new Event('scroll'));
    expect(menu.style.left).toBe('');
    frames.splice(0).forEach(frame => frame(0));

    expect(menu.style.left).toBe('-112px');
  });

  it('watches the trigger and the picker, and stops when destroyed', async () => {
    await render([PROGRAMMING, DATABASES]);
    const observer = FakeResizeObserver.latest!;

    expect(observer.observed).toEqual([element().querySelector('generic-dropdown')!, scroller()]);

    fixture.destroy();
    expect(observer.observed).toEqual([]);
  });

  describe('keyboard access to a long name', () => {
    const width = { scroll: 300, client: 300 };

    async function renderPicker(): Promise<void> {
      await render([PROGRAMMING, DATABASES]);
      width.scroll = 300;
      width.client = 300;
      vi.spyOn(scroller(), 'scrollWidth', 'get').mockImplementation(() => width.scroll);
      vi.spyOn(scroller(), 'clientWidth', 'get').mockImplementation(() => width.client);
    }

    function report(): void {
      FakeResizeObserver.latest?.report();
      fixture.detectChanges();
    }

    it('lets the keyboard reach the picker only while a long name makes it scroll', async () => {
      await renderPicker();

      report();
      expect(scroller().getAttribute('tabindex')).toBeNull();

      width.scroll = 420;
      report();
      expect(scroller().getAttribute('tabindex')).toBe('0');
    });

    it('ignores the 1px a fractional zoom can add when the name fits', async () => {
      await renderPicker();

      width.scroll = 301;
      report();

      expect(scroller().getAttribute('tabindex')).toBeNull();
    });

    it('keeps the picker focusable while it has the focus, and lets go once it loses it', async () => {
      await renderPicker();
      width.scroll = 420;
      report();
      scroller().focus();

      // The name fits again (e.g. the phone rotated) while the picker has the focus.
      width.scroll = 300;
      report();
      expect(scroller().getAttribute('tabindex')).toBe('0');
      expect(document.activeElement).toBe(scroller());

      trigger().focus();
      fixture.detectChanges();
      expect(scroller().getAttribute('tabindex')).toBeNull();
    });
  });
});
