import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PermissionsService } from '../../../../core/services/permissions.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type {
  Activity,
  Connection,
  Roadmap,
  RoadmapRelation,
  Section,
} from '../../data-access/roadmap/roadmap.models';
import { CourseRoadmapsService } from '../../data-access/course-roadmaps/course-roadmaps.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { SectionsService } from '../../../courses/data-access/sections.service';
import { CohortGroupsService } from '../../../courses/data-access/cohort-groups.service';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { GraphEditorPageComponent } from './graph-editor-page.component';

/** The six-node scene of docs/roadmap/graph-editor-handoff.md, with fixture ids A–F. */
function fixture(): {
  sections: Section[];
  connections: Connection[];
  relations: RoadmapRelation[];
} {
  const node = (id: string, name: string, extra: Partial<Activity> = {}): Activity => ({
    id,
    name,
    type: 'theoretical-challenge',
    isMandatory: true,
    positionX: 0,
    positionY: 0,
    ...extra,
  });
  const sections: Section[] = [
    {
      id: 'u1',
      name: 'Fundamentos',
      order: 0,
      xpThreshold: 0,
      activities: [
        node('A', 'Introducción'),
        node('D', 'Lectura extra', { type: 'theory', isMandatory: false }),
      ],
    },
    {
      id: 'u2',
      name: 'Práctica',
      order: 1,
      xpThreshold: 0,
      activities: [
        node('B', 'Práctica guiada', { type: 'practical-challenge' }),
        node('C', 'Cuestionario'),
      ],
    },
    {
      id: 'u3',
      name: 'Proyecto',
      order: 2,
      xpThreshold: 0,
      activities: [
        node('E', 'Entrega final', {
          type: 'practical-challenge',
          rule: {
            op: 'AND',
            minXp: 200,
            operands: [
              { elementId: 'A' },
              { op: 'OR', operands: [{ elementId: 'B' }, { elementId: 'C' }] },
            ],
          },
        }),
        node('F', 'Validación final'),
      ],
    },
  ];
  const connections: Connection[] = [
    { id: 'ae', nodeOriginId: 'A', nodeDestinationId: 'E' },
    { id: 'be', nodeOriginId: 'B', nodeDestinationId: 'E' },
    { id: 'ce', nodeOriginId: 'C', nodeDestinationId: 'E' },
    { id: 'ef', nodeOriginId: 'E', nodeDestinationId: 'F' },
  ];
  const relations: RoadmapRelation[] = [
    {
      id: 'r1',
      sourceId: 'A',
      targetId: 'B',
      relationType: 'RECOMMENDS',
      visible: true,
      affectsUnlock: false,
    },
    {
      id: 'r2',
      sourceId: 'D',
      targetId: 'C',
      relationType: 'RELATED_TO',
      label: 'Lectura de apoyo',
      visible: false,
      affectsUnlock: false,
    },
  ];
  return { sections, connections, relations };
}

interface Mounted {
  page: GraphEditorPageComponent;
  view: ComponentFixture<GraphEditorPageComponent>;
  saveRules: ReturnType<typeof vi.fn>;
  saveUnitRules: ReturnType<typeof vi.fn>;
  addRelation: ReturnType<typeof vi.fn>;
  editActivity: ReturnType<typeof vi.fn>;
  moveActivityToSection: ReturnType<typeof vi.fn>;
  updateRelation: ReturnType<typeof vi.fn>;
  removeRelation: ReturnType<typeof vi.fn>;
  sectionsSignal: ReturnType<typeof signal<Section[]>>;
}

