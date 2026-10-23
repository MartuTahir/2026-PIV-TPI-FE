import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signal } from '@angular/core';
import { Observable, map, of, throwError } from 'rxjs';

import { CoursesService } from '../../../courses/data-access/courses.service';

import { COURSE_SEED_ID, roadmapSeed } from '../../data-access/mocks/seed';
import { InMemoryRoadmapAdapter } from '../../data-access/roadmap/in-memory-roadmap.adapter';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import type { Activity } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { SaveFeedbackService } from '../../data-access/feedback/save-feedback.service';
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

  async function create(open = true): Promise<ComponentFixture<CourseMapPageComponent>> {
    await TestBed.configureTestingModule({
      imports: [CourseMapPageComponent],
      providers: [
        provideRouter([]),
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
        provideSpanishI18n(),
        // The root node shows the course name, read from Courses.
        {
          provide: CoursesService,
          useValue: {
            getCohortById: (): Observable<object> => of({ courseBaseName: 'Programación IV' }),
          },
        },
        {
          provide: ChallengePoolStore,
          useValue: { catalog: signal(emptyChallengePoolCatalog()), reload: (): void => undefined },
        },
      ],
    }).compileComponents();
    // The editor page around the map opens the course and reads its Courses materials.
    if (open) {
      const store = TestBed.inject(RoadmapStore);
      store.open(COURSE_SEED_ID);
      store.loadMaterials();
    }
    const fixture = TestBed.createComponent(CourseMapPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the page loading, not a spinner, until the roadmap is open', async () => {
    const fixture = await create(false);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('generic-page-loading')).not.toBeNull();
  });

  it('draws the course, its sections and their nodes with prerequisite edges', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;

    expect(component.store.courseCohortId()).toBe(COURSE_SEED_ID);
    const kinds = component.nodes().map(n => n.kind);
    // The sections are the roots of the map: there is no course node above them.
    expect(kinds).not.toContain('course');
    expect(kinds[0]).toBe('section');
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
    component.requestRemoveSelected();
    component.confirmRemoveSelected();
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

  describe('confirmation before removing a node (T-11530)', () => {
    interface Picked {
      fixture: ComponentFixture<CourseMapPageComponent>;
      component: CourseMapPageComponent;
      sectionId: string;
      before: number;
      label: string;
    }

    async function withSelectedNode(): Promise<Picked> {
      const fixture = await create();
      const component = fixture.componentInstance;
      const sectionId = component.sections()[0]?.id ?? '';
      const activity = component.store.sectionById(sectionId)?.activities[0];
      if (!activity) throw new Error('seed section without activities');
      component.select(activity.id);
      fixture.detectChanges();
      return {
        fixture,
        component,
        sectionId,
        before: component.countsFor(sectionId).nodes,
        label: component.selected()?.label ?? '',
      };
    }

    const dialogOf = (fixture: ComponentFixture<CourseMapPageComponent>): HTMLElement | null =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
        'generic-confirm-modal [role="alertdialog"]',
      );

    const buttonsOf = (fixture: ComponentFixture<CourseMapPageComponent>): HTMLButtonElement[] =>
      Array.from(dialogOf(fixture)?.querySelectorAll<HTMLButtonElement>('button') ?? []);

    const deleteButton = (fixture: ComponentFixture<CourseMapPageComponent>): HTMLButtonElement => {
      const button = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
          '.side-actions button',
        ),
      ).find(b => b.textContent?.trim() === 'Borrar');
      if (!button) throw new Error('delete button not rendered');
      return button;
    };

    it('asks first, names the node and removes nothing yet', async () => {
      const { fixture, component, sectionId, before, label } = await withSelectedNode();

      component.requestRemoveSelected();
      fixture.detectChanges();

      expect(dialogOf(fixture)).not.toBeNull();
      expect(dialogOf(fixture)?.textContent).toContain(label);
      expect(buttonsOf(fixture).map(b => b.textContent?.trim())).toEqual(['Cancelar', 'Borrar']);
      expect(component.countsFor(sectionId).nodes).toBe(before);
    });

    it('keeps the roadmap and the selection when it is cancelled', async () => {
      const { fixture, component, sectionId, before } = await withSelectedNode();
      const selected = component.selId();
      component.requestRemoveSelected();
      fixture.detectChanges();

      buttonsOf(fixture)[0].click();
      fixture.detectChanges();

      expect(dialogOf(fixture)).toBeNull();
      expect(component.countsFor(sectionId).nodes).toBe(before);
      expect(component.selId()).toBe(selected);
    });

    it('keeps the roadmap when Escape closes the dialog', async () => {
      const { fixture, component, sectionId, before } = await withSelectedNode();
      component.requestRemoveSelected();
      fixture.detectChanges();

      dialogOf(fixture)?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      fixture.detectChanges();

      expect(dialogOf(fixture)).toBeNull();
      expect(component.countsFor(sectionId).nodes).toBe(before);
    });

    it('removes the node once when confirmed', async () => {
      const { fixture, component, sectionId, before } = await withSelectedNode();
      const remove = vi.spyOn(TestBed.inject(RoadmapDataPort), 'removeActivity');
      component.requestRemoveSelected();
      fixture.detectChanges();

      buttonsOf(fixture).at(-1)?.click();
      fixture.detectChanges();

      expect(remove).toHaveBeenCalledTimes(1);
      expect(component.countsFor(sectionId).nodes).toBe(before - 1);
      expect(component.selId()).toBe('');
      expect(dialogOf(fixture)).toBeNull();
    });

    it('asks instead of removing when Supr is pressed', async () => {
      const { fixture, component, sectionId, before } = await withSelectedNode();

      component.handleCanvasKey(new KeyboardEvent('keydown', { key: 'Delete' }));
      fixture.detectChanges();

      expect(dialogOf(fixture)).not.toBeNull();
      expect(component.countsFor(sectionId).nodes).toBe(before);
    });

    it('reports a backend error, keeps the node and keeps it selected', async () => {
      const { fixture, component, sectionId, before } = await withSelectedNode();
      const selected = component.selId();
      vi.spyOn(TestBed.inject(RoadmapDataPort), 'removeActivity').mockReturnValue(
        throwError(() => new Error('boom')),
      );
      const reported = vi.spyOn(TestBed.inject(SaveFeedbackService), 'error');
      component.requestRemoveSelected();
      fixture.detectChanges();

      buttonsOf(fixture).at(-1)?.click();
      fixture.detectChanges();

      expect(reported).toHaveBeenCalledTimes(1);
      expect(component.selId()).toBe(selected);
      expect(component.countsFor(sectionId).nodes).toBe(before);
      expect(dialogOf(fixture)).toBeNull();
    });

    it('gives the focus back to the delete button when it is cancelled', async () => {
      const { fixture } = await withSelectedNode();
      const trigger = deleteButton(fixture);
      trigger.focus();

      trigger.click();
      fixture.detectChanges();
      expect(dialogOf(fixture)).not.toBeNull();

      buttonsOf(fixture)[0].click();
      fixture.detectChanges();

      expect(document.activeElement).toBe(trigger);
    });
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
    // One hierarchy link per node (the sections are the roots) + one line per prerequisite edge.
    expect(component.edges().length).toBe(
      component.nodes().length - component.sections().length + component.store.connections().length,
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

  describe('node whose challenge the Motor archived (HU-01 CA8, T-32.2)', () => {
    /**
     * Marks a challenge node of the seed the way the backend does on CHALLENGE_ARCHIVED, or with
     * another state (a node turned off by hand) when given.
     */
    async function createWithArchivedNode(
      state: Partial<Activity> = { available: false, challengeUnavailable: true },
    ): Promise<{
      fixture: ComponentFixture<CourseMapPageComponent>;
      nodeId: string;
    }> {
      const fixture = await create();
      const store = TestBed.inject(RoadmapStore);
      const target = store
        .sections()
        .flatMap(s => s.activities)
        .find(a => a.type === 'practical-challenge');
      if (!target) throw new Error('the seed has no practical node');
      const port = TestBed.inject(RoadmapDataPort);
      const original = port.getRoadmap.bind(port);
      vi.spyOn(port, 'getRoadmap').mockImplementation(id =>
        original(id).pipe(
          map(roadmap => ({
            ...roadmap,
            sections: roadmap.sections.map(s => ({
              ...s,
              activities: s.activities.map(a => (a.id === target.id ? { ...a, ...state } : a)),
            })),
          })),
        ),
      );
      store.reload();
      fixture.detectChanges();
      return { fixture, nodeId: target.id };
    }

    it('flags the selected node and says how to fix it', async () => {
      const { fixture, nodeId } = await createWithArchivedNode();
      const root = fixture.nativeElement as HTMLElement;

      fixture.componentInstance.select(nodeId);
      fixture.detectChanges();

      expect(root.textContent).toContain('Desafío dado de baja');
      expect(root.textContent).toContain('Editalo, elegí otro desafío y volvé a marcarlo');
      expect(root.querySelector('.map-side')?.textContent).not.toContain('No disponible');
    });

    it('opens the editor with the real availability and turns the node on after a new challenge', async () => {
      const { fixture, nodeId } = await createWithArchivedNode();
      const component = fixture.componentInstance;
      const availability = vi.spyOn(TestBed.inject(RoadmapDataPort), 'updateAvailability');

      component.select(nodeId);
      component.openEdit();
      expect(component.dlg()?.available).toBe(false);
      expect(component.dlg()?.challengeUnavailable).toBe(true);

      component.onSave({
        title: component.dlg()?.title ?? '',
        description: '',
        challengeId: 'challenge-new',
        available: true,
      });

      expect(availability).toHaveBeenCalledWith(COURSE_SEED_ID, nodeId, true);
      expect(component.dlg()).toBeNull();
    });

    it('does not touch the availability when the dialog leaves it as it was', async () => {
      const { fixture, nodeId } = await createWithArchivedNode();
      const component = fixture.componentInstance;
      const availability = vi.spyOn(TestBed.inject(RoadmapDataPort), 'updateAvailability');

      component.select(nodeId);
      component.openEdit();
      component.onSave({ title: 'Renombrado', description: '', available: false });

      expect(availability).not.toHaveBeenCalled();
      expect(component.dlg()).toBeNull();
    });

    it('keeps the node off and the editor open when the backend refuses the edit', async () => {
      const { fixture, nodeId } = await createWithArchivedNode();
      const component = fixture.componentInstance;
      const port = TestBed.inject(RoadmapDataPort);
      vi.spyOn(port, 'updateActivity').mockReturnValue(
        throwError(() => new Error('challenge rejected')),
      );
      const availability = vi.spyOn(port, 'updateAvailability');

      component.select(nodeId);
      component.openEdit();
      component.onSave({
        title: component.dlg()?.title ?? '',
        description: '',
        challengeId: 'challenge-new',
        available: true,
      });

      // Turning it on with the archived challenge still linked would show students a dead node.
      expect(availability).not.toHaveBeenCalled();
      expect(component.dlg()).not.toBeNull();
    });

    it('shows a node turned off by hand as unavailable, not as archived', async () => {
      const { fixture, nodeId } = await createWithArchivedNode({ available: false });
      const side = (): string =>
        (fixture.nativeElement as HTMLElement).querySelector('.map-side')?.textContent ?? '';

      fixture.componentInstance.select(nodeId);
      fixture.detectChanges();

      expect(side()).toContain('No disponible');
      expect(side()).not.toContain('Desafío dado de baja');
    });
  });

  describe('subsections of a unit (HU-58)', () => {
    /** The seed course with a subsection in its first unit, as the backend nests it. */
    function seedWithSubsection(): void {
      const seed = roadmapSeed();
      seed.sections[0].subsections = [
        { id: 'sub-1', name: 'Bosque de práctica', xpThreshold: 0, order: 99, activities: [] },
      ];
      localStorage.setItem('roadmap-mock-v3', JSON.stringify(seed));
    }

    it('lists the subsections of the selected unit, each with its own add-a-challenge button', async () => {
      seedWithSubsection();
      const fixture = await create();
      const component = fixture.componentInstance;
      const root = fixture.nativeElement as HTMLElement;

      component.select(component.sections()[0]?.id ?? '');
      fixture.detectChanges();

      const list = root.querySelector('.side-subsections');
      expect(list?.getAttribute('aria-label')).toBe('Subsecciones de la unidad');
      expect(list?.textContent).toContain('Bosque de práctica · Nodos: 0');
      expect(list?.querySelector('button')?.getAttribute('aria-label')).toBe(
        'Agregar un desafío a la subsección Bosque de práctica',
      );
    });

    it('creates the challenge inside the subsection, not in its unit', async () => {
      seedWithSubsection();
      const fixture = await create();
      const component = fixture.componentInstance;
      const unitId = component.sections()[0]?.id ?? '';
      const unitNodesBefore = component.store.sectionById(unitId)?.activities.length;
      component.select(unitId);
      fixture.detectChanges();

      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('.side-subsections button')
        ?.click();
      component.onSave({
        title: 'Quiz del bosque',
        description: '',
        nodeType: 'theoretical-challenge',
        url: '',
      });
      fixture.detectChanges();

      const subsection = component.store.sectionById('sub-1');
      expect(subsection?.activities.map(a => a.name)).toEqual(['Quiz del bosque']);
      expect(subsection?.activities[0].type).toBe('theoretical-challenge');
      expect(component.store.sectionById(unitId)?.activities.length).toBe(unitNodesBefore);
    });

    it('shows no subsection list for a unit without them', async () => {
      const fixture = await create();
      const component = fixture.componentInstance;

      component.select(component.sections()[0]?.id ?? '');
      fixture.detectChanges();

      expect((fixture.nativeElement as HTMLElement).querySelector('.side-subsections')).toBeNull();
    });

    /** The seed course with a zone that has a challenge in its second unit. */
    function seedWithZoneNode(): { unitId: string; zoneNode: Activity } {
      const seed = roadmapSeed();
      const zoneNode: Activity = {
        id: 'zone-node',
        name: 'Quiz del bosque',
        type: 'theoretical-challenge',
        isMandatory: true,
        allowedRetries: 1,
        positionX: 0,
        positionY: 0,
      };
      seed.sections[1].subsections = [
        {
          id: 'zone-1',
          name: 'Bosque de práctica',
          xpThreshold: 0,
          order: 1,
          activities: [zoneNode],
          parentSectionId: seed.sections[1].id,
        },
      ];
      localStorage.setItem('roadmap-mock-v3', JSON.stringify(seed));
      return { unitId: seed.sections[1].id, zoneNode };
    }

    it('draws each zone as a box inside its unit, with its nodes in it', async () => {
      const { unitId } = seedWithZoneNode();
      const fixture = await create();
      const component = fixture.componentInstance;

      const [box] = component.zoneBounds();
      const unit = component.groupBounds().find(group => group.id === unitId)!;
      const node = component.nodes().find(n => n.id === 'zone-node')!;
      expect(box).toMatchObject({ id: 'zone-1', unitId, name: 'Bosque de práctica', nodeCount: 1 });
      expect(box.x).toBeGreaterThanOrEqual(unit.x);
      expect(box.y + box.height).toBeLessThanOrEqual(unit.y + unit.height);
      expect(node.sectionId).toBe('zone-1');
      expect(node.y).toBeGreaterThan(box.y);
      expect(node.y).toBeLessThan(box.y + box.height);
      const own = component.store.sectionById(unitId)!.activities.length;
      expect(unit.nodeCount).toBe(own + 1);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.zone-title')?.textContent,
      ).toContain('Bosque de práctica');
    });

    it('creates a zone inside the selected unit from its panel', async () => {
      const { unitId } = seedWithZoneNode();
      const fixture = await create();
      const component = fixture.componentInstance;
      const root = fixture.nativeElement as HTMLElement;
      component.select(unitId);
      fixture.detectChanges();

      [...root.querySelectorAll<HTMLButtonElement>('button')]
        .find(button => button.textContent?.trim() === '+ Zona')
        ?.click();
      fixture.detectChanges();
      component.zoneDraft.set('Cueva de integración');
      component.saveNewZone(unitId, new Event('submit'));
      fixture.detectChanges();

      expect(component.store.sectionById(unitId)?.subsections?.map(z => z.name)).toEqual([
        'Bosque de práctica',
        'Cueva de integración',
      ]);
      expect(component.store.sections().map(s => s.name)).not.toContain('Cueva de integración');
      expect(component.zoneDraft()).toBeNull();
    });

    it('keeps the zone form open with a name the backend would refuse', async () => {
      const { unitId } = seedWithZoneNode();
      const fixture = await create();
      const component = fixture.componentInstance;
      component.openNewZone(unitId);
      component.zoneDraft.set('Zo');

      component.saveNewZone(unitId, new Event('submit'));

      expect(component.zoneError()).toBe('Entre 3 y 80 caracteres');
      expect(component.zoneDraft()).toBe('Zo');
      expect(component.zoneParent()).toBe(unitId);
      expect(component.store.sectionById(unitId)?.subsections).toHaveLength(1);
    });

    it("offers a zone's rule the units and zones before it, never its own unit (T-58.3)", async () => {
      const { unitId } = seedWithZoneNode();
      const fixture = await create();
      const component = fixture.componentInstance;

      const offered = component.zoneCandidates('zone-1').map(candidate => candidate.id);

      expect(offered).toContain(component.sections()[0].id);
      expect(offered).not.toContain(unitId);
      expect(offered).not.toContain('zone-1');
    });

    it('opens the rules editor of a zone from its row and saves its rule', async () => {
      const { unitId } = seedWithZoneNode();
      const fixture = await create();
      const component = fixture.componentInstance;
      const firstUnit = component.sections()[0].id;
      component.select(unitId);
      fixture.detectChanges();

      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[aria-label="Reglas de la zona Bosque de práctica"]')
        ?.click();
      fixture.detectChanges();
      expect(component.zoneRulesFor()?.id).toBe('zone-1');

      component.onZoneRulesSave('zone-1', { mode: 'AND', prerequisiteIds: [firstUnit] });
      fixture.detectChanges();

      expect(component.store.sectionById('zone-1')?.prerequisiteSectionIds).toEqual([firstUnit]);
      expect(component.zoneRulesFor()).toBeNull();
    });

    it('creates a zone inside a zone from the zone row, and draws it inside its box', async () => {
      const { unitId } = seedWithZoneNode();
      const fixture = await create();
      const component = fixture.componentInstance;
      const root = fixture.nativeElement as HTMLElement;
      component.select(unitId);
      fixture.detectChanges();

      root
        .querySelector<HTMLButtonElement>('[aria-label="Nueva zona de Bosque de práctica"]')
        ?.click();
      fixture.detectChanges();
      expect(component.zoneParent()).toBe('zone-1');
      component.zoneDraft.set('Claro del bosque');
      component.saveNewZone('zone-1', new Event('submit'));
      fixture.detectChanges();

      const inner = component.store.sectionById('zone-1')?.subsections ?? [];
      expect(inner.map(zone => zone.name)).toEqual(['Claro del bosque']);
      const outerBox = component.zoneBounds().find(box => box.id === 'zone-1')!;
      const innerBox = component.zoneBounds().find(box => box.id === inner[0].id)!;
      expect(innerBox.x).toBeGreaterThan(outerBox.x);
      expect(innerBox.y).toBeGreaterThan(outerBox.y);
      expect(innerBox.y + innerBox.height).toBeLessThanOrEqual(outerBox.y + outerBox.height);
      expect(root.querySelector('.side-subsections-inner')?.textContent).toContain(
        'Claro del bosque',
      );
    });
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

  it('titles the side panel at level 2, right below the h1 of the course editor (a11y, T-26.2)', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;

    component.select(component.sections()[0]?.id ?? '');
    fixture.detectChanges();

    const headings = [...root.querySelectorAll('.map-side [role="heading"]')];
    expect(headings.length).toBeGreaterThan(0);
    expect(headings.every(h => h.getAttribute('aria-level') === '2')).toBe(true);
  });

  it('toggles the minimap visibility', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    expect(component.showMinimap()).toBe(true);
    component.toggleMinimap();
    expect(component.showMinimap()).toBe(false);
  });

  it('computes group bounds and catalog edge types', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const groups = component.groupBounds();
    expect(groups.length).toBe(component.sections().length);
    const prereqEdges = component.edges().filter(e => e.kind === 'prereq');
    expect(prereqEdges.every(e => e.relationType === 'REQUIRES')).toBe(true);
  });

  it('handles connect mode and validates connections with canConnect', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const [firstSection, secondSection] = component.sections();
    if (!firstSection || !secondSection) throw new Error('seed without two sections');
    const [src, chained] = firstSection.activities;

    // Self-connections and the seed's own linear chain are rejected...
    expect(component.canConnect(src.id, src.id)).toBe(false);
    expect(component.canConnect(src.id, chained.id)).toBe(false);
    // ...while a pair with no existing edge (the last node of one unit to the
    // first node of the next unit) is connectable.
    const crossSrc = firstSection.activities.at(-1)?.id ?? '';
    const crossDst = secondSection.activities[0]?.id ?? '';
    expect(component.canConnect(crossSrc, crossDst)).toBe(true);

    component.select(src.id);
    component.startConnectMode();
    expect(component.connectSourceId()).toBe(src.id);

    component.cancelConnectMode();
    expect(component.connectSourceId()).toBeNull();
  });

  it('prevents duplicate connections and cycles in canConnect', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const s1Nodes = component.sections()[0].activities.map(a => a.id);
    const s2Nodes = component.sections()[1].activities.map(a => a.id);
    const s3Nodes = component.sections()[2].activities.map(a => a.id);
    const a = s1Nodes[0];
    const b = s2Nodes[0];
    const c = s3Nodes[0];

    component.store.addConnection(a, b);
    fixture.detectChanges();

    // Duplicate connection a -> b
    expect(component.canConnect(a, b)).toBe(false);

    component.store.addConnection(b, c);
    fixture.detectChanges();

    // Cycle connection c -> a
    expect(component.canConnect(c, a)).toBe(false);
  });

  it('updates live announcement on successful and failed connect', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const s1Nodes = component.sections()[0].activities.map(a => a.id);
    const s2Nodes = component.sections()[1].activities.map(a => a.id);
    const src = s1Nodes[0];
    const dst = s2Nodes[0];

    // Success flow
    component.select(src);
    component.startConnectMode();
    component.confirmConnect(dst);
    expect(component.liveAnnouncement()).toBe('Relación creada con éxito');
    expect(component.connectSourceId()).toBeNull();

    // Rejection on invalid connect
    component.select(src);
    component.startConnectMode();
    component.confirmConnect(src);
    expect(component.liveAnnouncement()).toBe('No se pueden conectar estos nodos');

    // Error from store / API
    const storeSpy = vi
      .spyOn(component.store, 'addConnection')
      .mockImplementation((_orig, _dest, _ok, err) => err?.(new Error('fail')));
    const dst2 = s2Nodes[1];
    component.select(src);
    component.startConnectMode();
    component.confirmConnect(dst2);
    expect(component.liveAnnouncement()).toBe('No se pueden conectar estos nodos');
    storeSpy.mockRestore();
  });

  it('removes selected edge with removeSelectedEdge', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const ids = component.sections().flatMap(s => s.activities.map(a => a.id));
    const [src, dst] = ids.slice(0, 2);

    component.store.addConnection(src, dst);
    fixture.detectChanges();

    const edge = component.edges().find(e => e.kind === 'prereq');
    expect(edge).toBeDefined();
    if (!edge) return;

    component.selectEdge(edge.id);
    expect(component.selectedEdgeId()).toBe(edge.id);

    const removeSpy = vi.spyOn(component.store, 'removeConnection');
    component.removeSelectedEdge();
    expect(removeSpy).toHaveBeenCalledWith(edge.id);
    expect(component.selectedEdgeId()).toBeNull();
  });

  it('handles keyboard navigation and canvas shortcuts', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const node = component.nodes().find(n => n.kind === 'node');
    expect(node).toBeDefined();
    if (!node) return;

    // Node key ' ' selects
    component.handleNodeKey(node, new KeyboardEvent('keydown', { key: ' ' }));
    expect(component.selected()?.id).toBe(node.id);

    // Node key 'c' starts connect mode
    component.handleNodeKey(node, new KeyboardEvent('keydown', { key: 'c' }));
    expect(component.connectSourceId()).toBe(node.id);

    // Escape in canvas cancels connect mode
    component.handleCanvasKey(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(component.connectSourceId()).toBeNull();
  });
});
