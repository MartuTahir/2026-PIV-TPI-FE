import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import type { Signal, WritableSignal } from '@angular/core';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorldsPageComponent } from './worlds-page.component';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { InMemoryRoadmapAdapter } from '../../data-access/roadmap/in-memory-roadmap.adapter';
import { Archipelago3dService } from '../../engine/archipelago-3d.service';
import { SyncChannelService } from '../../data-access/roadmap/sync-channel.service';

/** Members the component keeps `protected`, seen from the test. */
interface WorldsInternals {
  store: WorldsPageComponent['store'];
  mode: Signal<'3d' | '2.5d'>;
  hoveredId: WritableSignal<string | null>;
  hoverPos: WritableSignal<{ x: number; y: number }>;
  complete(sectionId: string): boolean;
}

describe('WorldsComponent (island map)', () => {
  const mock3d = {
    init: vi.fn(),
    sailToward: vi.fn(),
    sailYDock: vi.fn(),
    isDockedIn: vi.fn().mockReturnValue(true),
    getIsNavigating: vi.fn().mockReturnValue(false),
    updateSections: vi.fn(),
    resize: vi.fn(),
    destroy: vi.fn(),
  };

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });
  afterEach(() => localStorage.clear());

  // Course id in the simulated route; a test can change it before the page is created.
  let routeCourseId = COURSE_SEED_ID;

  async function create(
    modeInitial?: '3d' | '2.5d',
    beforeCreate: () => void = () => undefined,
  ): Promise<ComponentFixture<WorldsPageComponent>> {
    routeCourseId = COURSE_SEED_ID;
    if (modeInitial) {
      localStorage.setItem('educa_islands_mode', modeInitial);
    }
    await TestBed.configureTestingModule({
      imports: [WorldsPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        { provide: Archipelago3dService, useValue: mock3d },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (k: string): string | null => (k === 'id' ? routeCourseId : null),
              },
            },
          },
        },
      ],
    }).compileComponents();
    beforeCreate();
    const fixture = TestBed.createComponent(WorldsPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('pins the dark tokens on its own container, never on the document', async () => {
    const before = document.documentElement.dataset['theme'];
    const fixture = await create('2.5d');
    const root = fixture.debugElement.query(By.css('.worlds')).nativeElement as HTMLElement;

    expect(root.dataset['theme']).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe(before);
  });

  it('leads back to Mis cursos in Courses, where the roadmap is entered from', async () => {
    const fixture = await create('2.5d');
    const back = fixture.debugElement.query(By.css('a.worlds-back')).nativeElement as HTMLElement;

    expect(back.getAttribute('href')).toBe('/courses');
    expect(back.textContent).toContain('Mis cursos');
  });

  it('draws one island per section of the seed course on the 2.5D Nautical Chart', async () => {
    const fixture = await create('2.5d');
    const comp = fixture.componentInstance as unknown as WorldsInternals;
    const islands = fixture.debugElement.queryAll(By.css('svg g[role="option"]'));
    expect(islands.length).toBeGreaterThan(0);
    expect(islands.length).toBe(comp.store.sections().length);
  });

  it('draws the islands of a course created in the node model (not in the legacy model)', async () => {
    const fixture = await create('2.5d', () => {
      const port = TestBed.inject(RoadmapDataPort);
      port.createCourse('Álgebra').subscribe(c => (routeCourseId = c.courseCohortId));
      port.addSection(routeCourseId, { name: 'Matrices', xpThreshold: 0 }).subscribe();
      port.addSection(routeCourseId, { name: 'Vectores', xpThreshold: 0 }).subscribe();
    });

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toContain('Archipiélago no encontrado');
    expect(text).toContain('Álgebra');
    expect(fixture.debugElement.queryAll(By.css('svg g[role="option"]'))).toHaveLength(2);
  });

  it('clicking an island shows its floating arcade card', async () => {
    const fixture = await create('2.5d');
    const comp = fixture.componentInstance as unknown as WorldsInternals;
    const islands = fixture.debugElement.queryAll(By.css('svg g[role="option"]'));
    (islands[1].nativeElement as HTMLElement).dispatchEvent(new MouseEvent('click'));
    fixture.detectChanges();
    const card = fixture.nativeElement as HTMLElement;
    expect(card.textContent).toContain(comp.store.sections()[1].name);
    expect(card.textContent).toContain('ENTRAR A LA ISLA');
    expect(card.textContent).toContain('ZARPAR');
  });

  it('allows toggling between the 3D Diorama and Nautical Chart modes', async () => {
    const fixture = await create('2.5d');
    const comp = fixture.componentInstance as unknown as WorldsInternals;
    expect(comp.mode()).toBe('2.5d');

    // Switch to 3D
    const btn3d = fixture.debugElement.query(By.css('button[title*="3D"]'));
    expect(btn3d).toBeTruthy();
    (btn3d.nativeElement as HTMLElement).click();
    fixture.detectChanges();

    expect(comp.mode()).toBe('3d');
    expect(localStorage.getItem('educa_islands_mode')).toBe('3d');

    // Switch back to 2.5D
    const btn2d = fixture.debugElement.query(By.css('button[title*="Carta"]'));
    expect(btn2d).toBeTruthy();
    (btn2d.nativeElement as HTMLElement).click();
    fixture.detectChanges();

    expect(comp.mode()).toBe('2.5d');
    expect(localStorage.getItem('educa_islands_mode')).toBe('2.5d');
  });

  it('in 3D mode it initializes the Three.js service and the canvas', async () => {
    const fixture = await create('3d');
    const canvas = fixture.debugElement.query(By.css('canvas'));
    expect(canvas).toBeTruthy();
    expect(mock3d.init).toHaveBeenCalled();
  });

  it('in 3D mode it shows the floating card when hovering over an island', async () => {
    const fixture = await create('3d');
    const comp = fixture.componentInstance as unknown as WorldsInternals;
    const sectionSeed = comp.store.sections()[0];
    expect(sectionSeed).toBeTruthy();

    comp.hoveredId.set(sectionSeed.id);
    comp.hoverPos.set({ x: 300, y: 300 });
    fixture.detectChanges();

    const tooltip = (fixture.nativeElement as HTMLElement).querySelector('.hover-card');
    expect(tooltip).toBeTruthy();
    expect(tooltip?.textContent).toContain(sectionSeed.name);
    expect(tooltip?.textContent).toContain('torres');
    expect(tooltip?.textContent).toContain('Clic para navegar y atracar');
  });

  it('updates the sections live when receiving the course_updated event', async () => {
    const fixture = await create('3d');
    const syncChannel = TestBed.inject(SyncChannelService);
    syncChannel.broadcast({ type: 'course_updated', courseId: COURSE_SEED_ID });
    fixture.detectChanges();

    expect(mock3d.updateSections).toHaveBeenCalled();
    const toast = (fixture.nativeElement as HTMLElement).querySelector('.toast');
    expect(toast?.textContent).toContain('Archipiélago actualizado');
  });

  it('an island is complete only with its chests read and its towers passed', async () => {
    const fixture = await create('2.5d');
    const comp = fixture.componentInstance as unknown as WorldsInternals;
    const section = comp.store.sections()[0];
    const chests = section.activities.filter(a => a.type === 'theory').map(a => a.id);
    const towers = section.activities.filter(a => a.type !== 'theory').map(a => a.id);
    const key = `educa.visited.${COURSE_SEED_ID}`;

    localStorage.setItem(key, JSON.stringify({ v: chests, p: [] }));
    expect(comp.complete(section.id)).toBe(false);

    localStorage.setItem(key, JSON.stringify({ v: chests, p: towers }));
    expect(comp.complete(section.id)).toBe(true);
  });

  it('rebuilds the 3D islands only when the progress changes what they show', async () => {
    const fixture = await create('3d');
    const comp = fixture.componentInstance as unknown as WorldsInternals;
    TestBed.tick();
    // The progress that arrives with the course is already drawn by init(): no rebuild.
    expect(mock3d.updateSections).not.toHaveBeenCalled();

    const chestId = comp.store
      .sections()
      .flatMap(s => s.activities)
      .find(a => a.type === 'theory')!.id;
    comp.store.markContentRead(chestId);
    TestBed.tick();
    expect(mock3d.updateSections).toHaveBeenCalledTimes(1);

    // Reading the same chest again refetches the progress, but no island changes.
    comp.store.markContentRead(chestId);
    TestBed.tick();
    expect(mock3d.updateSections).toHaveBeenCalledTimes(1);
  });
});
