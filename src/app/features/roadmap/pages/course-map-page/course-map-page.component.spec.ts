import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inject, signal } from '@angular/core';
import { Observable, map, of, throwError } from 'rxjs';

import { CoursesService } from '../../../courses/data-access/courses.service';
import { CohortGroupsService } from '../../../courses/data-access/cohort-groups.service';
import type {
  CourseContent,
  CourseContentDraft,
} from '../../../courses/data-access/course-content.models';
import { CourseContentService } from '../../../courses/data-access/course-content.service';

import { COURSE_SEED_ID, roadmapSeed } from '../../data-access/mocks/seed';
import { InMemoryRoadmapAdapter } from '../../data-access/roadmap/in-memory-roadmap.adapter';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import type { Activity, NodeType, Roadmap } from '../../data-access/roadmap/roadmap.models';
import {
  ITEM_EFFECTS,
  isEditableActivity,
  withSubsections,
} from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { RoadmapRoleService } from '../../data-access/session/roadmap-role.service';
import { SaveFeedbackService } from '../../data-access/feedback/save-feedback.service';
import { I18nPort } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { emptyChallengePoolCatalog } from '../../data-access/challenge-pool/challenge-pool.models';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import { RecoveryNodeService } from '../../data-access/recovery/recovery-node.service';
import { BASE_DIFFICULTY_OPTIONS } from '../../data-access/course-parameters/course-parameters.models';
import { CourseParametersStore } from '../../data-access/course-parameters/course-parameters.store';
import type {
  BackendGraphNodeType,
  BackendGraphView,
  BackendGraphViewEdge,
  BackendGraphViewNode,
  BackendGraphViewSection,
} from '../../data-access/roadmap-http/backend-graph-view.dto';
import { backendGraphViewToRoadmapGraphView } from '../../data-access/roadmap-http/graph-view.mapper';
import { RoadmapGraphViewService } from '../../data-access/roadmap-http/graph-view.service';
import type { RoadmapGraphView } from '../../data-access/roadmap/generic-graph.models';
import { CourseMapPageComponent } from './course-map-page.component';
import { NODE_SLOT_HEIGHT, NODE_SLOT_WIDTH } from './map-layout';

/** Node type of the roadmap as the graph view sends it on the wire (T-18.5). */
const WIRE_NODE_TYPE: Record<NodeType, BackendGraphNodeType> = {
  theory: 'CONTENT',
  'theoretical-challenge': 'THEORETICAL_CHALLENGE',
  'practical-challenge': 'PRACTICAL_CHALLENGE',
  boss: 'EXAM',
  milestone: 'UNIT',
};

/** Pool read the page asks for when the node editor opens; cleared before every test. */
const enableChallengePool = vi.fn();

/** Nodes and edges the wire answers instead of the ones the roadmap holds, for one test. */
let wireNodes: BackendGraphViewNode[] | null = null;
let wireEdges: BackendGraphViewEdge[] | null = null;
let wireSections: BackendGraphViewSection[] | null = null;
/** Makes the next graph read fail, to exercise the map's fallback to the section DTOs. */
let graphFails = false;
let graphReads = 0;
let publishResult: Observable<CourseContent>;
let publishCourseContent: (
  courseCohortId: string,
  draft: CourseContentDraft,
  courseSectionId?: string,
) => Observable<CourseContent>;

const uploadedCourseContent: CourseContent = {
  id: 'content-uploaded-1',
  courseCohortId: COURSE_SEED_ID,
  courseSectionId: 'section-1',
  type: 'FILE',
  title: 'apunte.pdf',
  externalUrl: null,
  fileName: 'apunte.pdf',
  contentType: 'application/pdf',
  size: 1024,
  status: 'READY',
  createdDatetime: '2026-10-24T10:00:00Z',
};

/**
 * The open roadmap as `GET /roadmaps/{id}/graph` carries it, with the positions the teacher saved
 * (the roadmap DTO does not keep them) and one edge per prereq of the roadmap.
 */
function graphWireOf(roadmap: Roadmap | null, roadmapId: string): BackendGraphView {
  const nodes: BackendGraphViewNode[] = withSubsections(roadmap?.sections ?? []).flatMap(section =>
    section.activities.filter(isEditableActivity).map(activity => ({
      id: activity.id,
      sectionId: section.id,
      type: WIRE_NODE_TYPE[activity.type],
      name: activity.name,
      sortOrder: activity.sortOrder ?? 1,
      mandatory: activity.isMandatory,
      available: activity.available !== false,
      x: null,
      y: null,
    })),
  );
  const edges: BackendGraphViewEdge[] = (roadmap?.connections ?? []).map(connection => ({
    id: connection.id,
    sourceId: connection.nodeOriginId,
    targetId: connection.nodeDestinationId,
    relationType: 'requires',
    label: null,
    visible: true,
    affectsUnlock: true,
  }));
  return {
    roadmapId,
    courseId: roadmap?.courseCohortId ?? roadmapId,
    nodes,
    edges,
    layout: {
      // Like the backend, every zone at any depth is a section of the layout too (HU-58)
      sections: withSubsections(roadmap?.sections ?? []).map((section, index) => ({
        id: section.id,
        name: section.name,
        sortOrder: section.order ?? index + 1,
        visible: section.visible !== false,
      })),
      hiddenTypes: [],
    },
  };
}

/**
 * Answers the graph endpoint from the roadmap that is open, so the map is drawn from the wire the
 * way it is in production, and a test can replace the nodes or the edges of one answer.
 */
class FakeRoadmapGraphViewService {
  private readonly store = inject(RoadmapStore);
  private readonly i18n = inject(I18nPort);

  readRoadmapGraph(roadmapId: string): Observable<RoadmapGraphView> {
    graphReads += 1;
    return graphFails ? throwError(() => new Error('graph unavailable')) : of(this.view(roadmapId));
  }

