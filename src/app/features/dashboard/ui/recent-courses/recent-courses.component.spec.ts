import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RecentCourseCard } from '../../data-access/dashboard-home.models';
import { RecentCoursesComponent } from './recent-courses.component';

describe('RecentCoursesComponent', () => {
  let fixture: ComponentFixture<RecentCoursesComponent>;

  const courses: readonly RecentCourseCard[] = [
    {
      code: 'MSI',
      fullName: '2026 - Metodología de Sistemas II',
      teacher: 'Fabio',
      period: '4to Cuatrimestre',
      completedPct: 83,
      pendingCount: 2,
    },
    {
      code: 'GDS',
      fullName: '2026 - Gestión de Desarrollo de Software',
      teacher: 'Martín Rossi',
      period: '4to Cuatrimestre',
      completedPct: 45,
      pendingCount: 0,
    },
  ];

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [RecentCoursesComponent] }).compileComponents();
    fixture = TestBed.createComponent(RecentCoursesComponent);
    fixture.componentRef.setInput('courses', courses);
    fixture.detectChanges();
  });

  it('renders one card per course with its pending pill', () => {
    const cards = element().querySelectorAll('.recent-card');
    expect(cards.length).toBe(2);
    expect(element().textContent).toContain('2026 - Metodología de Sistemas II');
    expect(element().textContent).toContain('2 pendientes');
    expect(element().textContent).toContain('Al día');
  });

  it('emits the course code when continuing', () => {
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(code => opened.push(code));

    const buttons = element().querySelectorAll('.recent-foot generic-button');
    expect(buttons.length).toBe(2);

    (buttons[0] as HTMLElement).click();

    expect(opened).toEqual(['MSI']);
  });

  it('shows the empty state without courses', () => {
    fixture.componentRef.setInput('courses', []);
    fixture.detectChanges();

    expect(element().querySelector('generic-empty-state')).not.toBeNull();
    expect(element().querySelector('.recent-track')).toBeNull();
  });

  it('labels a single pending item in singular', () => {
    expect(fixture.componentInstance.pendingLabel(1)).toBe('1 pendiente');
    expect(fixture.componentInstance.pendingLabel(3)).toBe('3 pendientes');
  });
});
