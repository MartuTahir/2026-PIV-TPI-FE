import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { COURSE_PICKED_HINT, TeacherPanelCourseFormComponent } from './course-form.component';

const COURSES = [
  {
    id: 'c-redes',
    name: 'Redes',
    status: 'ACTIVE',
    startDate: '2026-03-02',
    endDate: '2026-07-10',
  },
  {
    id: 'c-prog',
    name: 'Programación IV',
    status: 'ACTIVE',
    startDate: '2026-03-02',
    endDate: '2026-07-10',
  },
];

describe('TeacherPanelCourseFormComponent', () => {
  let fixture: ComponentFixture<TeacherPanelCourseFormComponent>;
  let selected: string[];
  let catalogCourses: ReturnType<typeof signal<typeof COURSES>>;

  beforeEach(async () => {
    catalogCourses = signal(COURSES);
    await TestBed.configureTestingModule({
      imports: [TeacherPanelCourseFormComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: AdminCourseCatalogService,
          useValue: { entries: catalogCourses, ensureLoaded: vi.fn() },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(TeacherPanelCourseFormComponent);
    selected = [];
    fixture.componentInstance.courseSelected.subscribe(course => selected.push(course));
    fixture.detectChanges();
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const input = (): HTMLInputElement => host().querySelector('app-course-picker input')!;

  function pick(name: string): void {
    input().click();
    fixture.detectChanges();
    Array.from(host().querySelectorAll<HTMLElement>('[role="option"]'))
      .find(option => option.textContent?.trim() === name)!
      .click();
    fixture.detectChanges();
  }

  it('render_course_isPickedFromTheListOfCourses_neverTypedAsAnIdentifier', () => {
    expect(host().querySelector('app-course-picker')).not.toBeNull();
    expect(host().textContent).not.toContain('Escribir el identificador');
    expect(host().textContent).not.toContain('Identificador del curso');
  });

  it('render_course_listsTheCoursesAlphabeticallyByName', () => {
    input().click();
    fixture.detectChanges();

    expect(
      Array.from(host().querySelectorAll('[role="option"]')).map(option =>
        option.textContent?.trim(),
      ),
    ).toEqual(['Programación IV', 'Redes']);
  });

  it('render_course_canSearchByCourseCodeWithoutShowingItInTheList', () => {
    input().value = 'c-prog';
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(
      Array.from(host().querySelectorAll<HTMLElement>('[role="option"]')).map(option =>
        option.textContent?.trim(),
      ),
    ).toEqual(['Programación IV']);
    expect(host().textContent).not.toContain('c-prog');
  });

  it('render_course_keepsTheInputEnabledWhileTheCatalogIsEmpty', () => {
    catalogCourses.set([]);
    fixture.detectChanges();

    expect(input().disabled).toBe(false);
    expect(input().placeholder).toBe('Buscar curso…');
  });

  it('render_course_chevronOpensTheFullCourseList', () => {
    const toggle = host().querySelector<HTMLButtonElement>('button[genericIconButton]')!;
    toggle.click();
    fixture.detectChanges();

    expect(
      Array.from(host().querySelectorAll<HTMLElement>('[role="option"]')).map(option =>
        option.textContent?.trim(),
      ),
    ).toEqual(['Programación IV', 'Redes']);
  });

  it('render_course_saysThePanelOpensWhenACourseIsPicked', () => {
    expect(host().textContent).toContain(COURSE_PICKED_HINT);
  });

  it('pick_aCourse_opensItsPanelAtOnce', () => {
    pick('Redes');

    expect(selected).toEqual(['c-redes']);
  });

  it('render_courseOnScreen_isShownByItsName', () => {
    fixture.componentRef.setInput('courseId', 'c-prog');
    fixture.detectChanges();

    expect(input().value).toBe('Programación IV');
  });

  it('pick_theCourseAlreadyOnScreen_doesNotAskForItAgain', () => {
    fixture.componentRef.setInput('courseId', 'c-redes');
    fixture.detectChanges();

    pick('Redes');

    expect(selected).toEqual([]);
  });

  it('render_courseOnScreenOutsideTheList_isStillShownInsteadOfAnEmptyField', () => {
    fixture.componentRef.setInput('courseId', 'c-other');
    fixture.detectChanges();

    expect(input().value).toBe('Curso sin nombre');
  });
});
