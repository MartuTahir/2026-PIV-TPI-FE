import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';

import { GenericDropdown } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { CourseSwitcherComponent, SwitchableCourse } from './course-switcher.component';

const PROGRAMMING: SwitchableCourse = { id: 'c-1', name: 'Programación IV' };
const DATABASES: SwitchableCourse = { id: 'c-2', name: 'Bases de Datos' };
const TESTING: SwitchableCourse = { id: 'c-3', name: 'Testing QA' };

/** Stand-in for the browser observer: the test decides when a size change is reported. */
class FakeResizeObserver {
  static latest: FakeResizeObserver | undefined;
  readonly observed: Element[] = [];

  constructor(private readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.latest = this;
  }

  observe(target: Element): void {
    this.observed.push(target);
  }

  unobserve(): void {
    // Not used by the component.
  }

  disconnect(): void {
    this.observed.length = 0;
  }

  /** Reports a size change, as the browser does after layout. */
  report(): void {
    this.callback([], this);
  }
}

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

  function openMenu(): HTMLElement | null {
    trigger().click();
    fixture.detectChanges();
    return document.getElementById(dropdown()!.menuId);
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

  /** Makes the trigger `width` px wide and the viewport `viewport` px wide. */
  function measure(width: number, viewport = 1280): void {
    const host = element().querySelector('generic-dropdown')!;
    vi.spyOn(host, 'getBoundingClientRect').mockReturnValue({ width } as DOMRect);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(viewport);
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

  it('keeps the dropdown while the list of courses is still unknown', async () => {
    await render([]);

    expect(dropdown()?.label()).toBe('Curso');
    expect(element().querySelector('.single')).toBeNull();
  });

  it('opens the menu as wide as the trigger', async () => {
    await render([PROGRAMMING, DATABASES]);
    measure(312);

    const menu = openMenu();
    await fixture.whenStable();

    expect(menu?.style.width).toBe('312px');
    expect(menu?.style.minWidth).toBe('312px');
  });

  it('keeps the menu inside the viewport when the trigger is wider', async () => {
    await render([PROGRAMMING, DATABASES]);
    measure(340, 320);

    const menu = openMenu();
    await fixture.whenStable();

    expect(menu?.style.width).toBe('288px');
  });

  it('moves the menu back on screen when the trigger end is off it', async () => {
    await render([PROGRAMMING, DATABASES]);
    measure(400, 320);
    const menu = openMenu()!;
    // Anchored to the end of a 400px trigger: 288px wide, ending at x=416.
    vi.spyOn(menu, 'getBoundingClientRect').mockReturnValue({ left: 128, right: 416 } as DOMRect);

    FakeResizeObserver.latest?.report();

    // Its end must not pass 320 - 16 = 304.
    expect(menu.style.transform).toBe('translateX(-112px)');
  });

  it('measures the open menu again when the trigger changes width', async () => {
    await render([PROGRAMMING, DATABASES]);
    measure(312);
    const menu = openMenu();
    await fixture.whenStable();

    measure(250);
    FakeResizeObserver.latest?.report();

    expect(menu?.style.width).toBe('250px');
  });

  it('watches the trigger and the picker, and stops when destroyed', async () => {
    await render([PROGRAMMING, DATABASES]);
    const observer = FakeResizeObserver.latest!;

    expect(observer.observed).toEqual([element().querySelector('generic-dropdown')!, scroller()]);

    fixture.destroy();
    expect(observer.observed).toEqual([]);
  });

  it('lets the keyboard reach the picker only while a long name makes it scroll', async () => {
    await render([PROGRAMMING, DATABASES]);
    const width = { scroll: 300, client: 300 };
    vi.spyOn(scroller(), 'scrollWidth', 'get').mockImplementation(() => width.scroll);
    vi.spyOn(scroller(), 'clientWidth', 'get').mockImplementation(() => width.client);

    FakeResizeObserver.latest?.report();
    fixture.detectChanges();
    expect(scroller().getAttribute('tabindex')).toBeNull();

    width.scroll = 420;
    FakeResizeObserver.latest?.report();
    fixture.detectChanges();
    expect(scroller().getAttribute('tabindex')).toBe('0');
  });
});
