import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router, RouterLink } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { provideRoadmapEditorTesting } from '../../embeds/roadmap-editor.testing';
import { CourseEditorPageComponent } from './course-editor-page.component';

@Component({ selector: 'app-map-view-stub', template: 'map view' })
class MapViewStub {}

/** Courses stub: the roadmap header must show the course name, which only Courses knows. */
const coursesWithName = {
  getCohortById: (id: string) =>
    of({ id, courseBaseName: 'Programación IV', status: 'ACTIVE', startDate: '', endDate: '' }),
};

describe('CourseEditorPageComponent (map of the course roadmap)', () => {
  let harness: RouterTestingHarness;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRoadmapEditorTesting(),
        { provide: CoursesService, useValue: coursesWithName },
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
  });

  async function open(courseId: string): Promise<HTMLElement> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/teacher/course/${courseId}`);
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
    // The header shows the course name from Courses, not the course id the roadmap contract carries.
    expect(page.textContent).toContain('Programación IV');
    expect(page.textContent).not.toContain(COURSE_SEED_ID);
    expect(page.textContent).toContain(`🌍 ${store.sections().length} unidades`);
    expect(page.textContent).toContain('map view');
  });

  it('falls back to the roadmap name while Courses does not answer', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRoadmapEditorTesting(),
        {
          provide: CoursesService,
          useValue: { getCohortById: () => throwError(() => new Error('courses down')) },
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

    const page = await open(COURSE_SEED_ID);
    const store = TestBed.inject(RoadmapStore);
    expect(page.textContent).toContain(store.roadmap()?.name ?? 'no roadmap');
    expect(page.textContent).not.toContain('Programación IV');
  });

  it('has no list tab: the nodes are edited in the course, where it leads back', async () => {
    const page = await open(COURSE_SEED_ID);
    const links = harness.fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .map(el => el.injector.get(RouterLink).urlTree?.toString());

    expect(page.querySelector('[role="tab"]')).toBeNull();
    expect(page.textContent).toContain('Volver a la materia');
    expect(page.textContent).toContain('Editar los nodos en la materia');
    expect(links).toContain(`/courses/${COURSE_SEED_ID}/general`);
  });

  it('syncs the units with Courses on entering, like the course content', async () => {
    const page = await open(COURSE_SEED_ID);

    expect(page.querySelector('app-roadmap-course-status')).not.toBeNull();
    expect(page.textContent).not.toContain('Sincronizar');
  });
});
