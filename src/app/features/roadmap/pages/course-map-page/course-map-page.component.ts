import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, type UrlTree } from '@angular/router';

import { catchError, distinctUntilChanged, finalize, of, startWith, switchMap } from 'rxjs';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { LoggerService } from '../../../../core/logger/logger.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CohortGroupsService } from '../../../courses/data-access/cohort-groups.service';
import { contentErrorMessage } from '../../../courses/data-access/course-content-error';
import type {
  CourseContent,
  SectionContentPublishRequest,
} from '../../../courses/data-access/course-content.models';
import { CourseContentService } from '../../../courses/data-access/course-content.service';
import { injectCourseName } from '../../data-access/course-name';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import type { MaterialChoices, Section } from '../../data-access/roadmap/roadmap.models';
import { sectionPath, unitWithZoneNodes } from '../../data-access/roadmap/roadmap.models';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import type {
  Activity,
  Difficulty,
  IconKey,
  NodeType,
  PrerequisiteMode,
  RuleGroup,
} from '../../data-access/roadmap/roadmap.models';
import {
  isEditableActivity,
  prerequisiteModeOf,
  withSubsections,
} from '../../data-access/roadmap/roadmap.models';
import type { ItemEffect } from '../../data-access/roadmap/roadmap.models';
import {
  CatalogManageService,
  mapOffer,
} from '../../../marketplace/data-access/catalog-manage.service';
import type { CourseCatalogManageOffer } from '../../../marketplace/data-access/catalog-manage.models';
import { roadmapsVisibleToGroup } from '../../data-access/course-roadmaps/course-roadmaps.models';
import { CourseRoadmapsService } from '../../data-access/course-roadmaps/course-roadmaps.service';
import {
  describePrerequisiteRejection,
  prerequisitePolicy,
  type PrerequisiteVerdict,
} from '../../domain/prerequisite-policy';
import { combinedRuleOf, flatRule, needsRuleTree } from '../../domain/rule-tree';
import { draftFromRule, requirementSummary } from '../../domain/requirement-picker';
import { nodeMoveViolations } from '../../domain/semantic-move';
import {
  nodeRuleCandidates,
  prerequisitesOf,
  unitRuleCandidates,
  type RuleCandidate,
} from '../../domain/unlock-rules';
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
  COLLAPSED_UNIT_RADIUS,
  edgeGeometry,
  layoutForceNodes,
  layoutUnitCircles,
  MIN_UNIT_RADIUS,
  NODE_RADIUS,
  NODE_SLOT_HEIGHT,
  NODE_SLOT_WIDTH,
  nodeRuleSummary,
  parallelLanes,
  seedOf,
  unitRadiusOf,
  visibleEdgeLabels,
  type NodePair,
  type Point,
  type UnitSeed,
} from './map-layout';
import { planNodeDrop, type DropNode, type DropPlan, type DropUnit } from './map-drag';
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
  GenericCallout,
  GenericConfirmModal,
  GenericDisclosure,
  GenericDropdown,
  GenericEmptyState,
  GenericInput,
  GenericListItem,
  GenericIcon,
  GenericModal,
  GenericPageLoading,
  GenericSelect,
  GenericSwitch,
  GenericTitle,
  type GenericMenuItem,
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
  /** Rule of the node in words: `A y (B o C) · 200 XP`; it is read in the panel and the aria-label. */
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
  /** Name of the type, always drawn on the line: `Requiere`, `Recomienda`, ... */
  typeLabel: string;
  /** Own name the teacher gave the edge; the panel edits it, the line never replaces the type. */
  ownLabel?: string;
  /** Whether the student sees the edge; the teacher always does. */
  visible: boolean;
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
  /** False when the label would cover another one or a node; it is then shown on focus. */
  labelVisible: boolean;
}

export interface SectionGroupBounds {
  id: string;
  name: string;
  /** Bounding box of the circle, which is what the minimap draws. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Centre and radius of the translucent circle of the unit. */
  cx: number;
  cy: number;
  radius: number;
  /** Colour token of the unit; the fill is a translucent wash of it. */
  color: string;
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

interface Dlg extends Pick<
  EditorResult,
  'availableFrom' | 'availableUntil' | 'allowedRetries' | 'timeLimitMinutes' | 'livesPolicy'
> {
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
  availableFrom?: string;
  availableUntil?: string;
  allowedRetries?: number;
  timeLimitMinutes?: number | null;
  itemEffects?: ItemEffect[];
  /** Whether the node uses the platform AI (backend `uses_ai`); absent means off. */
  usesAi?: boolean;
}

/**
 * Colour tokens of the units: each circle gets one, in order, so two neighbouring units never look
 * the same. The colour is never the only meaning: the title of the unit is written on top of it.
 */
const UNIT_COLORS = [
  'var(--accent-primary-fill)',
  'var(--accent-secondary-fill)',
  'var(--accent-success-fill)',
  'var(--accent-gold-fill)',
  'var(--tpi-primary)',
];

function unitColorOf(index: number): string {
  return UNIT_COLORS[index % UNIT_COLORS.length];
}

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
    NgTemplateOutlet,
    RouterLink,
    EntityEditorDialogComponent,
    RulesWizardComponent,
    NodeCreationWizardComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDisclosure,
    GenericDropdown,
    GenericEmptyState,
    GenericInput,
    GenericListItem,
    GenericIcon,
    GenericModal,
    GenericPageLoading,
    GenericSelect,
    GenericSwitch,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './course-map-page.component.html',
  styleUrl: './course-map-page.component.css',
})
export class CourseMapPageComponent {
  protected readonly kindLabel = ENTITY_KIND_LABEL;
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly courseContentService = inject(CourseContentService);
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
  private readonly route = inject(ActivatedRoute);
  private readonly cohortGroups = inject(CohortGroupsService);
  private readonly roadmapRole = inject(RoadmapRoleService);
  /**
   * Cohort of the course, when the map is opened from it: its AI switch decides whether a node may
   * use the platform AI. Without the context the switch stays available.
   */
  private readonly cohortFacade = inject(CohortContextFacade, { optional: true });
  readonly aiEnabled = computed(() => this.cohortFacade?.cohort()?.aiEnabled !== false);
  private readonly courseRoadmaps = inject(CourseRoadmapsService);
  /** Roadmaps of the course, to name the one that is open and offer the others. */
  private readonly roadmapList = this.courseRoadmaps.listResource(
    () => this.store.courseCohortId() ?? '',
  );
  private readonly groupsResource = this.cohortGroups.listGroups(
    () => this.store.courseCohortId() ?? undefined,
  );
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
  /** Edge the keyboard focused: its label shows even when the density hid it. */
  readonly focusedEdgeId = signal<string | null>(null);

