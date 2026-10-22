import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StudentCourse } from '../../data-access/student-courses.models';
import { StudentCourseCardComponent } from './student-course-card.component';

describe('StudentCourseCardComponent', () => {
  let fixture: ComponentFixture<StudentCourseCardComponent>;

  const course: StudentCourse = {
    id: 'cohort-1',
    name: 'Metodología de Sistemas II',
    description: 'A long course description that should not be shown on the simplified card.',
    period: '1/3/2026 – 30/6/2026',
    active: true,
    status: 'ACTIVE',
    professors: [{ name: 'Gestor del curso' }],
    tags: ['Angular'],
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
    fixture.detectChanges();
  });

  it('renders the course name in the generic card', () => {
    expect(element().querySelector('generic-card')).not.toBeNull();
    expect(element().querySelector('.course-name')?.textContent?.trim()).toBe(course.name);
    expect(element().querySelector('.course-name')?.getAttribute('title')).toBe(course.name);
  });

  it('omits course metadata, staff information, and action buttons', () => {
    expect(element().textContent).not.toContain(course.description);
    expect(element().textContent).not.toContain(course.period);
    expect(element().textContent).not.toContain('Gestor del curso');
    expect(element().textContent).not.toContain('Angular');
    expect(element().querySelector('button')).toBeNull();
    expect(element().querySelector('generic-button')).toBeNull();
  });

  it('links to the course and emits its id for an ordinary click', () => {
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(id => opened.push(id));

    const link = element().querySelector<HTMLAnchorElement>('a.course-link');
    expect(link?.getAttribute('href')).toBe('/courses/cohort-1');

    link?.click();

    expect(opened).toEqual(['cohort-1']);
  });

  it('links to Adventure Mode and emits openRoadmap when the student chose it', () => {
    const opened: string[] = [];
    const roadmap: string[] = [];
    fixture.componentInstance.opened.subscribe(id => opened.push(id));
    fixture.componentInstance.openRoadmap.subscribe(id => roadmap.push(id));
    fixture.componentRef.setInput('opensAdventure', true);
    fixture.detectChanges();

    const link = element().querySelector<HTMLAnchorElement>('a.course-link');
    expect(link?.getAttribute('href')).toBe('/roadmap/play/cohort-1');

    link?.click();

    expect(roadmap).toEqual(['cohort-1']);
    expect(opened).toEqual([]);
  });

  it('leaves modified clicks to the browser for opening the link in another tab', () => {
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(id => opened.push(id));

    const link = element().querySelector<HTMLAnchorElement>('a.course-link')!;
    const click = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
      button: 0,
    });
    const wasNotPrevented = link.dispatchEvent(click);

    expect(wasNotPrevented).toBe(true);
    expect(opened).toEqual([]);
  });
});
