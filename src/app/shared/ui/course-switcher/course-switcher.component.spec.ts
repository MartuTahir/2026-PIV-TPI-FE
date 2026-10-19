import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';

import { GenericDropdown } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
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

  afterEach(() => vi.restoreAllMocks());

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

  it('measures the menu again when the viewport changes while it is open', async () => {
    await render([PROGRAMMING, DATABASES]);
    measure(312);
    const menu = openMenu();
    await fixture.whenStable();

    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(300);
    window.dispatchEvent(new Event('resize'));

    expect(menu?.style.width).toBe('268px');
  });
});
