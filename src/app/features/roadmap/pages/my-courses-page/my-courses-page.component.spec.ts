import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, RouterLink } from '@angular/router';

import { firstValueFrom, map, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { InMemoryRoadmapAdapter } from '../../data-access/roadmap/in-memory-roadmap.adapter';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { MyCoursesPageComponent } from './my-courses-page.component';
import { MyCohortSummary } from '../../../courses/data-access/course-cohort.models';
import { LoggerService } from '../../../../core/logger/logger.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { CoursesService } from '../../../courses/data-access/courses.service';

/**
 * The real service reads GET /course/course-cohorts/me over HTTP; these tests have no backend.
 * This double mirrors port.listCourses() as if the student were in every course Roadmap's
 * mock already knows, which is enough to exercise MyCoursesPageComponent.courses().
 */
function fakeCoursesService(port: RoadmapDataPort): Pick<CoursesService, 'getMyCohorts'> {
  return {
    getMyCohorts: () =>
      port.listCourses().pipe(
        map(courses =>
          courses.map((course): MyCohortSummary => ({
            id: course.courseCohortId,
            courseBaseName: course.name,
            status: 'ACTIVE',
            startDate: '2026-01-01',
            endDate: '2026-12-31',
          })),
        ),
      ),
  };
}

describe('MyCoursesPageComponent (courses in nodes)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  async function configure(): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [MyCoursesPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        { provide: CoursesService, useFactory: fakeCoursesService, deps: [RoadmapDataPort] },
      ],
    }).compileComponents();
  }

  function render(): ComponentFixture<MyCoursesPageComponent> {
    const fixture = TestBed.createComponent(MyCoursesPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  async function create(): Promise<ComponentFixture<MyCoursesPageComponent>> {
    await configure();
    return render();
  }

  function text(fixture: ComponentFixture<MyCoursesPageComponent>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('lists the courses with their units and nodes, and links them with the courseCohortId', async () => {
    const fixture = await create();
    const links = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .map(el => el.injector.get(RouterLink).urlTree?.toString());

    expect(text(fixture)).toContain('unidades');
    expect(text(fixture)).toContain('nodos');
    expect(links).toContain(`/roadmap/play/${COURSE_SEED_ID}`);
    expect(links).toContain(`/marketplace/course/${COURSE_SEED_ID}`);
    expect(links).toContain(`/ranking/${COURSE_SEED_ID}`);
    expect(text(fixture)).toContain('Abrir vitrina');
    expect(text(fixture)).toContain('Ranking');
  });

  it('shows what the teacher built in a new course', async () => {
    await configure();
    const port = TestBed.inject(RoadmapDataPort);
    const course = await firstValueFrom(port.createCourse('Álgebra'));
    await firstValueFrom(port.addSection(course.courseCohortId, { name: 'Intro', xpThreshold: 0 }));

    const fixture = render();

    const listed = fixture.componentInstance
      .courses()
      .find(c => c.courseCohortId === course.courseCohortId);
    expect(listed).toMatchObject({ name: 'Álgebra', sections: 1, nodes: 0 });
    expect(text(fixture)).toContain('Álgebra');
    expect(text(fixture)).toContain('1 unidad');
  });
});

describe('MyCoursesPageComponent (loading states)', () => {
  let getMyCohorts: ReturnType<typeof vi.fn>;
  const logger = { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() };

  async function create(): Promise<ComponentFixture<MyCoursesPageComponent>> {
    await TestBed.configureTestingModule({
      imports: [MyCoursesPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        { provide: CoursesService, useValue: { getMyCohorts } },
        { provide: LoggerService, useValue: logger },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(MyCoursesPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<MyCoursesPageComponent>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('asks Cursos for the active cohorts of the user', async () => {
    getMyCohorts = vi.fn(() => of([]));

    await create();

    expect(getMyCohorts).toHaveBeenCalledWith('ACTIVE');
  });

  it('shows an error state with a retry, not "no classes", when the request fails', async () => {
    getMyCohorts = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 503 })));

    const fixture = await create();

    expect(fixture.componentInstance.loadState()).toBe('error');
    expect(text(fixture)).toContain('No pudimos cargar tus clases');
    expect(text(fixture)).not.toContain('Aún no hay clases disponibles');

    getMyCohorts.mockReturnValue(of([]));
    const retry = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    ).find(button => button.textContent?.includes('Reintentar'));
    retry?.click();
    fixture.detectChanges();

    expect(getMyCohorts).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.loadState()).toBe('ready');
    expect(text(fixture)).toContain('Aún no hay clases disponibles');
  });

  it('keeps the empty state when the user really has no cohorts', async () => {
    getMyCohorts = vi.fn(() => of([]));

    const fixture = await create();

    expect(fixture.componentInstance.loadState()).toBe('ready');
    expect(text(fixture)).toContain('Aún no hay clases disponibles');
  });

  it('lists a student cohort, which comes without settings, by its course name and links its vitrina', async () => {
    getMyCohorts = vi.fn(() =>
      of<MyCohortSummary[]>([
        {
          id: 'cohort-without-roadmap',
          courseBaseName: 'Programación IV',
          status: 'ACTIVE',
          startDate: '2026-03-01',
          endDate: '2026-07-31',
        },
      ]),
    );

    const fixture = await create();
    const links = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .map(el => el.injector.get(RouterLink).urlTree?.toString());

    expect(text(fixture)).toContain('Programación IV');
    expect(links).toContain('/marketplace/course/cohort-without-roadmap');
  });

  it('logs the HTTP status of a ProblemDetails error', async () => {
    logger.error.mockReset();
    getMyCohorts = vi.fn(() =>
      throwError(
        () =>
          new ApiError(
            {
              type: 'about:blank',
              title: 'Forbidden',
              status: 403,
              detail: '',
              instance: '',
              requestId: 'r-1',
            },
            null,
          ),
      ),
    );

    const fixture = await create();

    expect(fixture.componentInstance.loadState()).toBe('error');
    expect(logger.error).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ status: 403 }),
    );
  });
});
