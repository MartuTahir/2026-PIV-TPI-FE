import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ExternalGroupsService } from '../../../notifications/data-access/services/external-groups.service';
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
      providers: [{ provide: ExternalGroupsService, useValue: quietGroups() }],
    }).compileComponents();
    fixture = TestBed.createComponent(StudentCourseCardComponent);
    fixture.componentRef.setInput('course', course);
    fixture.componentRef.setInput('enterLabel', 'Continuar cursada');
    fixture.detectChanges();
  });

  it('renders the grid card by default without invented gamified data', () => {
    expect(element().querySelector('app-course-card')).not.toBeNull();
    expect(element().textContent).toContain('Metodología de Sistemas II');
    expect(element().textContent).not.toContain('1/3/2026');
    expect(element().textContent).toContain('Continuar cursada');
    expect(element().querySelector('generic-progress')).toBeNull();
  });

  it('renders the compact row in list view with the course and chat actions', () => {
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();

    expect(element().querySelector('.row-card')).not.toBeNull();
    expect(element().querySelector('app-course-card')).toBeNull();
    expect(element().querySelector('[role="button"]')).toBeNull();
    expect(element().querySelectorAll('button').length).toBe(2);
  });

  it('emits the cohort id once when continuing from the grid', () => {
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(id => opened.push(id));

    element().querySelector<HTMLElement>('.enter')!.click();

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

function quietGroups(): Pick<ExternalGroupsService, 'watch'> {
  const value = signal(undefined);
  return {
    watch: () =>
      ({
        value,
        isLoading: (): boolean => false,
        error: (): undefined => undefined,
        reload: (): undefined => undefined,
      }) as unknown as ReturnType<ExternalGroupsService['watch']>,
  };
}