function mount(query: Record<string, string> = { node: 'E' }): Mounted {
  const { sections, connections, relations } = fixture();
  const roadmap: Roadmap = {
    courseCohortId: 'course-1',
    name: 'Programación',
    sections,
    connections,
    relations,
  };
  const params = new BehaviorSubject(convertToParamMap({ id: 'course-1' }));
  const queryParams = new BehaviorSubject(convertToParamMap(query));
  const saveRules = vi.fn();
  const saveUnitRules = vi.fn();
  const addRelation = vi.fn();
  const editActivity = vi.fn();
  const moveActivityToSection = vi.fn();
  const updateRelation = vi.fn();
  const removeRelation = vi.fn();
  const sectionsSignal = signal(sections);
  const roadmapStatus = signal<'ready' | 'missing' | 'error'>('ready');
  const listReload = vi.fn();
  const createRoadmap = vi.fn(() => of({}));
  const createSection = vi.fn(() => of({ id: 'course-section-new' }));
  TestBed.configureTestingModule({
    imports: [GraphEditorPageComponent],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideSpanishI18n(),
      {
        provide: CourseRoadmapsService,
        useValue: {
          create: createRoadmap,
          listResource: () => ({
            reload: listReload,
            value: signal([
              { roadmapId: 'primary', name: 'Primary', isPrimary: true, sectionSource: 'COURSE' },
              {
                roadmapId: 'secondary',
                name: 'Secondary',
                isPrimary: false,
                sectionSource: 'OWN',
                visibleToAll: false,
                groupIds: ['group-1'],
              },
            ]),
            error: signal(null),
            isLoading: signal(false),
          }),
        },
      },
      {
        provide: CohortGroupsService,
        useValue: {
          listGroups: () => ({
            value: signal([{ id: 'group-1', name: 'Group 1' }]),
            error: signal(null),
          }),
        },
      },
      {
        provide: CohortContextFacade,
        useValue: {
          cohort: signal({ id: 'course-1' }),
          canWrite: signal(true),
          loadCohort: vi.fn(),
        },
      },
      { provide: SectionsService, useValue: { createSection } },
      { provide: PermissionsService, useValue: { can: (): boolean => false } },
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: params,
          queryParamMap: queryParams,
          snapshot: { paramMap: params.value, queryParamMap: queryParams.value },
          parent: { paramMap: params, snapshot: { paramMap: params.value } },
        },
      },
      {
        provide: RoadmapStore,
        useValue: {
          roadmap: signal(roadmap),
          roadmapStatus,
          sections: sectionsSignal,
          connections: signal(connections),
          courseCohortId: signal('course-1'),
          roadmapId: signal(query['roadmap'] ?? null),
          selectedGroupId: signal(null),
          availableGroups: signal([]),
          addZone: vi.fn(),
          addSection: vi.fn(),
          syncSections: vi.fn(),
          ensureOpen: vi.fn(),
          reload: vi.fn(),
          loadMaterials: vi.fn(),
          materialChoicesOf: vi.fn(() => ({ status: 'unmatched', materials: [] })),
          saveRules,
          saveUnitRules,
          sectionById: (id: string): Section | undefined =>
            sectionsSignal().find(section => section.id === id),
          addRelation,
          editActivity,
          moveActivityToSection,
          updateRelation,
          removeRelation,
          // The real store words the error from its code; here the screen's own text is enough.
          failureMessage: (err: unknown, fallback: string): string =>
            (err as { reason?: string } | null)?.reason ?? fallback,
        },
      },
    ],
  });
  const view = TestBed.createComponent(GraphEditorPageComponent);
  view.detectChanges();
  return {
    page: view.componentInstance,
    view,
    saveRules,
    saveUnitRules,
    addRelation,
    editActivity,
    moveActivityToSection,
    updateRelation,
    removeRelation,
    sectionsSignal,
  };
}

/** The relation of the list that goes from `source` to `target`. */
function relationOf(
  page: GraphEditorPageComponent,
  source: string,
  target: string,
): ReturnType<GraphEditorPageComponent['relations']>[number] {
  const relation = page
    .relations()
    .find(item => item.sourceId === source && item.targetId === target);
  if (!relation) throw new Error(`No relation ${source} → ${target}`);
  return relation;
}

const INITIAL = 'Introducción y (Práctica guiada o Cuestionario) · ≥ 200 XP';

describe('GraphEditorPageComponent on a narrow viewport', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it('moves focus into a drawer and returns it to its trigger after Escape', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
    vi.stubGlobal('innerWidth', 360);
    const { view } = mount({});
    const host = view.nativeElement as HTMLElement;
    const trigger = host.querySelector<HTMLButtonElement>('.mobile-actions button');
    expect(trigger).toBeTruthy();
    trigger?.focus();
    trigger?.click();
    view.detectChanges();
    await view.whenStable();
    const dialog = host.querySelector<HTMLElement>('generic-drawer#graph-structure [role=dialog]');
    expect(dialog?.contains(document.activeElement)).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    view.detectChanges();
    await view.whenStable();
    expect(document.activeElement).toBe(trigger);
  });

  it('opens only one drawer and opens the inspector for a selected node', () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
    vi.stubGlobal('innerWidth', 360);
    const { page, view } = mount({});
    expect(page.isMobile()).toBe(true);
    expect(page.mobilePanel()).toBeNull();
    const host = view.nativeElement as HTMLElement;
    expect(host.querySelector('generic-dropdown')).toBeTruthy();
    expect(host.querySelector('.topbar-search')).toBeTruthy();
    const actions = host.querySelectorAll('.mobile-actions button');
    expect(actions.length).toBe(2);
    (actions[0] as HTMLButtonElement).click();
    view.detectChanges();
    expect(page.treeVisible()).toBe(true);
    expect(page.inspectorOpen()).toBe(false);
    page.selectTreeItem({ id: 'A', kind: 'node' });
    view.detectChanges();
    expect(page.treeVisible()).toBe(false);
    expect(page.inspectorOpen()).toBe(true);
    expect(
      (view.nativeElement as HTMLElement).querySelector('generic-drawer#graph-panel'),
    ).toBeTruthy();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    view.detectChanges();
    expect(page.mobilePanel()).toBeNull();
  });
});

