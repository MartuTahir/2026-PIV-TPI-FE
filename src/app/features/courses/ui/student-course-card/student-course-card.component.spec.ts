import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StudentCourse } from '../../data-access/student-courses.models';
import { StudentCourseCardComponent } from './student-course-card.component';

describe('StudentCourseCardComponent', () => {
  let fixture: ComponentFixture<StudentCourseCardComponent>;

  const course: StudentCourse = {
    code: 'MSI',
    name: 'MSI',
    fullName: '2026 - Metodología de Sistemas II',
    teacher: 'Fabio',
    period: '4to Cuatrimestre',
    completedPct: 83,
    level: 7,
    lives: 3,
    pendingCount: 2,
    active: true,
  };

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentCourseCardComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(StudentCourseCardComponent);
    fixture.componentRef.setInput('course', course);
    fixture.componentRef.setInput('enterLabel', 'Continuar cursada');
    fixture.detectChanges();
  });

  it('renders the grid card by default', () => {
    expect(element().querySelector('.grid-card')).not.toBeNull();
    expect(element().textContent).toContain('2026 - Metodología de Sistemas II');
    expect(element().textContent).toContain('2 pendientes');
    expect(element().textContent).toContain('Continuar cursada');
  });

  it('renders the compact row in list view', () => {
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();

    expect(element().querySelector('.row-card')).not.toBeNull();
    expect(element().querySelector('.grid-card')).toBeNull();
    expect(element().textContent).toContain('NV 7');
  });

  it('shows Al día without pending items', () => {
    fixture.componentRef.setInput('course', { ...course, pendingCount: 0 });
    fixture.detectChanges();

    expect(element().textContent).toContain('Al día');
  });

  it('emits the course code when continuing', () => {
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(code => opened.push(code));

    element().querySelector<HTMLElement>('.grid-foot generic-button')!.click();

    expect(opened).toEqual(['MSI']);
  });
});
