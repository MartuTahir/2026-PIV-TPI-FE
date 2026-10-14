import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { signal } from '@angular/core';

import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { InMemoryRoadmapAdapter } from '../../data-access/roadmap/in-memory-roadmap.adapter';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { SyncChannelService } from '../../data-access/roadmap/sync-channel.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { emptyChallengePoolCatalog } from '../../data-access/challenge-pool/challenge-pool.models';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import { CourseMapPageComponent } from './course-map-page.component';

describe('CourseMapPageComponent (teacher map in nodes)', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
  });

  async function create(): Promise<ComponentFixture<CourseMapPageComponent>> {
    await TestBed.configureTestingModule({
      imports: [CourseMapPageComponent],
      providers: [
        provideRouter([]),
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        provideSpanishI18n(),
        {
          provide: ChallengePoolStore,
          useValue: { catalog: signal(emptyChallengePoolCatalog()), reload: (): void => undefined },
        },
      ],
    }).compileComponents();
    // The editor page around the map opens the course and reads its Courses materials.
    const store = TestBed.inject(RoadmapStore);
    store.open(COURSE_SEED_ID);
    store.loadMaterials();
    const fixture = TestBed.createComponent(CourseMapPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('draws the course, its sections and their nodes with prerequisite edges', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;

    expect(component.store.courseCohortId()).toBe(COURSE_SEED_ID);
    const kinds = component.nodes().map(n => n.kind);
    expect(kinds[0]).toBe('course');
    expect(kinds).toContain('section');
    expect(kinds).toContain('node');
    expect(component.edges().length).toBeGreaterThan(0);
  });

  it('leaves the units to Courses: none is created, edited or removed from the map (T-37.1)', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const sectionId = component.sections()[0]?.id ?? '';

    expect(root.textContent).not.toContain('+ Unidad');
    component.select(sectionId);
    fixture.detectChanges();

    const labels = Array.from(root.querySelectorAll('.side-actions generic-button')).map(
      b => b.textContent?.trim() ?? '',
    );
    expect(labels.some(l => l.includes('Editar') || l.includes('Borrar'))).toBe(false);
    expect(labels.some(l => l.includes('Subir') || l.includes('Bajar'))).toBe(false);
    expect(root.textContent).toContain('Las unidades se gestionan en Materias');
    expect('openNewSection' in component).toBe(false);
  });

  it('creates a node inside a section with the chosen type', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const sectionId = component.sections()[0]?.id ?? '';
    const before = component.countsFor(sectionId).nodes;

    component.openNewNode(sectionId);
    component.onSave({
      title: 'Quiz',
      description: '',
      nodeType: 'theoretical-challenge',
      url: '',
    });
    fixture.detectChanges();

    expect(component.countsFor(sectionId).nodes).toBe(before + 1);
    const created = component.store.sectionById(sectionId)?.activities.at(-1);
    expect(created?.type).toBe('theoretical-challenge');
  });

  it('edits a node keeping its type when the dialog omits it', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const section = component.sections()[0];
    const sectionId = section?.id ?? '';
    const activity = section?.activities[0];
    if (!activity) throw new Error('seed section without activities');

    component.select(activity.id);
    component.openEdit();
    expect(component.dlg()?.nodeType).toBe(activity.type);
    component.onSave({ title: 'Renamed', description: '' });
    fixture.detectChanges();

    const saved = component.store
      .sectionById(sectionId)
      ?.activities.find(a => a.id === activity.id);
    expect(saved?.name).toBe('Renamed');
    expect(saved?.type).toBe(activity.type);
  });

  it('links a Courses material to a reading node and preloads it on reopen (T-04.3)', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const section = component.sections().find(s => s.activities.some(a => a.type === 'theory'));
    const reading = section?.activities.find(a => a.type === 'theory');
    if (!section || !reading) throw new Error('seed course without a reading node');
    const material = component.store.materialChoicesOf(section.id).materials[0];

    component.select(reading.id);
    component.openEdit();
    component.onSave({ title: reading.name, description: '', contentId: material.contentId });
    fixture.detectChanges();
    component.select(reading.id);
    component.openEdit();

    expect(component.dlg()?.contentId).toBe(material.contentId);
  });

  it('removes the selected node, and moving a selected unit changes nothing', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const sectionId = component.sections()[0]?.id ?? '';
    const activity = component.store.sectionById(sectionId)?.activities[0];
    if (!activity) throw new Error('seed section without activities');
    const before = component.countsFor(sectionId).nodes;

    component.select(activity.id);
    component.removeSelected();
    fixture.detectChanges();
    expect(component.countsFor(sectionId).nodes).toBe(before - 1);

    const orderBefore = component.sections().map(s => s.id);
    const last = component.sections().at(-1);
    if (!last) throw new Error('seed without sections');
    component.select(last.id);
    component.moveSelected(-1);
    fixture.detectChanges();
    expect(component.sections().map(s => s.id)).toEqual(orderBefore);
  });

  it('collapses a section hiding its nodes', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const sectionId = component.sections()[0]?.id ?? '';
    const total = component.nodes().length;

    component.toggleCollapse(sectionId);
    fixture.detectChanges();

    expect(component.isCollapsed(sectionId)).toBe(true);
    expect(component.nodes().length).toBeLessThan(total);
    expect(component.hiddenCount(sectionId)).toBeGreaterThan(0);
  });

  it('opens the rules of a selected node in the shared editor and redraws the edges on save', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const ids = component.sections().flatMap(s => s.activities.map(a => a.id));
    const [a, b, target] = ids.slice(-3);

    component.select(target);
    fixture.detectChanges();
    const rulesButton = Array.from(
      root.querySelectorAll<HTMLElement>('.side-actions generic-button'),
    ).find(button => button.textContent?.includes('Reglas'));
    rulesButton?.click();
    fixture.detectChanges();
    expect(root.querySelector('app-rules-wizard')).not.toBeNull();

    component.onRulesSave(target, { mode: 'OR', prerequisiteIds: [a, b] });
    fixture.detectChanges();

    const incoming = component.store
      .connections()
      .filter(c => c.nodeDestinationId === target)
      .map(c => c.nodeOriginId);
    expect(incoming.sort()).toEqual([a, b].sort());
    expect(component.selectedActivity()?.prerequisiteMode).toBe('OR');
    // Hierarchy links (one per section and node) + one line per prerequisite edge.
    expect(component.edges().length).toBe(
      component.nodes().length - 1 + component.store.connections().length,
    );
    expect(component.rulesNodeId()).toBeNull();
  });

  it('keeps the rules editor open and the edges when the save closes a cycle', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const ids = component.sections().flatMap(s => s.activities.map(a => a.id));
    const [a, b] = ids.slice(-2);
    component.onRulesSave(b, { mode: 'AND', prerequisiteIds: [a] });
    const before = component.store.connections();

    component.openRules(a);
    component.onRulesSave(a, { mode: 'AND', prerequisiteIds: [b] });
    fixture.detectChanges();

    expect(component.rulesNodeId()).toBe(a);
    expect(component.store.connections()).toEqual(before);
  });

  it('offers no rules for a section', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;

    component.select(component.sections()[0]?.id ?? '');
    fixture.detectChanges();

    const labels = Array.from(root.querySelectorAll('.side-actions generic-button')).map(
      button => button.textContent ?? '',
    );
    expect(labels.some(label => label.includes('Reglas'))).toBe(false);
  });

  it('marks as visited and passed the nodes the backend reports as completed', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const nodeId = component.sections()[0].activities[0].id;
    vi.spyOn(TestBed.inject(RoadmapDataPort), 'getProgress').mockReturnValue(
      of({
        studentId: 'stu-demo',
        courseCohortId: COURSE_SEED_ID,
        xpTotal: 0,
        currentLives: 3,
        nodes: [{ nodeId, status: 'completed' as const }],
      }),
    );

    component.store.refreshProgress();
    TestBed.tick();

    expect(component.visitedIds()).toContain(nodeId);
    expect(component.passedIds()).toContain(nodeId);
  });

  it('refreshes progress when a roadmap_updated broadcast arrives', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const refresh = vi.spyOn(component.store, 'refreshProgress');

    TestBed.inject(SyncChannelService).broadcast({ type: 'roadmap_updated' });

    expect(refresh).toHaveBeenCalled();
  });
});