describe('GraphEditorPageComponent (six-node fixture)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('does not create a subsection without a valid section and name', () => {
    const { page } = mount();
    const store = TestBed.inject(RoadmapStore);
    page.selectedUnitId.set('u1');
    page.zoneName.set('ab');
    page.createZone();
    expect(store.addZone).not.toHaveBeenCalled();
    page.zoneName.set('New subsection');
    page.createZone();
    expect(store.addZone).toHaveBeenCalledWith(
      'u1',
      'New subsection',
      expect.any(Function),
      expect.any(Object),
    );
  });

  it('blocks repeated subsection creation until its callback settles', () => {
    const { page } = mount();
    const store = TestBed.inject(RoadmapStore);
    page.selectedUnitId.set('u1');
    page.zoneName.set('New subsection');
    page.createZone();
    page.createZone();
    expect(store.addZone).toHaveBeenCalledTimes(1);
    expect(page.zoneSaving()).toBe(true);
  });

  it('opens creation with the canvas section and prerequisite context', () => {
    const { page } = mount();
    page.openCreation({ sectionId: 'u1', prerequisiteId: 'A' });
    expect(page.creationContext()).toEqual({ sectionId: 'u1', prerequisiteId: 'A' });
  });

  it('announces typed section prerequisites in the creation context', () => {
    const { page } = mount();
    page.openCreation({ sectionId: 'u2', prerequisiteId: 'u1', prerequisiteKind: 'section' });
    expect(page.liveStatus()).toContain('Práctica');
    expect(page.liveStatus()).toContain('Fundamentos');
  });

  it('opens creation instead of navigating when adding a node', () => {
    const { page } = mount();
    page.onAddNode();
    expect(page.creationContext()).toEqual({});
  });

  it('toggles the structure panel with a shortcut and ignores modified shortcuts', () => {
    const { page } = mount({});
    page.onPanelKeydown(new KeyboardEvent('keydown', { key: '[' }));
    expect(page.treeCollapsed()).toBe(true);
    page.onPanelKeydown(new KeyboardEvent('keydown', { key: '[', ctrlKey: true }));
    expect(page.treeCollapsed()).toBe(true);
  });

  it('keeps the inspector collapsed on selection without changing its preference', () => {
    const { page } = mount({});
    page.sidePanelCollapsed.set(true);
    page.onSelectNode({ id: 'A' });
    expect(page.inspectorOpen()).toBe(false);
    expect(page.sidePanelCollapsed()).toBe(true);
  });

  it('starts with the overview when no node is requested', () => {
    const { page, view } = mount({});
    expect(page.selectedId()).toBeNull();
    expect(
      (view.nativeElement as HTMLElement).querySelector('app-graph-overview-panel'),
    ).not.toBeNull();
  });

  it('selects a section from the structure tree', () => {
    const { page } = mount({});
    page.selectTreeItem({ id: 'u1', kind: 'section' });
    expect(page.selectedUnitId()).toBe('u1');
    expect(page.selectedId()).toBeNull();
  });

  it('opens on the node an entry point asks for, and ignores an unknown one', () => {
    expect(mount({ node: 'F' }).page.selectedId()).toBe('F');
    TestBed.resetTestingModule();
    expect(mount({ node: 'ghost' }).page.selectedId()).toBeNull();
  });

  it('opens on E with its nested rule and draws every relation of the scene', () => {
    const { page, view } = mount();

    expect(page.selectedId()).toBe('E');
    expect(page.summary()).toBe(INITIAL);
    expect(page.groupViews().map(group => [group.id, group.op, group.minXpText])).toEqual([
      [0, 'AND', '200'],
      [1, 'OR', ''],
    ]);
    expect(page.graphEdges()).toEqual([
      { from: 'A', to: 'E' },
      { from: 'B', to: 'E' },
      { from: 'C', to: 'E' },
      { from: 'E', to: 'F' },
      { from: 'A', to: 'B' },
      { from: 'D', to: 'C' },
    ]);
    const texts = page.relationRows().map(row => row.text);
    expect(texts).toContain('«Entrega final» requiere «Introducción»');
    expect(texts).toContain('«Lectura extra» y «Cuestionario»: Lectura de apoyo (oculta)');
    // The inspector shows the node with its two tabs; the unlock tab is the default one.
    expect((view.nativeElement as HTMLElement).textContent).toContain('Desbloqueo');
  });

  it('uses section names in prerequisite relation sentences', () => {
    const { page, sectionsSignal } = mount();
    sectionsSignal.update(sections =>
      sections.map(section =>
        section.id === 'u2' ? { ...section, prerequisiteSectionIds: ['u1'] } : section,
      ),
    );
    expect(page.relationRows().map(row => row.text)).toContain('«Práctica» requiere «Fundamentos»');
  });

  it('changes OR to AND in the draft without touching the confirmed arrows, and discards it', () => {
    const { page } = mount();

    page.setOp(1, 'AND');

    expect(page.summary()).toBe('Introducción y (Práctica guiada y Cuestionario) · ≥ 200 XP');
    expect(page.dirty()).toBe(true);
    expect(page.graphEdges().filter(edge => edge.to === 'E')).toHaveLength(3);
    page.discard();
    expect(page.summary()).toBe(INITIAL);
    expect(page.dirty()).toBe(false);
  });

  it('keeps each owner draft while the selection moves', () => {
    const { page } = mount();
    page.setOp(1, 'AND');

    page.onSelectNode({ id: 'F' });
    expect(page.dirty()).toBe(false);
    page.onSelectNode({ id: 'E' });

    expect(page.dirty()).toBe(true);
    expect(page.summary()).toContain('Práctica guiada y Cuestionario');
  });

  it('refuses D because it is optional and F because it closes a cycle', () => {
    const { page } = mount();
    // The canvas of E carries the shared policy's verdict for every node of the course.
    const items = page.canvas()?.units.flatMap(unit => unit.items) ?? [];

    expect(items.find(item => item.id === 'D')?.reasons).toEqual(['optional']);
    expect(items.find(item => item.id === 'F')?.reasons).toEqual(['cycle']);
    expect(items.find(item => item.id === 'E')?.self).toBe(true);
  });

  it('rejects F → E as a prerequisite in the bar and adds nothing', () => {
    const { page } = mount();

    page.onConnect({ from: 'F', to: 'E' });
    // The drop preselects the first type that is allowed; the teacher insists on «Requiere».
    page.setPendingType('REQUIRES');
    page.confirmPending();

    expect(page.pending()).not.toBeNull();
    expect(page.pendingError()).toContain('ciclo');
    expect(page.dirty()).toBe(false);
  });

  it('drafts a valid REQUIRES connection on the target and saves only on «Guardar regla»', () => {
    const { page, saveRules } = mount();

    page.onConnect({ from: 'A', to: 'F' });
    page.confirmPending();

    expect(page.pending()).toBeNull();
    expect(page.selectedId()).toBe('F');
    expect(page.leafIds()).toEqual(['E', 'A']);
    expect(saveRules).not.toHaveBeenCalled();

    page.save();
    expect(saveRules).toHaveBeenCalledWith(
      'F',
      { mode: 'AND', prerequisiteIds: ['A', 'E'] },
      expect.any(Function),
      expect.any(Function),
      { inlineError: true },
    );
    const onOk = saveRules.mock.calls[0][2] as () => void;
    onOk();
    expect(page.dirty()).toBe(false);
    expect(page.saveState()).toBe('saved');
  });

  it('keeps the draft when the save fails', () => {
    const { page, saveRules } = mount();
    page.setOp(1, 'AND');

    page.save();
    expect(saveRules.mock.calls[0][1]).toMatchObject({
      prerequisiteIds: ['A', 'B', 'C'],
      rule: {
        op: 'AND',
        minXp: 200,
        operands: [{ elementId: 'A' }, { op: 'AND' }],
      },
    });
    const onError = saveRules.mock.calls[0][3] as (err: unknown) => void;
    onError(new Error('save failed'));

    expect(page.dirty()).toBe(true);
    expect(page.saveState()).toBe('error');
  });

  it('says why a rule save failed in the footer, and asks the store for no toast', () => {
    const { page, saveRules } = mount();
    page.setOp(1, 'AND');

    page.save();
    expect(saveRules.mock.calls[0][4]).toEqual({ inlineError: true });
    const onError = saveRules.mock.calls[0][3] as (err: unknown) => void;
    onError({ reason: 'Esa regla cerraría un ciclo.' });

    expect(page.saveState()).toBe('error');
    expect(page.liveAlert()).toBe('Esa regla cerraría un ciclo.');
  });

  it('applies a batch to a new subgroup and filters relations without editing them', () => {
    const { page } = mount();
    page.addSubgroup();
    expect(page.activeGroup()).toBe(2);

    page.setFilter('info');
    expect(page.graphEdges()).toHaveLength(2);
    page.showHidden.set(false);
    expect(page.graphEdges()).toEqual([{ from: 'A', to: 'B' }]);
    expect(page.relations()).toHaveLength(6);
  });

  it('saves an informational relation with its own command', () => {
    const { page, addRelation } = mount();

    page.onConnect({ from: 'B', to: 'F' });
    page.setPendingType('RECOMMENDS');
    page.confirmPending();

    expect(addRelation).toHaveBeenCalledWith(
      'B',
      'F',
      'RECOMMENDS',
      expect.any(Function),
      expect.any(Function),
      { inlineError: true },
    );
    expect(page.dirty()).toBe(false);
  });
});

