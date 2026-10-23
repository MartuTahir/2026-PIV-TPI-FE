import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';

import { catchError, distinctUntilChanged, of, switchMap } from 'rxjs';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { LoggerService } from '../../../../core/logger/logger.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { injectCourseName } from '../../data-access/course-name';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import type { MaterialChoices } from '../../data-access/roadmap/roadmap.models';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import type {
  Activity,
  Difficulty,
  IconKey,
  NodeType,
  PrerequisiteMode,
  RuleGroup,
} from '../../data-access/roadmap/roadmap.models';
import { isEditableActivity, prerequisiteModeOf } from '../../data-access/roadmap/roadmap.models';
import type { ItemEffect } from '../../data-access/roadmap/roadmap.models';
import {
  CatalogManageService,
  mapOffer,
} from '../../../marketplace/data-access/catalog-manage.service';
import type { CourseCatalogManageOffer } from '../../../marketplace/data-access/catalog-manage.models';
import { combinedRuleOf, needsRuleTree } from '../../domain/rule-tree';
import { draftFromRule, requirementSummary } from '../../domain/requirement-picker';
import { nodeRuleCandidates, prerequisitesOf, type RuleCandidate } from '../../domain/unlock-rules';
import type { Biome as EditorBiome } from '../../domain/world-gen/world-types';
import { VisitService } from '../../data-access/roadmap/visit.service';
import {
  CATALOG_RELATION_LABEL_KEY,
  type CatalogRelationType,
  closesRequiresCycle,
  CREATEABLE_RELATION_TYPES,
  DEFAULT_RELATION_TYPE,
  type GraphConnectionLink,
  type GraphVisualVariant,
  isCatalogRelationType,
  RELATION_LINE_STYLE,
  type RoadmapGraphView,
  validateGraphConnection,
} from '../../data-access/roadmap/generic-graph.models';
import { RoadmapGraphViewService } from '../../data-access/roadmap-http/graph-view.service';
import { RoadmapRoleService } from '../../data-access/session/roadmap-role.service';
import {
  CANVAS_TOP,
  edgeGeometry,
  HEADER_HEIGHT,
  layoutUnit,
  MIN_SECTION_WIDTH,
  NODE_RADIUS,
  NODE_SLOT_HEIGHT,
  NODE_SLOT_WIDTH,
  PADDING_X,
  SECTION_GAP,
  unitBox,
  type NodePair,
  type Point,
} from './map-layout';
import {
  EntityEditorDialogComponent,
  type EditorResult,
} from '../../ui/entity-editor-dialog/entity-editor-dialog.component';
import {
  editedNodeFromEditor,
  newNodeFromEditor,
} from '../../ui/entity-editor-dialog/editor-mappers';
import { ENTITY_KIND_LABEL, NODE_TYPE_LABEL } from '../../ui/labels';
import {
  NodeCreationWizardComponent,
  type NodeWizardResult,
  type SectionWizardResult,
} from '../../ui/node-creation-wizard/node-creation-wizard.component';
import {
  type RulesChoice,
  RulesWizardComponent,
} from '../../ui/rules-wizard/rules-wizard.component';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericConfirmModal,
  GenericEmptyState,
  GenericModal,
  GenericPageLoading,
  GenericSelect,
  GenericTitle,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

export type { CatalogRelationType };

export interface N {
  id: string;
  label: string;
  kind: 'course' | 'section' | 'node';
  detail: string;
  color: string;
  x: number;
  y: number;
  r: number;
  width?: number;
  height?: number;
  sectionId?: string;
  nodeType?: NodeType;
  /** Start or end node the backend creates per unit (HU-64); it has no editable type. */
  boundary?: 'start' | 'end';
  orderNumber?: number;
  url?: string;
  available?: boolean;
  challengeUnavailable?: boolean;
  visited?: boolean;
  passed?: boolean;
  ruleSummary?: string;
  /** Whether the roadmap marks the node as mandatory; false draws the optional badge. */
  mandatory?: boolean;
  /** Only on units: false when Courses hides it from the student (the teacher still sees it). */
  hidden?: boolean;
  /** Only on units: nodes it holds, so a collapsed unit still says how many it keeps. */
  nodeCount?: number;
}

export interface E {
  id: string;
  source: string;
  target: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'tree' | 'prereq' | 'relation';
  relationType: CatalogRelationType;
  label?: string;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  directed: boolean;
  variant: GraphVisualVariant;
  /** Whether the map can remove it, as the roadmap connection it came from is known. */
  removable?: boolean;
  pathD?: string;
  /** Width the type label needs on the line, in canvas units. */
  labelWidth: number;
  /** Point of the curve where the type label is drawn. */
  midX: number;
  midY: number;
}

export interface UnitFlow {
  id: string;
  sourceId: string;
  targetId: string;
  pathD: string;
  label: string;
  midX: number;
  midY: number;
}

export interface SectionGroupBounds {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  collapsed: boolean;
  nodeCount: number;
  biome?: string;
  /** False when Courses hides the unit from the student; the map draws it dashed. */
  hidden?: boolean;
}

/** A unit the map draws, from the graph view or, failing that, from the open roadmap. */
interface UnitDraft {
  id: string;
  name: string;
  visible: boolean;
  sortOrder?: number;
}

/** A node the map draws, from the graph view or, failing that, from the open roadmap. */
interface NodeDraft {
  id: string;
  label: string;
  sectionId: string;
  type?: NodeType;
  boundary?: 'start' | 'end';
  /** Saved position of the teacher's editor; null tells the map to lay the node out itself. */
  x: number | null;
  y: number | null;
  sortOrder?: number;
  available?: boolean;
  /** Whether the roadmap marks it as mandatory; the optional badge tells it apart. */
  mandatory?: boolean;
}

interface Dlg {
  isNew: boolean;
  sectionId: string;
  nodeId?: string;
  heading: string;
  title: string;
  description: string;
  biome: EditorBiome;
  nodeType: NodeType;
  url: string;
  challengeId?: string;
  isMandatory?: boolean;
  available?: boolean;
  challengeUnavailable?: boolean;
  iconKey?: IconKey;
  contentId?: string;
  difficulty?: Difficulty;
  itemEffects?: ItemEffect[];
  /** Whether the node uses the platform AI (backend `uses_ai`); absent means off. */
  usesAi?: boolean;
}

/** Colour token of a unit: the circle and the minimap read it, never the only meaning. */
const SECTION_COLOR = 'var(--accent-primary-fill)';

const NODE_COLOR: Record<NodeType, string> = {
  theory: 'var(--accent-gold-fill)',
  'theoretical-challenge': 'var(--accent-success-fill)',
  'practical-challenge': 'var(--accent-primary-fill)',
  boss: 'var(--accent-danger-fill)',
  milestone: 'var(--accent-secondary-fill)',
};

/** Glyph of each node type, drawn inside the circle so the type never depends on the colour. */
const NODE_EMOJI: Record<NodeType, string> = {
  theory: '📄',
  'theoretical-challenge': '✏️',
  'practical-challenge': '🧪',
  boss: '👹',
  milestone: '🏁',
};