  /** Roadmap picked in the header; empty hides the selector when the course has only one. */
  protected readonly selectedGroupId = toSignal(
    this.route.queryParamMap.pipe(
      distinctUntilChanged((a, b) => a.get('group') === b.get('group')),
    ),
    { initialValue: this.route.snapshot.queryParamMap },
  );
  readonly commissionOptions = computed<GenericSelectOption[]>(() => [
    { value: '', label: this.i18n.t('courseEditor.commissionSelect.all') },
    ...(this.groupsResource.error() ? [] : (this.groupsResource.value() ?? [])).map(group => ({
      value: group.id,
      label: group.name,
    })),
  ]);
  readonly visibleRoadmaps = computed(() =>
    roadmapsVisibleToGroup(
      this.roadmapList.error() ? [] : (this.roadmapList.value() ?? []),
      this.selectedGroupId().get('group'),
    ),
  );
  readonly hasNoVisibleRoadmaps = computed(
    () => !!this.selectedGroupId().get('group') && this.visibleRoadmaps().length === 0,
  );
  readonly roadmapOptions = computed<GenericSelectOption[]>(() =>
    this.visibleRoadmaps().map(roadmap => ({
      value: roadmap.roadmapId,
      label: roadmap.name,
    })),
  );
  readonly showRoadmapPicker = computed(() => this.roadmapOptions().length > 1);
  readonly activeRoadmapId = computed(() =>
    this.visibleRoadmaps().some(
      r => r.roadmapId === (this.store.roadmapId() ?? this.selectedRoadmapIdFromRoute()),
    )
      ? (this.store.roadmapId() ?? this.selectedRoadmapIdFromRoute() ?? '')
      : (this.visibleRoadmaps().find(r => r.isPrimary)?.roadmapId ??
        this.visibleRoadmaps()[0]?.roadmapId ??
        ''),
  );
  readonly activeRoadmapName = computed(() => {
    const options = this.roadmapOptions();
    const active = options.find(option => option.value === this.activeRoadmapId());
    return active?.label ?? this.store.roadmap()?.name ?? '';
  });
  /** Commission the map is drawn for; the teacher sees them all when the backend does not filter. */
  readonly commissionLabel = computed(() => {
    const id = this.selectedGroupId().get('group') ?? this.store.selectedGroupId();
    if (!id) return this.i18n.t('courseMap.allCommissions');
    return (
      (!this.groupsResource.error()
        ? this.groupsResource.value()?.find(group => group.id === id)?.name
        : undefined) ??
      this.store.availableGroups().find(group => group.id === id)?.name ??
      id
    );
  });

  /** Roadmap of the address (`?roadmap=`), which the parent page opens. */
  private readonly routeRoadmapId = toSignal(
    this.route.queryParamMap.pipe(
      distinctUntilChanged((a, b) => a.get('roadmap') === b.get('roadmap')),
    ),
    { initialValue: this.route.snapshot.queryParamMap },
  );

  private selectedRoadmapIdFromRoute(): string {
    return this.routeRoadmapId()?.get('roadmap') ?? '';
  }

