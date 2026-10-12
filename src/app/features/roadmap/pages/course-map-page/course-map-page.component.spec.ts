import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { signal } from '@angular/core';

import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { InMemoryRoadmapAdapter } from '../../data-access/roadmap/in-memory-roadmap.adapter';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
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
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: (k: string): string | null => (k === 'id' ? COURSE_SEED_ID : null) },
            },
          },
        },
      ],
    }).compileComponents();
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
    expect(component.counts().sections).toBeGreaterThan(0);
    expect(component.counts().nodes).toBeGreaterThan(0);
    expect(component.counts().edges).toBe(component.store.connections().length);
    expect(component.edges().length).toBeGreaterThan(0);
  });

  it('shows the toolbar with course name and node counts', async () => {
    const fixture = await create();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('🌍');
    expect(text).toContain('🎯');
    expect(text).toContain('+ Unidad');
  });

  it('creates a section from the dialog and selects it', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const before = component.sections().length;

    component.openNewSection();
    component.onSave({ title: 'Nueva unidad', description: '' });
    fixture.detectChanges();

    expect(component.sections().length).toBe(before + 1);
    expect(component.selected()?.kind).toBe('section');
  });

  it('creates a node inside a section with the chosen type', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const sectionId = component.sections()[0]?.id ?? '';
    const before = component.countsFor(sectionId).nodes;

    component.openNewNode(sectionId);
    expect(component.dlg()?.kind).toBe('node');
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

  it('removes the selected node and moves sections', async () => {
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
    expect(component.sections().map(s => s.id)).not.toEqual(orderBefore);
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

  it('shows the unlock rules form for a selected node and redraws the edges on save', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const ids = component.sections().flatMap(s => s.activities.map(a => a.id));
    const [a, b, target] = ids.slice(-3);

    component.select(target);
    fixture.detectChanges();
    expect(root.querySelector('app-unlock-rules-form')).not.toBeNull();

    component.saveRules(target, { mode: 'OR', prerequisiteNodeIds: [a, b] });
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
    expect(component.savingRules()).toBe(false);
    expect(component.rulesError()).toBeNull();
  });

  it('shows the cycle rejection in the form and keeps the edges', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const ids = component.sections().flatMap(s => s.activities.map(a => a.id));
    const [a, b] = ids.slice(-2);
    component.saveRules(b, { mode: 'AND', prerequisiteNodeIds: [a] });
    const before = component.store.connections();

    component.select(a);
    component.saveRules(a, { mode: 'AND', prerequisiteNodeIds: [b] });
    fixture.detectChanges();

    expect(component.rulesError()).toContain('ciclo');
    expect(component.store.connections()).toEqual(before);
    expect(root.querySelector('app-unlock-rules-form [role=alert]')).not.toBeNull();
  });

  it('does not show the rules form for a section', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;

    component.select(component.sections()[0]?.id ?? '');
    fixture.detectChanges();

    expect(component.selectedActivity()).toBeNull();
    expect(root.querySelector('app-unlock-rules-form')).toBeNull();
  });
});
