import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { EXAMPLE_STUDENT_COURSES } from '../../data-access/student-courses.example';
import { StudentCoursesComponent } from './student-courses.component';

describe('StudentCoursesComponent', () => {
  let fixture: ComponentFixture<StudentCoursesComponent>;

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function visibleCount(): number {
    return element().querySelectorAll('app-student-course-card').length;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentCoursesComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(StudentCoursesComponent);
    fixture.componentRef.setInput('courses', EXAMPLE_STUDENT_COURSES);
    fixture.componentRef.setInput('enterLabel', 'Continuar cursada');
    fixture.detectChanges();
  });

  it('renders the header with the active tab subtitle', () => {
    expect(element().textContent).toContain('Mis Cursos');
    expect(element().textContent).toContain('activas en curso');
    expect(element().textContent).toContain('Ir a Desafíos');
  });

  it('shows every course on the Todas tab', () => {
    fixture.componentInstance.onTabChange('all');
    fixture.detectChanges();

    expect(element().querySelectorAll('app-student-course-card').length).toBe(5);
  });

  it('shows the empty state on the Historial tab of the snapshot', () => {
    fixture.componentInstance.onTabChange('history');
    fixture.detectChanges();

    expect(element().querySelector('generic-empty-state')).not.toBeNull();
  });

  it('filters by pending and searches by teacher', () => {
    fixture.componentInstance.onTabChange('all');
    fixture.componentInstance.onStatusChange('pending');
    fixture.detectChanges();
    expect(element().querySelectorAll('app-student-course-card').length).toBe(2);

    fixture.componentInstance.onStatusChange('all');
    fixture.componentInstance.search.set('g innis');
    fixture.detectChanges();
    expect(visibleCount()).toBe(0);

    fixture.componentInstance.search.set('Carlos Gómez');
    fixture.detectChanges();
    expect(element().querySelectorAll('app-student-course-card').length).toBe(1);
  });

  it('switches between grid and list layouts', () => {
    expect(element().querySelector('.courses-grid')).not.toBeNull();

    fixture.componentInstance.view.set('list');
    fixture.detectChanges();

    expect(element().querySelector('.courses-rows')).not.toBeNull();
    expect(element().querySelector('.courses-grid')).toBeNull();
  });

  it('re-emits the opened course', () => {
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(code => opened.push(code));

    const first = element().querySelector<HTMLElement>('app-student-course-card generic-button')!;
    first.click();

    expect(opened).toEqual(['MSI']);
  });

  it('ignores unknown toolbar values', () => {
    fixture.componentInstance.onTabChange('unknown');
    fixture.componentInstance.onStatusChange('unknown');
    fixture.componentInstance.onSortChange('unknown');
    fixture.detectChanges();

    expect(element().querySelectorAll('app-student-course-card').length).toBe(5);
  });
});
