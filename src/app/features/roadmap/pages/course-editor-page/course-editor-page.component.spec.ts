import { HttpErrorResponse } from '@angular/common/http';
import { ApiError } from '../../../../core/models/problem-details.model';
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
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { RoadmapSelection } from '../../data-access/roadmap/roadmap-selection';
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
@Component({ selector: 'app-roadmaps-view-stub', template: 'roadmaps view' })
class RoadmapsViewStub {}
@Component({ selector: 'app-graph-view-stub', template: 'graph view' })
class GraphViewStub {}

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
              { path: 'roadmaps', component: RoadmapsViewStub },
              { path: 'graph', component: GraphViewStub },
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

  async function open(courseId: string, suffix = ''): Promise<HTMLElement> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/teacher/course/${courseId}${suffix}`);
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

  it('says the name is unavailable instead of "new course" when Courses does not answer', async () => {
    TestBed.overrideProvider(CoursesService, {
      useValue: { getCohortById: (): Observable<object> => throwError(() => new Error('down')) },
    });
    const page = await open(COURSE_SEED_ID);

    expect(page.querySelector('.editor-title')?.textContent).toContain(
      'Nombre de la materia no disponible',
    );
    expect(page.querySelector('.editor-title')?.textContent).not.toContain('Curso nuevo');
    expect(page.querySelector('.name-note')?.textContent).toContain('Recargá la página');
  });

  it('opens on the nodes view, with the guide character tab next to it (T-69.2)', async () => {
    const page = await open(COURSE_SEED_ID);
    const links = harness.fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .map(el => el.injector.get(RouterLink).urlTree?.toString());
    const tabs = [...page.querySelectorAll<HTMLElement>('[role="tab"]')];

    expect(tabs.map(t => t.textContent?.trim())).toEqual([
      'Grafo',
      'Personaje',
      'Mapas del curso',
      'Mapa de aprendizaje',
      'Insignias',
    ]);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(page.textContent).toContain('map view');
    expect(page.querySelector('app-mentor-editor')).toBeNull();
    // The guide is only asked for once its tab is opened
    expect(mentors.fetch).not.toHaveBeenCalled();
    // The nodes are still edited in the course, where it leads back
    expect(links).not.toContain(`/teacher/course/${COURSE_SEED_ID}/list`);
    expect(page.textContent).toContain('Volver al curso');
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

  it("does not offer Hernán's defaults when the guide cannot be read: shows an error with a retry (audit ERR-288)", async () => {
    mentors.fetch.mockReturnValueOnce(throwError(() => ({ status: 500 })));
    const page = await open(COURSE_SEED_ID, '?tab=guia');
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(page.querySelector('app-mentor-editor')).toBeNull();
    expect(page.textContent).toContain('No pudimos cargar el personaje guía del curso');
    expect(page.textContent).toContain('Reintentar');

    // The retry asks again and, once it answers, the saved guide shows up
    const retry = [...page.querySelectorAll<HTMLElement>('#course-editor-panel-guide button')].find(
      button => button.textContent?.includes('Reintentar'),
    );
    retry?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(page.querySelector<HTMLInputElement>('app-mentor-editor input')?.value).toBe('Marta');
  });

  it('puts the way back to the course above the head, and the nodes link only on the nodes view', async () => {
    const page = await open(COURSE_SEED_ID);
    const bar = (): HTMLElement => page.querySelector<HTMLElement>('.editor-tabbar')!;
    const back = (): HTMLElement | null => page.querySelector<HTMLElement>('app-back-link');

    expect(bar().querySelector('[role="tablist"]')).not.toBeNull();
    expect(back()?.textContent).toContain('Volver al curso');
    expect(back()?.nextElementSibling?.classList.contains('editor-head')).toBe(true);
    expect(bar().textContent).toContain('Editar los nodos en la materia');
    expect(page.querySelector('.editor-head')?.textContent).not.toContain('Editar los nodos');

    page.querySelectorAll<HTMLElement>('[role="tab"]')[1].click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(back()?.textContent).toContain('Volver al curso');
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

  it.each([
    [401, 'sesión'],
    [403, 'profesor a cargo'],
    [422, 'Revisá el nombre'],
    [429, 'demasiadas solicitudes'],
  ])(
    'explains an intercepted guide-save error %s and keeps the form recoverable',
    async (status, message) => {
      await open(COURSE_SEED_ID, '?tab=guia');
      mentors.save.mockReturnValueOnce(
        throwError(
          () =>
            new ApiError(
              {
                status: Number(status),
                type: 'about:blank',
                title: 'PRIVATE',
                detail: 'PRIVATE',
                instance: '/test',
                requestId: 'test-request',
              },
              null,
            ),
        ),
      );
      const page = harness.fixture.debugElement.query(By.directive(CourseEditorPageComponent))
        .componentInstance as CourseEditorPageComponent;
      page.saveMentor(SAVED);
      expect(page.mentorError()).toContain(String(message));
      expect(page.mentorError()).not.toContain('PRIVATE');
      expect(page.mentorSaving()).toBe(false);
    },
  );

  it('syncs the units with Courses on entering, like the course content', async () => {
    const page = await open(COURSE_SEED_ID);

    expect(page.querySelector('app-roadmap-course-status')).not.toBeNull();
    expect(page.textContent).not.toContain('Sincronizar');
  });

  it('opens the roadmaps tab on its route, marking it as the current one (T-57.3)', async () => {
    const page = await open(COURSE_SEED_ID, '/roadmaps');
    const tabs = [...page.querySelectorAll<HTMLElement>('[role="tab"]')];

    expect(tabs[2].textContent?.trim()).toBe('Mapas del curso');
    expect(tabs[2].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].getAttribute('aria-selected')).toBe('false');
    expect(page.querySelector('#course-editor-panel-roadmaps')?.textContent).toContain(
      'roadmaps view',
    );
    // Editing the nodes in the course belongs to the nodes view only
    expect(page.textContent).not.toContain('Editar los nodos en la materia');
  });

  it('moves between the nodes and the roadmaps tabs through their routes (T-57.3)', async () => {
    const page = await open(COURSE_SEED_ID);
    const router = TestBed.inject(Router);
    const tab = (i: number): HTMLElement => page.querySelectorAll<HTMLElement>('[role="tab"]')[i];

    tab(2).click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(router.url).toBe(`/teacher/course/${COURSE_SEED_ID}/roadmaps`);
    expect(page.textContent).toContain('roadmaps view');

    tab(0).click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(router.url).toBe(`/teacher/course/${COURSE_SEED_ID}/map`);
    expect(page.textContent).toContain('map view');
  });

  it('leaves the guide for the roadmaps tab without keeping ?tab=guia (T-57.3)', async () => {
    const page = await open(COURSE_SEED_ID, '?tab=guia');
    page.querySelectorAll<HTMLElement>('[role="tab"]')[2].click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(TestBed.inject(Router).url).toBe(`/teacher/course/${COURSE_SEED_ID}/roadmaps`);
    expect(page.querySelector('app-mentor-editor')).toBeNull();
  });

  it('opens the primary roadmap on the map without ?roadmap=', async () => {
    const page = await open(COURSE_SEED_ID, '/map');
    const store = TestBed.inject(RoadmapStore);

    expect(store.roadmapId()).toBeNull();
    expect(TestBed.inject(RoadmapSelection).selected()).toBeNull();
    expect(page.querySelector('.other-roadmap')).toBeNull();
  });

  it('opens the picked roadmap on the map with ?roadmap=, without syncing it with Courses', async () => {
    const port = TestBed.inject(RoadmapDataPort);
    const sync = vi.spyOn(port, 'syncSections');
    const page = await open(COURSE_SEED_ID, '/map?roadmap=r-2');
    await harness.fixture.whenStable();
    const store = TestBed.inject(RoadmapStore);

    expect(store.roadmapId()).toBe('r-2');
    expect(TestBed.inject(RoadmapSelection).selected()).toEqual({
      courseCohortId: COURSE_SEED_ID,
      roadmapId: 'r-2',
    });
    expect(page.querySelector('.other-roadmap')?.textContent).toContain(
      'Estás editando un roadmap que no es el principal',
    );
    expect(sync).not.toHaveBeenCalled();
  });

  it('goes back to the primary roadmap when the map loses ?roadmap=', async () => {
    await open(COURSE_SEED_ID, '/map?roadmap=r-2');
    await harness.navigateByUrl(`/teacher/course/${COURSE_SEED_ID}/map`);
    harness.detectChanges();

    expect(TestBed.inject(RoadmapStore).roadmapId()).toBeNull();
    expect(TestBed.inject(RoadmapSelection).selected()).toBeNull();
  });

  describe('a non-primary roadmap between the nodes and graph tabs (REPO-03)', () => {
    const tab = (page: HTMLElement, i: number): HTMLElement =>
      page.querySelectorAll<HTMLElement>('[role="tab"]')[i];

    async function click(page: HTMLElement, i: number): Promise<void> {
      tab(page, i).click();
      await harness.fixture.whenStable();
      harness.detectChanges();
    }

    it('keeps ?roadmap= from the nodes tab to the graph tab and back', async () => {
      const page = await open(COURSE_SEED_ID, '/map?roadmap=r2');
      const router = TestBed.inject(Router);
      const selection = TestBed.inject(RoadmapSelection);

      await click(page, 3);
      expect(router.url).toBe(`/teacher/course/${COURSE_SEED_ID}/graph?roadmap=r2`);
      expect(page.textContent).toContain('graph view');
      expect(TestBed.inject(RoadmapStore).roadmapId()).toBe('r2');
      expect(selection.selected()).toEqual({ courseCohortId: COURSE_SEED_ID, roadmapId: 'r2' });

      await click(page, 0);
      expect(router.url).toBe(`/teacher/course/${COURSE_SEED_ID}/map?roadmap=r2`);
      expect(page.textContent).toContain('map view');
      expect(selection.selected()).toEqual({ courseCohortId: COURSE_SEED_ID, roadmapId: 'r2' });
    });

    it('shows the non-primary roadmap callout on the graph tab too', async () => {
      const page = await open(COURSE_SEED_ID, '/graph?roadmap=r2');

      expect(page.querySelector('.other-roadmap')?.textContent).toContain(
        'Estás editando un roadmap que no es el principal',
      );
    });

    it('does not show the callout on the graph tab of the primary roadmap', async () => {
      const page = await open(COURSE_SEED_ID, '/graph');

      expect(page.querySelector('.other-roadmap')).toBeNull();
    });

    it('drops ?roadmap= on the roadmaps tab, from the nodes or the graph tab', async () => {
      const router = TestBed.inject(Router);
      const page = await open(COURSE_SEED_ID, '/graph?roadmap=r2');

      await click(page, 2);
      expect(router.url).toBe(`/teacher/course/${COURSE_SEED_ID}/roadmaps`);
      expect(page.querySelector('.other-roadmap')).toBeNull();
      expect(TestBed.inject(RoadmapSelection).selected()).toBeNull();

      await harness.navigateByUrl(`/teacher/course/${COURSE_SEED_ID}/map?roadmap=r2`);
      harness.detectChanges();
      await click(page, 2);
      expect(router.url).toBe(`/teacher/course/${COURSE_SEED_ID}/roadmaps`);
    });

    it('opens the primary roadmap on the graph tab when coming from the roadmaps tab', async () => {
      const page = await open(COURSE_SEED_ID, '/roadmaps?roadmap=r2');

      await click(page, 3);
      expect(TestBed.inject(Router).url).toBe(`/teacher/course/${COURSE_SEED_ID}/graph`);
    });
  });
});