  /**
   * Opens another roadmap of the same course: the address carries the choice and the parent page
   * reopens the store with it, so a reload or a shared link lands on the same one.
   */
  onRoadmapChange(roadmapId: string): void {
    if (!roadmapId || roadmapId === this.activeRoadmapId()) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { roadmap: roadmapId },
      queryParamsHandling: 'merge',
    });
  }

  onCommissionChange(groupId: string): void {
    const roads = this.roadmapList.error() ? [] : (this.roadmapList.value() ?? []);
    const visible = roadmapsVisibleToGroup(roads, groupId || null);
    const current = visible.find(r => r.roadmapId === this.activeRoadmapId());
    const fallback = current ?? visible.find(r => r.isPrimary) ?? visible[0];
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { group: groupId || null, roadmap: fallback?.roadmapId ?? null },
      queryParamsHandling: 'merge',
    });
  }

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

  unitColorFor(sectionId: string): string {
    const index = this.sections().findIndex(section => section.id === sectionId);
    return unitColorOf(Math.max(0, index));
  }

  /**
   * The graph follows the latest roadmap snapshot, including edits that keep the same node ids.
   */
  /**
   * Bumped when a typed relation is created or removed: those rows are not part of the roadmap
   * structure the fingerprint below reads, so without it the map kept the old graph.
   */
  private readonly graphTick = signal(0);

  // Reloads can change names, availability, positions or relation metadata without changing ids.
  // A new snapshot must therefore invalidate the graph even when its structure is unchanged.
  private readonly graphRevision = computed(() =>
    JSON.stringify({ snapshot: this.store.roadmap(), tick: this.graphTick() }),
  );

  /**
   * What the graph read depends on. The structural revision is part of it because every edit
   * reloads the roadmap: the map then re-reads the graph instead of keeping a node the teacher
   * just changed.
   */
  // Keep the content revision stable for identical snapshots while re-reading each fresh snapshot.
  private readonly graphRequest = computed(
    () => ({
      courseCohortId: this.store.roadmap() ? this.store.courseCohortId() : null,
      roadmapId: this.store.roadmapId(),
      groupId: this.store.selectedGroupId(),
      revision: this.graphRevision(),
      snapshot: this.store.roadmap(),
    }),
    {
      equal: (previous, current) =>
        previous.courseCohortId === current.courseCohortId &&
        previous.roadmapId === current.roadmapId &&
        previous.groupId === current.groupId &&
        previous.revision === current.revision &&
        previous.snapshot === current.snapshot,
    },
  );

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
          previous.revision === current.revision &&
          previous.snapshot === current.snapshot,
      ),
      switchMap(request => {
        if (!request.courseCohortId) return of(null);
        const read = request.roadmapId
          ? this.graphViewService.readRoadmapGraph(request.roadmapId, request.groupId)
          : this.graphViewService.readCourseGraph(request.courseCohortId, request.groupId);
        return read.pipe(
          // Do not show or edit the previous roadmap's graph while the new one is loading.
          startWith(null),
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
      : withSubsections(this.store.sections()).map(section => ({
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
    return withSubsections(this.store.sections()).flatMap(section =>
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

  /** Pairs that pull the nodes together: only `requires` is a spring, only it moves a node. */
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

  /**
   * The whole geometry of the map in one pass: the unit circles, the nodes inside each of them and
   * the box every unit reports. The forces are seeded from the unit id, so a reload draws the same
   * map, and a position the teacher saved always wins over the automatic layout.
   */
  private readonly mapModel = computed<{ nodes: N[]; units: SectionGroupBounds[] }>(() => {
    this.i18n.lang();
    const view = this.graphView();
    if (!this.store.roadmap() && !view) return { nodes: [], units: [] };

    const units = this.unitDrafts();
    const drafts = this.nodeDrafts();
    const prerequisites = this.prerequisitePairs();
    const hide = new Set(this.collapsed());
    const done = new Set(this.visitedIds());
    const passed = new Set(this.passedIds());
    const activities = new Map(this.allActivities().map(activity => [activity.id, activity]));

    const membersOf = (unitId: string): NodeDraft[] =>
      drafts
        .filter(draft => draft.sectionId === unitId)
        .map((draft, index) => ({ draft, order: draft.sortOrder ?? index + 1 }))
        .sort((a, b) => a.order - b.order)
        .map(entry => entry.draft);

    const savedOf = (members: readonly NodeDraft[]): Map<string, Point> => {
      const saved = new Map<string, Point>();
      for (const member of members) {
        if (member.x !== null && member.y !== null) {
          saved.set(member.id, { x: member.x, y: member.y });
        }
      }
      return saved;
    };

    // Size of every circle first: how many nodes it holds and how far its own force layout spread
    // them. The units are then settled around the centre by repulsion, never in a grid.
    const seeds: UnitSeed[] = units.map(unit => {
      if (hide.has(unit.id)) return { id: unit.id, radius: COLLAPSED_UNIT_RADIUS };
      const members = membersOf(unit.id);
      const saved = savedOf(members);
      const moving = members.filter(member => !saved.has(member.id)).map(member => member.id);
      const local = layoutForceNodes(moving, prerequisites, { seed: seedOf(unit.id) });
      const spread = Math.max(0, ...[...local.values()].map(point => Math.hypot(point.x, point.y)));
      return { id: unit.id, radius: unitRadiusOf(members.length, spread) };
    });
    const centers = layoutUnitCircles(seeds, { seed: 13 });

    const ns: N[] = [];
    const boxes: SectionGroupBounds[] = [];
    let activityIndex = 0;

    units.forEach((unit, unitIndex) => {
      const center = centers.get(unit.id) ?? { x: 0, y: 0 };
      const members = membersOf(unit.id);
      const color = unitColorOf(unitIndex);

      if (hide.has(unit.id)) {
        // A collapsed unit keeps its circle, with the count of the nodes it guards.
        const radius = COLLAPSED_UNIT_RADIUS;
        ns.push({
          id: unit.id,
          label: unit.name,
          kind: 'section',
          detail: unit.name,
          color,
          x: center.x,
          y: center.y,
          r: radius,
          width: radius * 2,
          height: radius * 2,
          hidden: !unit.visible,
          nodeCount: members.length,
        });
        boxes.push({
          id: unit.id,
          name: unit.name,
          x: center.x - radius,
          y: center.y - radius,
          width: radius * 2,
          height: radius * 2,
          cx: center.x,
          cy: center.y,
          radius,
          color,
          collapsed: true,
          nodeCount: members.length,
          biome: this.store.sectionById(unit.id)?.biome,
          hidden: !unit.visible,
        });
        return;
      }

      const saved = savedOf(members);
      const placed = layoutForceNodes(
        members.map(member => member.id),
        prerequisites,
        { seed: seedOf(unit.id), center, saved },
      );
      const points = members.map(member => placed.get(member.id) ?? center);
      const cx = points.length
        ? points.reduce((sum, point) => sum + point.x, 0) / points.length
        : center.x;
      const cy = points.length
        ? points.reduce((sum, point) => sum + point.y, 0) / points.length
        : center.y;
      const spread = points.reduce(
        (max, point) => Math.max(max, Math.hypot(point.x - cx, point.y - cy)),
        0,
      );
      // The circle wraps the slots of its nodes: a node moved far away widens the unit, never clips it.
      const radius = Math.max(unitRadiusOf(members.length, spread + 12), MIN_UNIT_RADIUS);

      ns.push({
        id: unit.id,
        label: unit.name,
        kind: 'section',
        detail: unit.name,
        color,
        x: cx,
        y: cy,
        r: radius,
        width: radius * 2,
        height: radius * 2,
        hidden: !unit.visible,
        nodeCount: members.length,
      });

      members.forEach((member, index) => {
        activityIndex++;
        const activity = activities.get(member.id);
        const type = member.type ?? activity?.type;
        const summary = activity ? this.ruleSummaryOf(activity) : undefined;
        const cell = points[index] ?? center;
        ns.push({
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
          available: (member.available ?? true) && (activity?.available ?? true),
          challengeUnavailable: activity?.challengeUnavailable ?? false,
          visited: done.has(member.id),
          passed: passed.has(member.id),
          mandatory: member.mandatory ?? activity?.isMandatory,
          ruleSummary: summary,
          orderNumber: activityIndex,
        });
      });

      boxes.push({
        id: unit.id,
        name: unit.name,
        x: cx - radius,
        y: cy - radius,
        width: radius * 2,
        height: radius * 2,
        cx,
        cy,
        radius,
        color,
        collapsed: false,
        nodeCount: members.length,
        biome: this.store.sectionById(unit.id)?.biome,
        hidden: !unit.visible,
      });
    });

    return { nodes: ns, units: boxes };
  });

  readonly nodes = computed<N[]>(() => this.mapModel().nodes);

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

  /**
   * Rule of a node in words: `A y (B o C) · 200 XP`. It is drawn inside the circle and repeated in
   * full in the panel, so the teacher never has to open another screen to know why a node is locked.
   */
  private ruleSummaryOf(activity: Activity): string | undefined {
    const prerequisites = prerequisitesOf(this.store.connections(), activity.id);
    const rule =
      combinedRuleOf(activity) ??
      (prerequisites.length ? flatRule(prerequisiteModeOf(activity), prerequisites) : undefined);
    return nodeRuleSummary(rule, id => this.nodeNameOf(id) || id, {
      AND: this.i18n.t('rulesWizard.group.and'),
      OR: this.i18n.t('rulesWizard.group.or'),
    });
  }

  readonly groupBounds = computed<SectionGroupBounds[]>(() => this.mapModel().units);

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
      typeLabel: string;
      ownLabel?: string;
      visible?: boolean;
      lineStyle: E['lineStyle'];
      directed: boolean;
      variant: E['variant'];
      removable?: boolean;
    }): void => {
      const p = byId.get(edge.source);
      const q = byId.get(edge.target);
      // A collapsed unit draws only its circle, so a link to one of its nodes has nowhere to end:
      // the edge goes with the nodes the unit hid.
      if (!p || !q) return;
      if (es.some(existing => existing.id === edge.id)) return;
      // The node being dragged leaves its slot for the pointer, so its edges stretch with it.
      const dragged = this.draggingNodeId();
      const point = this.dragPoint();
      const from = dragged === p.id && point ? point : p;
      const to = dragged === q.id && point ? point : q;

      es.push({
        ...edge,
        visible: edge.visible ?? true,
        ...edgeGeometry(from, to, p.r, q.r),
        // The type label sits on the line, so its pill has to fit the longest translated type.
        labelWidth: Math.max(52, edge.typeLabel.length * 7 + 18),
        labelVisible: true,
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
        typeLabel: this.i18n.t('courseMap.edgeTypes.PART_OF'),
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
        // Unit-level relations already show as nothing on this map, and containment is the circle.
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
          typeLabel: this.i18n.t(`courseMap.edgeTypes.${relationType}`),
          ownLabel: edge.ownLabel,
          // Own visibility of the relation: a type hidden for the student is a different flag,
          // and the panel must not turn the edge on when it is the type that hides it.
          visible: edge.visible !== false,
          lineStyle: edge.lineStyle ?? 'solid',
          directed: edge.directed ?? true,
          variant: edge.variant === 'muted' ? 'muted' : 'default',
          removable: touchesBoundary ? false : requires ? connectionId !== undefined : true,
        });
      }
    } else {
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
          typeLabel: this.i18n.t('courseMap.edgeTypes.REQUIRES'),
          lineStyle: 'solid',
          directed: true,
          variant: 'default',
          removable: !origin?.boundary && !target?.boundary,
        });
      }
      for (const relation of this.store.roadmap()?.relations ?? []) {
        // Unit-to-unit relations are not drawn on the node map, like the graph view path.
        if (relation.element === 'section') continue;
        link({
          id: relation.id,
          source: relation.sourceId,
          target: relation.targetId,
          kind: 'relation',
          relationType: relation.relationType,
          typeLabel: this.i18n.t(CATALOG_RELATION_LABEL_KEY[relation.relationType]),
          ownLabel: relation.label ?? undefined,
          visible: relation.visible,
          lineStyle: RELATION_LINE_STYLE[relation.relationType],
          directed: relation.relationType !== 'RELATED_TO',
          variant: relation.visible ? 'default' : 'muted',
          removable: true,
        });
      }
    }

    // Parallel edges of the same pair are separated, so two arrows never draw on top of each other.
    const lanes = parallelLanes(es.filter(edge => edge.kind !== 'tree'));
    const bowed = es.map(edge => {
      if (edge.kind === 'tree') return edge;
      const from = byId.get(edge.source);
      const to = byId.get(edge.target);
      if (!from || !to) return edge;
      const dragged = this.draggingNodeId();
      const point = this.dragPoint();
      const start = dragged === from.id && point ? point : from;
      const end = dragged === to.id && point ? point : to;
      return {
        ...edge,
        ...edgeGeometry(start, end, from.r, to.r, lanes.get(edge.id) ?? 0),
        labelWidth: Math.max(52, edge.typeLabel.length * 7 + 18),
      };
    });

    // Labels never cover each other; a crowded one is shown when its edge is focused or selected.
    // The pill has its own background, so a label crossing a node still reads.
    const visible = visibleEdgeLabels(
      bowed
        .filter(edge => edge.kind !== 'tree')
        .map(edge => ({ id: edge.id, x: edge.midX, y: edge.midY - 14, width: edge.labelWidth })),
      [],
    );
    return bowed.map(edge => ({ ...edge, labelVisible: visible.has(edge.id) }));
  });

  /** Whether a node of the map is the one the pointer is dragging. */
  readonly draggingNodeId = signal<string | null>(null);
  /** Where the dragged node is drawn right now, in canvas coordinates (eased behind the pointer). */
  readonly dragPoint = signal<Point | null>(null);
  /** Where the pointer really is: the drop is decided here, not on the eased drawing. */
  private readonly dragAim = signal<Point | null>(null);
  /** Node that is bouncing back after a drop outside every unit. */
  readonly bounceNodeId = signal<string | null>(null);

  /** What dropping the node right now would do; drives the highlight of the drop target. */
  private readonly dragPlan = computed<DropPlan | null>(() => {
    const id = this.draggingNodeId();
    const point = this.dragAim();
    if (!id || !point) return null;
    const all = this.nodes();
    const node = all.find(candidate => candidate.id === id && candidate.kind === 'node');
    if (!node?.sectionId) return null;
    const siblings = all
      .filter(candidate => candidate.kind === 'node')
      .map((candidate): DropNode => ({
        id: candidate.id,
        sectionId: candidate.sectionId ?? '',
        x: candidate.x,
        y: candidate.y,
      }));
    const units = this.groupBounds().map((unit): DropUnit => ({
      id: unit.id,
      cx: unit.cx,
      cy: unit.cy,
      radius: unit.radius,
    }));
    return planNodeDrop(
      { id: node.id, sectionId: node.sectionId, x: node.x, y: node.y },
      point,
      siblings,
      units,
    );
  });

  readonly dropUnitId = computed(() => {
    const plan = this.dragPlan();
    if (!plan) return null;
    if (plan.kind === 'move') return plan.targetSectionId;
    if (plan.kind === 'swap') return plan.sectionId;
    return null;
  });
  readonly dropSiblingId = computed(() => {
    const plan = this.dragPlan();
    return plan?.kind === 'swap' ? plan.targetNodeId : null;
  });

  /** Coordinates of a node as drawn: the dragged one follows the pointer. */
  nodeX(node: N): number {
    const point = this.dragPoint();
    return this.draggingNodeId() === node.id && point ? point.x : node.x;
  }

  nodeY(node: N): number {
    const point = this.dragPoint();
    return this.draggingNodeId() === node.id && point ? point.y : node.y;
  }

  /**
   * Starts dragging a node. Dragging the canvas pans it; dragging a node moves the node, never the
   * map, so the two gestures do not fight over the same pointer.
   */
  startNodeDrag(node: N, event: PointerEvent): void {
    if (this.connectSourceId() || node.kind !== 'node' || node.boundary) return;
    if (event.button !== 0) return;
    event.stopPropagation();
    this.draggingNodeId.set(node.id);
    this.dragPoint.set({ x: node.x, y: node.y });
    this.dragAim.set({ x: node.x, y: node.y });
    this.liveAnnouncement.set(this.i18n.t('courseMap.draggingNode', { name: node.label }));
  }

  /** Whether the drop under a unit would move the dragged node there. */
  isDropUnit(unitId: string): boolean {
    return this.dropUnitId() === unitId;
  }

  /** Whether the drop under a node would swap the dragged node with it. */
  isDropSibling(node: N): boolean {
    return this.dropSiblingId() === node.id;
  }

  /** Whether an edge fades out because something else is selected. */
  isEdgeDimmed(edge: E): boolean {
    const selected = this.selected();
    const nodeId = selected?.kind === 'node' ? selected.id : '';
    if (nodeId) {
      const touches = edge.source === nodeId || edge.target === nodeId;
      // Selecting a node lights its `requires` paths and fades everything else.
      return !(edge.kind === 'prereq' && touches);
    }
    const edgeId = this.selectedEdgeId();
    return !!edgeId && edgeId !== edge.id;
  }

  /** Whether an edge is the one to read: the selected edge, or a `requires` of the selected node. */
  isEdgeHighlighted(edge: E): boolean {
    const edgeId = this.selectedEdgeId();
    if (edgeId) return edgeId === edge.id;
    const selected = this.selected();
    const nodeId = selected?.kind === 'node' ? selected.id : '';
    return !!nodeId && edge.kind === 'prereq' && (edge.source === nodeId || edge.target === nodeId);
  }

  /**
   * Ends the drag: a sibling swaps places and rules, another unit receives the node, and a drop
   * outside every unit is refused with a notice and a short bounce. Nothing is saved on a refused
   * drop, so the node is already back where it was.
   */
  private finishNodeDrag(): void {
    const id = this.draggingNodeId();
    const plan = this.dragPlan();
    this.draggingNodeId.set(null);
    this.dragPoint.set(null);
    this.dragAim.set(null);
    if (!id || !plan) return;

    if (plan.kind === 'reject') {
      this.bounceNodeId.set(id);
      window.setTimeout(() => this.bounceNodeId.set(null), 450);
      this.liveAnnouncement.set(this.i18n.t('courseMap.dropInsideUnit'));
      return;
    }
    if (plan.kind === 'none') return;

    const node = this.nodes().find(candidate => candidate.id === id && candidate.kind === 'node');
    if (!node) return;
    if (plan.kind === 'swap') this.swapWithSibling(node, plan.targetNodeId);
    else this.moveNodeToUnit(node, plan.targetSectionId);
  }

  /** Drops a node on a sibling: they exchange their display order only; rules stay put (R05). */
  private swapWithSibling(node: N, targetNodeId: string): void {
    const sectionId = node.sectionId;
    if (!sectionId) return;
    const activities = this.store.sectionById(sectionId)?.activities ?? [];
    const first = activities.find(activity => activity.id === node.id);
    const second = activities.find(activity => activity.id === targetNodeId);
    if (!first || !second) return;
    this.store.swapSiblingOrder(
      sectionId,
      first.id,
      second.id,
      () => this.liveAnnouncement.set(this.i18n.t('courseMap.swapSaved')),
      () => this.liveAnnouncement.set(this.i18n.t('courseMap.swapFailed')),
    );
  }

  /**
   * Drops a node inside another unit: an explicit membership change. It is checked first against
   * every saved rule; a move that would break one is rejected as a whole, nothing is unlinked and
   * the node bounces back. Otherwise it moves there with its rules untouched.
   */
  private moveNodeToUnit(node: N, targetSectionId: string): void {
    if (!node.sectionId || node.sectionId === targetSectionId || node.boundary) return;
    const violations = nodeMoveViolations(
      this.store.sections(),
      this.store.connections(),
      node.id,
      targetSectionId,
    );
    if (violations === null || violations.length > 0) {
      this.bounceNodeId.set(node.id);
      window.setTimeout(() => this.bounceNodeId.set(null), 450);
      this.liveAnnouncement.set(
        this.i18n.t('courseMap.moveRejected', {
          reason: describePrerequisiteRejection(violations?.[0]?.reasons ?? ['missing'], (key, p) =>
            this.i18n.t(key, p),
          ),
        }),
      );
      return;
    }
    this.store.moveActivityToSection(
      node.id,
      targetSectionId,
      () => {
        this.selId.set(node.id);
        this.liveAnnouncement.set(this.i18n.t('courseMap.moveSaved'));
      },
      () => this.liveAnnouncement.set(this.i18n.t('courseMap.moveFailed')),
    );
  }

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

  /** Draft of the relation panel: what the teacher is about to save. */
  readonly edgeTypeDraft = signal<CatalogRelationType>('RELATED_TO');
  readonly edgeLabelDraft = signal('');
  readonly edgeVisibleDraft = signal(true);
  readonly edgeSaving = signal(false);

  /** A `requires` is a rule, so the panel never edits it as a relation. */
  readonly edgeIsRequires = computed(() => this.selectedEdge()?.kind === 'prereq');
  /** Types an existing informative relation can take: `requires` only comes from the rules. */
  readonly editableRelationTypes = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return CREATEABLE_RELATION_TYPES.filter(type => type !== 'REQUIRES').map(type => ({
      value: type,
      label: this.i18n.t(CATALOG_RELATION_LABEL_KEY[type]),
    }));
  });
  readonly edgeDirty = computed(() => {
    const edge = this.selectedEdge();
    if (edge?.kind !== 'relation') return false;
    return (
      this.edgeTypeDraft() !== edge.relationType ||
      this.edgeLabelDraft().trim() !== (edge.ownLabel ?? '').trim() ||
      this.edgeVisibleDraft() !== edge.visible
    );
  });

  /** Type picked for the selected relation; a value outside the editable catalog is ignored. */
  onEdgeTypeChange(value: string): void {
    if (!isCatalogRelationType(value) || value === 'REQUIRES') return;
    this.edgeTypeDraft.set(value);
  }

  /** Saves the type, the own label and the visibility of the selected informative relation. */
  saveEdgeChanges(): void {
    const edge = this.selectedEdge();
    if (edge?.kind !== 'relation' || this.edgeSaving()) return;
    this.edgeSaving.set(true);
    const label = this.edgeLabelDraft().trim();
    this.store.updateRelation(
      edge.id,
      {
        relationType: this.edgeTypeDraft(),
        label: label === '' ? null : label,
        visible: this.edgeVisibleDraft(),
      },
      () => {
        this.edgeSaving.set(false);
        this.graphTick.update(tick => tick + 1);
        this.liveAnnouncement.set(this.i18n.t('roadmapStore.relationUpdated'));
      },
      () => this.edgeSaving.set(false),
    );
  }

  /** Opens the rules of the node a `requires` edge points at: that is where it is edited. */
  editRequiresRule(): void {
    const edge = this.selectedEdge();
    if (!edge) return;
    this.openRules(edge.target);
    this.liveAnnouncement.set(
      `${this.i18n.t('courseMap.prerequisites')}: ${this.nodeNameOf(edge.target)}`,
    );
  }

  /** Units offered as a drop target for the selected node, the accessible half of the drag. */
  readonly unitOptions = computed<GenericSelectOption[]>(() =>
    this.sections().map(section => ({ value: section.id, label: section.name })),
  );
  readonly selectedUnitId = computed(() => this.selected()?.sectionId ?? '');

  /** Folded sections of the selected node's panel: closed until the teacher asks for them (M-11). */
  readonly requirementsSectionOpen = signal(false);
  readonly locationSectionOpen = signal(false);

  /**
   * The less frequent actions of the selected node, behind one menu so the panel keeps a single
   * primary action. The destructive one goes last (M-11).
   */
  readonly nodeMenuItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    const items: GenericMenuItem[] = [];
    if (this.hasMaterial()) {
      items.push({ id: 'material', label: this.i18n.t('courseMap.viewMaterial') });
    }
    items.push({ id: 'connect', label: `${this.i18n.t('courseMap.connect')} (C)` });
    items.push({ id: 'delete', label: this.i18n.t('courseMap.delete'), danger: true });
    return items;
  });

  onNodeMenuSelect(item: GenericMenuItem): void {
    switch (item.id) {
      case 'material':
        this.openMaterial();
        break;
      case 'connect':
        this.startConnectMode();
        break;
      case 'delete':
        this.requestRemoveSelected();
        break;
    }
  }

  /** Name of the unit the selected node lives in, shown while the location section is folded. */
  readonly selectedUnitName = computed(
    () => this.unitOptions().find(option => option.value === this.selectedUnitId())?.label ?? '',
  );

  /** Moves the selected node to the unit picked in the panel: the keyboard path of the drag. */
  onMoveUnitChange(sectionId: string): void {
    const node = this.selected();
    if (node?.kind !== 'node' || !node.sectionId || !sectionId) return;
    if (node.boundary) return;
    this.moveNodeToUnit(node, sectionId);
  }

  readonly hasMaterial = computed(() => {
    const activity = this.selectedActivity();
    return Boolean(activity?.contentId ?? activity?.resourceUrl);
  });

  /** Opens the material of a node: its own URL, or the Courses content it is linked to. */
  openMaterial(): void {
    const activity = this.selectedActivity();
    if (!activity) return;
    if (activity.resourceUrl) {
      window.open(activity.resourceUrl, '_blank', 'noopener');
      this.liveAnnouncement.set(this.i18n.t('courseMap.viewMaterial'));
      return;
    }
    const contentId = activity.contentId;
    if (!contentId) return;
    void this.router.navigate(this.courseLink(), { queryParams: { contentId } });
  }

  /** Requirement screen of a node; the screen itself is owned by the requirements module. */
  readonly requirementLink = computed(() => [
    '/roadmap/teacher/course',
    this.store.courseCohortId() ?? '',
    'requirements',
  ]);
  readonly requirementQuery = computed(() => ({
    owner: 'node',
    id: this.selected()?.id ?? '',
  }));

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
    // A unit counts the nodes of its zones too (HU-58)
    const section = this.store.sectionById(sectionId);
    const activities = section ? unitWithZoneNodes(section).activities : [];
    const done = new Set(this.visitedIds());
    return {
      nodes: activities.length,
      done: activities.filter(a => done.has(a.id)).length,
    };
  }

  isCollapsed(sectionId: string): boolean {
    return this.collapsed().includes(sectionId);
  }

  /**
   * Name of a unit as the circle writes it: one line, shortened so the titles of two neighbouring
   * circles never overlap (the full name stays in the circle's `<title>` and in the panel).
   */
  unitTitle(name: string): string {
    const max = 22;
    return name.length > max ? `${name.slice(0, max - 1).trimEnd()}…` : name;
  }

  hiddenCount(sectionId: string): number {
    const section = this.store.sectionById(sectionId);
    return section ? unitWithZoneNodes(section).activities.length : 0;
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
    return this.allActivities().find(activity => activity.id === nodeId)?.challengeId;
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
      // The panel starts from what the edge has now, so leaving it saves nothing by accident.
      this.edgeTypeDraft.set(edge.relationType === 'REQUIRES' ? 'RECOMMENDS' : edge.relationType);
      this.edgeLabelDraft.set(edge.ownLabel ?? '');
      this.edgeVisibleDraft.set(edge.visible);
      this.liveAnnouncement.set(
        `${edge.typeLabel}: ${this.nodeNameOf(edge.source)} → ${this.nodeNameOf(edge.target)}`,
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

  /** Unit a drawn node belongs to; an empty id tells the edge it has nothing to separate. */
  nodeSectionOf(nodeId: string): string {
    return this.nodes().find(node => node.id === nodeId)?.sectionId ?? '';
  }

  /** Name of a unit as the drag hint shows it. */
  groupNameOf(unitId: string | null): string {
    if (!unitId) return '';
    return this.groupBounds().find(unit => unit.id === unitId)?.name ?? '';
  }

  nodeCandidates(nodeId: string): RuleCandidate[] {
    return nodeRuleCandidates(withSubsections(this.sections()), this.store.connections(), nodeId);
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
    return withSubsections(this.sections()).flatMap(section => section.activities);
  }

  /** Where the requirements picker goes back to: this map, as it is now. */
  requirementsLink(owner: 'node' | 'section', id: string): UrlTree {
    const course = this.store.courseCohortId() ?? '';
    // A UrlTree keeps `?owner=…&id=…&returnUrl=…` as query params; a string with the query inside
    // was encoded as part of the path and led to the not-found page.
    return this.router.createUrlTree(['/roadmap/teacher/course', course, 'requirements'], {
      queryParams: { owner, id, returnUrl: this.router.url },
    });
  }

  /** The learning map of this course; the node to open travels as the `node` query param. */
  graphEditorLink(): string {
    return `/roadmap/teacher/course/${this.store.courseCohortId() ?? ''}/graph`;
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

  /** Same limits as the backend's section name (GraphValidation). */
  protected readonly zoneNameMin = 3;
  protected readonly zoneNameMax = 80;
  /** Levels of zones under a unit, as the backend accepts them (SubsectionGuard.MAX_DEPTH). */
  protected readonly zoneMaxDepth = 5;
  /** Section the new zone goes into (HU-58): a unit or a zone; null while the form is closed. */
  readonly zoneParent = signal<string | null>(null);
  /** Name typed for the new zone; null while the form is closed. */
  readonly zoneDraft = signal<string | null>(null);
  /** Shown after a submit with a name out of bounds. */
  readonly zoneError = signal('');

  /** Opens the form of a new zone inside a unit or inside another zone. */
  openNewZone(parentId: string): void {
    this.zoneError.set('');
    this.zoneDraft.set('');
    this.zoneParent.set(parentId);
  }

  cancelNewZone(): void {
    this.zoneError.set('');
    this.zoneDraft.set(null);
    this.zoneParent.set(null);
  }

  /** Creates the zone in its section; the form stays open with the name if the backend refuses it. */
  saveNewZone(parentId: string, event: Event): void {
    event.preventDefault();
    const name = (this.zoneDraft() ?? '').trim();
    if (name.length < this.zoneNameMin || name.length > this.zoneNameMax) {
      this.zoneError.set(
        this.i18n.t('courseMap.zoneNameHint', { min: this.zoneNameMin, max: this.zoneNameMax }),
      );
      return;
    }
    this.zoneError.set('');
    this.store.addZone(parentId, name, () => this.cancelNewZone());
  }

  /** Zone whose rules are being edited (T-58.3); null while the editor is closed. */
  readonly zoneRulesId = signal<string | null>(null);
  readonly zoneRulesFor = computed(() => {
    const id = this.zoneRulesId();
    return id ? (this.store.sectionById(id) ?? null) : null;
  });

  /** What a zone's rule can require: earlier units and zones, never its own unit. */
  zoneCandidates(zoneId: string): RuleCandidate[] {
    return unitRuleCandidates(this.store.sections(), zoneId);
  }

  /** Saves the zone's rule; on error the editor stays open with the choice. */
  onZoneRulesSave(zoneId: string, choice: RulesChoice): void {
    this.store.saveUnitRules(zoneId, choice, () => this.zoneRulesId.set(null));
  }

  /** Subsections of a unit (HU-58), or null when it has none: each gets its own button. */
  subsectionsOf(sectionId: string): Section[] | null {
    const subsections = this.store.sectionById(sectionId)?.subsections;
    return subsections?.length ? subsections : null;
  }

  /**
   * Rows of the "Subsections" list of a unit or a zone (HU-58), in their order: like the node
   * rows, a row opens that zone's own panel, where it is edited.
   */
  subsectionRows(sectionId: string): { id: string; name: string; meta: string }[] {
    this.i18n.lang();
    return [...(this.subsectionsOf(sectionId) ?? [])]
      .sort((left, right) => left.order - right.order)
      .map(zone => ({
        id: zone.id,
        name: zone.name,
        meta: this.i18n.t('courseMap.subsectionMeta', {
          nodes: zone.activities.filter(isEditableActivity).length,
          zones: zone.subsections?.length ?? 0,
        }),
      }));
  }

  /** Section that holds a zone (HU-58); undefined for a unit. */
  zoneParentOf(sectionId: string): Section | undefined {
    const parentId = this.store.sectionById(sectionId)?.parentSectionId;
    return parentId ? this.store.sectionById(parentId) : undefined;
  }

  /**
   * Whether a section mirrors one of Courses (HU-36, HU-58): its name and its removal are made in
   * General, since the next sync would undo them here.
   */
  managedInCourses(sectionId: string): boolean {
    return !!this.store.sectionById(sectionId)?.courseSectionId;
  }

  /** Levels of zones from the unit down to this section: 0 for a unit, 1 for its zones. */
  zoneDepthOf(sectionId: string): number {
    return Math.max(0, sectionPath(this.store.sections(), sectionId).length - 1);
  }

  /** Zone being renamed and the name typed; null while the form is closed. */
  readonly zoneRename = signal<{ id: string; draft: string } | null>(null);

  openZoneRename(sectionId: string): void {
    if (this.managedInCourses(sectionId)) return;
    this.zoneError.set('');
    this.zoneRename.set({ id: sectionId, draft: this.store.sectionById(sectionId)?.name ?? '' });
  }

  cancelZoneRename(): void {
    this.zoneError.set('');
    this.zoneRename.set(null);
  }

  /** Renames the zone, keeping what else it has (the PUT is a full replacement). */
  saveZoneRename(event: Event): void {
    event.preventDefault();
    const rename = this.zoneRename();
    const zone = rename ? this.store.sectionById(rename.id) : undefined;
    if (!rename || !zone) return;
    const name = rename.draft.trim();
    if (name.length < this.zoneNameMin || name.length > this.zoneNameMax) {
      this.zoneError.set(
        this.i18n.t('courseMap.zoneNameHint', { min: this.zoneNameMin, max: this.zoneNameMax }),
      );
      return;
    }
    this.zoneError.set('');
    this.store.editSection(
      zone.id,
      { name, xpThreshold: zone.xpThreshold, biome: zone.biome },
      () => this.zoneRename.set(null),
    );
  }

  /** Zone waiting for the delete confirmation; null while nothing is asked. */
  readonly zoneRemoveTarget = signal<{ id: string; label: string; parentId: string } | null>(null);

  /**
   * Asks to delete a zone. A zone that still holds zones is not offered: the backend refuses it
   * (S5), so the inner ones go first.
   */
  requestRemoveZone(sectionId: string): void {
    const zone = this.store.sectionById(sectionId);
    if (!zone?.parentSectionId || zone.courseSectionId || this.subsectionsOf(sectionId)) return;
    this.zoneRemoveTarget.set({ id: zone.id, label: zone.name, parentId: zone.parentSectionId });
  }

  /** Deletes the zone with its nodes and goes back to the section that held it. */
  confirmRemoveZone(): void {
    const target = this.zoneRemoveTarget();
    this.zoneRemoveTarget.set(null);
    if (!target) return;
    this.store.removeSection(target.id, () => this.select(target.parentId));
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
  readonly contentUploadPending = signal(false);
  readonly contentUploadError = signal<string | null>(null);
  readonly uploadedContent = signal<CourseContent | null>(null);

  openAssistant(): void {
    this.contentUploadError.set(null);
    this.uploadedContent.set(null);
    this.assistantOpen.set(true);
  }

  closeAssistant(): void {
    this.assistantOpen.set(false);
    this.assistantSaving.set(false);
    this.contentUploadError.set(null);
    this.uploadedContent.set(null);
  }

  onAssistantContentUpload(request: SectionContentPublishRequest): void {
    if (this.contentUploadPending()) return;
    const courseCohortId = this.store.courseCohortId();
    if (!courseCohortId) {
      this.contentUploadError.set(this.i18n.t('courses.sectionSettings.errors.contentGeneric'));
      return;
    }

    this.contentUploadPending.set(true);
    this.contentUploadError.set(null);
    this.courseContentService
      .publish(courseCohortId, request.draft, request.courseSectionId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.contentUploadPending.set(false)),
      )
      .subscribe({
        next: content => {
          this.uploadedContent.set(content);
          this.contentUploadError.set(null);
          this.store.loadMaterials();
        },
        error: (error: unknown) => {
          this.contentUploadError.set(contentErrorMessage(error, this.i18n));
        },
      });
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
      result.rule,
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
      availableFrom: a.availableFrom,
      availableUntil: a.availableUntil,
      allowedRetries: a.allowedRetries,
      timeLimitMinutes: a.timeLimitMinutes,
      livesPolicy: a.livesPolicy,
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
    // `requires` edits the target's rule, so it passes the same policy as the picker and wizard.
    if (relationType === 'REQUIRES' && !this.requiresVerdict(sourceId, targetId).allowed) {
      return false;
    }
    return validateGraphConnection(sourceId, targetId, all, this.relationLinks(), relationType);
  }

  /** Shared prerequisite policy, rebuilt only when the rules or the hierarchy change. */
  private readonly prerequisiteCheck = computed(() =>
    prerequisitePolicy(withSubsections(this.sections()), this.store.connections()),
  );

  /** Whether `sourceId` may become a prerequisite of `targetId`, with every reason when not. */
  private requiresVerdict(sourceId: string, targetId: string): PrerequisiteVerdict {
    return this.prerequisiteCheck()({ kind: 'node', id: targetId }, { kind: 'node', id: sourceId });
  }

  startConnectMode(): void {
    const cur = this.selected();
    if (cur?.kind !== 'node' || cur.boundary) return;
    this.connectSourceId.set(cur.id);
    // Every connection starts as `requires`, the only type that blocks the target.
    this.connectRelationType.set(DEFAULT_RELATION_TYPE);
    this.liveAnnouncement.set(this.i18n.t('courseMap.connecting'));
    // The banner opens with the type selector: by keyboard it is the next thing to choose.
    afterNextRender(
      () => {
        this.connectTypeSelect()
          ?.nativeElement.querySelector<HTMLElement>('select, input, button')
          ?.focus();
      },
      { injector: this.injector },
    );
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
      const verdict =
        relationType === 'REQUIRES' ? this.requiresVerdict(srcId, targetId) : undefined;
      const cycle =
        relationType === 'REQUIRES' && closesRequiresCycle(srcId, targetId, this.relationLinks());
      this.liveAnnouncement.set(
        verdict && !verdict.allowed
          ? this.i18n.t('courseMap.cannotConnectReason', {
              reason: describePrerequisiteRejection(verdict.reasons, (key, params) =>
                this.i18n.t(key, params),
              ),
            })
          : this.i18n.t(cycle ? 'courseMap.cycleError' : 'courseMap.cannotConnect'),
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
        // Actions live in the panel: the keyboard opens it, it never triggers an action directly.
        this.select(n.id);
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
    // Dragging a node is its own gesture: the canvas does not pan under it.
    if (this.draggingNodeId()) return;
    this.dragging = true;
    this.last = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  /** Pointer moved over the canvas: it either drags the node or pans the map. */
  onCanvasPointerMove(e: PointerEvent): void {
    if (this.draggingNodeId()) {
      const point = this.canvasPoint(e);
      if (!point) return;
      this.dragAim.set(point);
      // The drawing trails the pointer a little: the node and its edges stretch elastically.
      const current = this.dragPoint() ?? point;
      const ease = 0.55;
      this.dragPoint.set({
        x: current.x + (point.x - current.x) * ease,
        y: current.y + (point.y - current.y) * ease,
      });
      return;
    }
    this.doPan(e);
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

  /** Pointer released: a node drop is resolved before the pan is closed. */
  onCanvasPointerUp(): void {
    if (this.draggingNodeId()) {
      this.finishNodeDrag();
      return;
    }
    this.endPan();
  }

  endPan(): void {
    // Leaving the canvas while dragging a node refuses the drop instead of saving a guess.
    if (this.draggingNodeId()) this.finishNodeDrag();
    this.dragging = false;
  }

  /** Converts a pointer event to canvas coordinates, undoing the pan and the zoom of the drawing. */
  private canvasPoint(event: PointerEvent): Point | null {
    const svg = this.svgRef()?.nativeElement;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const mapped = point.matrixTransform(ctm.inverse());
    const pan = this.pan();
    const zoom = this.zoom();
    return { x: (mapped.x - pan.x) / zoom, y: (mapped.y - pan.y) / zoom };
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

/** Whether both lists allow the same item effects; absent and empty both mean no listed effects. */
function sameEffects(
  next: readonly ItemEffect[] | undefined,
  current: readonly ItemEffect[] | undefined,
): boolean {
  const nextSet = new Set(next ?? []);
  const currentSet = new Set(current ?? []);
  return nextSet.size === currentSet.size && [...nextSet].every(effect => currentSet.has(effect));
}