describe('GraphEditorPageComponent node shape', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('restores per-teacher preferences and falls back to cards when storage fails', () => {
    const { page } = mount();
    const restore = (
      page as unknown as { restorePanelPreferences(id: string): void }
    ).restorePanelPreferences.bind(page);
    const getItem = vi
      .spyOn(Storage.prototype, 'getItem')
      .mockReturnValue('{"nodeShape":"circle"}');
    restore('teacher-1');
    expect(getItem).toHaveBeenCalledWith('roadmap.panels.teacher-1');
    expect(page.nodeShape()).toBe('circle');
    getItem.mockImplementation(() => {
      throw new Error('storage unavailable');
    });
    restore('teacher-1');
    expect(page.nodeShape()).toBe('card');
    getItem.mockRestore();
  });

  it('defaults to cards and announces changing to circles', () => {
    const { page } = mount();
    expect(page.nodeShape()).toBe('card');
    page.setNodeShape('circle');
    expect(page.nodeShape()).toBe('circle');
    expect(page.liveStatus()).toContain('Círculo');
    page.setNodeShape('invalid');
    expect(page.nodeShape()).toBe('circle');
  });
});

describe('GraphEditorPageComponent search', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('finds sections and nodes case- and accent-insensitively and cycles matches', () => {
    const { page } = mount();
    page.setSearchQuery('PRACTICA');
    expect(page.searchResults()).toEqual([
      { id: 'u2', kind: 'section' },
      { id: 'B', kind: 'node' },
    ]);
    page.searchNext(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(page.selectedUnitId()).toBe('u2');
    expect(page.searchIndex()).toBe(0);
    page.searchNext(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(page.selectedId()).toBe('B');
    expect(page.searchIndex()).toBe(1);
  });

  it('announces no matches and ignores other keys', () => {
    const { page } = mount();
    page.setSearchQuery('no matching item');
    page.searchNext(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(page.searchResults()).toEqual([]);
    expect(page.liveStatus()).toBe('No se encontraron resultados.');
    page.searchNext(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(page.searchIndex()).toBe(-1);
  });
});

describe('GraphEditorPageComponent «Datos» tab', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('blocks a move to the current section and exposes the hierarchy', () => {
    const { page, moveActivityToSection } = mount();
    page.setTab('data');
    page.setMoveSection('u3');

    page.moveSelectedToSection();

    expect(moveActivityToSection).not.toHaveBeenCalled();
    expect(page.moveSectionPreflight()).not.toBe('');
    expect(page.moveSectionOptions().map(option => option.value)).toContain('u3');
  });

  it('does not submit an invalid destination', () => {
    const { page, moveActivityToSection } = mount();
    page.setMoveSection('missing-section');

    page.moveSelectedToSection();

    expect(moveActivityToSection).not.toHaveBeenCalled();
    expect(page.moveSectionPreflight()).not.toBe('');
  });

  it('refuses a name shorter than three characters after trimming, with an inline error', () => {
    const { page, view, editActivity } = mount();
    page.setTab('data');
    page.dataName.set('  ab  ');

    page.saveData();
    view.detectChanges();

    expect(editActivity).not.toHaveBeenCalled();
    expect(page.nameError()).toBe('El nombre necesita al menos 3 caracteres.');
    expect((view.nativeElement as HTMLElement).textContent).toContain(
      'El nombre necesita al menos 3 caracteres.',
    );
  });

  it('saves the trimmed name and mandatory flag through the node edit, keeping the rest', () => {
    const { page, editActivity } = mount();
    page.setTab('data');
    page.dataName.set('  Entrega integradora ');
    page.dataMandatory.set(false);

    page.saveData();

    expect(page.dataSaving()).toBe(true);
    expect(editActivity).toHaveBeenCalledWith(
      'u3',
      'E',
      expect.objectContaining({
        name: 'Entrega integradora',
        type: 'practical-challenge',
        isMandatory: false,
      }),
      expect.any(Function),
      expect.any(Function),
      { inlineError: true },
    );
    page.saveData();
    expect(editActivity).toHaveBeenCalledTimes(1);

    const onOk = editActivity.mock.calls[0][3] as () => void;
    onOk();
    expect(page.dataSaving()).toBe(false);
    expect(page.liveStatus()).toBe('Datos de «Entrega integradora» guardados.');
  });

  it('keeps the typed values and shows a danger callout when the save fails', () => {
    const { page, view, editActivity } = mount();
    page.setTab('data');
    page.dataName.set('Entrega integradora');

    page.saveData();
    const onError = editActivity.mock.calls[0][4] as (err: unknown) => void;
    onError(new Error('save failed'));
    view.detectChanges();

    expect(page.dataSaving()).toBe(false);
    expect(page.dataName()).toBe('Entrega integradora');
    expect(page.dataError()).toContain('Los datos no se guardaron');
    // The error is a short line in the tab, read out by the alert region.
    expect((view.nativeElement as HTMLElement).querySelector('.tab-body')?.textContent).toContain(
      'Los datos no se guardaron',
    );
  });

  it('rederives prerequisite eligibility from the reloaded store when D becomes mandatory', () => {
    const { page, sectionsSignal } = mount();
    const reasonsOfD = (): readonly string[] | undefined =>
      page
        .canvas()
        ?.units.flatMap(unit => unit.items)
        .find(item => item.id === 'D')?.reasons;
    expect(reasonsOfD()).toEqual(['optional']);

    sectionsSignal.set(
      sectionsSignal().map(section => ({
        ...section,
        activities: section.activities.map(activity =>
          activity.id === 'D' ? { ...activity, isMandatory: true } : activity,
        ),
      })),
    );

    expect(reasonsOfD()).toEqual([]);
  });
});

describe('GraphEditorPageComponent edge editor', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('renders every connection of the node as a pressed-state button', () => {
    const { page, view } = mount();
    // «Conexiones» is folded by default; the rows exist once it is open.
    page.connectionsOpen.set(true);
    view.detectChanges();
    const rows = (view.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
      'button[data-relation-key]',
    );
    expect(rows).toHaveLength(page.ownerRelationRows().length);
    expect(rows[0].getAttribute('aria-pressed')).toBe('false');

    const key = rows[0].getAttribute('data-relation-key');
    rows[0].click();
    view.detectChanges();

    // Pressing a row opens that relation in the panel, in place of the node view.
    expect(page.selectedRelation()?.key).toBe(key);
    expect((view.nativeElement as HTMLElement).querySelector('.edge-editor')).not.toBeNull();
  });

  it('saves the label and visibility of an informational relation by its id', () => {
    const { page, updateRelation } = mount();
    page.selectRelation(relationOf(page, 'A', 'B'));
    page.edgeLabel.set('  Conviene antes ');
    page.edgeVisible.set(false);

    page.saveRelation();

    expect(updateRelation).toHaveBeenCalledWith(
      'r1',
      { label: 'Conviene antes', visible: false },
      expect.any(Function),
      expect.any(Function),
      { inlineError: true },
    );
    const onError = updateRelation.mock.calls[0][3] as (err: unknown) => void;
    onError(new Error('save failed'));
    expect(page.edgeLabel()).toBe('  Conviene antes ');
    expect(page.edgeError()).toContain('La relación no se guardó');
  });

  it('removes an informational relation only after the destructive confirmation', () => {
    const { page, view, removeRelation } = mount();
    page.selectRelation(relationOf(page, 'D', 'C'));

    page.requestRemoveRelation();
    view.detectChanges();
    expect(page.confirmRemoveRelation()).toBe(true);
    expect(removeRelation).not.toHaveBeenCalled();

    page.removeRelation();
    expect(removeRelation).toHaveBeenCalledWith('r2', expect.any(Function), expect.any(Function), {
      inlineError: true,
    });
    const onOk = removeRelation.mock.calls[0][1] as () => void;
    onOk();
    expect(page.selectedRelation()).toBeNull();
  });

  it('marks a REQUIRES relation as pending removal without saving, and undoes it exactly', () => {
    const { page, saveRules, updateRelation } = mount();
    page.onSelectNode({ id: 'F' });
    page.selectRelation(relationOf(page, 'A', 'E'));
    expect(page.requiresInDraft()).toBe(true);

    // «Eliminar relación»: the leaf leaves E's draft; the view stays on the relation.
    page.removeRequiresFromDraft();

    expect(page.selectedRelation()?.key).toBe(relationOf(page, 'A', 'E').key);
    expect(page.requiresInDraft()).toBe(false);
    expect(page.drafts().has('E')).toBe(true);
    expect(saveRules).not.toHaveBeenCalled();
    expect(updateRelation).not.toHaveBeenCalled();
    // The saved arrow stays until E's rule is saved.
    expect(page.graphEdges()).toContainEqual({ from: 'A', to: 'E' });

    // «Deshacer» restores the exact draft, which equals the saved rule, so nothing is pending.
    page.undoRemoveRequires();

    expect(page.requiresInDraft()).toBe(true);
    expect(page.drafts().has('E')).toBe(false);
  });

  it('opens the full rule of the target from a REQUIRES relation', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'F' });
    page.setTab('data');
    page.selectRelation(relationOf(page, 'E', 'F'));

    page.editRequiresRule();

    expect(page.selectedId()).toBe('F');
    expect(page.tab()).toBe('rule');
    expect(page.selectedRelation()).toBeNull();
  });

  it('closes when a node is selected', () => {
    const { page } = mount();
    page.selectRelation(relationOf(page, 'A', 'B'));

    page.onSelectNode({ id: 'C' });

    expect(page.selectedRelation()).toBeNull();
    expect(page.selectedId()).toBe('C');
  });

  it('returns focus to the row on Escape', async () => {
    const { page, view } = mount();
    const host = view.nativeElement as HTMLElement;
    // The rows live in the folded «Conexiones» of the selected node (E).
    page.connectionsOpen.set(true);
    view.detectChanges();
    const key = relationOf(page, 'A', 'E').key;
    const row = host.querySelector<HTMLButtonElement>(`[data-relation-key="${CSS.escape(key)}"]`);
    row?.click();
    view.detectChanges();

    const editor = host.querySelector('.edge-editor');
    expect(editor).not.toBeNull();
    editor?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    view.detectChanges();
    await view.whenStable();

    expect(page.selectedRelation()).toBeNull();
    expect(host.querySelector('.edge-editor')).toBeNull();
    expect(document.activeElement?.getAttribute('data-relation-key')).toBe(key);
  });
});

