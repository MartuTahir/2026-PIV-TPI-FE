import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, RouterLink } from '@angular/router';

import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { InMemoryRoadmapAdapter } from '../../data-access/roadmap/in-memory-roadmap.adapter';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { MyCoursesPageComponent } from './my-courses-page.component';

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
        provideRouter([]),
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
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
    expect(text(fixture)).toContain('Abrir vitrina');
  });

  it('shows what the teacher built in a new course', async () => {
    await configure();
    const port = TestBed.inject(RoadmapDataPort);
    const course = await firstValueFrom(port.createCourse('Álgebra'));
    await firstValueFrom(port.addSection(course.courseCohortId, { name: 'Intro', xpThreshold: 0 }));

    const fixture = render();

    const listed = fixture.componentInstance.store
      .courses()
      .find(c => c.courseCohortId === course.courseCohortId);
    expect(listed).toMatchObject({ name: 'Álgebra', sections: 1, nodes: 0 });
    expect(text(fixture)).toContain('Álgebra');
    expect(text(fixture)).toContain('1 unidad');
  });
});
