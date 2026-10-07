import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, RouterLink } from '@angular/router';

import { Observable, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { InMemoryRoadmapAdapter } from '../../data-access/roadmap/in-memory-roadmap.adapter';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import type { CourseMaterials } from '../../data-access/roadmap/roadmap.models';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { MaterialsPageComponent } from './materials-page.component';

const COURSE_ID = 'course-1';

const MATERIALS: CourseMaterials = {
  courseCohortId: COURSE_ID,
  units: [
    {
      sectionId: 's-2',
      name: 'Unidad 2',
      materials: [
        { nodeId: 'n-4', contentId: 'c-4', status: 'locked' },
        { nodeId: 'n-5', contentId: 'c-5', status: 'not-available' },
      ],
    },
    {
      sectionId: 's-1',
      name: 'Unidad 1',
      materials: [
        {
          nodeId: 'n-1',
          contentId: 'c-1',
          status: 'published',
          title: 'Guía de la unidad',
          type: 'FILE',
          accessUrl: 'https://files.example/guide',
        },
        {
          nodeId: 'n-2',
          contentId: 'c-2',
          status: 'draft',
          title: 'Apunte en borrador',
          type: 'NEW_COURSES_TYPE',
        },
      ],
    },
  ],
};

/** Same shape as the adapter's `RoadmapApiError`: an Error with the HTTP status and problem code. */
class ProblemError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`problem ${code}`);
  }
}