function nodeColorOf(type: NodeType | undefined): string {
  return type ? NODE_COLOR[type] : 'var(--tpi-text-secondary)';
}

function boundaryEmoji(boundary: 'start' | 'end' | undefined): string {
  return boundary === 'end' ? '🏁' : '🚩';
}

function linesFor(s: string, untitled: string): string[] {
  const t = s.trim() || untitled;
  // The circle is narrow: the title is broken into at most two lines, never a card.
  const MAX_LINE = 16;
  if (t.length <= MAX_LINE) return [t];

  // Tokenize by breakable boundaries (space, underscore, hyphen, dot)
  const tokens = t.match(/[^\s_.-]+[\s_.-]*/g) ?? [t];
  const l1Tokens: string[] = [];
  let l1Len = 0;

  for (const token of tokens) {
    if (l1Len === 0 && token.length > MAX_LINE) {
      l1Tokens.push(token.slice(0, MAX_LINE));
      break;
    }
    if (l1Len + token.length <= MAX_LINE) {
      l1Tokens.push(token);
      l1Len += token.length;
    } else {
      break;
    }
  }

  const line1 = l1Tokens.join('').trimEnd();
  const rest = t.slice(line1.length).replace(/^[\s_.-]+/, '');
  if (!rest) return [line1];

  const line2 = rest.length > MAX_LINE ? rest.slice(0, MAX_LINE - 1).trimEnd() + '…' : rest;
  return [line1, line2];
}

