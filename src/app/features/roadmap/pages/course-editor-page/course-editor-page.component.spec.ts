import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router, RouterLink } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { CoursesService } from '../../../courses/data-access/courses.service';
import {
  type CourseMentor,
  CourseMentorService,
} from '../../data-access/mentor/course-mentor.service';
import { DEFAULT_MENTOR_LOOK } from '../../domain/npc/mentor-look';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { provideRoadmapEditorTesting } from '../../embeds/roadmap-editor.testing';
import { CourseEditorPageComponent } from './course-editor-page.component';

@Component({ selector: 'app-map-view-stub', template: 'map view' })
class MapViewStub {}

/** What the course has saved for its guide (T-69.2), and the saves the page sends. */
const SAVED: CourseMentor = { name: 'Marta', look: { ...DEFAULT_MENTOR_LOOK, hair: 'long' } };
const mentors = {
  fetch: vi.fn((): Observable<CourseMentor> => of(SAVED)),
  save: vi.fn((_id: string, mentor: CourseMentor): Observable<CourseMentor> => of(mentor)),
};

describe('CourseEditorPageComponent (map of the course roadmap)', () => {
  let harness: RouterTestingHarness;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRoadmapEditorTesting(),
        { provide: CourseMentorService, useValue: mentors },
        // The roadmap only carries the course id: its name comes from Courses.
        {
          provide: CoursesService,
          useValue: {
            getCohortById: (): Observable<object> => of({ courseBaseName: 'Programación IV' }),
          },
        },
        provideRouter([
          {
            path: 'teacher/course/:id',
            component: CourseEditorPageComponent,
            children: [
              { path: '', pathMatch: 'full', redirectTo: 'map' },
              { path: 'map', component: MapViewStub },
            ],
          },
        ]),
      ],
    });
  });

  afterEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  async function open(courseId: string, query = ''): Promise<HTMLElement> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/teacher/course/${courseId}${query}`);
    harness.detectChanges();
    const page = harness.routeNativeElement;
    if (!page) throw new Error('the editor page is not on screen');
    return page;
  }

  it('opens the course of the route on its map, with its header', async () => {
    const page = await open(COURSE_SEED_ID);
    const store = TestBed.inject(RoadmapStore);

    expect(TestBed.inject(Router).url).toBe(`/teacher/course/${COURSE_SEED_ID}/map`);
    expect(store.courseCohortId()).toBe(COURSE_SEED_ID);
    expect(page.querySelector('.editor-title')?.textContent).toContain('Programación IV');
    expect(page.querySelector('.editor-title')?.textContent).not.toContain(COURSE_SEED_ID);
    expect(page.textContent).toContain(`${store.sections().length} unidades`);
    expect(page.textContent).toContain('map view');
  });

  it('opens on the nodes view, with the guide character tab next to it (T-69.2)', async () => {
    const page = await open(COURSE_SEED_ID);
    const links = harness.fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .map(el => el.injector.get(RouterLink).urlTree?.toString());
    const tabs = [...page.querySelectorAll<HTMLElement>('[role="tab"]')];

    expect(tabs.map(t => t.textContent?.trim())).toEqual(['Vista de nodos', 'Personaje guía']);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(page.textContent).toContain('map view');
    expect(page.querySelector('app-mentor-editor')).toBeNull();
    // The guide is only asked for once its tab is opened
    expect(mentors.fetch).not.toHaveBeenCalled();
    // The nodes are still edited in the course, where it leads back
    expect(page.textContent).toContain('Volver a la materia');
    expect(page.textContent).toContain('Editar los nodos en la materia');
    expect(links).toContain(`/courses/${COURSE_SEED_ID}/general`);
  });

  it('the guide tab shows what the course saved and keeps the map mounted (T-69.2)', async () => {
    const page = await open(COURSE_SEED_ID, '?tab=guia');
    await harness.fixture.whenStable();
    harness.detectChanges();

    const nodes = page.querySelector<HTMLElement>('#course-editor-panel-nodes');
    expect(page.querySelector('app-mentor-editor')).not.toBeNull();
    expect(mentors.fetch).toHaveBeenCalledWith(COURSE_SEED_ID);
    expect(page.querySelector<HTMLInputElement>('app-mentor-editor input')?.value).toBe('Marta');
    // Hidden, not destroyed: back on the nodes view the map keeps its zoom and position
    expect(nodes?.hidden).toBe(true);
    expect(nodes?.textContent).toContain('map view');
  });

  it('puts the way back to the course above the head, and the nodes link only on the nodes view', async () => {
    const page = await open(COURSE_SEED_ID);
    const bar = (): HTMLElement => page.querySelector<HTMLElement>('.editor-tabbar')!;
    const back = (): HTMLElement | null => page.querySelector<HTMLElement>('app-back-link');

    expect(bar().querySelector('[role="tablist"]')).not.toBeNull();
    expect(back()?.textContent).toContain('Volver a la materia');
    expect(back()?.nextElementSibling?.classList.contains('editor-head')).toBe(true);
    expect(bar().textContent).toContain('Editar los nodos en la materia');
    expect(page.querySelector('.editor-head')?.textContent).not.toContain('Editar los nodos');

    page.querySelectorAll<HTMLElement>('[role="tab"]')[1].click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(back()?.textContent).toContain('Volver a la materia');
    expect(bar().textContent).not.toContain('Editar los nodos en la materia');
  });

  it('clicking the guide tab opens it and keeps it in the address (T-69.2)', async () => {
    const page = await open(COURSE_SEED_ID);
    page.querySelectorAll<HTMLElement>('[role="tab"]')[1].click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(TestBed.inject(Router).url).toBe(`/teacher/course/${COURSE_SEED_ID}/map?tab=guia`);
    expect(page.querySelector('app-mentor-editor')).not.toBeNull();
  });

  it('saving the guide confirms it with a toast (T-69.2)', async () => {
    await open(COURSE_SEED_ID, '?tab=guia');
    const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
    const page = harness.fixture.debugElement.query(By.directive(CourseEditorPageComponent))
      .componentInstance as CourseEditorPageComponent;

    page.saveMentor({ name: 'Hernán Jr.', look: null });

    expect(mentors.save).toHaveBeenCalledWith(COURSE_SEED_ID, { name: 'Hernán Jr.', look: null });
    expect(toast).toHaveBeenCalledWith('Personaje guía guardado');
    expect(page.mentor()).toEqual({ name: 'Hernán Jr.', look: null });
    expect(page.mentorSaving()).toBe(false);
  });

  it('explains that only the course professor can change the guide (403)', async () => {
    await open(COURSE_SEED_ID, '?tab=guia');
    mentors.save.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 403, statusText: 'Forbidden' })),
    );
    const page = harness.fixture.debugElement.query(By.directive(CourseEditorPageComponent))
      .componentInstance as CourseEditorPageComponent;

    page.saveMentor(SAVED);

    expect(page.mentorError()).toContain('Solo el profesor a cargo del curso');
    expect(page.mentorSaving()).toBe(false);
  });

  it('syncs the units with Courses on entering, like the course content', async () => {
    const page = await open(COURSE_SEED_ID);

    expect(page.querySelector('app-roadmap-course-status')).not.toBeNull();
    expect(page.textContent).not.toContain('Sincronizar');
  });
});