describe('MaterialsPageComponent', () => {
  let getUnitMaterials: ReturnType<typeof vi.fn<(id: string) => Observable<CourseMaterials>>>;

  beforeEach(() => {
    getUnitMaterials = vi.fn((): Observable<CourseMaterials> => of(MATERIALS));
  });

  /** `courseId: null` leaves the route param unset; `settle: false` keeps a pending request pending. */
  async function create(
    courseId: string | null = COURSE_ID,
    settle = true,
  ): Promise<ComponentFixture<MaterialsPageComponent>> {
    await TestBed.configureTestingModule({
      imports: [MaterialsPageComponent],
      providers: [provideRouter([]), { provide: RoadmapDataPort, useValue: { getUnitMaterials } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(MaterialsPageComponent);
    if (courseId !== null) fixture.componentRef.setInput('id', courseId);
    fixture.detectChanges();
    if (settle) await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function el(fixture: ComponentFixture<MaterialsPageComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(fixture: ComponentFixture<MaterialsPageComponent>): string {
    return el(fixture).textContent ?? '';
  }

  it('asks the port for the materials of the course in the route', async () => {
    await create();

    expect(getUnitMaterials).toHaveBeenCalledWith(COURSE_ID);
  });

  it('shows a spinner while the materials load', async () => {
    getUnitMaterials.mockReturnValue(new Subject<CourseMaterials>());

    const fixture = await create(COURSE_ID, false);

    expect(el(fixture).querySelector('generic-spinner')).not.toBeNull();
    expect(el(fixture).querySelector('ul')).toBeNull();
  });

  it('shows an empty state with a link back when there is no course id, without calling the port', async () => {
    const fixture = await create(null);

    expect(getUnitMaterials).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('No elegiste un curso');
    const links = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .map(link => link.injector.get(RouterLink).urlTree?.toString());
    expect(links).toContain('/roadmap/student');
  });

  it('links back to the 3D world of the course', async () => {
    const fixture = await create();

    const links = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .map(link => link.injector.get(RouterLink).urlTree?.toString());
    expect(links).toContain(`/roadmap/student/course/${COURSE_ID}`);
  });

  it('shows a load error with a retry that asks again', async () => {
    getUnitMaterials.mockReturnValueOnce(throwError(() => new ProblemError(503, 'unknown')));
    const fixture = await create();

    expect(text(fixture)).toContain('No pudimos cargar el material');
    expect(text(fixture)).not.toContain('No estás inscripto');
    const retry = el(fixture).querySelector<HTMLElement>('generic-button[action]');
    expect(retry?.textContent).toContain('Reintentar');

    retry?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(getUnitMaterials).toHaveBeenCalledTimes(2);
    expect(text(fixture)).toContain('Guía de la unidad');
  });

  it('shows the specific message when the student is not enrolled (403 student.not-enrolled)', async () => {
    getUnitMaterials.mockReturnValue(
      throwError(() => new ProblemError(403, 'student.not-enrolled')),
    );

    const fixture = await create();

    expect(text(fixture)).toContain('No estás inscripto en este curso');
    expect(text(fixture)).not.toContain('No pudimos cargar el material');
  });

  it('shows an empty state when the course has no units', async () => {
    getUnitMaterials.mockReturnValue(of({ courseCohortId: COURSE_ID, units: [] }));

    const fixture = await create();

    expect(text(fixture)).toContain('Este curso todavía no tiene material');
  });

  it('shows an empty state when every unit has no materials', async () => {
    getUnitMaterials.mockReturnValue(
      of({
        courseCohortId: COURSE_ID,
        units: [{ sectionId: 's-1', name: 'Unidad 1', materials: [] }],
      }),
    );

    const fixture = await create();

    expect(text(fixture)).toContain('Este curso todavía no tiene material');
  });

  it('groups the materials by unit, in the backend order, with the unit name as heading', async () => {
    const fixture = await create();

    const headings = Array.from(el(fixture).querySelectorAll('h2')).map(h => h.textContent?.trim());
    expect(headings).toEqual(['Unidad 2', 'Unidad 1']);
    const lists = el(fixture).querySelectorAll('section ul');
    expect(lists).toHaveLength(2);
    expect(lists[0].querySelectorAll('li')).toHaveLength(2);
    expect(lists[1].querySelectorAll('li')).toHaveLength(2);
  });

  it('shows a published material with its title, type and a single disabled "Abrir" action', async () => {
    const fixture = await create();

    const published = el(fixture).querySelectorAll('section')[1].querySelectorAll('li')[0];
    expect(published.textContent).toContain('Guía de la unidad');
    expect(published.textContent).toContain('Archivo');
    expect(published.textContent).toContain('Disponible');
    const open = published.querySelectorAll('generic-button');
    expect(open).toHaveLength(1);
    expect(open[0].textContent).toContain('Abrir');
    expect(open[0].getAttribute('aria-label')).toBe('Abrir Guía de la unidad');
  });

  it('shows a draft with title, type and the written draft notice, without "Abrir"', async () => {
    const fixture = await create();

    const draft = el(fixture).querySelectorAll('section')[1].querySelectorAll('li')[1];
    expect(draft.textContent).toContain('Apunte en borrador');
    expect(draft.textContent).toContain('En borrador, aún no disponible');
    expect(draft.querySelector('generic-button')).toBeNull();
  });

  it('labels an unknown material type generically instead of breaking', async () => {
    const fixture = await create();

    const draft = el(fixture).querySelectorAll('section')[1].querySelectorAll('li')[1];
    expect(draft.querySelector('small')?.textContent?.trim()).toBe('Material');
  });

  it('shows a not-available material as such, with no title and no type', async () => {
    const fixture = await create();

    const item = el(fixture).querySelectorAll('section')[0].querySelectorAll('li')[1];
    expect(item.textContent).toContain('Material no disponible por ahora');
    expect(item.querySelector('strong')).toBeNull();
    expect(item.querySelector('small')).toBeNull();
    expect(item.querySelector('generic-button')).toBeNull();
  });

  it('shows a locked material with the written requirement and no title nor type', async () => {
    const fixture = await create();

    const item = el(fixture).querySelectorAll('section')[0].querySelectorAll('li')[0];
    expect(item.textContent).toContain('Bloqueado: completá los requisitos de la unidad');
    expect(item.querySelector('strong')).toBeNull();
    expect(item.querySelector('small')).toBeNull();
    expect(item.querySelector('generic-button')).toBeNull();
  });

  it('treats a material with an unknown status as not available', async () => {
    getUnitMaterials.mockReturnValue(
      of({
        courseCohortId: COURSE_ID,
        units: [
          {
            sectionId: 's-1',
            name: 'Unidad 1',
            // The mapper already degrades unknown statuses; the page must not break on one either.
            materials: [{ nodeId: 'n-1', contentId: 'c-1', status: 'archived' as never }],
          },
        ],
      }),
    );

    const fixture = await create();

    const item = el(fixture).querySelector('section li');
    expect(item?.textContent).toContain('Material no disponible por ahora');
    expect(item?.querySelector('strong')).toBeNull();
  });

  it('renders the example data of the in-memory adapter with all four states', async () => {
    await TestBed.configureTestingModule({
      imports: [MaterialsPageComponent],
      providers: [
        provideRouter([]),
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(MaterialsPageComponent);
    fixture.componentRef.setInput('id', COURSE_SEED_ID);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text(fixture)).toContain('Disponible');
    expect(text(fixture)).toContain('En borrador, aún no disponible');
    expect(text(fixture)).toContain('Material no disponible por ahora');
    expect(text(fixture)).toContain('Bloqueado: completá los requisitos de la unidad');
  });
});
