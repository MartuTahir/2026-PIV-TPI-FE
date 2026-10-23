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

  it('renders the grid card by default without invented gamified data', () => {
    expect(element().querySelector('.grid-card')).not.toBeNull();
    expect(element().textContent).toContain('Metodología de Sistemas II');
    expect(element().textContent).toContain('Modo Aventura');
    expect(element().querySelector('generic-progress')).toBeNull();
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

          element().querySelector<HTMLElement>('a[href="/ranking/cohort-1"]')!.click();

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
