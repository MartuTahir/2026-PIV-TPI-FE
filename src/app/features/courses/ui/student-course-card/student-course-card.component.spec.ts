import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AppearanceService } from '@2026-p4-fe/ui';
import { ExternalGroupsService } from '../../../notifications/data-access/services/external-groups.service';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { StudentCourse } from '../../data-access/student-courses.models';
import { StudentCourseCardComponent } from './student-course-card.component';

describe('StudentCourseCardComponent', () => {
  let fixture: ComponentFixture<StudentCourseCardComponent>;

  const course: StudentCourse = {
    id: 'cohort-1',
    name: 'Metodología de Sistemas II',
    period: '1/3/2026 – 30/6/2026',
    active: true,
    status: 'ACTIVE',
  };

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentCourseCardComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: ExternalGroupsService, useValue: quietGroups() },
      ],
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
  });

  it('renders the compact row in list view with the course and chat actions', () => {
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();

    expect(element().querySelector('.row-card')).not.toBeNull();
    expect(element().querySelector('.grid-card')).toBeNull();
    expect(element().querySelector('[role="button"]')).toBeNull();
    expect(element().querySelectorAll('button').length).toBe(3);
  });

  it('renders a ranking link with /ranking/:id and accessible label in both views (T-45.9)', () => {
    // Grid view (default)
    const gridLink = element().querySelector<HTMLAnchorElement>('a[href="/ranking/cohort-1"]');
    expect(gridLink).not.toBeNull();
    expect(gridLink?.getAttribute('aria-label')).toBe(
      'Ver el ranking de Metodología de Sistemas II',
    );
    expect(gridLink?.querySelector('generic-icon[name="trophy"]')).not.toBeNull();

    // List view
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();
    const rowLink = element().querySelector<HTMLAnchorElement>('a[href="/ranking/cohort-1"]');
    expect(rowLink).not.toBeNull();
    expect(rowLink?.getAttribute('aria-label')).toBe(
      'Ver el ranking de Metodología de Sistemas II',
    );
    expect(rowLink?.querySelector('generic-icon[name="trophy"]')).not.toBeNull();
  });

  for (const appearance of ['arcade', 'sober'] as const) {
    describe(`in the ${appearance} appearance`, () => {
      beforeEach(() => {
        TestBed.inject(AppearanceService).set(appearance);
        fixture.componentRef.setInput('course', { ...course, color: '#3b82f6' });
        fixture.detectChanges();
      });

      afterEach(() => TestBed.inject(AppearanceService).set('arcade'));

      it('frames the card and the row the same way, with the color only as an accent', () => {
        const card = element().querySelector<HTMLElement>('.grid-card');
        expect(card?.classList).toContain('tile-card');
        expect(card?.classList).toContain('tpi-card');
        expect(card?.style.getPropertyValue('--cohort-color')).toBe('#3b82f6');

        fixture.componentRef.setInput('view', 'list');
        fixture.detectChanges();
        const row = element().querySelector('.row-card');
        expect(row?.classList).toContain('tile-card');
        expect(row?.classList).toContain('tpi-card');
        expect(element().querySelector('.row-action .arrow-icon')).not.toBeNull();
      });
    });
  }

  it('exposes the period as a labelled group', () => {
    const period = element().querySelector('.tile-period');
    expect(period?.getAttribute('role')).toBe('group');
    expect(period?.getAttribute('aria-label')).toBeTruthy();
  });

  it('reads every teacher to assistive tech while the visible summary stays compact', () => {
    fixture.componentRef.setInput('course', {
      ...course,
      professors: [{ name: 'Ana' }, { name: '  ', email: 'beto@utn.edu.ar' }, { name: 'Carla' }],
    });
    fixture.detectChanges();

    const summary = element().querySelector('.team-summary');
    expect(summary?.getAttribute('aria-hidden')).toBe('true');
    expect(summary?.textContent?.trim()).toBe('Ana, beto@utn.edu.ar +1');
    expect(element().querySelector('.tile-team .visually-hidden')?.textContent).toContain(
      'Ana, beto@utn.edu.ar, Carla',
    );
  });

  it('skips teachers with neither a name nor an email instead of drawing ghost avatars', () => {
    fixture.componentRef.setInput('course', {
      ...course,
      professors: [{ name: '' }, { name: ' ' }, { name: 'Ana' }],
    });
    fixture.detectChanges();

    expect(element().querySelectorAll('.avatar-stack .avatar').length).toBe(1);
    expect(element().querySelector('.team-summary')?.textContent?.trim()).toBe('Ana');
  });

  it('shows a teacher with a blank name the same way in the grid and the list', () => {
    fixture.componentRef.setInput('course', {
      ...course,
      active: false,
      professors: [{ name: '  ', email: 'beto@utn.edu.ar' }],
    });
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();

    expect(element().querySelector('.row-card')?.classList).toContain('status-archived');
    expect(element().querySelector('.prof-name')?.textContent?.trim()).toBe('beto@utn.edu.ar');
    expect(element().querySelector('.prof-avatar')?.textContent?.trim()).toBe('B');
  });

  it('emits the cohort id once when continuing from the grid', () => {
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(id => opened.push(id));

    element().querySelector<HTMLElement>('.grid-foot generic-button[variant="primary"]')!.click();

    expect(opened).toEqual(['cohort-1']);
  });

  it('emits the cohort id once when continuing from the list row', () => {
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(id => opened.push(id));

    element().querySelector<HTMLElement>('.row-action generic-button[variant="primary"]')!.click();

    expect(opened).toEqual(['cohort-1']);
  });

  it('emits the cohort id when clicking chat from list and grid', () => {
    const chats: string[] = [];
    fixture.componentInstance.chatOpened.subscribe(id => chats.push(id));

    element().querySelector<HTMLElement>('.grid-foot generic-button[variant="secondary"]')!.click();
    expect(chats).toEqual(['cohort-1']);

    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();

    element()
      .querySelector<HTMLElement>('.row-action generic-button[variant="secondary"]')!
      .click();
    expect(chats).toEqual(['cohort-1', 'cohort-1']);
  });

  it('renders gamification HUD, professors team, sections and description when available', () => {
    const richCourse: StudentCourse = {
      id: 'cohort-2',
      name: 'Programación IV',
      description: 'Materia avanzada de desarrollo',
      period: '1/3/2026 – 30/6/2026',
      active: true,
      status: 'ACTIVE',
      modality: 'VIRTUAL',
      color: '#3b82f6',
      stats: {
        lives: 3,
        maxLives: 5,
        coins: 450,
        xp: 120,
        level: 3,
        currentXp: 120,
        levelXp: 300,
      },
      professors: [{ name: 'Prof. Casamayor', role: 'Titular' }, { name: 'Prof. Almada' }],
      tags: ['Angular', 'Spring Boot'],
    };

    fixture.componentRef.setInput('course', richCourse);
    fixture.detectChanges();

    expect(element().textContent).toContain('Materia avanzada de desarrollo');
    expect(element().textContent).toContain('Virtual');
    expect(element().querySelector('.gamification-hud')).not.toBeNull();
    expect(element().textContent).toContain('3/5');
    expect(element().textContent).toContain('450');
    expect(element().textContent).toContain('Nivel 3');
    expect(element().textContent).toContain('120/300 XP');

    // Professors team: condensed in the square card, full chips in the row (no raw table)
    expect(element().querySelector('table')).toBeNull();
    expect(element().querySelector('.team-summary')?.textContent).toBe(
      'Prof. Casamayor, Prof. Almada',
    );
    expect(element().querySelector('.tile-team')?.getAttribute('title')).toBe(
      'Prof. Casamayor, Prof. Almada',
    );
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();
    expect(element().textContent).toContain('Equipo docente');
    expect(element().textContent).toContain('Prof. Casamayor');
    expect(element().textContent).toContain('(Titular)');
    expect(element().textContent).toContain('Prof. Almada');
    fixture.componentRef.setInput('view', 'cards');
    fixture.detectChanges();

    // Tags
    expect(element().textContent).toContain('#Angular');
    expect(element().textContent).toContain('#Spring Boot');
  });

  it('renders external groups panel in both grid and list views', () => {
    // Grid view
    expect(element().querySelector('app-external-groups-panel.grid-groups')).not.toBeNull();

    // List view
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();
    expect(element().querySelector('app-external-groups-panel.row-groups')).not.toBeNull();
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