@Component({
  selector: 'app-course-map-page',
  standalone: true,
  imports: [
    GenericTitle,
    GenericButtonStyle,
    RouterLink,
    EntityEditorDialogComponent,
    RulesWizardComponent,
    NodeCreationWizardComponent,
    GenericBadge,
    GenericButton,
    GenericConfirmModal,
    GenericEmptyState,
    GenericModal,
    GenericPageLoading,
    GenericSelect,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './course-map-page.component.html',
  styleUrl: './course-map-page.component.css',
})
export class CourseMapPageComponent {
  protected readonly kindLabel = ENTITY_KIND_LABEL;
  private readonly i18n = inject(I18nPort);
  readonly store = inject(RoadmapStore);

  readonly materialsOf = (sectionId: string): MaterialChoices =>
    this.store.materialChoicesOf(sectionId);
  protected readonly courseName = injectCourseName(() => this.store.roadmap()?.courseCohortId);
  readonly courseLink = computed(() => {
    const id = this.store.courseCohortId();
    return id ? ['/courses', id, 'general'] : ['/courses'];
  });
  readonly challengePoolStore = inject(ChallengePoolStore);
  private readonly marketCatalog = inject(CatalogManageService);
  private readonly marketOffers = this.marketCatalog.catalogResource(
    () => this.store.courseCohortId() ?? undefined,
  );

  /** Offers of the course catalog, with the name and effect the teacher picks from. */
  readonly itemOffers = computed<CourseCatalogManageOffer[]>(() => {
    if (this.marketOffers.error()) return [];
    return (this.marketOffers.value() ?? []).map(mapOffer);
  });
  private readonly visits = inject(VisitService);
  private readonly graphViewService = inject(RoadmapGraphViewService);
  private readonly logger = inject(LoggerService);
  private readonly router = inject(Router);
  private readonly roadmapRole = inject(RoadmapRoleService);
  /**
   * Cohort of the course, when the map is opened from it: its AI switch decides whether a node may
   * use the platform AI. Without the context the switch stays available.
   */
  private readonly cohortFacade = inject(CohortContextFacade, { optional: true });
  readonly aiEnabled = computed(() => this.cohortFacade?.cohort()?.aiEnabled !== false);
  readonly sections = this.store.sections;
  readonly zoom = signal(1);
  readonly pan = signal({ x: 0, y: 0 });
  private static readonly MIN_ZOOM = 1.0;
  private static readonly MAX_ZOOM = 4;
  private readonly svgRef = viewChild<ElementRef<SVGSVGElement>>('svg');
  readonly selId = signal('');
  readonly selectedEdgeId = signal<string | null>(null);
  /** Node waiting for the user's confirmation to be removed; kept apart from the selection. */
  readonly removeTarget = signal<{ sectionId: string; id: string; label: string } | null>(null);
  readonly collapsed = signal<string[]>([]);
  readonly showMinimap = signal(true);
  readonly connectSourceId = signal<string | null>(null);
  /** Type selector of the connect banner, focused when the mode opens. */
  private readonly connectTypeSelect = viewChild<ElementRef<HTMLElement>>('connectType');
  /** Catalog type the next connection gets; `requires` by default (HU-65). */
  readonly connectRelationType = signal<CatalogRelationType>(DEFAULT_RELATION_TYPE);
  readonly liveAnnouncement = signal('');

  readonly visitedIds = computed(() => {
    const id = this.store.courseCohortId();
    return id ? this.visits.list(id) : [];
  });
  readonly passedIds = computed(() => {
    const id = this.store.courseCohortId();
    return id ? this.visits.passed(id) : [];
  });
  readonly dlg = signal<Dlg | null>(null);
  readonly shortcutsModalOpen = signal(false);

  lines = (s: string): string[] => linesFor(s, this.i18n.t('courseMap.untitled'));
  private dragging = false;
  private last = { x: 0, y: 0 };

  sectionColor(): string {
    return SECTION_COLOR;
  }

  /**
   * Fingerprint of what the graph read depends on: the units and their nodes, plus the connections.
   * The roadmap object itself changes on every progress reload, so depending on it re-read the
   * graph on each approval during class; this only changes when the structure does.
   */
  /**
   * Bumped when a typed relation is created or removed: those rows are not part of the roadmap
   * structure the fingerprint below reads, so without it the map kept the old graph.
   */
  private readonly graphTick = signal(0);

  private readonly graphRevision = computed(() => {
    const roadmap = this.store.roadmap();
    if (!roadmap) return '';
    const units = roadmap.sections
      .map(section => `${section.id}:${section.activities.map(node => node.id).join(',')}`)
      .join('|');
    const relations = (roadmap.relations ?? []).map(relation => relation.id).join(',');
    return `${units}#${roadmap.connections.map(connection => connection.id).join(',')}#${relations}#${this.graphTick()}`;
  });

  /**
   * What the graph read depends on. The structural revision is part of it because every edit
   * reloads the roadmap: the map then re-reads the graph instead of keeping a node the teacher
   * just changed.
   */
  private readonly graphRequest = computed(() => ({
    courseCohortId: this.store.roadmap() ? this.store.courseCohortId() : null,
    roadmapId: this.store.roadmapId(),
    groupId: this.store.selectedGroupId(),
    revision: this.graphRevision(),
  }));

  /**
   * `GET /roadmaps/{id}/graph` (or `/courses/{courseId}/graph`), already resolved for the caller's
   * role: nodes with their saved position, the five catalog relations, the units and the ones the
   * student cannot see (T-18.5). Null while it loads, when it fails, or before a roadmap is open;
   * the map then draws itself from the section DTOs, so a graph the backend cannot answer yet
   * never leaves the teacher without a map.
   */
  private readonly graphView = toSignal<RoadmapGraphView | null>(
    toObservable(this.graphRequest).pipe(
      distinctUntilChanged(
        (previous, current) =>
          previous.courseCohortId === current.courseCohortId &&
          previous.roadmapId === current.roadmapId &&
          previous.groupId === current.groupId &&
          previous.revision === current.revision,
      ),
      switchMap(request => {
        if (!request.courseCohortId) return of(null);
        const read = request.roadmapId
          ? this.graphViewService.readRoadmapGraph(request.roadmapId, request.groupId)
          : this.graphViewService.readCourseGraph(request.courseCohortId, request.groupId);
        return read.pipe(
          catchError((error: unknown) => {
            this.logger.warn(
              'The roadmap graph could not be read; drawing it from the roadmap sections',
              error,
            );
            return of(null);
          }),
        );
      }),
    ),
    { initialValue: null },
  );

  /** Units to draw, in the order the backend sends them; the roadmap is the fallback. */
  private unitDrafts(): UnitDraft[] {
    const view = this.graphView();
    const units: UnitDraft[] = view?.groups.length
      ? [...view.groups]
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
          .map(group => ({
            id: group.id,
            name: group.label,
            visible: group.visible !== false,
            sortOrder: group.sortOrder,
          }))
      : this.store.sections().map(section => ({
          id: section.id,
          name: section.name,
          visible: section.visible !== false,
          sortOrder: section.order,
        }));
    // A node whose unit the answer did not carry is still drawn, in its own column: dropping it
    // would take a node the teacher can edit out of the map.
    const known = new Set(units.map(unit => unit.id));
    for (const draft of this.nodeDrafts()) {
      if (!draft.sectionId || known.has(draft.sectionId)) continue;
      known.add(draft.sectionId);
      const section = this.store.sectionById(draft.sectionId);
      units.push({
        id: draft.sectionId,
        name: section?.name ?? draft.sectionId,
        visible: section ? section.visible !== false : true,
      });
    }
    return units;
  }

  /** Nodes to draw, with the position the teacher saved (null when it was never moved). */
  private nodeDrafts(): NodeDraft[] {
    const view = this.graphView();
    if (view) {
      return view.nodes.map(node => ({
        id: node.id,
        label: node.label,
        sectionId: node.groupId ?? '',
        type: node.type,
        boundary: node.boundary,
        x: node.x ?? null,
        y: node.y ?? null,
        sortOrder: node.sortOrder,
        available: node.available,
        mandatory: node.mandatory,
      }));
    }
    return this.store.sections().flatMap(section =>
      section.activities.map(activity => ({
        id: activity.id,
        label: activity.name,
        sectionId: section.id,
        type: activity.type,
        // A boundary from the roadmap sections (HU-64) stays a boundary on the fallback map too.
        boundary: activity.boundary,
        x: null,
        y: null,
        sortOrder: activity.sortOrder,
        available: activity.available ?? true,
        mandatory: activity.isMandatory,
      })),
    );
  }

  /** Pairs that order the layers of a unit: only `requires` blocks, so only it moves a node. */
  private prerequisitePairs(): NodePair[] {
    const view = this.graphView();
    if (view) {
      return view.edges
        .filter(edge => edge.relationType === 'REQUIRES')
        .map(edge => ({ from: edge.source, to: edge.target }));
    }
    return this.store.connections().map(connection => ({
      from: connection.nodeOriginId,
      to: connection.nodeDestinationId,
    }));
  }

  readonly nodes = computed<N[]>(() => {
    this.i18n.lang();
    const view = this.graphView();
    if (!this.store.roadmap() && !view) return [];

    const units = this.unitDrafts();
    const drafts = this.nodeDrafts();
    const prerequisites = this.prerequisitePairs();
    const hide = new Set(this.collapsed());
    const done = new Set(this.visitedIds());
    const passed = new Set(this.passedIds());
    const activities = new Map(this.allActivities().map(activity => [activity.id, activity]));

    const ns: N[] = [];
    let activityIndex = 0;
    let currentSectionX = 0;

    for (const unit of units) {
      const members = drafts
        .filter(draft => draft.sectionId === unit.id)
        .map((draft, index) => ({ draft, order: draft.sortOrder ?? index + 1 }))
        .sort((a, b) => a.order - b.order)
        .map(entry => entry.draft);

      if (hide.has(unit.id)) {
        // A collapsed unit keeps only its header: its nodes and their edges go with it.
        ns.push({
          id: unit.id,
          label: unit.name,
          kind: 'section',
          detail: unit.name,
          color: SECTION_COLOR,
          x: currentSectionX + MIN_SECTION_WIDTH / 2,
          y: CANVAS_TOP,
          r: 26,
          width: MIN_SECTION_WIDTH,
          height: 60,
          hidden: !unit.visible,
          nodeCount: members.length,
        });
        currentSectionX += MIN_SECTION_WIDTH + SECTION_GAP;
        continue;
      }

      const ids = members.map(member => member.id);
      // The teacher's own layout wins over the automatic one, node by node.
      const saved = new Map<string, Point>();
      for (const member of members) {
        if (member.x !== null && member.y !== null) {
          saved.set(member.id, { x: member.x, y: member.y });
        }
      }
      // Layers by prerequisite depth, rows by barycenter: the map lays the unit out itself, and
      // only a position the teacher saved replaces the cell of that node.
      const auto = layoutUnit(ids, prerequisites, currentSectionX, saved);
      const autoPoints = [...auto.values()];
      const contentWidth = autoPoints.length
        ? Math.max(...autoPoints.map(point => point.x)) -
          Math.min(...autoPoints.map(point => point.x)) +
          NODE_SLOT_WIDTH +
          PADDING_X * 2
        : MIN_SECTION_WIDTH;
      const minWidth = Math.max(240, unit.name.length * 8 + 80);

      const placed = members.map((member): N => {
        const cell = auto.get(member.id) ?? { x: currentSectionX + PADDING_X, y: CANVAS_TOP };
        activityIndex++;
        const activity = activities.get(member.id);
        const type = member.type ?? activity?.type;
        return {
          id: member.id,
          label: member.label,
          kind: 'node',
          detail: this.detailOfNode(member, activity),
          color: nodeColorOf(type),
          x: cell.x,
          y: cell.y,
          r: NODE_RADIUS,
          width: NODE_SLOT_WIDTH,
          height: NODE_SLOT_HEIGHT,
          sectionId: unit.id,
          nodeType: type,
          boundary: member.boundary,
          url: activity?.resourceUrl,
          available: member.available ?? activity?.available ?? true,
          challengeUnavailable: activity?.challengeUnavailable ?? false,
          visited: done.has(member.id),
          passed: passed.has(member.id),
          mandatory: member.mandatory ?? activity?.isMandatory,
          ruleSummary: this.ruleSummaryOf(activity),
          orderNumber: activityIndex,
        };
      });

      const box = unitBox(placed, currentSectionX, Math.max(minWidth, contentWidth));
      ns.push({
        id: unit.id,
        label: unit.name,
        kind: 'section',
        detail: unit.name,
        color: SECTION_COLOR,
        x: box.left + box.width / 2,
        y: box.top,
        r: 26,
        width: box.width,
        height: box.height,
        hidden: !unit.visible,
        nodeCount: members.length,
      });
      ns.push(...placed);
      currentSectionX = box.left + box.width + SECTION_GAP;
    }

    return ns;
  });

  /** Detail line of a node card: what the roadmap knows of it, else its translated type. */
  private detailOfNode(draft: NodeDraft, activity: Activity | undefined): string {
    // Boundary nodes have no editable type: the roadmap may still carry them, so ask the marker first.
    if (draft.boundary) {
      return this.i18n.t(
        draft.boundary === 'start' ? 'courseMap.unitStartNode' : 'courseMap.unitEndNode',
      );
    }
    if (activity) return nodeDetail(this.i18n, activity);
    if (draft.type) return this.i18n.t(NODE_TYPE_LABEL[draft.type]);
    return '';
  }

  /** Rule pill of a node, when the roadmap carries a rule for it (the graph view does not). */
  private ruleSummaryOf(activity: Activity | undefined): string | undefined {
    if (!activity || !combinedRuleOf(activity)) return undefined;
    return `${prerequisiteModeOf(activity)} (${prerequisitesOf(this.store.connections(), activity.id).length})`;
  }

  readonly groupBounds = computed<SectionGroupBounds[]>(() => {
    const ns = this.nodes();
    const hide = new Set(this.collapsed());
    return ns
      .filter(node => node.kind === 'section')
      .map(section => ({
        id: section.id,
        name: section.label,
        x: section.x - (section.width ?? MIN_SECTION_WIDTH) / 2,
        y: section.y,
        width: section.width ?? MIN_SECTION_WIDTH,
        height: section.height ?? 150,
        collapsed: hide.has(section.id),
        nodeCount:
          section.nodeCount ??
          ns.filter(node => node.kind === 'node' && node.sectionId === section.id).length,
        biome: this.store.sectionById(section.id)?.biome,
        hidden: section.hidden ?? false,
      }));
  });

  /**
   * Path of the band that titles a unit: rounded on top like the box and straight on the bottom, so
   * the header never draws a second border across the surface of the unit.
   */
  groupHeaderPath(g: SectionGroupBounds): string {
    const radius = 16;
    const height = Math.min(HEADER_HEIGHT, g.height);
    const right = g.x + g.width;
    const bottom = g.y + height;
    return [
      `M ${g.x} ${bottom}`,
      `L ${g.x} ${g.y + radius}`,
      `Q ${g.x} ${g.y} ${g.x + radius} ${g.y}`,
      `L ${right - radius} ${g.y}`,
      `Q ${right} ${g.y} ${right} ${g.y + radius}`,
      `L ${right} ${bottom}`,
      'Z',
    ].join(' ');
  }

  readonly unitFlows = computed<UnitFlow[]>(() => {
    const gs = this.groupBounds();
    if (gs.length < 2) return [];
    const flows: UnitFlow[] = [];
    for (let i = 0; i < gs.length - 1; i++) {
      const g1 = gs[i];
      const g2 = gs[i + 1];
      const startX = g1.x + g1.width;
      const startY = g1.y + 22;
      const endX = g2.x;
      const endY = g2.y + 22;
      const midX = (startX + endX) / 2;
      const midY = (startY + endY) / 2;
      const pathD = `M ${startX} ${startY} L ${endX} ${endY}`;
      flows.push({
        id: `unit-flow-${g1.id}-${g2.id}`,
        sourceId: g1.id,
        targetId: g2.id,
        pathD,
        label: this.i18n.t('courseMap.unitFlowLabel', { from: i + 1, to: i + 2 }),
        midX,
        midY,
      });
    }
    return flows;
  });

  readonly edges = computed<E[]>(() => {
    this.i18n.lang();
    const view = this.graphView();
    if (!this.store.roadmap() && !view) return [];
    const drawn = this.nodes();
    const byId = new Map(drawn.map(node => [node.id, node]));
    const es: E[] = [];

    const link = (edge: {
      id: string;
      source: string;
      target: string;
      kind: E['kind'];
      relationType: CatalogRelationType;
      label: string;
      lineStyle: E['lineStyle'];
      directed: boolean;
      variant: E['variant'];
      removable?: boolean;
    }): void => {
      const p = byId.get(edge.source);
      const q = byId.get(edge.target);
      // A collapsed unit draws only its header, so a link to one of its nodes has nowhere to end:
      // the edge goes with the nodes the unit hid.
      if (!p || !q) return;
      if (es.some(existing => existing.id === edge.id)) return;

      const geometry = edgeGeometry(p, q, p.r, q.r);
      es.push({
        ...edge,
        ...geometry,
        // The type label sits on the line, so its pill has to fit the longest translated type.
        labelWidth: Math.max(52, edge.label.length * 7 + 18),
      });
    };

    // Containment: every node belongs to its unit. The graph view does not need to repeat it.
    for (const node of drawn) {
      if (node.kind !== 'node' || !node.sectionId) continue;
      link({
        id: `tree-${node.sectionId}-${node.id}`,
        source: node.sectionId,
        target: node.id,
        kind: 'tree',
        relationType: 'PART_OF',
        label: this.i18n.t('courseMap.edgeTypes.PART_OF'),
        lineStyle: 'dotted',
        directed: true,
        variant: 'default',
      });
    }

    if (view) {
      for (const edge of view.edges) {
        const source = byId.get(edge.source);
        const target = byId.get(edge.target);
        if (!source || !target) continue;
        // Unit-level relations already show as the unit flows, and containment as the columns.
        if (source.kind === 'section' || target.kind === 'section') continue;
        const relationType = edge.relationType ?? 'RELATED_TO';
        const requires = relationType === 'REQUIRES';
        // A `requires` edge is removed through the roadmap connection it came from; an informative
        // one is deleted by its own id (DELETE /roadmaps/{id}/relations/{relationId}).
        const connectionId = requires ? this.connectionIdOf(edge.source, edge.target) : undefined;
        // The system wires START and END: the teacher cannot take that edge out.
        const touchesBoundary = !!source.boundary || !!target.boundary;
        link({
          id: connectionId ?? edge.id,
          source: edge.source,
          target: edge.target,
          kind: requires ? 'prereq' : 'relation',
          relationType,
          label: edge.label ?? this.i18n.t(`courseMap.edgeTypes.${relationType}`),
          lineStyle: edge.lineStyle ?? 'solid',
          directed: edge.directed ?? true,
          variant: edge.variant === 'muted' ? 'muted' : 'default',
          removable: touchesBoundary ? false : requires ? connectionId !== undefined : true,
        });
      }
      return es;
    }

    // Fallback: without the graph view the map still draws the prerequisites and the saved typed
    // relations of the open roadmap, so the mock shows what was just created (HU-65).
    for (const connection of this.store.connections()) {
      const origin = drawn.find(node => node.id === connection.nodeOriginId);
      const target = drawn.find(node => node.id === connection.nodeDestinationId);
      link({
        id: connection.id,
        source: connection.nodeOriginId,
        target: connection.nodeDestinationId,
        kind: 'prereq',
        relationType: 'REQUIRES',
        label: this.i18n.t('courseMap.edgeTypes.REQUIRES'),
        lineStyle: 'solid',
        directed: true,
        variant: 'default',
        removable: !origin?.boundary && !target?.boundary,
      });
    }
    for (const relation of this.store.roadmap()?.relations ?? []) {
      // Unit-to-unit relations already show as the unit flows, like the graph view path.
      if (relation.element === 'section') continue;
      link({
        id: relation.id,
        source: relation.sourceId,
        target: relation.targetId,
        kind: 'relation',
        relationType: relation.relationType,
        label: relation.label ?? this.i18n.t(CATALOG_RELATION_LABEL_KEY[relation.relationType]),
        lineStyle: RELATION_LINE_STYLE[relation.relationType],
        directed: relation.relationType !== 'RELATED_TO',
        variant: relation.visible ? 'default' : 'muted',
        removable: true,
      });
    }
    return es;
  });

  /** Id of the roadmap connection behind a `requires` edge, so the map can remove it. */
  private connectionIdOf(source: string, target: string): string | undefined {
    return this.store
      .connections()
      .find(
        connection => connection.nodeOriginId === source && connection.nodeDestinationId === target,
      )?.id;
  }

  readonly selected = computed(() => this.nodes().find(n => n.id === this.selId()) ?? null);
  readonly selectedActivity = computed<Activity | null>(() => {
    const s = this.selected();
    if (s?.kind !== 'node' || !s.sectionId) return null;
    return this.store.sectionById(s.sectionId)?.activities.find(a => a.id === s.id) ?? null;
  });

  readonly selectedEdge = computed<E | null>(() => {
    const id = this.selectedEdgeId();
    if (!id) return null;
    return this.edges().find(e => e.id === id) ?? null;
  });

  /** Options of the type selector: the closed catalog of DEC-018, `requires` first. */
  readonly relationTypeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return CREATEABLE_RELATION_TYPES.map(type => ({
      value: type,
      label: this.i18n.t(CATALOG_RELATION_LABEL_KEY[type]),
    }));
  });

  /**
   * Legend of the five relation types and whether the student sees each one. A hidden type keeps
   * its place in the legend, marked as hidden, so the teacher understands why a muted edge is
   * there (HU-65).
   */
  readonly relationLegend = computed(() => {
    const hidden = new Set(this.graphView()?.hiddenTypes ?? []);
    return CREATEABLE_RELATION_TYPES.map(type => ({
      type,
      labelKey: CATALOG_RELATION_LABEL_KEY[type],
      hidden: hidden.has(type),
      cssClass: `legend-${type.toLowerCase().replace(/_/g, '-')}`,
    }));
  });

  readonly rulesNodeId = signal<string | null>(null);
  readonly allCollapsed = computed(() => {
    const sections = this.store.sections();
    return !!sections.length && sections.every(u => this.collapsed().includes(u.id));
  });

  readonly frame = computed(() => {
    const ns = this.nodes();
    const gs = this.groupBounds();
    if (!ns.length && !gs.length) return { minX: 0, minY: 0, w: 900, h: 760 };
    const xs = [
      ...ns.map(n => n.x - (n.width ?? 40) / 2),
      ...ns.map(n => n.x + (n.width ?? 40) / 2),
      ...gs.map(g => g.x),
      ...gs.map(g => g.x + g.width),
    ];
    const ys = [
      ...ns.map(n => n.y - (n.height ?? 40) / 2),
      ...ns.map(n => n.y + (n.height ?? 40) / 2),
      ...gs.map(g => g.y),
      ...gs.map(g => g.y + g.height),
    ];
    const minX = Math.min(...xs) - 80;
    const minY = Math.min(...ys) - 60;
    const w = Math.max(Math.max(...xs) - Math.min(...xs) + 160, 900);
    const h = Math.max(Math.max(...ys) - Math.min(...ys) + 120, 600);
    return { minX, minY, w, h };
  });

  readonly viewBox = computed(() => {
    const f = this.frame();
    return `${f.minX} ${f.minY} ${f.w} ${f.h}`;
  });

  readonly minimapViewBox = computed(() => this.viewBox());

  readonly minimapViewport = computed(() => {
    const f = this.frame();
    const p = this.pan();
    const z = this.zoom();
    const curW = f.w / z;
    const curH = f.h / z;
    const curX = f.minX - p.x / z;
    const curY = f.minY - p.y / z;
    return { x: curX, y: curY, width: curW, height: curH };
  });

  emojiFor(n: Pick<N, 'kind' | 'nodeType' | 'boundary'>): string {
    if (n.kind === 'course') return '🏰';
    if (n.kind === 'section') return '🌍';
    if (n.boundary) return boundaryEmoji(n.boundary);
    return NODE_EMOJI[n.nodeType ?? 'theory'];
  }

  /**
   * Accessible name of a node: title, type and state. The badges of the circle repeat it visually,
   * never by colour alone, so a screen reader and a colour-blind teacher get the same answer.
   */
  nodeAriaLabel(
    n: Pick<
      N,
      'label' | 'detail' | 'mandatory' | 'passed' | 'available' | 'boundary' | 'ruleSummary'
    >,
  ): string {
    const parts = [n.label, n.detail];
    if (!n.boundary && n.mandatory === false) parts.push(this.i18n.t('courseMap.optionalNode'));
    else if (!n.boundary) parts.push(this.i18n.t('courseMap.mandatoryNode'));
    if (n.passed) parts.push(this.i18n.t('courseMap.statusCompleted'));
    else if (!n.available) parts.push(this.i18n.t('courseMap.statusLocked'));
    if (n.ruleSummary) {
      parts.push(`${this.i18n.t('courseMap.requiresPrefix')} ${n.ruleSummary}`);
    }
    return parts.filter(part => !!part).join(' · ');
  }

  countsFor(sectionId: string): { nodes: number; done: number } {
    const activities = this.store.sectionById(sectionId)?.activities ?? [];
    const done = new Set(this.visitedIds());
    return {
      nodes: activities.length,
      done: activities.filter(a => done.has(a.id)).length,
    };
  }

  isCollapsed(sectionId: string): boolean {
    return this.collapsed().includes(sectionId);
  }

  hiddenCount(sectionId: string): number {
    return this.store.sectionById(sectionId)?.activities.length ?? 0;
  }

  toggleCollapse(sectionId: string): void {
    this.collapsed.update(c =>
      c.includes(sectionId) ? c.filter(x => x !== sectionId) : [...c, sectionId],
    );
  }

  toggleAll(): void {
    if (this.allCollapsed()) this.collapsed.set([]);
    else this.collapsed.set(this.store.sections().map(u => u.id));
  }

  toggleMinimap(): void {
    this.showMinimap.update(v => !v);
  }

  onDbl(n: N): void {
    if (n.kind === 'section') {
      this.toggleCollapse(n.id);
    } else if (n.kind === 'node') {
      // Entering a challenge node shows the Motor preview the staff already has; the edit dialog
      // stays reachable from the panel, so double click does not open the wrong surface.
      if (this.openChallengePreview(n.id)) return;
      this.openEdit();
    }
  }

  /** Challenge behind a node, when the roadmap linked one. */
  challengeIdOf(nodeId: string): string | undefined {
    return this.store
      .sections()
      .flatMap(section => section.activities)
      .find(activity => activity.id === nodeId)?.challengeId;
  }

  /**
   * Opens the challenge read-only view of the Motor (HU-62): the staff enters the node as the
   * student would, without starting an attempt. Returns false when the node has no challenge.
   */
  openChallengePreview(nodeId = this.selected()?.id ?? ''): boolean {
    const challengeId = this.challengeIdOf(nodeId);
    if (!challengeId || this.roadmapRole.role() !== 'TEACHER') return false;
    void this.router.navigate(['/challenges', challengeId, 'view'], {
      queryParams: {
        origin: 'roadmap',
        courseCohortId: this.store.courseCohortId(),
        sectionId: this.selected()?.sectionId,
        nodeId,
        returnUrl: this.router.url,
      },
    });
    return true;
  }

  select(id: string): void {
    this.selId.set(id);
    this.selectedEdgeId.set(null);
    if (id) {
      const node = this.nodes().find(n => n.id === id);
      if (node) {
        this.liveAnnouncement.set(`${node.label} (${node.kind})`);
      }
    }
  }

  selectEdge(id: string): void {
    this.selectedEdgeId.set(id);
    this.selId.set('');
    const edge = this.edges().find(e => e.id === id);
    if (edge) {
      this.liveAnnouncement.set(
        `${edge.source} -> ${edge.label ?? edge.relationType} -> ${edge.target}`,
      );
    }
  }

  openRules(nodeId: string): void {
    this.rulesNodeId.set(nodeId);
  }

  onRulesSave(nodeId: string, choice: RulesChoice): void {
    this.store.saveRules(nodeId, choice, () => this.rulesNodeId.set(null));
  }

  nodeNameOf(nodeId: string): string {
    return this.allActivities().find(node => node.id === nodeId)?.name ?? '';
  }

  nodeCandidates(nodeId: string): RuleCandidate[] {
    return nodeRuleCandidates(this.sections(), this.store.connections(), nodeId);
  }

  savedPrerequisitesOf(nodeId: string): string[] {
    return prerequisitesOf(this.store.connections(), nodeId);
  }

  savedRuleOf(nodeId: string): RuleGroup | undefined {
    const node = this.allActivities().find(candidate => candidate.id === nodeId);
    return node ? combinedRuleOf(node) : undefined;
  }

  savedModeOf(nodeId: string): PrerequisiteMode {
    const node = this.allActivities().find(candidate => candidate.id === nodeId);
    return node ? prerequisiteModeOf(node) : 'AND';
  }

  private allActivities(): Activity[] {
    return this.sections().flatMap(section => section.activities);
  }

  /** Where the requirements picker goes back to: this map, as it is now. */
  requirementsLink(owner: 'node' | 'section', id: string): string {
    const course = this.store.courseCohortId() ?? '';
    const returnUrl = encodeURIComponent(this.router.url);
    return `/roadmap/teacher/course/${course}/requirements?owner=${owner}&id=${id}&returnUrl=${returnUrl}`;
  }

  /**
   * The rule of a node or a unit in words, for the side panel: the same text the requirements
   * picker shows, so the teacher sees what was saved without opening it.
   */
  requirementsSummary(owner: 'node' | 'section', id: string): string {
    const empty = this.i18n.t('requirementsPicker.summaryEmpty');
    const rule = owner === 'section' ? this.unitRuleOf(id) : this.nodeRuleOf(id);
    if (!rule) return empty;
    const known = new Set(
      owner === 'section'
        ? this.sections().map(section => section.id)
        : this.allActivities()
            .filter(isEditableActivity)
            .map(node => node.id),
    );
    const { draft } = draftFromRule(rule, known);
    const text = requirementSummary(draft, elementId => this.elementNameOf(elementId), {
      and: this.i18n.t('rulesWizard.group.and'),
      or: this.i18n.t('rulesWizard.group.or'),
      xp: minXp => this.i18n.t('requirementsPicker.xpValue', { xp: minXp }),
    });
    return text || empty;
  }

  private nodeRuleOf(nodeId: string): RuleGroup | undefined {
    const node = this.allActivities().find(candidate => candidate.id === nodeId);
    if (!node) return undefined;
    const combined = combinedRuleOf(node);
    if (combined) return combined;
    const ids = prerequisitesOf(this.store.connections(), nodeId);
    if (ids.length === 0) return undefined;
    return { op: prerequisiteModeOf(node), operands: ids.map(id => ({ elementId: id })) };
  }

  private unitRuleOf(sectionId: string): RuleGroup | undefined {
    const section = this.sections().find(candidate => candidate.id === sectionId);
    if (!section) return undefined;
    if (section.rule && needsRuleTree(section.rule)) return section.rule;
    const ids = section.prerequisiteSectionIds ?? [];
    if (ids.length === 0) return undefined;
    return {
      op: section.prerequisiteMode ?? 'AND',
      operands: ids.map(id => ({ elementId: id })),
    };
  }

  private elementNameOf(elementId: string): string {
    return (
      this.allActivities().find(node => node.id === elementId)?.name ??
      this.sections().find(section => section.id === elementId)?.name ??
      elementId
    );
  }

  reset(): void {
    this.zoom.set(1);
    this.pan.set({ x: 0, y: 0 });
  }

  openNewNode(sectionId: string): void {
    this.dlg.set({
      isNew: true,
      sectionId,
      heading: 'courseMap.newNode',
      title: '',
      description: '',
      biome: 'meadow',
      nodeType: 'theory',
      url: '',
    });
  }

  readonly assistantOpen = signal(false);
  readonly assistantSaving = signal(false);

  openAssistant(): void {
    this.assistantOpen.set(true);
  }

  closeAssistant(): void {
    this.assistantOpen.set(false);
    this.assistantSaving.set(false);
  }

  onAssistantSave(result: NodeWizardResult): void {
    if (this.assistantSaving()) return;
    this.assistantSaving.set(true);
    this.store.addActivityAt(
      result.sectionId,
      result.node,
      result.position,
      () => this.closeAssistant(),
      () => this.assistantSaving.set(false),
    );
  }

  onAssistantSectionSave(result: SectionWizardResult): void {
    this.store.addSection(result.section, result.position, created => {
      if (result.ruleIds.length === 0) {
        this.closeAssistant();
        return;
      }
      this.store.updateSectionRules(created.id, result.ruleMode, result.ruleIds, () =>
        this.closeAssistant(),
      );
    });
  }

  openEdit(): void {
    const s = this.selected();
    // A boundary node is created and owned by the system: the backend rejects every edit.
    if (s?.kind !== 'node' || !s.sectionId || s.boundary) return;
    const a = this.store.sectionById(s.sectionId)?.activities.find(x => x.id === s.id);
    if (!a || !isEditableActivity(a)) return;
    this.dlg.set({
      isNew: false,
      sectionId: s.sectionId,
      nodeId: a.id,
      heading: 'courseMap.editNode',
      title: a.name,
      description: a.description ?? '',
      biome: 'meadow',
      nodeType: a.type,
      url: a.resourceUrl ?? '',
      challengeId: a.challengeId,
      iconKey: a.iconKey,
      contentId: a.contentId,
      isMandatory: a.isMandatory,
      difficulty: a.difficulty,
      itemEffects: a.allowedItemEffects,
      available: a.available,
      challengeUnavailable: a.challengeUnavailable,
      usesAi: a.usesAi ?? false,
    });
  }

  onSave(r: EditorResult): void {
    const d = this.dlg();
    if (!d) return;
    if (d.isNew) {
      if (!r.title.trim()) return;
      this.store.addActivityAfterPrevious(d.sectionId, newNodeFromEditor(r), () => {
        const activities = this.store.sectionById(d.sectionId)?.activities ?? [];
        const a = activities[activities.length - 1];
        if (a) this.selId.set(a.id);
        this.dlg.set(null);
      });
      return;
    }
    const nodeId = d.nodeId;
    const current = this.store.sectionById(d.sectionId)?.activities.find(x => x.id === nodeId);
    if (!nodeId || !current || !isEditableActivity(current)) return;
    const close = (): void => this.dlg.set(null);
    const availabilityChanged =
      r.available !== undefined && r.available !== (current.available ?? true);
    const effectsChanged = sameEffects(r.allowedItemEffects, current.allowedItemEffects) === false;
    const usesAiChanged = (r.usesAi ?? false) !== (current.usesAi ?? false);
    this.store.editActivity(d.sectionId, nodeId, editedNodeFromEditor(r, current), () => {
      // The AI flag travels on its own endpoint, last: a backend without it yet says so without
      // undoing the node that is already stored.
      const afterAi = (): void => {
        if (usesAiChanged) {
          this.store.updateAiUsage(nodeId, r.usesAi ?? false, close, close);
        } else {
          close();
        }
      };
      const afterEffects = (): void => {
        if (effectsChanged) {
          this.store.updateItemEffects(nodeId, r.allowedItemEffects ?? [], afterAi, close);
        } else {
          afterAi();
        }
      };
      if (availabilityChanged && r.available !== undefined) {
        this.store.updateAvailability(nodeId, r.available, afterEffects);
      } else {
        afterEffects();
      }
    });
  }

  /** Asks for confirmation; nothing is removed until {@link confirmRemoveSelected}. */
  requestRemoveSelected(): void {
    const s = this.selected();
    if (s?.kind !== 'node' || !s.sectionId || s.boundary) return;
    this.removeTarget.set({ sectionId: s.sectionId, id: s.id, label: s.label });
  }

  confirmRemoveSelected(): void {
    const target = this.removeTarget();
    this.removeTarget.set(null);
    if (!target) return;
    this.store.removeActivity(target.sectionId, target.id, () => {
      if (this.selId() === target.id) this.selId.set('');
    });
  }

  cancelRemoveSelected(): void {
    this.removeTarget.set(null);
  }

  removeSelectedEdge(): void {
    const edge = this.selectedEdge();
    if (!edge?.removable) return;
    // A prerequisite lives in the node rules; an informative relation has its own endpoint.
    if (edge.kind === 'prereq') this.store.removeConnection(edge.id);
    else if (edge.kind === 'relation')
      this.store.removeRelation(edge.id, () => this.graphTick.update(tick => tick + 1));
    this.selectedEdgeId.set(null);
  }

  moveSelected(dir: -1 | 1): void {
    const s = this.selected();
    // A boundary has no place of its own in the unit: the system keeps it at the start or the end.
    if (s?.kind !== 'node' || !s.sectionId || s.boundary) return;
    this.store.moveActivity(s.sectionId, s.id, dir === -1 ? 'up' : 'down');
  }

  /**
   * Every typed link the map already has: the graph view's edges when it answered, else the
   * roadmap's prerequisites plus its saved informative relations. Used to refuse duplicates of the
   * same type and `requires` cycles before the backend does (HU-65).
   */
  private relationLinks(): GraphConnectionLink[] {
    const view = this.graphView();
    if (view) {
      return view.edges.flatMap(edge =>
        edge.relationType
          ? [
              {
                nodeOriginId: edge.source,
                nodeDestinationId: edge.target,
                relationType: edge.relationType,
              },
            ]
          : [],
      );
    }
    const relations = (this.store.roadmap()?.relations ?? []).map(relation => ({
      nodeOriginId: relation.sourceId,
      nodeDestinationId: relation.targetId,
      relationType: relation.relationType,
    }));
    const prerequisites = this.store.connections().map(connection => ({
      nodeOriginId: connection.nodeOriginId,
      nodeDestinationId: connection.nodeDestinationId,
      relationType: 'REQUIRES' as const,
    }));
    return [...prerequisites, ...relations];
  }

  /** Whether a connection of `relationType` is allowed between the two nodes, per the catalog. */
  canConnect(
    sourceId: string,
    targetId: string,
    relationType: CatalogRelationType = this.connectRelationType(),
  ): boolean {
    const all = this.nodes();
    const src = all.find(n => n.id === sourceId);
    const dst = all.find(n => n.id === targetId);
    if (!src || !dst || src.kind !== 'node' || dst.kind !== 'node') return false;
    // A start/end boundary is wired by the system: it is never the source or the target of a link.
    if (src.boundary || dst.boundary) return false;
    return validateGraphConnection(sourceId, targetId, all, this.relationLinks(), relationType);
  }

  startConnectMode(): void {
    const cur = this.selected();
    if (cur?.kind !== 'node' || cur.boundary) return;
    this.connectSourceId.set(cur.id);
    // Every connection starts as `requires`, the only type that blocks the target.
    this.connectRelationType.set(DEFAULT_RELATION_TYPE);
    this.liveAnnouncement.set(this.i18n.t('courseMap.connecting'));
    // The banner opens with the type selector: by keyboard it is the next thing to choose.
    afterNextRender(() => {
      this.connectTypeSelect()
        ?.nativeElement.querySelector<HTMLElement>('select, input, button')
        ?.focus();
    });
  }

  cancelConnectMode(): void {
    this.connectSourceId.set(null);
  }

  /** Type picked in the connect banner. A value outside the catalog is ignored (DEC-018). */
  onRelationTypeChange(value: string): void {
    if (!isCatalogRelationType(value)) return;
    this.connectRelationType.set(value);
    this.liveAnnouncement.set(
      this.i18n.t('courseMap.connectTypeSelected', {
        type: this.i18n.t(CATALOG_RELATION_LABEL_KEY[value]),
      }),
    );
  }

  confirmConnect(targetId: string): void {
    const srcId = this.connectSourceId();
    if (!srcId) return;
    const relationType = this.connectRelationType();
    if (!this.canConnect(srcId, targetId, relationType)) {
      const cycle =
        relationType === 'REQUIRES' && closesRequiresCycle(srcId, targetId, this.relationLinks());
      this.liveAnnouncement.set(
        this.i18n.t(cycle ? 'courseMap.cycleError' : 'courseMap.cannotConnect'),
      );
      this.connectSourceId.set(null);
      return;
    }
    this.connectSourceId.set(null);
    const onOk = (): void => {
      this.liveAnnouncement.set(this.i18n.t('courseMap.connected'));
      this.graphTick.update(tick => tick + 1);
    };
    const onError = (): void => {
      this.liveAnnouncement.set(this.i18n.t('courseMap.cannotConnect'));
    };
    // `requires` is a node rule; the other four are typed relations (POST /relations).
    if (relationType === 'REQUIRES') {
      this.store.addConnection(srcId, targetId, onOk, onError);
    } else {
      this.store.addRelation(srcId, targetId, relationType, onOk, onError);
    }
  }

  onNodeClick(n: N): void {
    if (this.connectSourceId()) {
      if (this.connectSourceId() === n.id) {
        this.cancelConnectMode();
      } else {
        this.confirmConnect(n.id);
      }
      return;
    }
    this.select(n.id);
  }

  cycleNodeEdges(nodeId: string): void {
    const related = this.edges().filter(e => e.source === nodeId || e.target === nodeId);
    if (!related.length) return;
    const curIndex = related.findIndex(e => e.id === this.selectedEdgeId());
    const nextEdge = related[(curIndex + 1) % related.length];
    this.selectEdge(nextEdge.id);
  }

  handleCanvasKey(e: KeyboardEvent): void {
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      this.zoomIn();
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      this.zoomOut();
    } else if (e.key === '0') {
      e.preventDefault();
      this.reset();
    } else if (e.key === 'Escape') {
      if (this.connectSourceId()) {
        this.cancelConnectMode();
      } else {
        this.select('');
        this.selectedEdgeId.set(null);
      }
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (this.selectedEdgeId()) {
        this.removeSelectedEdge();
      } else if (this.selected()?.kind === 'node') {
        this.requestRemoveSelected();
      }
    }
  }

  handleNodeKey(n: N, e: KeyboardEvent): void {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (this.connectSourceId()) {
        this.confirmConnect(n.id);
      } else {
        this.onDbl(n);
      }
    } else if (e.key === ' ') {
      e.preventDefault();
      this.select(n.id);
    } else if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      if (n.kind === 'node') {
        this.select(n.id);
        this.startConnectMode();
      }
    } else if (e.key === 'e' || e.key === 'E') {
      e.preventDefault();
      this.cycleNodeEdges(n.id);
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      this.navigateSpatial(n, e.key as 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight');
    }
  }

  private navigateSpatial(
    from: N,
    dir: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight',
  ): void {
    const candidates = this.nodes().filter(n => n.id !== from.id);
    let best: N | null = null;
    let bestDist = Infinity;

    for (const c of candidates) {
      const dx = c.x - from.x;
      const dy = c.y - from.y;
      let matches = false;
      if (dir === 'ArrowUp' && dy < -10) matches = true;
      if (dir === 'ArrowDown' && dy > 10) matches = true;
      if (dir === 'ArrowLeft' && dx < -10) matches = true;
      if (dir === 'ArrowRight' && dx > 10) matches = true;

      if (matches) {
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < bestDist) {
          bestDist = dist;
          best = c;
        }
      }
    }

    if (best) {
      this.select(best.id);
      const el = document.getElementById(`node-elem-${best.id}`);
      el?.focus();
    }
  }

  startPan(e: PointerEvent): void {
    this.dragging = true;
    this.last = { x: e.clientX, y: e.clientY };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  doPan(e: PointerEvent): void {
    if (!this.dragging) return;
    const dx = e.clientX - this.last.x;
    const dy = e.clientY - this.last.y;
    this.last = { x: e.clientX, y: e.clientY };
    const p = this.pan();
    const k = this.viewBoxPerScreenPixel();
    this.pan.set({ x: p.x + dx * k, y: p.y + dy * k });
  }

  endPan(): void {
    this.dragging = false;
  }

  onWheel(e: WheelEvent): void {
    e.preventDefault();
    this.zoomTowards(Math.exp(-e.deltaY * 0.0012), e.clientX, e.clientY);
  }

  zoomIn(): void {
    this.zoomTowards(1.25);
  }

  zoomOut(): void {
    this.zoomTowards(1 / 1.25);
  }

  private zoomTowards(factor: number, screenX?: number, screenY?: number): void {
    const current = this.zoom();
    const minZ = CourseMapPageComponent.MIN_ZOOM;
    const maxZ = CourseMapPageComponent.MAX_ZOOM;
    const next = Math.min(maxZ, Math.max(minZ, current * factor));
    if (Math.abs(next - current) < 0.001) {
      if (next <= 1.0) {
        this.pan.set({ x: 0, y: 0 });
      }
      return;
    }
    const svg = this.svgRef()?.nativeElement;
    const ctm = svg?.getScreenCTM();
    if (svg && ctm) {
      const rect = svg.getBoundingClientRect();
      const point = svg.createSVGPoint();
      point.x = screenX ?? rect.left + rect.width / 2;
      point.y = screenY ?? rect.top + rect.height / 2;
      const anchor = point.matrixTransform(ctm.inverse());
      const p = this.pan();
      const ratio = next / current;
      if (next <= 1.0) {
        this.pan.set({ x: 0, y: 0 });
      } else {
        this.pan.set({
          x: anchor.x - (anchor.x - p.x) * ratio,
          y: anchor.y - (anchor.y - p.y) * ratio,
        });
      }
    } else if (next <= 1.0) {
      this.pan.set({ x: 0, y: 0 });
    }
    this.zoom.set(next);
  }

  private viewBoxPerScreenPixel(): number {
    const svg = this.svgRef()?.nativeElement;
    const f = this.frame();
    const width = svg?.clientWidth ?? 0;
    const height = svg?.clientHeight ?? 0;
    if (!width || !height) return 1;
    const scale = Math.min(width / f.w, height / f.h);
    return scale > 0 ? 1 / scale : 1;
  }

  private download(href: string, name: string): void {
    const l = document.createElement('a');
    l.href = href;
    l.download = name;
    l.click();
  }

  exportSvg(): void {
    const el = document.getElementById('map');
    if (!el) return;
    const blob = new Blob([new XMLSerializer().serializeToString(el)], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    this.download(url, 'mapa.svg');
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  exportPng(): void {
    const el = document.getElementById('map');
    if (!el) return;
    const svgUrl = URL.createObjectURL(
      new Blob([new XMLSerializer().serializeToString(el)], { type: 'image/svg+xml' }),
    );
    const img = new Image();
    img.onload = (): void => {
      const c = document.createElement('canvas');
      c.width = 1600;
      c.height = 1200;
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(svgUrl);
      this.download(c.toDataURL('image/png'), 'mapa.png');
    };
    img.src = svgUrl;
  }
}

function nodeDetail(i18n: I18nPort, a: Activity): string {
  const parts = a.type ? [i18n.t(NODE_TYPE_LABEL[a.type])] : [];
  if (a.description) parts.push(a.description);
  if (a.resourceUrl) parts.push(a.resourceUrl);
  return parts.join(' — ');
}

/** Whether both lists say the same about the allowed effects; absent and empty are different. */
function sameEffects(
  next: readonly ItemEffect[] | undefined,
  current: readonly ItemEffect[] | undefined,
): boolean {
  if ((next === undefined) !== (current === undefined)) return false;
  return [...(next ?? [])].sort().join(',') === [...(current ?? [])].sort().join(',');
}
