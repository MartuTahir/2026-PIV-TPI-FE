import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { ExternalGroupsService } from '../../../notifications/data-access/services/external-groups.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { StudentCourse } from '../../data-access/student-courses.models';
import { StudentCourseCardComponent } from '../student-course-card/student-course-card.component';
import { StudentCoursesComponent } from './student-courses.component';

const COURSES: readonly StudentCourse[] = [
  {
    id: 'c-1',
    name: 'Metodología de Sistemas II',
    period: '1/3/2026 – 30/6/2026',
    active: true,
    status: 'ACTIVE',
  },
  {
    id: 'c-2',
    name: 'Programación IV',
    period: '1/3/2026 – 30/6/2026',
    active: true,
    status: 'ACTIVE',
  },
  {
    id: 'c-3',
    name: 'Legislación',
    period: '1/3/2025 – 30/6/2025',
    active: false,
    status: 'ARCHIVED',
  },
];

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
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: ExternalGroupsService, useValue: quietGroups() },
      ],
      imports: [StudentCoursesComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(StudentCoursesComponent);
    fixture.componentRef.setInput('courses', COURSES);
    fixture.componentRef.setInput('enterLabel', 'Continuar cursada');
    fixture.componentRef.setInput('worldLabel', 'Entrar al mundo');
    fixture.detectChanges();
  });

  it('renders the header with the active tab subtitle', () => {
    expect(element().textContent).toContain('Mis Cursos');
    expect(element().textContent).toContain('activas en curso');
    expect(element().textContent).not.toContain('Ir a Desafíos');
  });

  it('shows only the active courses by default', () => {
    expect(visibleCount()).toBe(2);
  });

  it('shows every course on the Todas tab', () => {
    fixture.componentInstance.onTabChange('all');
    fixture.detectChanges();

    expect(visibleCount()).toBe(3);
  });

  it('shows the previous courses on the Historial tab', () => {
    fixture.componentInstance.onTabChange('history');
    fixture.detectChanges();

    expect(visibleCount()).toBe(1);
    expect(element().textContent).toContain('Legislación');
  });

  it('shows the empty state when there are no courses', () => {
    fixture.componentRef.setInput('courses', []);
    fixture.detectChanges();

    expect(element().querySelector('generic-empty-state')).not.toBeNull();
  });

  it('searches by course name', () => {
    fixture.componentInstance.onTabChange('all');
    fixture.componentInstance.search.set('zzz');
    fixture.detectChanges();
    expect(visibleCount()).toBe(0);

    fixture.componentInstance.search.set('programación');
    fixture.detectChanges();
    expect(visibleCount()).toBe(1);
  });

  it('switches between grid and list layouts', () => {
    expect(element().querySelector('.courses-grid')).not.toBeNull();

    fixture.componentInstance.view.set('list');
    fixture.detectChanges();

    expect(element().querySelector('.courses-rows')).not.toBeNull();
    expect(element().querySelector('.courses-grid')).toBeNull();
  });

  it('re-emits the opened cohort id', () => {
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(id => opened.push(id));

    element().querySelector<HTMLElement>('app-student-course-card generic-button')!.click();

    expect(opened).toEqual(['c-1']);
  });

  it('binds worldLabel to cards and re-emits worldOpened in grid and list views', () => {
    for (const mode of ['cards', 'list'] as const) {
      fixture.componentInstance.view.set(mode);
      fixture.detectChanges();

      const cards = fixture.debugElement.queryAll(By.directive(StudentCourseCardComponent));
      expect(cards.length).toBeGreaterThan(0);
      for (const card of cards) {
        expect((card.componentInstance as StudentCourseCardComponent).worldLabel()).toBe(
          'Entrar al mundo',
        );
      }

      const worlds: string[] = [];
      const sub = fixture.componentInstance.worldOpened.subscribe(id => worlds.push(id));
      cards[0].triggerEventHandler('worldOpened', 'c-1');
      expect(worlds).toEqual(['c-1']);
      sub.unsubscribe();
    }
  });

  it('ignores unknown toolbar values', () => {
    fixture.componentInstance.onTabChange('unknown');
    fixture.componentInstance.onSortChange('unknown');
    fixture.detectChanges();

    expect(visibleCount()).toBe(2);
  });

  it('emits homeClicked when breadcrumb home is clicked', () => {
    let clicked = false;
    fixture.componentInstance.homeClicked.subscribe(() => {
      clicked = true;
    });

    fixture.componentInstance.goHome();
    expect(clicked).toBe(true);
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
