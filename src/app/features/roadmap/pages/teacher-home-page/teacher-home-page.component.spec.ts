import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router, RouterLink } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TeacherHomePageComponent } from './teacher-home-page.component';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { InMemoryRoadmapAdapter } from '../../data-access/roadmap/in-memory-roadmap.adapter';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';

describe('TeacherHomePageComponent (courses in nodes)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  async function create(): Promise<ComponentFixture<TeacherHomePageComponent>> {
    await TestBed.configureTestingModule({
      imports: [TeacherHomePageComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(TeacherHomePageComponent);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<TeacherHomePageComponent>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function links(fixture: ComponentFixture<TeacherHomePageComponent>): (string | undefined)[] {
    return fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .map(el => el.injector.get(RouterLink).urlTree?.toString());
  }

  it('lists the courses with the real number of units and nodes', async () => {
    const fixture = await create();
    const seed = fixture.componentInstance.store.courses()[0];

    expect(seed.courseCohortId).toBe(COURSE_SEED_ID);
    expect(seed.sections).toBeGreaterThan(0);
    expect(text(fixture)).toContain(seed.name);
    expect(text(fixture)).toContain(`${seed.sections} unidades`);
  });

  it('links the editor and the map with the courseCohortId', async () => {
    const fixture = await create();

    expect(links(fixture)).toContain(`/roadmap/teacher/build/${COURSE_SEED_ID}`);
    expect(links(fixture)).toContain(`/roadmap/teacher/map/${COURSE_SEED_ID}`);
  });

  it('creates a course and opens its editor', async () => {
    const fixture = await create();
    const router = TestBed.inject(Router);

    fixture.componentInstance.create('Álgebra');
    fixture.componentInstance.create('   ');
    await fixture.whenStable();
    fixture.detectChanges();

    const created = fixture.componentInstance.store.courses().find(c => c.name === 'Álgebra');
    expect(created).toBeTruthy();
    expect(fixture.componentInstance.store.courses().filter(c => !c.name.trim())).toEqual([]);
    expect(router.url).toBe(`/roadmap/teacher/build/${created?.courseCohortId}`);
    expect(text(fixture)).toContain('Álgebra');
  });

  it('removes a course from the list', async () => {
    const fixture = await create();
    const store = fixture.componentInstance.store;
    store.createCourse('Álgebra');
    const created = store.courses().find(c => c.name === 'Álgebra')!;

    store.removeCourse(created.courseCohortId);
    fixture.detectChanges();

    expect(store.courses().some(c => c.courseCohortId === created.courseCohortId)).toBe(false);
    expect(text(fixture)).not.toContain('Álgebra');
  });
});