  readCourseGraph(courseId: string): Observable<RoadmapGraphView> {
    graphReads += 1;
    return graphFails ? throwError(() => new Error('graph unavailable')) : of(this.view(courseId));
  }

  private view(id: string): RoadmapGraphView {
    const wire = graphWireOf(this.store.roadmap(), id);
    return backendGraphViewToRoadmapGraphView(
      {
        ...wire,
        nodes: wireNodes ?? wire.nodes,
        edges: wireEdges ?? wire.edges,
        layout: { ...wire.layout, sections: wireSections ?? wire.layout.sections },
      },
      key => this.i18n.t(key),
    );
  }
}

describe('CourseMapPageComponent (teacher map in nodes)', () => {
  beforeEach(() => {
    localStorage.clear();
    enableChallengePool.mockClear();
    wireNodes = null;
    wireEdges = null;
    wireSections = null;
    graphFails = false;
    graphReads = 0;
    publishResult = of(uploadedCourseContent);
    publishCourseContent = vi.fn(() => publishResult);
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
        {
          provide: CohortGroupsService,
          useValue: { listGroups: () => ({ value: signal([]), error: () => undefined }) },
        },
        // The map opens the Motor preview when the staff enters a challenge node.
        { provide: RoadmapRoleService, useValue: { role: (): string => 'TEACHER' } },
        {
          provide: PermissionsService,
          useValue: { can: (capability: string): boolean => capability === 'previewChallenges' },
        },
        // The map reads its nodes, positions and relations from the graph view (T-18.5).
        { provide: RoadmapGraphViewService, useClass: FakeRoadmapGraphViewService },
        // The root node shows the course name, read from Courses.
        {
          provide: CoursesService,
          useValue: {
            getCohortById: (): Observable<object> => of({ courseBaseName: 'Programación IV' }),
          },
        },
        {
          provide: CourseContentService,
          useValue: { publish: publishCourseContent },
        },
        {
          provide: ChallengePoolStore,
          useValue: {
            catalog: signal(emptyChallengePoolCatalog()),
            reload: (): void => undefined,
            enable: enableChallengePool,
          },
        },
        RecoveryNodeService,
        {
          provide: CourseParametersStore,
          useValue: {
            difficultyOptions: signal(BASE_DIFFICULTY_OPTIONS),
            maxRetries: signal(5),
            examTimeLimitMinutes: signal(60),
            xpOf: (key: string): number | null =>
              BASE_DIFFICULTY_OPTIONS.find(option => option.key === key)?.xp ?? null,
          },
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
  }, 60_000);

  it('draws the course, its sections and their nodes with prerequisite edges', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;

    expect(component.store.courseCohortId()).toBe(COURSE_SEED_ID);
    const kinds = component.nodes().map(n => n.kind);
    // The sections are the roots of the map: there is no course node above them.
    expect(kinds).not.toContain('course');
    expect(kinds).toContain('section');
    expect(kinds).toContain('node');
    expect(component.edges().length).toBeGreaterThan(0);
  });

  it('puts the hidden types from the legend switch and reads the graph again', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const put = vi
      .spyOn(TestBed.inject(RoadmapDataPort), 'setHiddenRelationTypes')
      .mockReturnValue(of(void 0));
    const reads = graphReads;

    component.toggleHiddenType('REQUIRES', true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(put).toHaveBeenCalledWith(COURSE_SEED_ID, ['REQUIRES']);
    expect(graphReads).toBeGreaterThan(reads);
  });

  it('publishes uploaded content in the page container and returns the confirmed content', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const file = new File(['content'], 'apunte.pdf', { type: 'application/pdf' });
    const draft: CourseContentDraft = { type: 'FILE', title: 'apunte.pdf', file };

    component.onAssistantContentUpload({ draft, courseSectionId: 'section-1' });
    fixture.detectChanges();

    expect(publishCourseContent).toHaveBeenCalledWith(COURSE_SEED_ID, draft, 'section-1');
    expect(component.uploadedContent()).toEqual(uploadedCourseContent);
    expect(component.contentUploadPending()).toBe(false);
  });

  it('keeps raw backend details out of content upload errors', async () => {
    publishResult = throwError(() => ({ status: 500, error: { detail: 'internal stack trace' } }));
    const fixture = await create();
    const component = fixture.componentInstance;

    component.onAssistantContentUpload({
      draft: { type: 'LINK', title: 'Guía', url: 'https://example.test' },
      courseSectionId: 'section-1',
    });

    expect(component.contentUploadError()).not.toContain('internal stack trace');
    expect(component.contentUploadError()).not.toBeNull();
    expect(component.contentUploadPending()).toBe(false);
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

  it('links a selected node to its rule in the learning map', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const node = component.sections()[0]?.activities[0];
    expect(node).toBeDefined();

    component.select(node?.id ?? '');
    fixture.detectChanges();

    const link = root.querySelector<HTMLAnchorElement>('a[data-testid="open-graph-editor"]');
    expect(link?.textContent?.trim()).toBe('Editar en el mapa de aprendizaje');
    expect(link?.getAttribute('aria-label')).toContain(node?.name ?? '');
    expect(link?.getAttribute('href')).toBe(
      `/roadmap/teacher/course/${COURSE_SEED_ID}/graph?node=${node?.id ?? ''}`,
    );
  });

  it('offers no learning map link for a selected unit', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;

    component.select(component.sections()[0]?.id ?? '');
    fixture.detectChanges();

    expect(root.querySelector('a[data-testid="open-graph-editor"]')).toBeNull();
  });

  it('reads the challenge pool only once the node editor opens', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    expect(enableChallengePool).not.toHaveBeenCalled();

    component.openNewNode(component.sections()[0]?.id ?? '');
    fixture.detectChanges();

    // Opening the editor that offers challenges is what asks the Motor for its catalogues.
    expect(enableChallengePool).toHaveBeenCalled();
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

  it('draws an optional node exactly like a mandatory one (HU-11)', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const sectionId = component.sections()[0]?.id ?? '';

    component.openNewNode(sectionId);
    component.onSave({
      title: 'Lectura opcional',
      description: '',
      nodeType: 'theory',
      url: '',
      isMandatory: false,
    });
    fixture.detectChanges();

    const created = component.store.sectionById(sectionId)?.activities.at(-1);
    expect(created?.isMandatory).toBe(false);
    // Both the layout and the SVG carry it: it is not filtered by being optional.
    expect(component.nodes().some(n => n.id === created?.id && n.kind === 'node')).toBe(true);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector(`#node-elem-${created?.id}`)).not.toBeNull();
  });

  it('does not PATCH item effects when an edit leaves them unchanged', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const section = component.sections()[0];
    const activity = section?.activities[0];
    if (!section || !activity) throw new Error('seed section without activities');
    const updateItemEffects = vi.spyOn(component.store, 'updateItemEffects');

    component.select(activity.id);
    component.openEdit();
    component.onSave({
      title: activity.name,
      description: activity.description ?? '',
      // A node without an override allows every item, so the full list is no change.
      allowedItemEffects: [...(activity.allowedItemEffects ?? ITEM_EFFECTS)],
    });

    expect(updateItemEffects).not.toHaveBeenCalled();
  });

  it('PATCHes an empty list on a node without an override, so it allows no item', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const section = component.sections()[0];
    const activity = section?.activities.find(a => a.allowedItemEffects === undefined);
    if (!section || !activity) throw new Error('seed section without a node lacking an override');
    const updateItemEffects = vi.spyOn(component.store, 'updateItemEffects');

    component.select(activity.id);
    component.openEdit();
    component.onSave({
      title: activity.name,
      description: activity.description ?? '',
      allowedItemEffects: [],
    });

    expect(updateItemEffects).toHaveBeenCalledWith(
      activity.id,
      [],
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('does not PATCH item effects when the dialog sends no list', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const section = component.sections()[0];
    const activity = section?.activities[0];
    if (!section || !activity) throw new Error('seed section without activities');
    const updateItemEffects = vi.spyOn(component.store, 'updateItemEffects');

    component.select(activity.id);
    component.openEdit();
    component.onSave({ title: activity.name, description: activity.description ?? '' });

    expect(updateItemEffects).not.toHaveBeenCalled();
  });

  it('PATCHes item effects when an edit changes the allowed set', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const section = component.sections()[0];
    const activity = section?.activities[0];
    if (!section || !activity) throw new Error('seed section without activities');
    const updateItemEffects = vi.spyOn(component.store, 'updateItemEffects');

    component.select(activity.id);
    component.openEdit();
    component.onSave({
      title: activity.name,
      description: activity.description ?? '',
      allowedItemEffects: ['ABSORB_FAILURE'],
    });

    expect(updateItemEffects).toHaveBeenCalledWith(
      activity.id,
      ['ABSORB_FAILURE'],
      expect.any(Function),
      expect.any(Function),
    );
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

  describe('removing a node: at once, or through its dependents', () => {
    interface Picked {
      fixture: ComponentFixture<CourseMapPageComponent>;
      component: CourseMapPageComponent;
      sectionId: string;
      before: number;
      targetId: string;
      dependentNames: string[];
    }

    /** Selects a node: one nothing depends on, or one other nodes require (made so if needed). */
    async function withSelectedNode(withDependents: boolean): Promise<Picked> {
      const fixture = await create();
      const component = fixture.componentInstance;
      const section = component.sections().find(s => s.activities.length >= 3);
      if (!section) throw new Error('seed without a section of three nodes');
      const [first, second, third] = section.activities;
      if (withDependents) {
        component.onRulesSave(second.id, { mode: 'AND', prerequisiteIds: [first.id] });
        component.onRulesSave(third.id, { mode: 'AND', prerequisiteIds: [first.id] });
      }
      const origins = new Set(component.store.connections().map(c => c.nodeOriginId));
      const target = withDependents
        ? first
        : section.activities.find(activity => !origins.has(activity.id));
      if (!target) throw new Error('no node without dependents in the section');
      component.select(target.id);
      fixture.detectChanges();
      return {
        fixture,
        component,
        sectionId: section.id,
        before: component.countsFor(section.id).nodes,
        targetId: target.id,
        dependentNames: withDependents ? [second.name, third.name] : [],
      };
    }

    const actionsOf = (fixture: ComponentFixture<CourseMapPageComponent>): HTMLButtonElement[] =>
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
          'generic-modal .modal-actions button',
        ),
      );

    const button = (
      fixture: ComponentFixture<CourseMapPageComponent>,
      label: string,
    ): HTMLButtonElement => {
      const found = actionsOf(fixture).find(b => b.textContent?.trim() === label);
      if (!found) throw new Error(`no «${label}» button in the dialog`);
      return found;
    };

    it('removes a node nothing depends on at once, without asking', async () => {
      const { fixture, component, sectionId, before } = await withSelectedNode(false);
      const remove = vi.spyOn(TestBed.inject(RoadmapDataPort), 'removeActivity');

      component.handleCanvasKey(new KeyboardEvent('keydown', { key: 'Delete' }));
      fixture.detectChanges();

      expect(actionsOf(fixture)).toHaveLength(0);
      expect(remove).toHaveBeenCalledTimes(1);
      expect(component.countsFor(sectionId).nodes).toBe(before - 1);
      expect(component.selId()).toBe('');
    });

    it('asks about a node other nodes require, names them and removes nothing yet', async () => {
      const { fixture, component, sectionId, before, dependentNames } =
        await withSelectedNode(true);

      component.requestRemoveSelected();
      fixture.detectChanges();

      const text = (fixture.nativeElement as HTMLElement).querySelector(
        'generic-modal',
      )?.textContent;
      for (const name of dependentNames) expect(text).toContain(name);
      expect(actionsOf(fixture).map(b => b.textContent?.trim())).toEqual([
        'Cancelar',
        'Borrar igual',
        'Editar dependientes',
      ]);
      expect(component.countsFor(sectionId).nodes).toBe(before);
    });

    it('keeps the roadmap and the selection when it is cancelled', async () => {
      const { fixture, component, sectionId, before, targetId } = await withSelectedNode(true);
      component.requestRemoveSelected();
      fixture.detectChanges();

      button(fixture, 'Cancelar').click();
      fixture.detectChanges();

      expect(actionsOf(fixture)).toHaveLength(0);
      expect(component.countsFor(sectionId).nodes).toBe(before);
      expect(component.selId()).toBe(targetId);
    });

    it('removes it once with «Borrar igual»', async () => {
      const { fixture, component, sectionId, before } = await withSelectedNode(true);
      const remove = vi.spyOn(TestBed.inject(RoadmapDataPort), 'removeActivity');
      component.requestRemoveSelected();
      fixture.detectChanges();

      button(fixture, 'Borrar igual').click();
      fixture.detectChanges();

      expect(remove).toHaveBeenCalledTimes(1);
      expect(component.countsFor(sectionId).nodes).toBe(before - 1);
      expect(actionsOf(fixture)).toHaveLength(0);
    });

    it('opens the rules of each dependent in turn and comes back to the map with the node', async () => {
      const { fixture, component, targetId } = await withSelectedNode(true);
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      const dependents = [
        ...new Set(
          component.store
            .connections()
            .filter(c => c.nodeOriginId === targetId)
            .map(c => c.nodeDestinationId),
        ),
      ];
      component.requestRemoveSelected();
      fixture.detectChanges();

      button(fixture, 'Editar dependientes').click();
      fixture.detectChanges();

      expect(actionsOf(fixture)).toHaveLength(0);
      const target = navigate.mock.calls[0][0];
      const first = router.parseUrl(
        typeof target === 'string' ? target : router.serializeUrl(target),
      );
      expect(first.root.children['primary'].segments.at(-1)?.path).toBe('requirements');
      expect(first.queryParams['id']).toBe(dependents[0]);
      const second = router.parseUrl(first.queryParams['returnUrl'] as string);
      expect(second.queryParams['id']).toBe(dependents[1]);
      const back = router.parseUrl(second.queryParams['returnUrl'] as string);
      expect(back.queryParams['select']).toBe(targetId);
    });

    it('reports a backend error, keeps the node and keeps it selected', async () => {
      const { fixture, component, sectionId, before, targetId } = await withSelectedNode(true);
      vi.spyOn(TestBed.inject(RoadmapDataPort), 'removeActivity').mockReturnValue(
        throwError(() => new Error('boom')),
      );
      const reported = vi.spyOn(TestBed.inject(SaveFeedbackService), 'error');
      component.requestRemoveSelected();
      fixture.detectChanges();

      button(fixture, 'Borrar igual').click();
      fixture.detectChanges();

      expect(reported).toHaveBeenCalledTimes(1);
      expect(component.selId()).toBe(targetId);
      expect(component.countsFor(sectionId).nodes).toBe(before);
    });

    it('selects the node named by ?select= when the map comes back', async () => {
      const fixture = await create();
      const component = fixture.componentInstance;
      const node = component.nodes().find(n => n.kind === 'node' && !n.boundary);
      if (!node) throw new Error('no node to select');

      await TestBed.inject(Router).navigateByUrl(`/?select=${node.id}`);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(component.selId()).toBe(node.id);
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
    component.requirementsSectionOpen.set(true);
    fixture.detectChanges();
    const rulesButton = Array.from(
      root.querySelectorAll<HTMLElement>('.side-fold-body generic-button'),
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

    it('preloads the saved window, limits and lives policy when reopening a node', async () => {
      const state = {
        availableFrom: '2026-10-23T10:00:00Z',
        availableUntil: '2026-10-24T10:00:00Z',
        allowedRetries: 2,
        timeLimitMinutes: 45,
        livesPolicy: 'RECOVERY' as const,
      };
      const { fixture, nodeId } = await createWithArchivedNode(state);
      const component = fixture.componentInstance;
      component.select(nodeId);
      component.openEdit();
      expect(component.dlg()).toMatchObject(state);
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
        {
          id: 'sub-1',
          name: 'Bosque de práctica',
          xpThreshold: 0,
          order: 99,
          activities: [],
          parentSectionId: seed.sections[0].id,
        },
      ];
      localStorage.setItem('roadmap-mock-v3', JSON.stringify(seed));
    }

    /** The "Subsections" list of the open panel. */
    function subsectionList(fixture: ComponentFixture<CourseMapPageComponent>, of: string) {
      return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
        `section[aria-label="Subsecciones de ${of}"]`,
      );
    }

    /** A button of the side panel by its text. */
    function buttonByText(
      fixture: ComponentFixture<CourseMapPageComponent>,
      text: string,
    ): HTMLButtonElement | undefined {
      return [
        ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
      ].find(button => button.textContent?.trim() === text);
    }

    it('lists the subsections of the selected unit, and a row opens one', async () => {
      seedWithSubsection();
      const fixture = await create();
      const component = fixture.componentInstance;
      const unit = component.sections()[0];
      component.select(unit.id);
      fixture.detectChanges();

      const list = subsectionList(fixture, unit.name);
      expect(list?.querySelector('h3')?.textContent).toContain('Subsecciones (1)');
      expect(list?.textContent).toContain('Bosque de práctica');
      expect(list?.textContent).toContain('Nodos: 0 · Subsecciones: 0');

      list?.querySelector<HTMLButtonElement>('button.row')?.click();
      fixture.detectChanges();

      const root = fixture.nativeElement as HTMLElement;
      expect(component.selected()?.id).toBe('sub-1');
      expect(root.querySelector('.side-head')?.textContent).toContain('Subsección');
      expect(root.textContent).toContain(`Volver a ${unit.name}`);
      // A zone is not managed in Courses, a unit is
      expect(root.textContent).not.toContain('Las unidades se gestionan en Materias');
    });

    it('creates the challenge inside the subsection, not in its unit', async () => {
      seedWithSubsection();
      const fixture = await create();
      const component = fixture.componentInstance;
      const unitId = component.sections()[0]?.id ?? '';
      const unitNodesBefore = component.store.sectionById(unitId)?.activities.length;
      component.select('sub-1');
      fixture.detectChanges();

      buttonByText(fixture, '+ Nodo en esta subsección')?.click();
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

    it('says a unit has no subsections yet, and still offers to add one', async () => {
      const fixture = await create();
      const component = fixture.componentInstance;
      const unit = component.sections()[0];

      component.select(unit.id);
      fixture.detectChanges();

      const list = subsectionList(fixture, unit.name);
      expect(list?.textContent).toContain('Subsecciones (0)');
      expect(list?.textContent).toContain('Todavía no tiene subsecciones.');
      expect(buttonByText(fixture, '+ Subsección')).toBeTruthy();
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

    it('draws each zone as a group of its own, with its nodes in it', async () => {
      const { unitId } = seedWithZoneNode();
      const fixture = await create();
      const component = fixture.componentInstance;

      const groups = component.groupBounds().map(group => [group.id, group.name]);
      const node = component.nodes().find(n => n.id === 'zone-node')!;
      expect(groups).toContainEqual([unitId, component.store.sectionById(unitId)!.name]);
      expect(groups).toContainEqual(['zone-1', 'Bosque de práctica']);
      expect(node.sectionId).toBe('zone-1');
    });

    it('creates a zone inside the selected unit from its panel', async () => {
      const { unitId } = seedWithZoneNode();
      const fixture = await create();
      const component = fixture.componentInstance;
      const root = fixture.nativeElement as HTMLElement;
      component.select(unitId);
      fixture.detectChanges();

      buttonByText(fixture, '+ Subsección')?.click();
      fixture.detectChanges();
      expect(component.zoneParent()).toBe(unitId);
      expect(root.querySelector('form[aria-label]')).toBeTruthy();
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

      const offered = component
        .zoneCandidates('zone-1')
        .filter(candidate => !candidate.blocked)
        .map(candidate => candidate.id);

      expect(offered).toContain(component.sections()[0].id);
      expect(offered).not.toContain(unitId);
      expect(offered).not.toContain('zone-1');
    });

    it('opens the rules editor of a zone from its panel and saves its rule', async () => {
      seedWithZoneNode();
      const fixture = await create();
      const component = fixture.componentInstance;
      const firstUnit = component.sections()[0].id;
      component.select('zone-1');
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

    it('creates a zone inside a zone from its panel, and draws it as a group too', async () => {
      seedWithZoneNode();
      const fixture = await create();
      const component = fixture.componentInstance;
      const root = fixture.nativeElement as HTMLElement;
      component.select('zone-1');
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
      expect(component.groupBounds().map(group => group.id)).toContain(inner[0].id);
      expect(subsectionList(fixture, 'Bosque de práctica')?.textContent).toContain(
        'Claro del bosque',
      );
      expect(root.textContent).toContain('Subsecciones (1)');
    });

    it('renames a zone from its panel, keeping the rest of it', async () => {
      seedWithZoneNode();
      const fixture = await create();
      const component = fixture.componentInstance;
      component.select('zone-1');
      fixture.detectChanges();

      buttonByText(fixture, 'Editar nombre')?.click();
      fixture.detectChanges();
      expect(component.zoneRename()).toEqual({ id: 'zone-1', draft: 'Bosque de práctica' });
      component.zoneRename.set({ id: 'zone-1', draft: 'Bo' });
      component.saveZoneRename(new Event('submit'));
      expect(component.zoneError()).toBe('Entre 3 y 80 caracteres');

      component.zoneRename.set({ id: 'zone-1', draft: 'Bosque encantado' });
      component.saveZoneRename(new Event('submit'));
      fixture.detectChanges();

      const zone = component.store.sectionById('zone-1');
      expect(zone?.name).toBe('Bosque encantado');
      expect(zone?.activities.map(a => a.id)).toEqual(['zone-node']);
      expect(component.zoneRename()).toBeNull();
    });

    it('deletes a zone after asking, and goes back to the section that held it', async () => {
      const { unitId } = seedWithZoneNode();
      const fixture = await create();
      const component = fixture.componentInstance;
      component.select('zone-1');
      fixture.detectChanges();

      buttonByText(fixture, 'Borrar')?.click();
      fixture.detectChanges();
      expect(component.zoneRemoveTarget()).toEqual({
        id: 'zone-1',
        label: 'Bosque de práctica',
        parentId: unitId,
      });
      expect(component.store.sectionById('zone-1')).toBeTruthy();

      component.confirmRemoveZone();
      fixture.detectChanges();

      expect(component.store.sectionById('zone-1')).toBeUndefined();
      expect(component.store.sectionById(unitId)?.subsections ?? []).toEqual([]);
      expect(component.selected()?.id).toBe(unitId);
    });

    it('does not delete a zone that still holds zones: the inner ones go first', async () => {
      seedWithZoneNode();
      const fixture = await create();
      const component = fixture.componentInstance;
      component.select('zone-1');
      component.openNewZone('zone-1');
      component.zoneDraft.set('Claro del bosque');
      component.saveNewZone('zone-1', new Event('submit'));
      fixture.detectChanges();

      expect(buttonByText(fixture, 'Borrar')?.disabled).toBe(true);
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'primero borrá las subsecciones que tiene adentro',
      );
      component.requestRemoveZone('zone-1');
      expect(component.zoneRemoveTarget()).toBeNull();
    });

    it('offers neither renaming nor deleting a unit: units are managed in Courses', async () => {
      const { unitId } = seedWithZoneNode();
      const fixture = await create();
      const component = fixture.componentInstance;
      component.select(unitId);
      fixture.detectChanges();

      expect(buttonByText(fixture, 'Editar nombre')).toBeUndefined();
      expect(buttonByText(fixture, 'Borrar')).toBeUndefined();
      component.requestRemoveZone(unitId);
      expect(component.zoneRemoveTarget()).toBeNull();
    });

    it('leaves the name and the removal of a subsection made in General to General', async () => {
      const seed = roadmapSeed();
      seed.sections[0].subsections = [
        {
          id: 'from-courses',
          name: 'Práctica guiada',
          xpThreshold: 0,
          order: 1,
          activities: [],
          parentSectionId: seed.sections[0].id,
          courseSectionId: 'courses-practice',
        },
      ];
      localStorage.setItem('roadmap-mock-v3', JSON.stringify(seed));
      const fixture = await create();
      const component = fixture.componentInstance;
      component.select('from-courses');
      fixture.detectChanges();

      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'Esta subsección viene de General',
      );
      expect(buttonByText(fixture, 'Editar nombre')).toBeUndefined();
      expect(buttonByText(fixture, 'Borrar')).toBeUndefined();
      // Everything else of a zone stays: its challenges, its rules and its own subsections
      expect(buttonByText(fixture, '+ Nodo en esta subsección')).toBeTruthy();
      expect(buttonByText(fixture, 'Reglas')).toBeTruthy();
      expect(buttonByText(fixture, '+ Subsección')).toBeTruthy();
      component.openZoneRename('from-courses');
      component.requestRemoveZone('from-courses');
      expect(component.zoneRename()).toBeNull();
      expect(component.zoneRemoveTarget()).toBeNull();
    });
  });

  describe('side panel of a selected node (M-11)', () => {
    async function withNodeSelected(): Promise<{
      fixture: ComponentFixture<CourseMapPageComponent>;
      component: CourseMapPageComponent;
      root: HTMLElement;
    }> {
      const fixture = await create();
      const component = fixture.componentInstance;
      const activity = component.sections()[0]?.activities[0];
      if (!activity) throw new Error('seed section without activities');
      component.select(activity.id);
      fixture.detectChanges();
      return { fixture, component, root: fixture.nativeElement as HTMLElement };
    }

    it('leads with one primary action and keeps the rest in a menu', async () => {
      const { component, root } = await withNodeSelected();

      const primary = Array.from(root.querySelectorAll('.side-primary generic-button')).map(
        button => button.textContent?.trim(),
      );
      expect(primary[0]).toBeTruthy();
      expect(primary.length).toBeLessThanOrEqual(2);
      expect(root.querySelector('.side-primary generic-dropdown')).not.toBeNull();
      // The old pile of equal buttons is gone
      expect(root.querySelectorAll('.side-actions generic-button').length).toBe(0);
      expect(component.nodeMenuItems().map(item => item.id)).toContain('connect');
    });

    it('puts the destructive action last in the menu and marks it as danger', async () => {
      const { component } = await withNodeSelected();

      const items = component.nodeMenuItems();
      expect(items.at(-1)).toMatchObject({ id: 'delete', danger: true });
      expect(items.filter(item => item.danger).length).toBe(1);
    });

    it('folds the requirements and the location until they are asked for', async () => {
      const { component, root } = await withNodeSelected();

      expect(component.requirementsSectionOpen()).toBe(false);
      expect(component.locationSectionOpen()).toBe(false);
      expect(root.querySelectorAll('.map-side generic-disclosure').length).toBe(2);
      // The unit the node lives in stays visible while the section is folded
      expect(component.selectedUnitName()).not.toBe('');
    });

    it('builds the requirements link as a URL with query params, not an encoded path', async () => {
      const { component } = await withNodeSelected();

      const url = component.requirementsLink('node', 'node-1').toString();
      expect(url).toContain('/requirements?owner=node&id=node-1&returnUrl=');
      expect(url).not.toContain('%3F');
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
    expect(component.liveAnnouncement()).toBe(
      'No se puede crear el prerrequisito: el nodo de origen es este mismo elemento.',
    );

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

  describe('circular nodes with labelled arrows', () => {
    it('draws a circle with the glyph inside and the title underneath, never a card', async () => {
      const fixture = await create();
      const component = fixture.componentInstance;
      const node = component.nodes().find(candidate => candidate.kind === 'node');
      if (!node) throw new Error('map without nodes');
      const root = fixture.nativeElement as HTMLElement;
      const rendered = root.querySelector<SVGGElement>(`#node-elem-${node.id}`);
      if (!rendered) throw new Error('node not rendered');

      const circle = rendered.querySelector<SVGCircleElement>('.node-circle');
      expect(circle).not.toBeNull();
      expect(Number(circle?.getAttribute('r'))).toBeGreaterThan(20);
      // Nothing of the old rectangular card survives.
      expect(rendered.querySelector('rect')).toBeNull();

      const glyph = rendered.querySelector<SVGTextElement>('.node-glyph');
      expect(glyph?.textContent?.trim()).toBeTruthy();

      const title = rendered.querySelector<SVGTextElement>('.node-title');
      expect(title?.textContent?.trim()).toBeTruthy();
      // The title sits under the circle, not inside it.
      expect(Number(title?.getAttribute('y'))).toBeGreaterThan(Number(circle?.getAttribute('r')));
    });

    it('keeps the focus ring, the selected ring and the keyboard role on the circle', async () => {
      const fixture = await create();
      const component = fixture.componentInstance;
      const node = component.nodes().find(candidate => candidate.kind === 'node');
      if (!node) throw new Error('map without nodes');
      component.select(node.id);
      fixture.detectChanges();

      const root = fixture.nativeElement as HTMLElement;
      const rendered = root.querySelector<SVGGElement>(`#node-elem-${node.id}`);

      expect(rendered?.getAttribute('role')).toBe('button');
      expect(rendered?.getAttribute('tabindex')).toBe('0');
      expect(rendered?.getAttribute('aria-label')).toContain(node.label);
      expect(rendered?.querySelector('.node-focus-ring')).not.toBeNull();
      expect(rendered?.querySelector('.node-selection-ring')).not.toBeNull();
    });

    it('writes the type of the relation above its arrow', async () => {
      const fixture = await create();
      const component = fixture.componentInstance;
      const draggable = component.edges().find(edge => edge.kind !== 'tree');
      if (!draggable) throw new Error('map without relations');
      const root = fixture.nativeElement as HTMLElement;

      const labels = [...root.querySelectorAll('.map-edge-group .edge-label-text')].map(label =>
        label.textContent?.trim(),
      );
      expect(labels).toContain(draggable.typeLabel);
      expect(labels).toContain('Requiere');
      const line = root.querySelector<SVGPathElement>('.map-edge-group .map-edge-line');
      expect(line?.getAttribute('marker-end')).toContain('map-edge-arrow');
    });

    it('draws the unit start and end as nodes too, with their own glyph', async () => {
      const fixture = await create();
      const component = fixture.componentInstance;
      const unit = component.sections()[0];
      if (!unit) throw new Error('seed without sections');
      wireNodes = [
        ...graphWireOf(component.store.roadmap(), COURSE_SEED_ID).nodes,
        {
          id: 'start-node',
          sectionId: unit.id,
          type: 'START',
          name: 'Bienvenidos',
          sortOrder: 0,
          mandatory: true,
          available: true,
          x: null,
          y: null,
        },
      ];
      TestBed.inject(RoadmapStore).reload();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const rendered = (fixture.nativeElement as HTMLElement).querySelector<SVGGElement>(
        '#node-elem-start-node',
      );
      expect(rendered).not.toBeNull();
      expect(rendered?.querySelector('.node-circle')).not.toBeNull();
      expect(rendered?.querySelector('.node-glyph')?.textContent).toContain('🚩');
      expect(rendered?.getAttribute('aria-label')).toContain('Inicio de la unidad');
    });
  });

  describe('the graph view the API answers (T-18.5)', () => {
    /** Makes the map read the graph again, as every mutation of the roadmap does. */
    async function readAgain(fixture: ComponentFixture<CourseMapPageComponent>): Promise<void> {
      TestBed.inject(RoadmapStore).reload();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    }

    const wireOf = (component: CourseMapPageComponent): BackendGraphView =>
      graphWireOf(component.store.roadmap(), COURSE_SEED_ID);

    it('re-reads each roadmap snapshot while keeping the content revision stable when identical', async () => {
      const fixture = await create();
      const internals = fixture.componentInstance as unknown as {
        graphRequest: () => { revision: string };
      };
      const initialRevision = internals.graphRequest().revision;
      const initialReads = graphReads;
      const port = TestBed.inject(RoadmapDataPort);
      const getRoadmap = port.getRoadmap.bind(port);
      vi.spyOn(port, 'getRoadmap').mockImplementation(id =>
        getRoadmap(id).pipe(
          map(roadmap => ({
            ...roadmap,
            sections: roadmap.sections.map((section, sectionIndex) => ({
              ...section,
              activities: section.activities.map((activity, activityIndex) =>
                sectionIndex === 0 && activityIndex === 0
                  ? { ...activity, name: `${activity.name} renamed` }
                  : activity,
              ),
            })),
          })),
        ),
      );

      await readAgain(fixture);
      const renamedRevision = internals.graphRequest().revision;
      expect(renamedRevision).not.toBe(initialRevision);
      const renamedReads = graphReads;
      expect(renamedReads).toBeGreaterThan(initialReads);

      await readAgain(fixture);
      expect(internals.graphRequest().revision).toBe(renamedRevision);
      expect(graphReads).toBeGreaterThan(renamedReads);
    });

    it('draws a node where the teacher saved it instead of its automatic cell', async () => {
      const fixture = await create();
      const component = fixture.componentInstance;
      const activity = component.sections()[0]?.activities[0];
      if (!activity) throw new Error('seed section without activities');
      wireNodes = wireOf(component).nodes.map(node =>
        node.id === activity.id ? { ...node, x: 940, y: 520 } : node,
      );

      await readAgain(fixture);

      const drawn = component.nodes().find(node => node.id === activity.id);
      expect(drawn).toMatchObject({ x: 940, y: 520 });
      // The unit box follows the node the teacher placed: it is not cut by the old cell.
      const box = component.groupBounds().find(group => group.id === drawn?.sectionId);
      expect(box?.x).toBeLessThanOrEqual(940 - NODE_SLOT_WIDTH / 2);
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThanOrEqual(520 + NODE_SLOT_HEIGHT / 2);
    });

    it('places unsaved nodes at finite distinct positions in their unit', async () => {
      const fixture = await create();
      const component = fixture.componentInstance;
      const [first, second] = component.sections()[0]?.activities ?? [];
      if (!first || !second) throw new Error('seed without a chain of nodes');

      const nodes = component.nodes();
      const before = nodes.find(node => node.id === first.id);
      const after = nodes.find(node => node.id === second.id);

      expect(before).toBeDefined();
      expect(after).toBeDefined();
      expect(Number.isFinite(before?.x)).toBe(true);
      expect(Number.isFinite(before?.y)).toBe(true);
      expect(Number.isFinite(after?.x)).toBe(true);
      expect(Number.isFinite(after?.y)).toBe(true);
      expect({ x: before?.x, y: before?.y }).not.toEqual({ x: after?.x, y: after?.y });
      expect(before?.sectionId).toBe(after?.sectionId);
    });

    it('draws a hidden relation muted, with its own style, direction and translated label', async () => {
      const fixture = await create();
      const component = fixture.componentInstance;
      const ids = component.sections().flatMap(section => section.activities.map(a => a.id));
      const [source, target] = ids.slice(-2);
      wireEdges = [
        ...wireOf(component).edges,
        {
          id: 'e-recommends-hidden',
          sourceId: source,
          targetId: target,
          relationType: 'recommends',
          label: null,
          visible: false,
          affectsUnlock: false,
        },
      ];

      await readAgain(fixture);

      const edge = component.edges().find(candidate => candidate.id === 'e-recommends-hidden');
      expect(edge).toMatchObject({
        relationType: 'RECOMMENDS',
        lineStyle: 'dashed',
        directed: true,
        variant: 'muted',
      });
      expect(edge?.typeLabel).toBe('Recomienda');
      // The line always names the real type; the panel and the legend say it is hidden.
      expect(edge?.visible).toBe(false);
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('.map-edge-group.edge-relation.edge-muted')).not.toBeNull();
    });

    it('keeps drawing a node the graph view marks as optional, with its own badge', async () => {
      const fixture = await create();
      const component = fixture.componentInstance;
      const activity = component.sections()[0]?.activities[0];
      if (!activity) throw new Error('seed section without activities');
      wireNodes = wireOf(component).nodes.map(node =>
        node.id === activity.id ? { ...node, mandatory: false } : node,
      );

      await readAgain(fixture);

      expect(component.nodes().some(node => node.id === activity.id && node.kind === 'node')).toBe(
        true,
      );
      const root = fixture.nativeElement as HTMLElement;
      const rendered = root.querySelector(`#node-elem-${activity.id}`);
      expect(rendered).not.toBeNull();
      // Optional is said with the badge and the accessible name, never with the colour alone.
      expect(rendered?.querySelector('.node-badge-requirement')?.textContent).toContain('☆');
      expect(rendered?.getAttribute('aria-label')).toContain('Opcional');
    });

    it('draws a unit Courses hides with its hidden flag instead of dropping it', async () => {
      const fixture = await create();
      const component = fixture.componentInstance;
      const unit = component.sections()[1];
      if (!unit) throw new Error('seed without two sections');
      const wire = wireOf(component);
      wireSections = wire.layout.sections.map(section =>
        section.id === unit.id ? { ...section, visible: false } : section,
      );

      await readAgain(fixture);

      expect(component.groupBounds().find(group => group.id === unit.id)?.hidden).toBe(true);
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('.map-group-box.group-hidden')).not.toBeNull();
    });

    it('keeps drawing the roadmap from the sections when the graph read fails', async () => {
      graphFails = true;
      const fixture = await create();
      const component = fixture.componentInstance;

      expect(component.nodes().filter(node => node.kind === 'node').length).toBeGreaterThan(0);
      expect(component.edges().some(edge => edge.kind === 'prereq')).toBe(true);
    });

    it('draws the unit start and end as read-only boundary nodes', async () => {
      const fixture = await create();
      const component = fixture.componentInstance;
      const unit = component.sections()[0];
      if (!unit) throw new Error('seed without sections');
      wireNodes = [
        ...wireOf(component).nodes,
        {
          id: 'start-1',
          sectionId: unit.id,
          type: 'START',
          name: 'Bienvenidos',
          sortOrder: 0,
          mandatory: true,
          available: true,
          x: null,
          y: null,
        },
      ];

      await readAgain(fixture);

      const drawn = component.nodes().find(node => node.id === 'start-1');
      expect(drawn).toMatchObject({ boundary: 'start', detail: 'Inicio de la unidad' });
      component.select('start-1');
      fixture.detectChanges();
      component.openEdit();
      expect(component.dlg()).toBeNull();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'Este nodo lo crea el sistema',
      );
    });

    it('never lets the map move, remove or connect a boundary card', async () => {
      const fixture = await create();
      const component = fixture.componentInstance;
      const unit = component.sections()[0];
      if (!unit) throw new Error('seed without sections');
      wireNodes = [
        ...wireOf(component).nodes,
        {
          id: 'start-1',
          sectionId: unit.id,
          type: 'START',
          name: 'Bienvenidos',
          sortOrder: 0,
          mandatory: true,
          available: true,
          x: null,
          y: null,
        },
      ];

      await readAgain(fixture);
      const editable = component.nodes().find(node => node.kind === 'node' && !node.boundary);
      if (!editable) throw new Error('no editable node to connect');

      component.select('start-1');
      component.moveSelected(1);
      component.requestRemoveSelected();

      expect(component.removeTarget()).toBeNull();
      expect(component.canConnect(editable.id, 'start-1')).toBe(false);
      expect(component.canConnect('start-1', editable.id)).toBe(false);
    });
  });

  it('opens the Motor preview when the staff enters a challenge node', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const activity = component
      .sections()
      .flatMap(section => section.activities)
      .find(node => !!node.challengeId);
    if (!activity) throw new Error('seed without a challenge node');
    const drawn = component.nodes().find(node => node.id === activity.id);
    if (!drawn) throw new Error('challenge node not drawn');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    component.select(activity.id);
    component.onDbl(drawn);

    expect(navigate.mock.calls[0]?.[0]).toEqual(['/challenges', activity.challengeId, 'preview']);
    expect(navigate.mock.calls[0]?.[1]).toMatchObject({
      queryParams: {
        origin: 'roadmap',
        nodeId: activity.id,
        courseCohortId: COURSE_SEED_ID,
      },
    });
    expect(component.dlg()).toBeNull();
  });

  it('keeps the edit dialog for a node without a challenge', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    const activity = component
      .sections()
      .flatMap(section => section.activities)
      .find(node => isEditableActivity(node) && !node.challengeId);
    if (!activity) throw new Error('seed without a plain node');
    const drawn = component.nodes().find(node => node.id === activity.id);
    if (!drawn) throw new Error('plain node not drawn');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    component.select(activity.id);
    component.onDbl(drawn);

    expect(navigate).not.toHaveBeenCalled();
    expect(component.dlg()?.nodeId).toBe(activity.id);
  });
});
