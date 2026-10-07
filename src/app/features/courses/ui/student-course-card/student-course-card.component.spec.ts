import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StudentCourse } from '../../data-access/student-courses.models';
import { StudentCourseCardComponent } from './student-course-card.component';

describe('StudentCourseCardComponent', () => {
  let fixture: ComponentFixture<StudentCourseCardComponent>;

  const course: StudentCourse = {
    id: 'cohort-1',
    name: 'Metodología de Sistemas II',
    period: '1/3/2026 – 30/6/2026',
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

  it('renders the grid card by default without invented gamified data', () => {
    expect(element().querySelector('.grid-card')).not.toBeNull();
    expect(element().textContent).toContain('Metodología de Sistemas II');
    expect(element().textContent).toContain('1/3/2026 – 30/6/2026');
    expect(element().textContent).toContain('Continuar cursada');
    expect(element().querySelector('generic-progress')).toBeNull();
    expect(element().textContent).not.toContain('NV');
  });

  it('renders the compact row in list view with a single interactive element', () => {
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();

    expect(element().querySelector('.row-card')).not.toBeNull();
    expect(element().querySelector('.grid-card')).toBeNull();
    expect(element().querySelector('[role="button"]')).toBeNull();
    expect(element().querySelectorAll('button').length).toBe(1);
  });

  it('emits the cohort id once when continuing from the grid', () => {
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(id => opened.push(id));

    element().querySelector<HTMLElement>('.grid-foot generic-button')!.click();

    expect(opened).toEqual(['cohort-1']);
  });

  it('emits the cohort id once when continuing from the list row', () => {
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(id => opened.push(id));

    element().querySelector<HTMLElement>('.row-action generic-button')!.click();

    expect(opened).toEqual(['cohort-1']);
  });
});
