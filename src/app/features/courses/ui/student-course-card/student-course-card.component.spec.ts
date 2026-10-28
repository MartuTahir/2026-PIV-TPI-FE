import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { vi } from 'vitest';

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
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(StudentCourseCardComponent);
    fixture.componentRef.setInput('course', course);
    fixture.componentRef.setInput('enterLabel', 'Continuar cursada');
    fixture.detectChanges();
  });

  it('renders the grid card by default without invented gamified data', () => {
    expect(element().querySelector('.grid-card')).not.toBeNull();
    expect(element().textContent).toContain('Metodología de Sistemas II');
    expect(element().textContent).toContain('Modo Aventura');
    expect(element().querySelector('generic-progress')).toBeNull();
  });

  it('renders the compact row in list view with the course actions', () => {
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();

    expect(element().querySelector('.row-card')).not.toBeNull();
    expect(element().querySelector('.grid-card')).toBeNull();
    expect(element().querySelector('[role="button"]')).toBeNull();
    expect(element().querySelectorAll('.row-action generic-button').length).toBe(1);
  });

  it('renders a ranking link with /courses/:id/ranking and accessible label in both views (T-45.9)', () => {
    // Grid view (default)
    const gridLink = element().querySelector<HTMLAnchorElement>(
      'a[href="/courses/cohort-1/ranking"]',
    );
    expect(gridLink).not.toBeNull();
    expect(gridLink?.getAttribute('aria-label')).toBe(
      'Ver el ranking de Metodología de Sistemas II',
    );
    expect(gridLink?.querySelector('generic-icon[name="trophy"]')).not.toBeNull();

    // List view
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();
    const rowLink = element().querySelector<HTMLAnchorElement>(
      'a[href="/courses/cohort-1/ranking"]',
    );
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
        fixture.componentRef.setInput('opensAdventure', true);
        fixture.detectChanges();
        expect(element().querySelector('.row-action generic-icon')).not.toBeNull();
      });
    });
  }

  describe('card mode and click behaviors', () => {
    for (const view of ['cards', 'list'] as const) {
      describe(`in ${view} view`, () => {
        beforeEach(() => {
          fixture.componentRef.setInput('view', view);
          fixture.detectChanges();
        });

        describe('when opensAdventure is false (default)', () => {
          it('opens simple mode on free card click and offers Adventure button in the footer', () => {
            const opened: string[] = [];
            const roadmap: string[] = [];
            fixture.componentInstance.opened.subscribe(id => opened.push(id));
            fixture.componentInstance.openRoadmap.subscribe(id => roadmap.push(id));

            // Footer offers the gold Adventure button, not the primary enter button
            expect(element().querySelector('generic-button[variant="primary"]')).toBeNull();
            const goldBtn = element().querySelector<HTMLElement>('generic-button[variant="gold"]');
            expect(goldBtn).not.toBeNull();

            // Clicking the card title emits opened once
            element().querySelector<HTMLElement>('.course-name')!.click();
            expect(opened).toEqual(['cohort-1']);
            expect(roadmap).toEqual([]);

            // Clicking the gold footer button emits openRoadmap once without emitting opened
            goldBtn!.click();
            expect(roadmap).toEqual(['cohort-1']);
            expect(opened).toEqual(['cohort-1']); // still only the previous one
          });
        });

        describe('when opensAdventure is true', () => {
          beforeEach(() => {
            fixture.componentRef.setInput('opensAdventure', true);
            fixture.detectChanges();
          });

          it('opens Adventure mode on free card click and offers Enter button in the footer', () => {
            const opened: string[] = [];
            const roadmap: string[] = [];
            fixture.componentInstance.opened.subscribe(id => opened.push(id));
            fixture.componentInstance.openRoadmap.subscribe(id => roadmap.push(id));

            // Footer offers the primary Enter button, not the gold Adventure button
            expect(element().querySelector('generic-button[variant="gold"]')).toBeNull();
            const primaryBtn = element().querySelector<HTMLElement>(
              'generic-button[variant="primary"]',
            );
            expect(primaryBtn).not.toBeNull();

            // Clicking the card title emits openRoadmap once
            element().querySelector<HTMLElement>('.course-name')!.click();
            expect(roadmap).toEqual(['cohort-1']);
            expect(opened).toEqual([]);

            // Clicking the primary footer button emits opened once without emitting openRoadmap
            primaryBtn!.click();
            expect(opened).toEqual(['cohort-1']);
            expect(roadmap).toEqual(['cohort-1']); // still only the previous one
          });
        });

        it('does not emit opened or openRoadmap when clicking the ranking link', () => {
          const opened: string[] = [];
          const roadmap: string[] = [];
          fixture.componentInstance.opened.subscribe(id => opened.push(id));
          fixture.componentInstance.openRoadmap.subscribe(id => roadmap.push(id));

          element().querySelector<HTMLElement>('a[href="/courses/cohort-1/ranking"]')!.click();

          expect(opened).toEqual([]);
          expect(roadmap).toEqual([]);
        });
      });
    }
  });

  it('does not offer a chat button on the course card', () => {
    expect(element().textContent).not.toContain('Chat');
  });

  it('renders gamification HUD and description when available', () => {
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
    };

    fixture.componentRef.setInput('course', richCourse);
    fixture.detectChanges();

    expect(element().textContent).toContain('Materia avanzada de desarrollo');
    expect(element().textContent).toContain('Virtual');
    expect(element().querySelector('.gamification-hud')).not.toBeNull();
    expect(element().textContent).toContain('3/5');
    expect(element().textContent).toContain('450');
    expect(element().textContent).toContain('120/300 XP');

    // No team, tags, or external groups on generic student card
    expect(element().querySelector('app-course-team-avatars')).toBeNull();
    expect(element().querySelector('app-course-team-chips')).toBeNull();
    expect(element().querySelector('app-course-tags')).toBeNull();
    expect(element().querySelector('app-external-groups-panel')).toBeNull();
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