describe('GraphEditorPageComponent leaving with drafts', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('lets the teacher leave right away without drafts', () => {
    const { page } = mount();
    expect(page.canLeave()).toBe(true);
  });

  it('asks before leaving with drafts: stay keeps them, discard lets the navigation go', async () => {
    const { page } = mount();
    page.setOp(1, 'AND');

    const stay = page.canLeave();
    expect(page.confirmLeave()).toBe(true);
    expect(page.leaveMessage()).toContain('Entrega final');
    page.resolveLeave(false);
    await expect(stay).resolves.toBe(false);
    expect(page.dirty()).toBe(true);

    const leave = page.canLeave();
    page.resolveLeave(true);
    await expect(leave).resolves.toBe(true);
    expect(page.drafts().size).toBe(0);
  });
});

describe('graph connection requests', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('lists the selected node requirements with typed identities and names', () => {
    const { page } = mount();
    expect(page.inspectorPrerequisites()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          ownerId: 'E',
          ownerKind: 'node',
          leafId: 'A',
          leafKind: 'node',
          name: 'Introducción',
        }),
      ]),
    );
  });

  it('uses the shared pessimistic rule command for a canvas arrow', () => {
    const { page, saveRules } = mount();
    const before = page.graphEdges();
    page.removeEdgeFromCanvas({ ownerId: 'E', ownerKind: 'node', leafId: 'A', leafKind: 'node' });
    expect(saveRules).toHaveBeenCalled();
    expect(page.graphEdges()).toEqual(before);
  });

  it('removes a saved leaf without flattening the rest of the rule', () => {
    const { page, saveRules } = mount();
    page.removeSavedConnection({ ownerId: 'E', ownerKind: 'node', leafId: 'A', leafKind: 'node' });
    expect(saveRules).toHaveBeenCalledWith(
      'E',
      expect.objectContaining({
        rule: {
          op: 'AND',
          minXp: 200,
          operands: [{ op: 'OR', operands: [{ elementId: 'B' }, { elementId: 'C' }] }],
        },
      }),
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('removes only the requested typed identity when node and section ids coincide', () => {
    const { page, saveRules, sectionsSignal } = mount();
    sectionsSignal.update(sections =>
      sections.map(section => ({
        ...section,
        activities: section.activities.map(activity =>
          activity.id === 'E'
            ? {
                ...activity,
                rule: {
                  op: 'AND' as const,
                  operands: [
                    { elementId: 'u1', elementType: 'NODE' as const },
                    { elementId: 'u1', elementType: 'SECTION' as const },
                  ],
                },
              }
            : activity,
        ),
      })),
    );
    page.removeSavedConnection({ ownerId: 'E', ownerKind: 'node', leafId: 'u1', leafKind: 'node' });
    expect(saveRules).toHaveBeenCalledWith(
      'E',
      expect.objectContaining({
        rule: {
          op: 'AND',
          operands: [{ elementId: 'u1', elementType: 'SECTION' }],
        },
      }),
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('closes and resets the batch panel from the view menu', () => {
    const { page } = mount();
    page.onViewMenu('batch');
    expect(page.batchActive()).toBe(true);
    expect(page.viewMenuItems().find(item => item.id === 'batch')?.disabled).toBe(false);
    page.batchSources.set([{ id: 'A', kind: 'node' }]);
    page.batchTarget.set({ id: 'u2', kind: 'section' });
    page.onViewMenu('batch');
    expect(page.batchActive()).toBe(false);
    expect(page.batchSources()).toEqual([]);
    expect(page.batchTarget()).toBeNull();
  });

  it('uses the same connection command when picking a section prerequisite', () => {
    const { page, saveUnitRules } = mount();
    page.selectedUnitId.set('u2');
    page.startPickMode();
    page.batchCanvasPick({ id: 'A', kind: 'node' });
    page.saveBatch();
    expect(saveUnitRules).toHaveBeenCalled();
  });

  it('adds an external node as a typed leaf to a section rule', () => {
    const { page, saveUnitRules } = mount();
    page.onConnectionRequested({
      sourceId: 'A',
      sourceKind: 'node',
      targetId: 'u2',
      targetKind: 'section',
    });
    expect(saveUnitRules).toHaveBeenCalledWith(
      'u2',
      expect.objectContaining({
        rule: { op: 'AND', operands: [{ elementId: 'A', elementType: 'NODE' }] },
      }),
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('rejects a node contained by the target section and does not submit', () => {
    const { page, saveUnitRules } = mount();
    page.onConnectionRequested({
      sourceId: 'B',
      sourceKind: 'node',
      targetId: 'u2',
      targetKind: 'section',
    });
    expect(saveUnitRules).not.toHaveBeenCalled();
  });
});

describe('GraphEditorPageComponent roadmap context', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('navigates to the selected secondary roadmap', async () => {
    const { page } = mount({});
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await page.onRoadmapChange('secondary');
    expect(navigate.mock.calls[0][1]?.queryParams).toEqual({
      group: null,
      roadmap: 'secondary',
      node: null,
    });
    expect(navigate.mock.calls[0][1]?.queryParamsHandling).toBe('merge');
  });

  it('removes the roadmap parameter for the primary roadmap', async () => {
    const { page } = mount({ roadmap: 'secondary' });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await page.onRoadmapChange('primary');
    expect(navigate.mock.calls[0][1]?.queryParams).toEqual({
      group: null,
      roadmap: null,
      node: null,
    });
  });

  it('chooses a visible roadmap when the commission changes', async () => {
    const { page } = mount({ roadmap: 'secondary' });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await page.onCommissionChange('other-group');
    expect(navigate.mock.calls[0][1]?.queryParams).toEqual({
      group: 'other-group',
      roadmap: null,
      node: null,
    });
  });

  it('asks before changing roadmaps with unsaved drafts', async () => {
    const { page } = mount();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    page.setOp(1, 'AND');
    const change = page.onRoadmapChange('secondary');
    expect(page.confirmLeave()).toBe(true);
    page.resolveLeave(false);
    await change;
    expect(navigate).not.toHaveBeenCalled();
    expect(page.drafts().size).toBeGreaterThan(0);
  });
});

describe('GraphEditorPageComponent creation entry points', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('creates a missing course roadmap from the empty state and reloads both resources', () => {
    const { view } = mount();
    const store = TestBed.inject(RoadmapStore);
    const api = TestBed.inject(CourseRoadmapsService);
    (store.roadmapStatus as ReturnType<typeof signal<string>>).set('missing');
    view.detectChanges();
    const button = Array.from((view.nativeElement as HTMLElement).querySelectorAll('button')).find(
      element => element.textContent?.includes('Crear mapa del curso'),
    );
    expect(button).toBeTruthy();
    button?.click();
    expect(api.create).toHaveBeenCalledWith('course-1', expect.any(String));
    expect(store.reload).toHaveBeenCalled();
    expect(api.listResource(() => 'course-1').reload).toHaveBeenCalled();
  });

  it('keeps the retry action for a failed roadmap load', () => {
    const { view } = mount();
    const store = TestBed.inject(RoadmapStore);
    (store.roadmapStatus as ReturnType<typeof signal<string>>).set('error');
    view.detectChanges();
    const retry = (view.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'app-error-state button',
    );
    expect(retry).toBeTruthy();
    retry?.click();
    expect(store.reload).toHaveBeenCalled();
  });

  it.each<Record<string, string>>([{}, { roadmap: 'secondary' }])(
    'offers section creation to writers for %o',
    query => {
      const { page, view } = mount(query);
      page.onAddNode();
      view.detectChanges();
      expect(
        (view.nativeElement as HTMLElement).querySelector('app-create-type-chooser')?.textContent,
      ).toContain('Sección');
    },
  );

  it('routes a course-managed section through the form, Courses and roadmap sync', () => {
    const { page, view } = mount({});
    const sections = TestBed.inject(SectionsService);
    const store = TestBed.inject(RoadmapStore);
    page.onAddNode();
    page.onCreateChosen({ kind: 'section', sectionId: '' });
    view.detectChanges();
    expect(
      (view.nativeElement as HTMLElement).querySelector('app-section-form-modal'),
    ).toBeTruthy();
    const value = { title: 'New section', description: 'Description', isVisible: true };
    page.createManagedSection(value);
    expect(sections.createSection).toHaveBeenCalledWith('course-1', value);
    const options = vi.mocked(store.syncSections).mock.calls[0][0];
    expect(options?.quiet).toBe(true);
    expect(options?.includeSecondary).toBe(true);
    expect(typeof options?.onOk).toBe('function');
  });

  it('routes an OWN roadmap section through the creation drawer and store', () => {
    const { page, view } = mount({ roadmap: 'secondary' });
    const store = TestBed.inject(RoadmapStore);
    page.onAddNode();
    page.onCreateChosen({ kind: 'section', sectionId: '' });
    view.detectChanges();
    expect(
      (view.nativeElement as HTMLElement).querySelector('app-node-creation-wizard'),
    ).toBeTruthy();
    const section = { name: 'New section', xpThreshold: 0 };
    page.saveCreatedSection({ section, position: '__end', ruleIds: [], ruleMode: 'AND' });
    expect(store.addSection).toHaveBeenCalledWith(
      section,
      '__end',
      expect.any(Function),
      expect.any(Function),
    );
  });
});
