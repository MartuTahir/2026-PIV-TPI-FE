import { By } from '@angular/platform-browser';
import { StudentCourseCardComponent } from '../student-course-card/student-course-card.component';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExternalGroupsService } from '../../../notifications/data-access/services/external-groups.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { DesktopViewportService } from '../../../../core/services/desktop-viewport.service';
import { StudentCourse } from '../../data-access/student-courses.models';
import { StudentCoursesComponent } from './student-courses.component';

const COURSES: readonly StudentCourse[] = [
  {
    id: 'c-1',
    name: 'Metodología de Sistemas II',
    subject: 'Metodología de Sistemas II',
    period: '1/3/2026 – 30/6/2026',
    startDate: '2026-03-01',
    endDate: '2026-07-01',
    active: true,
    status: 'ACTIVE',
  },
  {
    id: 'c-2',
    name: 'Programación IV',
    subject: 'Programación IV',
    period: '1/3/2026 – 30/6/2026',
    startDate: '2026-03-01',
    endDate: '2026-07-01',
    active: true,
    status: 'ACTIVE',
  },
  {
    id: 'c-3',
    name: 'Legislación',
    subject: 'Legislación',
    period: '1/3/2025 – 30/6/2025',
    startDate: '2026-03-01',
    endDate: '2026-07-01',
    active: false,
    status: 'ARCHIVED',
  },
];

describe('StudentCoursesComponent', () => {
  let fixture: ComponentFixture<StudentCoursesComponent>;
  const isDesktop = signal(true);

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function visibleCount(): number {
    return element().querySelectorAll('generic-course-card').length;
  }

  beforeEach(async () => {
    localStorage.clear();
    isDesktop.set(true);
    await TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: DesktopViewportService, useValue: { isDesktop } },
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
    const hintButton = element().querySelector('.title-row app-help-hint button');
    expect(hintButton?.getAttribute('aria-label')).toBe('Ayuda: Tus cursos y modos de vista');
    expect(element().querySelector('generic-title app-help-hint')).toBeNull();
  });

  it('shows the kit course card with level, XP left and lives', () => {
    fixture.componentRef.setInput('courses', [
      {
        ...COURSES[0],
        stats: {
          lives: 2,
          maxLives: 3,
          coins: 0,
          xp: 450,
          level: 5,
          currentXp: 450,
          levelXp: 1000,
        },
      },
    ]);
    fixture.detectChanges();

    const card = element().querySelector('generic-course-card');
    expect(card?.textContent).toContain('Metodología de Sistemas II');
    expect(card?.textContent).toContain('45% · Faltan 550 XP');
    expect(card?.textContent).toContain('2/3');
    expect(card?.querySelector('a')?.getAttribute('href')).toBe('/courses/c-1');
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

  it('leaves the free-text search to the server and does not filter the list itself', () => {
    fixture.componentInstance.onTabChange('all');
    fixture.detectChanges();
    const all = visibleCount();

    fixture.componentInstance.search.set('zzz');
    fixture.detectChanges();

    expect(all).toBe(3);
    expect(visibleCount()).toBe(3);
  });

  it('carries what is typed in the search field to the search state', () => {
    const field = fixture.debugElement.query(By.css('generic-search-field'));
    expect(field).not.toBeNull();

    (field.componentInstance as { value: { set(value: string): void } }).value.set('program');
    fixture.detectChanges();

    expect(fixture.componentInstance.search()).toBe('program');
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

    element().querySelector<HTMLElement>('generic-course-card a')!.click();

    expect(opened).toEqual(['c-1']);
  });

  it('navigates to /harbor when 3D view is selected', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    fixture.componentInstance.onViewChange('3d');

    expect(navigateSpy).toHaveBeenCalledWith(['/harbor']);
  });

  it('offers the 3D view on a desktop', () => {
    const values = fixture.componentInstance.viewOptions().map(option => option.value);

    expect(values).toEqual(['cards', 'list', '3d']);
  });

  it('does not offer the 3D view outside a desktop, because the harbor is blocked there', () => {
    isDesktop.set(false);

    const values = fixture.componentInstance.viewOptions().map(option => option.value);

    expect(values).toEqual(['cards', 'list']);
  });

  it('re-emits the Adventure Mode cohort id', () => {
    const roadmap: string[] = [];
    fixture.componentInstance.openRoadmap.subscribe(id => roadmap.push(id));

    fixture.componentInstance.view.set('list');
    fixture.detectChanges();
    const card = fixture.debugElement.query(By.directive(StudentCourseCardComponent));
    const instance = card.componentInstance as { openRoadmap: { emit(id: string): void } };
    instance.openRoadmap.emit('c-1');

    expect(roadmap).toEqual(['c-1']);
  });

  it('filters by status (pending challenges)', () => {
    fixture.componentRef.setInput('courses', [
      { ...COURSES[0], pendingCount: 2 },
      { ...COURSES[1], pendingCount: 0 },
    ]);
    fixture.detectChanges();

    expect(visibleCount()).toBe(2);

    fixture.componentInstance.onStatusChange('pending');
    fixture.detectChanges();

    expect(visibleCount()).toBe(1);

    fixture.componentInstance.onStatusChange('all');
    fixture.detectChanges();

    expect(visibleCount()).toBe(2);
  });

  it('ignores unknown toolbar values', () => {
    fixture.componentInstance.onTabChange('unknown');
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
