import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExternalGroupsService } from '../../../notifications/data-access/services/external-groups.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { loadOpensAdventure } from '../../data-access/card-mode-preference';
import { StudentCourse } from '../../data-access/student-courses.models';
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
    localStorage.clear();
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

  afterEach(() => {
    localStorage.clear();
  });

  it('re-emits the opened cohort id', () => {
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(id => opened.push(id));

    element().querySelector<HTMLElement>('app-student-course-card .course-name')!.click();

    expect(opened).toEqual(['c-1']);
  });

  it('toggles opensAdventure when the switch changes and persists the preference', () => {
    expect(fixture.componentInstance.opensAdventure()).toBe(false);

    const switchInput = element().querySelector<HTMLInputElement>('generic-switch input')!;
    switchInput.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.opensAdventure()).toBe(true);
    expect(loadOpensAdventure()).toBe(true);

    // With switch on, the card footer now displays the gold Adventure button
    expect(
      element().querySelector('app-student-course-card generic-button[variant="gold"]'),
    ).not.toBeNull();
    expect(
      element().querySelector('app-student-course-card generic-button[variant="primary"]'),
    ).toBeNull();
  });

  it('navigates to /harbor when 3D view is selected', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    fixture.componentInstance.onViewChange('3d');

    expect(navigateSpy).toHaveBeenCalledWith(['/harbor']);
  });

  it('re-emits the Adventure Mode cohort id', () => {
    const roadmap: string[] = [];
    fixture.componentInstance.openRoadmap.subscribe(id => roadmap.push(id));
    fixture.componentInstance.onOpensAdventureChange(true);
    fixture.detectChanges();

    element()
      .querySelector<HTMLElement>('app-student-course-card generic-button[variant="gold"]')!
      .click();

    expect(roadmap).toEqual(['c-1']);
  });

  it('names the sort select for screen readers without duplicating it on the container', () => {
    const sortContainer = element().querySelector('.toolbar-sort');
    const sortSelect = element().querySelector('.toolbar-sort select');

    expect(sortContainer?.getAttribute('role')).toBeNull();
    expect(sortContainer?.getAttribute('aria-label')).toBeNull();
    expect(sortSelect?.getAttribute('aria-label')).toBe('Ordenar cursos');
  });

  it('ignores unknown toolbar values', () => {
    fixture.componentInstance.onTabChange('unknown');
    fixture.componentInstance.onSortChange('unknown');
    fixture.detectChanges();

    expect(visibleCount()).toBe(2);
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
