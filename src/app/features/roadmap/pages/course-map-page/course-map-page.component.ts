import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, type UrlTree } from '@angular/router';

import { catchError, distinctUntilChanged, finalize, of, startWith, switchMap } from 'rxjs';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { LoggerService } from '../../../../core/logger/logger.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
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
import { RecoveryNodeService } from '../../data-access/recovery/recovery-node.service';
import type { MaterialChoices, Section } from '../../data-access/roadmap/roadmap.models';
import { sectionPath, unitWithZoneNodes } from '../../data-access/roadmap/roadmap.models';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import { CourseParametersStore } from '../../data-access/course-parameters/course-parameters.store';
import type {
  Activity,
  AiRole,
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
import { ITEM_EFFECTS, type ItemEffect } from '../../data-access/roadmap/roadmap.models';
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
import { nodeMoveViolations } from '../../domain/semantic-move';
import { combinedRuleOf, flatRule, needsRuleTree, ruleLeaves } from '../../domain/rule-tree';
import {
  dissolveDraftGroup,
  draftFromRule,
  draftLeafIds,
  draftToRule,
  groupMarkedOperands,
  invalidMinXpGroupIds,
  lastGroupId,
  removeDraftLeaf,
  requirementGroupViews,
  requirementSummary,
  setDraftOp,
  toggleDraftLeaf,
  type RequirementDraft,
  type RequirementDraftNode,
  type RequirementRef,
} from '../../domain/requirement-picker';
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
  compactSpread,
  layoutOrderedGrid,
  separateNodeSlots,
  edgeGeometry,
  layoutChildCircles,
  layoutCollapsedRing,
  layoutForceNodes,
  layoutUnitCircles,
  nestedUnitRadius,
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
import { readMapViewMode, storeMapViewMode } from './map-view-mode';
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
  type NodeWizardResult,
  type SectionWizardResult,
} from '../../ui/node-creation-wizard/node-creation-wizard.component';
import {
  type RulesChoice,
  RulesWizardComponent,
} from '../../ui/rules-wizard/rules-wizard.component';
import {
  RequirementsRulePanelComponent,
  type RequirementsRuleMember,
  type RequirementsRuleOperand,
  type RequirementsRuleRow,
} from '../../ui/requirements-rule-panel/requirements-rule-panel.component';
import {
  MapUnitListComponent,
  type MapListNode,
  type MapListUnit,
} from '../../ui/map-unit-list/map-unit-list.component';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericDataList,
  GenericDisclosure,
  GenericDropdown,
  GenericEmptyState,
  GenericInput,
  GenericListItem,
  GenericIcon,
  GenericModal,
  GenericPageLoading,
  GenericSelect,
  GenericStat,
  GenericSwitch,
  GenericTitle,
  GenericViewToggle,
  type GenericMenuItem,
  type GenericSelectOption,
  type ViewMode,
} from '@2026-p4-fe/ui';

/**
 * Positions the teacher placed by hand, kept per roadmap on this browser. The version is part of the
 * key: the v1 map drew a zone next to its unit, so its offsets no longer mean the same place now
 * that a zone is drawn inside the unit that holds it (HU-58).
 */
const MAP_LAYOUT_STORAGE_PREFIX = 'roadmap-map-layout:v2:';
/** Nodes moved to another unit in this browser: their old saved position no longer applies. */
const MAP_RELOCATED_STORAGE_SUFFIX = ':relocated';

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
  challengeId?: string;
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
  /** Only on units: roman numeral that identifies the circle, never colour alone. */
  code?: string;
}

/** One label–value pair the side panel lists, handed to `generic-data-list`. */
export interface SideFact {
  label: string;
  value: string | number | null;
  wide?: boolean;
}

/** One entry of the element legend of the toolbar: the glyph and the word that names it. */
interface KindLegendItem {
  key: string;
  glyph: string;
  tone: 'neutral' | 'gold';
  label: string;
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
  /** Roman numeral that identifies the unit in its circle and in the legend, never colour alone. */
  code: string;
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
  /** Unit or zone this circle is drawn inside (HU-58); absent on a top-level unit. */
  parentId?: string;
  /** Name of the unit this circle lives in, so a zone says where it belongs. */
  path?: string;
}

/** A unit the map draws, from the graph view or, failing that, from the open roadmap. */
interface UnitDraft {
  id: string;
  name: string;
  visible: boolean;
  sortOrder?: number;
  /** Zone that holds this unit (HU-58); absent on a top-level unit. */
  parentId?: string;
}

/** A circle of the map with the zones drawn inside it, so a parent is always painted first. */
interface UnitBranch {
  box: SectionGroupBounds;
  children: UnitBranch[];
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
  /** Whether the node uses the platform AI (backend `uses_ai`); null means it inherits. */
  usesAi?: boolean | null;
  /** Assistants the node asks for (backend `ai_roles`); absent means it inherits. */
  aiRoles?: AiRole[];
  /** Creating the recovery node: the profile stays fixed on recovery. */
  recoveryOnly?: boolean;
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

/**
 * Saved editor positions are used as a local arrangement, never as absolute canvas coordinates:
 * a set spread wider than this comes from the old grid and would turn the unit into a huge empty
 * circle around a few clustered nodes.
 */
const MAX_SAVED_SPREAD = 220;

/** Centre the geometry is measured around before the map knows where a circle is drawn. */
const ORIGIN: Point = { x: 0, y: 0 };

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

/**
 * Roman numeral of a unit: the identifier its circle carries, so two units never differ by colour
 * alone and the legend can name the one the teacher is looking at. Numbers a roman numeral cannot
 * write (0 or beyond 3999) fall back to the plain number.
 */
function romanNumeralOf(value: number): string {
  if (!Number.isInteger(value) || value < 1 || value > 3999) return String(value);
  const steps: readonly (readonly [number, string])[] = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rest = value;
  let numeral = '';
  for (const [amount, glyph] of steps) {
    while (rest >= amount) {
      numeral += glyph;
      rest -= amount;
    }
  }
  return numeral;
}

/** Canvas the drawing falls back to before the browser reports its size (desktop map column). */
const NOMINAL_CANVAS = { width: 1200, height: 760 };

/**
 * Text is only readable while it has enough screen pixels. A 13 px label keeps one readable line
 * down to 75 % of its size; under 40 % (5 px) no line is readable, so the map writes no title at
 * all. The map therefore writes less as it shrinks instead of writing it smaller, and the names
 * stay in the `<title>` and in the accessible name of the node.
 */
const WRAPPED_LABEL_SCALE = 0.75;
const MIN_LABEL_SCALE = 0.4;

/** How much text the graph writes at the size it is being looked at. */
type LabelLevel = 'full' | 'compact' | 'names-only';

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

/**
 * A unit or zone circle as `nodes()` carries it, so the panel and the keyboard can select it with the
 * same id the circle is drawn with.
 */
function toSectionNode(box: SectionGroupBounds): N {
  return {
    id: box.id,
    label: box.name,
    kind: 'section',
    // The panel says where a zone lives: `Unidad › Zona`, never the zone name twice.
    detail: box.path ?? box.name,
    color: box.color,
    x: box.cx,
    y: box.cy,
    r: box.radius,
    width: box.radius * 2,
    height: box.radius * 2,
    hidden: box.hidden,
    nodeCount: box.nodeCount,
    code: box.code,
  };
}

/**
 * Id the requirements panel gives a row of the rule: a leaf is the element it names, a group is
 * `group-<n>`. The panel only reports the id it was given, so the map keeps pointing at the draft.
 */
function operandRowId(operand: RequirementDraftNode): string {
  return operand.kind === 'leaf' ? operand.itemId : `group-${operand.id}`;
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
    RequirementsRulePanelComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDataList,
    GenericDisclosure,
    GenericDropdown,
    GenericEmptyState,
    GenericInput,
    GenericListItem,
    GenericIcon,
    GenericModal,
    GenericPageLoading,
    GenericSelect,
    GenericStat,
    GenericSwitch,
    GenericViewToggle,
    MapUnitListComponent,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './course-map-page.component.html',
  styleUrls: ['./course-map-page.component.css', './course-map-page.panel.css'],
})
export class CourseMapPageComponent {
  protected readonly kindLabel = ENTITY_KIND_LABEL;
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly courseContentService = inject(CourseContentService);
  readonly store = inject(RoadmapStore);
  private readonly recoveryNodes = inject(RecoveryNodeService);

  readonly materialsOf = (sectionId: string): MaterialChoices =>
    this.store.materialChoicesOf(sectionId);
  protected readonly courseName = injectCourseName(() => this.store.roadmap()?.courseCohortId);
  readonly courseLink = computed(() => {
    const id = this.store.courseCohortId();
    return id ? ['/courses', id, 'general'] : ['/courses'];
  });
  readonly challengePoolStore = inject(ChallengePoolStore);
  /** Effective PAR-01/PAR-13/PAR-20 of the cohort. */
  readonly courseParameters = inject(CourseParametersStore);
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
  private readonly permissions = inject(PermissionsService);
  /** The Motor preview is the same read the challenge route guards; keep both in sync. */
  protected readonly canPreviewChallenges = computed(() =>
    this.permissions.can('previewChallenges'),
  );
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
  private static readonly MAX_ZOOM = 14;
  private readonly svgRef = viewChild<ElementRef<SVGSVGElement>>('svg');
  /** The box the canvas draws into: its size decides how big a canvas unit is on screen. */
  private readonly wrapRef = viewChild<ElementRef<HTMLElement>>('wrap');
  private readonly canvasSize = signal<{ width: number; height: number } | null>(null);
  /**
   * Graph or editable list. The graph is the default, because the map is what the screen is about;
   * the list is the accessible route to the same nodes and the choice is remembered per browser.
   */
  readonly viewMode = signal<ViewMode>(readMapViewMode());
  readonly selId = signal('');
  readonly selectedEdgeId = signal<string | null>(null);
  /** Node waiting for the user's confirmation to be removed; kept apart from the selection. */
  readonly removeTarget = signal<{ sectionId: string; id: string; label: string } | null>(null);
  /** Nodes that require the selected one: name and id, to warn and to open their prerequisites. */
  readonly removeDependents = signal<readonly { id: string; name: string }[]>([]);
  /** 1: the plain confirmation; 2: the teacher already pressed delete and is asked again. */
  readonly collapsed = signal<string[]>([]);
  readonly showMinimap = signal(true);
  /**
   * Hint that explains how to arrange the map. It is dismissed for this visit only: the panel keeps
   * no preference and nothing is written to the browser.
   */
  readonly mapHintVisible = signal(true);
  readonly connectSourceId = signal<string | null>(null);
  /** Units that were open before connect mode expanded every one of them. */
  private collapsedBeforeConnect: string[] | null = null;
  /** Type selector of the connect banner, focused when the mode opens. */
  private readonly connectTypeSelect = viewChild<ElementRef<HTMLElement>>('connectType');
  /** Catalog type the next connection gets; `requires` by default (HU-65). */
  readonly connectRelationType = signal<CatalogRelationType>(DEFAULT_RELATION_TYPE);
  readonly liveAnnouncement = signal('');
  /** Edge the keyboard focused: its label shows even when the density hid it. */
  readonly focusedEdgeId = signal<string | null>(null);

  /**
   * Node whose prerequisites the map is picking (PR 4): the plainly selected node. With the mode
   * open, Ctrl/Cmd + click (or Space / Enter on a focused node) adds and removes prerequisites.
   */
  readonly multiOwnerId = signal<string | null>(null);
  /**
   * Rule being built, as the same draft the requirements picker edits: a leaf per picked node, the
   * all / any choice at its root and the saved groups untouched. Keeping the picker's draft is what
   * lets the map reuse its removals, its operator choice and `draftToRule` when saving.
   */
  private readonly multiDraft = signal<RequirementDraft | null>(null);
  readonly multiSaving = signal(false);

  /**
   * Many units open at once shrink every node to fit the canvas. Start with one open and collapse
   * the rest; the side disclosures and the map share the same state.
   */
  private collapseInitializedFor = '';
  /** Storage slot already read, so later signal changes never overwrite the live arrangement. */
  private layoutLoadedFor = '';
  constructor() {
    // The pool is only read when the node editor that offers challenges opens: mounting the map
    // must not ask the Motor for the catalogues of a course nobody is editing.
    effect(() => {
      if (this.dlg()) untracked(() => this.challengePoolStore.enable());
    });
    effect(() => {
      const units = this.store.sections();
      const signature = units.map(unit => unit.id).join('|');
      if (!signature || signature === this.collapseInitializedFor) return;
      this.collapseInitializedFor = signature;
      // Every unit starts open: the map is a canvas to arrange, not an accordion by default.
      untracked(() => this.collapsed.set([]));
    });
    // Each roadmap has its own saved arrangement; switching roadmaps reloads it.
    effect(() => {
      const key = this.layoutStorageKey();
      if (!key || key === this.layoutLoadedFor) return;
      this.layoutLoadedFor = key;
      untracked(() => {
        this.freePoints.set(this.readLayout(key));
        this.relocatedNodes.set(this.readRelocated(key));
      });
    });
    // The canvas decides how big a canvas unit is on screen, so its size is read and kept: a
    // narrower window, the side panel or the list view changes how much text fits in the drawing.
    effect(onCleanup => {
      const canvas = this.wrapRef()?.nativeElement;
      if (!canvas || typeof ResizeObserver === 'undefined') return;
      const measure = (): void => {
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        // A hidden canvas (the list view) reports zero: the last real size stays in place.
        if (width > 0 && height > 0) this.canvasSize.set({ width, height });
      };
      const observer = new ResizeObserver(measure);
      observer.observe(canvas);
      measure();
      onCleanup(() => observer.disconnect());
    });
  }

  /** Roadmap picked in the header; empty hides the selector when the course has only one. */
  protected readonly selectedGroupId = toSignal(
    this.route.queryParamMap.pipe(
      distinctUntilChanged((a, b) => a.get('group') === b.get('group')),
    ),
    { initialValue: this.route.snapshot.queryParamMap },
  );
  readonly commissionOptions = computed<GenericSelectOption[]>(() => {
    const groups = (this.groupsResource.error() ? [] : (this.groupsResource.value() ?? [])).map(
      group => ({ value: group.id, label: group.name }),
    );
    // With a single group there is no "all groups" choice, and the selector stays hidden.
    return groups.length === 1
      ? groups
      : [{ value: '', label: this.i18n.t('courseEditor.commissionSelect.all') }, ...groups];
  });
  /** The group in the address, or the only group of the course. */
  private readonly effectiveGroupId = computed(() => {
    const groups = this.commissionOptions();
    return this.selectedGroupId().get('group') ?? (groups.length === 1 ? groups[0].value : null);
  });
  readonly visibleRoadmaps = computed(() =>
    roadmapsVisibleToGroup(
      this.roadmapList.error() ? [] : (this.roadmapList.value() ?? []),
      this.effectiveGroupId(),
    ),
  );
  readonly hasNoVisibleRoadmaps = computed(
    () => !!this.effectiveGroupId() && this.visibleRoadmaps().length === 0,
  );
  readonly roadmapOptions = computed<GenericSelectOption[]>(() =>
    this.visibleRoadmaps().map(roadmap => ({
      value: roadmap.roadmapId,
      label: roadmap.name,
    })),
  );
  readonly showRoadmapPicker = computed(() => this.roadmapOptions().length > 1);
  /** Primary roadmap of the course: what opens when the address carries no `?roadmap=`. */
  readonly primaryRoadmapId = computed(() => {
    const roadmaps = this.roadmapList.error() ? [] : (this.roadmapList.value() ?? []);
    return roadmaps.find(roadmap => roadmap.isPrimary)?.roadmapId ?? roadmaps[0]?.roadmapId ?? '';
  });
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

  /**
   * Node to select on arrival (`?select=`): the map comes back with it after the dependents of a
   * node to remove were edited. Selected once its node is drawn, then the param leaves the address.
   */
  private readonly routeSelectId = toSignal(
    this.route.queryParamMap.pipe(
      distinctUntilChanged((a, b) => a.get('select') === b.get('select')),
    ),
    { initialValue: this.route.snapshot.queryParamMap },
  );
  private readonly selectFromRoute = effect(() => {
    const id = this.routeSelectId()?.get('select');
    if (!id || !this.nodes().some(node => node.id === id)) return;
    untracked(() => {
      this.select(id);
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { select: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  });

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
      // The primary roadmap is the default, so it is represented by the absence of the param.
      queryParams: { roadmap: roadmapId === this.primaryRoadmapId() ? null : roadmapId },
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
  /** Units the manual recovery flow still has to cover, in order. */
  private readonly recoveryQueue = signal<readonly string[]>([]);
  /** Unit the recovery editor is creating the node in. */
  readonly recoveryUnitId = signal('');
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
    // The graph answer carries the sections it drew, flat: the nesting the teacher created lives in
    // the roadmap, so the parent of every zone is read from there (HU-58).
    const parents = new Map<string, string>();
    for (const section of withSubsections(this.store.sections())) {
      if (section.parentSectionId) parents.set(section.id, section.parentSectionId);
    }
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
    const known = new Set(units.map(unit => unit.id));
    // A unit or zone the answer did not carry is still drawn: a zone created from the panel is
    // empty for a moment, and dropping it would hide the control the teacher just used.
    for (const section of withSubsections(this.store.sections())) {
      if (known.has(section.id)) continue;
      known.add(section.id);
      units.push({
        id: section.id,
        name: section.name,
        visible: section.visible !== false,
        sortOrder: section.order,
      });
    }
    for (const unit of units) {
      const parent = parents.get(unit.id);
      if (parent) unit.parentId = parent;
    }
    // A node whose unit neither the answer nor the roadmap carries is still drawn in its own
    // circle: dropping it would take a node the teacher can edit out of the map.
    for (const draft of this.nodeDrafts()) {
      if (!draft.sectionId || known.has(draft.sectionId)) continue;
      known.add(draft.sectionId);
      units.push({
        id: draft.sectionId,
        name: draft.sectionId,
        visible: true,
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
   * Positions the teacher saved for the nodes of one unit, relative to each other. `0,0` is the
   * backend's "no position" value, a node moved to another unit keeps a position that belongs to its
   * old unit, and an arrangement wider than `MAX_SAVED_SPREAD` is an old grid, not a choice.
   */
  private savedPointsOf(members: readonly NodeDraft[]): Map<string, Point> {
    const relocated = this.relocatedNodes();
    const saved = new Map<string, Point>();
    for (const member of members) {
      // A node moved to another unit keeps its old absolute position until the backend learns the
      // move; using it here would inflate the new unit around a point far from its peers.
      if (relocated.has(member.id)) continue;
      // `0,0` is the backend's "no position" value: honouring it drags the whole unit to the
      // origin and leaves a huge empty circle around nodes laid out somewhere else.
      if (member.x !== null && member.y !== null && (member.x !== 0 || member.y !== 0)) {
        saved.set(member.id, { x: member.x, y: member.y });
      }
    }
    // A lone saved point is the teacher's own choice: the unit wraps it without growing. Only an
    // arrangement of two or more can be an old grid so wide that the circle would balloon.
    if (saved.size <= 1) return saved;
    const points = [...saved.values()];
    const median = (values: readonly number[]): number => {
      const sorted = [...values].sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)] ?? 0;
    };
    // Median centre resists the one node that kept the position of its old unit.
    const centerX = median(points.map(point => point.x));
    const centerY = median(points.map(point => point.y));
    const relative = new Map<string, Point>(
      [...saved].map(([id, point]) => [id, { x: point.x - centerX, y: point.y - centerY }]),
    );
    const distances = [...relative.values()].map(point => Math.hypot(point.x, point.y));
    const medianDistance = median(distances);
    // Keep the compact cluster and drop an isolated point; with fewer than two points left the
    // automatic layout is better than a circle around one node.
    const limit = Math.max(90, medianDistance * 1.4);
    const kept = new Map(
      [...relative].filter(([, point]) => Math.hypot(point.x, point.y) <= limit),
    );
    if (kept.size < 2) return new Map<string, Point>();
    const spread = Math.max(0, ...[...kept.values()].map(point => Math.hypot(point.x, point.y)));
    return spread > MAX_SAVED_SPREAD ? new Map<string, Point>() : kept;
  }

  /**
   * The whole geometry of the map in one pass: the unit circles, the zones drawn inside them, the
   * nodes and the box every circle reports. The forces are seeded from the unit id, so a reload
   * draws the same map, and a position the teacher saved always wins over the automatic layout.
   *
   * A zone (HU-58) is never a neighbour of its parent: the parent grows around the ring of its zones,
   * so the map reads `unidad > zona > nodo` the way the roadmap stores them.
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
    const free = this.freePoints();
    const allCollapsed = this.allCollapsed();
    const colors = new Map(units.map((unit, index) => [unit.id, unitColorOf(index)]));

    const byId = new Map(units.map(unit => [unit.id, unit]));

    /**
     * Unit a circle hangs from, or an empty id for a top-level unit. A loop in the data would draw
     * nothing, so an ancestor that is already in the chain is ignored and the unit becomes a root.
     */
    const parentOf = (unit: UnitDraft): string => {
      if (!unit.parentId || !byId.has(unit.parentId)) return '';
      const chain = new Set<string>([unit.id]);
      let parent: string | undefined = unit.parentId;
      while (parent && byId.has(parent)) {
        if (chain.has(parent)) return '';
        chain.add(parent);
        parent = byId.get(parent)?.parentId;
      }
      return unit.parentId;
    };

    const parents = new Map<string, string>();
    const zonesOf = new Map<string, UnitDraft[]>();
    const roots: UnitDraft[] = [];
    for (const unit of units) {
      const parent = parentOf(unit);
      if (!parent) {
        roots.push(unit);
        continue;
      }
      parents.set(unit.id, parent);
      const siblings = zonesOf.get(parent);
      if (siblings) siblings.push(unit);
      else zonesOf.set(parent, [unit]);
    }
    // Zones keep the order of the roadmap inside the ring of their unit, as the panel lists them.
    for (const zones of zonesOf.values()) {
      zones.sort((first, second) => (first.sortOrder ?? 0) - (second.sortOrder ?? 0));
    }

    const membersOf = (unitId: string): NodeDraft[] =>
      drafts
        .filter(draft => draft.sectionId === unitId)
        .map((draft, index) => ({ draft, order: draft.sortOrder ?? index + 1 }))
        .sort((a, b) => a.order - b.order)
        .map(entry => entry.draft);

    /**
     * Nodes of one unit where they are drawn. A position the teacher saved wins; otherwise the
     * unit is drawn as an ordered grid, so the branches cross as little as the order allows and
     * the circle never grows around an outlier. Once the teacher moves a node by hand the grid
     * steps back: the unit keeps exactly where everything was put.
     */
    const pointsOf = (
      unitId: string,
      members: readonly NodeDraft[],
      center: Point,
    ): Map<string, Point> => {
      const saved = this.savedPointsOf(members);
      const moved = members.some(member => free.has(member.id));
      const ids = members.map(member => member.id);
      const placed =
        saved.size > 0 || moved
          ? layoutForceNodes(ids, prerequisites, { seed: seedOf(unitId), center, saved })
          : layoutOrderedGrid(ids, center);
      const points = new Map<string, Point>();
      for (const member of members) {
        const point = placed.get(member.id) ?? center;
        const offset = free.get(member.id);
        points.set(member.id, offset ? { x: point.x + offset.x, y: point.y + offset.y } : point);
      }
      // A unit nobody moved starts compact. Dragging a node near the edge widens the circle instead
      // of pulling the rest back: a moved unit is never rescaled.
      if (!moved && saved.size === 0 && points.size > 1) {
        const list = [...points.values()];
        const cx = list.reduce((sum, point) => sum + point.x, 0) / list.length;
        const cy = list.reduce((sum, point) => sum + point.y, 0) / list.length;
        const spread = list.reduce(
          (max, point) => Math.max(max, Math.hypot(point.x - cx, point.y - cy)),
          0,
        );
        const cap = compactSpread(points.size);
        if (spread > cap) {
          const factor = cap / spread;
          for (const [id, point] of points) {
            points.set(id, { x: cx + (point.x - cx) * factor, y: cy + (point.y - cy) * factor });
          }
          // Scaling brings the outliers in, but two slots may end up closer than the map allows:
          // the separation pass runs again so no two nodes ever overlap.
          separateNodeSlots([...points.keys()], points);
        }
      }
      return points;
    };

    /** Circle that wraps the slots of a unit: a node moved far away widens it, never clips it. */
    const circleOf = (
      points: readonly Point[],
      fallback: Point,
    ): { center: Point; radius: number } => {
      if (points.length === 0) return { center: fallback, radius: unitRadiusOf(12) };
      const cx = points.reduce((sum, point) => sum + point.x, 0) / points.length;
      const cy = points.reduce((sum, point) => sum + point.y, 0) / points.length;
      const spread = points.reduce(
        (max, point) => Math.max(max, Math.hypot(point.x - cx, point.y - cy)),
        0,
      );
      return { center: { x: cx, y: cy }, radius: unitRadiusOf(spread + 12) };
    };

    // Radius of every circle, zones included, bottom-up: a parent sizes its ring from the circles it
    // has to hold. The forces are translation invariant, so measuring around the origin is enough.
    const measured = new Map<string, number>();
    const measure = (unit: UnitDraft): number => {
      if (hide.has(unit.id)) {
        measured.set(unit.id, COLLAPSED_UNIT_RADIUS);
        return COLLAPSED_UNIT_RADIUS;
      }
      const own = circleOf([...pointsOf(unit.id, membersOf(unit.id), ORIGIN).values()], ORIGIN);
      const seeds: UnitSeed[] = (zonesOf.get(unit.id) ?? []).map(zone => ({
        id: zone.id,
        radius: measure(zone),
      }));
      const offsets = layoutChildCircles(seeds, own.radius);
      const radius = nestedUnitRadius(
        own.radius,
        seeds.map(seed => ({ offset: offsets.get(seed.id) ?? ORIGIN, radius: seed.radius })),
      );
      measured.set(unit.id, radius);
      return radius;
    };
    const rootSeeds: UnitSeed[] = roots.map(root => ({ id: root.id, radius: measure(root) }));

    // The expanded centres are always computed, so collapsing everything and opening it again
    // returns to exactly the same arrangement. A zone already travels inside its unit, so the ring
    // of the collapsed view lists units only.
    const centers = allCollapsed
      ? layoutCollapsedRing(roots.map(root => root.id))
      : layoutUnitCircles(rootSeeds, { seed: 13 });

    const ns: N[] = [];
    let activityIndex = 0;
    // Numeral of every circle, fixed in roadmap order: collapsing a unit or moving it by hand never
    // renumbers the map, and a zone carries the same numeral inside its unit and in the legend.
    const codes = new Map(
      units.map((unit, index) => [unit.id, romanNumeralOf(index + 1)] as const),
    );

    const branchOf = (unit: UnitDraft, base: Point): UnitBranch => {
      const color = colors.get(unit.id) ?? unitColorOf(0);
      const code = codes.get(unit.id) ?? romanNumeralOf(1);
      const members = membersOf(unit.id);
      const path = this.unitPathOf(unit.id) || unit.name;
      // The collapsed ring is a clean ordered view; hand offsets return when the units open again.
      const shift = allCollapsed ? ORIGIN : (free.get(unit.id) ?? ORIGIN);
      const anchor = { x: base.x + shift.x, y: base.y + shift.y };

      if (hide.has(unit.id)) {
        // A collapsed unit keeps its circle, with the count of the nodes it guards; its zones travel
        // inside it, so they are not drawn as circles of their own next to it.
        const radius = COLLAPSED_UNIT_RADIUS;
        const nodeCount = this.hiddenCount(unit.id);
        const box: SectionGroupBounds = {
          id: unit.id,
          name: unit.name,
          x: anchor.x - radius,
          y: anchor.y - radius,
          width: radius * 2,
          height: radius * 2,
          cx: anchor.x,
          cy: anchor.y,
          radius,
          color,
          collapsed: true,
          nodeCount,
          biome: this.store.sectionById(unit.id)?.biome,
          hidden: !unit.visible,
          code,
          parentId: parents.get(unit.id),
          path,
        };
        ns.push(toSectionNode(box));
        return { box, children: [] };
      }

      const points = pointsOf(unit.id, members, anchor);
      const own = circleOf([...points.values()], anchor);

      members.forEach(member => {
        activityIndex++;
        const activity = activities.get(member.id);
        const type = member.type ?? activity?.type;
        const summary = activity ? this.ruleSummaryOf(activity) : undefined;
        const cell = points.get(member.id) ?? anchor;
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
          challengeId: activity?.challengeId,
          available: (member.available ?? true) && (activity?.available ?? true),
          challengeUnavailable: activity?.challengeUnavailable ?? false,
          visited: done.has(member.id),
          passed: passed.has(member.id),
          mandatory: member.mandatory ?? activity?.isMandatory,
          ruleSummary: summary,
          orderNumber: activityIndex,
        });
      });

      const zones = zonesOf.get(unit.id) ?? [];
      const seeds: UnitSeed[] = zones.map(zone => ({
        id: zone.id,
        radius: measured.get(zone.id) ?? COLLAPSED_UNIT_RADIUS,
      }));
      const offsets = layoutChildCircles(seeds, own.radius);
      const children = zones.map(zone => {
        const offset = offsets.get(zone.id) ?? ORIGIN;
        return branchOf(zone, { x: own.center.x + offset.x, y: own.center.y + offset.y });
      });

      // Every layout recalculates the parent around its zones: a circle grown by a node stays grown,
      // and a zone moved by hand never leaves the circle of its unit.
      const radius = nestedUnitRadius(
        own.radius,
        children.map(child => ({
          offset: { x: child.box.cx - own.center.x, y: child.box.cy - own.center.y },
          radius: child.box.radius,
        })),
      );
      const box: SectionGroupBounds = {
        id: unit.id,
        name: unit.name,
        x: own.center.x - radius,
        y: own.center.y - radius,
        width: radius * 2,
        height: radius * 2,
        cx: own.center.x,
        cy: own.center.y,
        radius,
        color,
        collapsed: false,
        nodeCount: members.length,
        biome: this.store.sectionById(unit.id)?.biome,
        hidden: !unit.visible,
        code,
        parentId: parents.get(unit.id),
        path,
      };
      ns.push(toSectionNode(box));
      return { box, children };
    };

    const branches = roots.map(root => branchOf(root, centers.get(root.id) ?? ORIGIN));
    const boxes: SectionGroupBounds[] = [];
    // Parent first, then its zones: a zone is never painted under the circle that holds it.
    const flatten = (branch: UnitBranch): void => {
      boxes.push(branch.box);
      branch.children.forEach(flatten);
    };
    branches.forEach(flatten);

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

    // A unit that requires another unit is an arrow between both circles: its nodes never move
    // inside the circle of the unit it depends on.
    for (const section of withSubsections(this.store.sections())) {
      const prerequisites = new Set(section.prerequisiteSectionIds ?? []);
      if (section.rule) for (const id of ruleLeaves(section.rule)) prerequisites.add(id);
      for (const prerequisiteId of prerequisites) {
        if (prerequisiteId === section.id) continue;
        const source = byId.get(prerequisiteId);
        const target = byId.get(section.id);
        if (!source || !target || source.kind !== 'section' || target.kind !== 'section') continue;
        link({
          id: `unit-requires-${prerequisiteId}-${section.id}`,
          source: prerequisiteId,
          target: section.id,
          kind: 'prereq',
          relationType: 'REQUIRES',
          typeLabel: this.i18n.t('courseMap.edgeTypes.REQUIRES'),
          lineStyle: 'solid',
          directed: true,
          variant: 'default',
          removable: false,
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
  /**
   * Positions the teacher moved by hand in this visit, keyed by node or unit id. The graph endpoint
   * has no position to save yet, so this keeps the free arrangement while the map is open.
   */
  private readonly freePoints = signal<ReadonlyMap<string, Point>>(new Map());
  /** Nodes whose old saved position belongs to another unit, so it must not shape this one. */
  private readonly relocatedNodes = signal<ReadonlySet<string>>(new Set());
  /** Unit bubble the pointer is moving, if any. */
  readonly draggingUnitId = signal<string | null>(null);
  private unitDragStart: Point | null = null;
  private unitDragOrigin: Point = { x: 0, y: 0 };
  private unitDragMoved = false;
  /** Free points the bubble drag also translates, so a whole branch travels together. */
  private unitDragCarried: ReadonlyMap<string, Point> = new Map();
  /** Swallows the click the browser fires at the end of a bubble drag. */
  private suppressUnitClick = false;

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
    const units = this.unitsUnder(point);
    return planNodeDrop(
      { id: node.id, sectionId: node.sectionId, x: node.x, y: node.y },
      point,
      siblings,
      units,
    );
  });

  /**
   * Circles under a point, the innermost only. A zone is drawn inside its unit, so the point is in
   * both: the drop has to reach the smallest circle, or a node dropped on a subzone would stay in the
   * unit that wraps it.
   */
  private unitsUnder(point: Point): DropUnit[] {
    const inside = this.groupBounds()
      .map((unit): DropUnit => ({ id: unit.id, cx: unit.cx, cy: unit.cy, radius: unit.radius }))
      .filter(unit => Math.hypot(point.x - unit.cx, point.y - unit.cy) <= unit.radius);
    return inside.sort((first, second) => first.radius - second.radius).slice(0, 1);
  }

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
    // The modifier belongs to the prerequisite picker: no drag, no plain selection either.
    if (event.ctrlKey || event.metaKey) return;
    if (this.connectSourceId() || node.kind !== 'node' || node.boundary) return;
    if (event.button !== 0) return;
    event.stopPropagation();
    (event.currentTarget as Element | null)?.setPointerCapture?.(event.pointerId);
    this.draggingUnitId.set(null);
    this.draggingNodeId.set(node.id);
    this.dragPoint.set({ x: node.x, y: node.y });
    this.dragAim.set({ x: node.x, y: node.y });
    this.liveAnnouncement.set(this.i18n.t('courseMap.draggingNode', { name: node.label }));
  }

  /**
   * Starts moving a unit bubble. The circle and its nodes travel together; the arrangement stays
   * local to this visit until the graph endpoint accepts a unit position.
   */
  startUnitDrag(unit: SectionGroupBounds, event: PointerEvent): void {
    // Ctrl / Cmd + click picks a prerequisite node; it never moves a unit bubble.
    if (event.ctrlKey || event.metaKey) return;
    if (this.connectSourceId() || event.button !== 0) return;
    const point = this.canvasPoint(event);
    if (!point) return;
    event.stopPropagation();
    (event.currentTarget as Element | null)?.setPointerCapture?.(event.pointerId);
    this.draggingNodeId.set(null);
    this.draggingUnitId.set(unit.id);
    this.unitDragStart = point;
    this.unitDragOrigin = this.freePoints().get(unit.id) ?? { x: 0, y: 0 };
    this.unitDragCarried = this.carriedPointsOf(unit.id);
    this.unitDragMoved = false;
    this.suppressUnitClick = false;
    this.liveAnnouncement.set(this.i18n.t('courseMap.draggingUnit', { name: unit.name }));
  }

  /**
   * Click on a unit circle. A drag ends with a click too, and selecting the unit would expand it
   * and collapse the rest; the click that closes a drag is therefore ignored.
   */
  onUnitClick(sectionId: string, event: MouseEvent): void {
    event.stopPropagation();
    // The modifier belongs to the node prerequisite picker: a unit is not one here.
    if (event.ctrlKey || event.metaKey) return;
    if (this.suppressUnitClick) {
      this.suppressUnitClick = false;
      return;
    }
    this.select(sectionId);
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
   * Ends the drag: a sibling swaps places and rules, another unit receives the node, and any other
   * point keeps the node where it was dropped. Only the last case is local to this visit.
   */
  private finishNodeDrag(): void {
    const id = this.draggingNodeId();
    const plan = this.dragPlan();
    const aim = this.dragAim();
    this.draggingNodeId.set(null);
    this.dragPoint.set(null);
    this.dragAim.set(null);
    if (!id || !plan) return;

    const node = this.nodes().find(candidate => candidate.id === id && candidate.kind === 'node');
    if (!node) return;
    if (plan.kind === 'swap') {
      this.clearFreePoints([node.id, plan.targetNodeId]);
      this.swapWithSibling(node, plan.targetNodeId);
      return;
    }
    if (plan.kind === 'move') {
      this.clearFreePoints([node.id]);
      this.moveNodeToUnit(node, plan.targetSectionId);
      return;
    }
    if (aim) this.moveNodeFreely(node, aim);
  }

  /** Keeps the node where the pointer left it, without changing its unit. */
  private moveNodeFreely(node: N, point: Point): void {
    const offset = this.freePoints().get(node.id) ?? { x: 0, y: 0 };
    this.setFreePoint(node.id, {
      x: offset.x + point.x - node.x,
      y: offset.y + point.y - node.y,
    });
    this.liveAnnouncement.set(this.i18n.t('courseMap.nodePlaced', { name: node.label }));
  }

  /** Ends the bubble drag; the arrangement is kept for the rest of the visit. */
  private finishUnitDrag(): void {
    const id = this.draggingUnitId();
    this.draggingUnitId.set(null);
    this.unitDragStart = null;
    this.unitDragCarried = new Map();
    if (!id) return;
    if (this.unitDragMoved) {
      const name = this.groupBounds().find(unit => unit.id === id)?.name ?? '';
      this.liveAnnouncement.set(this.i18n.t('courseMap.unitPlaced', { name }));
      this.persistLayout();
    }
    this.unitDragMoved = false;
  }

  /**
   * Free points a bubble drag has to translate with it (HU-58). A zone, and the nodes laid out inside
   * it, follow the circle that holds them; a node drawn at the position the teacher saved does not,
   * because that position is absolute, so the delta is written on its own free point instead.
   */
  private carriedPointsOf(unitId: string): ReadonlyMap<string, Point> {
    const free = this.freePoints();
    const drafts = this.nodeDrafts();
    const carried = new Map<string, Point>();
    for (const id of this.unitIdsOf(unitId)) {
      const members = drafts.filter(draft => draft.sectionId === id);
      for (const nodeId of this.savedPointsOf(members).keys()) {
        carried.set(nodeId, free.get(nodeId) ?? { x: 0, y: 0 });
      }
    }
    return carried;
  }

  private setFreePoint(id: string, point: Point, persist = true): void {
    const next = new Map(this.freePoints());
    next.set(id, point);
    this.freePoints.set(next);
    // A live drag updates the signal many times; it saves once when the pointer is released.
    if (persist) this.persistLayout();
  }

  private clearFreePoints(ids: readonly string[]): void {
    if (!ids.some(id => this.freePoints().has(id))) return;
    const next = new Map(this.freePoints());
    for (const id of ids) next.delete(id);
    this.freePoints.set(next);
    this.persistLayout();
  }

  /** Storage slot of the open roadmap; a course without an id keeps the arrangement in memory. */
  private layoutStorageKey(): string {
    const course = this.store.roadmap()?.courseCohortId ?? this.store.courseCohortId() ?? '';
    if (!course) return '';
    const roadmap = this.store.roadmapId() ?? this.activeRoadmapId() ?? '';
    return `${MAP_LAYOUT_STORAGE_PREFIX}${course}:${roadmap}`;
  }

  private readLayout(key: string): ReadonlyMap<string, Point> {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return new Map();
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return new Map();
      const points = new Map<string, Point>();
      for (const [id, value] of Object.entries(parsed)) {
        if (!value || typeof value !== 'object') continue;
        const point = value as { x?: unknown; y?: unknown };
        if (
          typeof point.x === 'number' &&
          Number.isFinite(point.x) &&
          typeof point.y === 'number' &&
          Number.isFinite(point.y)
        ) {
          points.set(id, { x: point.x, y: point.y });
        }
      }
      return points;
    } catch {
      // Unreadable or blocked storage: the map keeps its automatic layout.
      return new Map();
    }
  }

  private persistLayout(): void {
    const key = this.layoutStorageKey();
    if (!key) return;
    try {
      if (this.freePoints().size === 0) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(Object.fromEntries(this.freePoints())));
    } catch {
      // Without storage the arrangement still lasts while the map is open.
    }
  }

  private readRelocated(key: string): ReadonlySet<string> {
    try {
      const raw = localStorage.getItem(key + MAP_RELOCATED_STORAGE_SUFFIX);
      if (!raw) return new Set();
      const parsed: unknown = JSON.parse(raw);
      return new Set(
        Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [],
      );
    } catch {
      return new Set();
    }
  }

  private persistRelocated(): void {
    const key = this.layoutStorageKey();
    if (!key) return;
    try {
      const storageKey = key + MAP_RELOCATED_STORAGE_SUFFIX;
      if (this.relocatedNodes().size === 0) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify([...this.relocatedNodes()]));
    } catch {
      // Without storage the old position is ignored only while the map is open.
    }
  }

  /** Forgets the saved position of a node moved to another unit. */
  private relocateNode(id: string): void {
    if (this.relocatedNodes().has(id)) return;
    const next = new Set(this.relocatedNodes());
    next.add(id);
    this.relocatedNodes.set(next);
    this.persistRelocated();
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
        // The node keeps the position it had in the old unit; that point is meaningless in the
        // new circle, so the map lays it out with its new peers from now on.
        this.relocateNode(node.id);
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
    // A unit requirement edits the target unit's rules; a node requirement edits the node's.
    if (this.store.sectionById(edge.target)) this.zoneRulesId.set(edge.target);
    else this.openRules(edge.target);
    this.liveAnnouncement.set(
      `${this.i18n.t('courseMap.prerequisites')}: ${this.nodeNameOf(edge.target)}`,
    );
  }

  /**
   * Units and zones offered as a drop target for the selected node: the accessible half of the drag,
   * so a node reaches a zone with the keyboard too (HU-58).
   */
  readonly unitOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return withSubsections(this.store.sections()).map(section => ({
      value: section.id,
      label: this.unitPathOf(section.id) || section.name,
    }));
  });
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

  /**
   * Hides or shows one relation type for the student: replaces the whole list, then re-reads the
   * graph so the map draws the new state. The two clicks of a fast teacher cannot overwrite each
   * other because the list is rebuilt from the graph that came back.
   */
  toggleHiddenType(type: CatalogRelationType, hide: boolean): void {
    const hidden = new Set(this.graphView()?.hiddenTypes ?? []);
    if (hide) hidden.add(type);
    else hidden.delete(type);
    this.store.setHiddenRelationTypes([...hidden], () => this.graphTick.update(tick => tick + 1));
  }

  /** `REQUIRES` hidden changes only the drawing: the unlock keeps working. */
  readonly requiresHidden = computed(
    () => this.graphView()?.hiddenTypes.includes('REQUIRES') ?? false,
  );

  /**
   * The units the map draws, with the roman numeral each circle carries: the legend names the unit
   * and its identifier, so a unit is never just a colour in the toolbar either.
   */
  readonly unitLegend = computed(() =>
    this.groupBounds().map(unit => ({
      id: unit.id,
      code: unit.code,
      name: unit.name,
      color: unit.color,
      hidden: unit.hidden === true,
    })),
  );

  /**
   * What the teacher is looking at on a drawing that only shows circles and glyphs: a node of
   * content or the circle of a unit. Each one is written, never left to its glyph alone.
   */
  readonly kindLegend = computed<KindLegendItem[]>(() => {
    this.i18n.lang();
    return [
      {
        key: 'content',
        glyph: '📄',
        tone: 'neutral',
        label: this.i18n.t('courseMap.legendContent'),
      },
      {
        key: 'section',
        glyph: '🌍',
        tone: 'gold',
        label: this.i18n.t('courseMap.legendSection'),
      },
    ];
  });

  /**
   * Name of a unit as its circle writes it: identifier, where it lives, size and, when hidden, that
   * too. A zone reads `Unidad › Zona`, so two zones that share a name are never the same place.
   */
  unitTitleText(unit: SectionGroupBounds): string {
    const parts = [
      `${unit.code} · ${unit.path ?? unit.name}`,
      this.i18n.t('courseMap.nodesBadgeLabel', { n: unit.nodeCount }),
    ];
    if (unit.hidden) parts.push(this.i18n.t('courseMap.hiddenUnit'));
    return parts.join(' · ');
  }

  /** Whether the teacher may leave the graph for the list: the list is the accessible route. */
  readonly canUseListView = computed(() => this.roadmapRole.role() === 'TEACHER');

  /** Whether the list replaced the canvas right now. */
  readonly showListView = computed(() => this.canUseListView() && this.viewMode() === 'list');

  /** Switch between the graph and the list. A presentation change, so nothing is reset. */
  setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
    storeMapViewMode(mode);
  }

  /**
   * Units and nodes of the list view, in the order the map draws them. It ignores which units are
   * collapsed: the list exists to reach every node without hunting for it on the canvas.
   */
  readonly listUnits = computed<MapListUnit[]>(() => {
    this.i18n.lang();
    const codes = new Map(this.groupBounds().map(unit => [unit.id, unit.code] as const));
    const drafts = this.nodeDrafts();
    const activities = new Map(this.allActivities().map(activity => [activity.id, activity]));
    return this.unitDrafts().map((unit, index) => {
      const members = drafts
        .filter(draft => draft.sectionId === unit.id)
        .map((draft, position) => ({ draft, order: draft.sortOrder ?? position + 1 }))
        .sort((a, b) => a.order - b.order)
        .map(entry => entry.draft);
      return {
        id: unit.id,
        code: codes.get(unit.id) ?? romanNumeralOf(index + 1),
        name: unit.name,
        hidden: !unit.visible,
        nodes: members.map((member, position) => this.listNodeOf(member, position, activities)),
      };
    });
  });

  /** One row of the list: what the circle writes and what the side panel can edit. */
  private listNodeOf(
    draft: NodeDraft,
    position: number,
    activities: ReadonlyMap<string, Activity>,
  ): MapListNode {
    const type = draft.type ?? activities.get(draft.id)?.type ?? 'theory';
    return {
      id: draft.id,
      name: draft.label || this.i18n.t('courseMap.untitled'),
      position: position + 1,
      // A boundary is created by the system: it has its own name and no requirement to edit.
      typeLabel: draft.boundary
        ? this.i18n.t(
            draft.boundary === 'end' ? 'courseMap.unitEndNode' : 'courseMap.unitStartNode',
          )
        : this.i18n.t(NODE_TYPE_LABEL[type]),
      requirementLabel: draft.boundary
        ? ''
        : this.i18n.t(
            draft.mandatory === false ? 'courseMap.optionalNode' : 'courseMap.mandatoryNode',
          ),
      selected: this.selected()?.id === draft.id,
    };
  }

  readonly rulesNodeId = signal<string | null>(null);
  readonly allCollapsed = computed(() => {
    const sections = this.store.sections();
    return !!sections.length && sections.every(u => this.isCollapsed(u.id));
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

  /**
   * Screen pixels one canvas unit takes: the canvas fits the whole viewBox and the group is then
   * scaled by the zoom. It is what decides whether a written label can be read, so a label is never
   * drawn at a size its reader cannot read.
   */
  private readonly screenScale = computed(() => {
    const f = this.frame();
    const canvas = this.canvasSize() ?? NOMINAL_CANVAS;
    const fit = Math.min(canvas.width / f.w, canvas.height / f.h);
    return Number.isFinite(fit) && fit > 0 ? fit * this.zoom() : 1;
  });

  /** How much text the graph writes at the current scale: full, one line, or only in `<title>`. */
  readonly labelsLevel = computed<LabelLevel>(() => {
    const scale = this.screenScale();
    if (scale >= WRAPPED_LABEL_SCALE) return 'full';
    return scale >= MIN_LABEL_SCALE ? 'compact' : 'names-only';
  });

  /** Whether the map writes the node titles at all; below that the name lives in `<title>`. */
  readonly labelsReadable = computed(() => this.labelsLevel() !== 'names-only');

  /** Whether a node title may take its second line, which is the first thing to become noise. */
  readonly labelsWrapped = computed(() => this.labelsLevel() === 'full');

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

  /**
   * `Unidad › Zona` of a section (HU-58). The panel and the circle title say where a zone lives, so
   * two zones that share a name are never read as the same place.
   */
  unitPathOf(sectionId: string): string {
    return sectionPath(this.store.sections(), sectionId)
      .map(section => section.name)
      .join(' › ');
  }

  hiddenCount(sectionId: string): number {
    const section = this.store.sectionById(sectionId);
    return section ? unitWithZoneNodes(section).activities.length : 0;
  }

  toggleCollapse(sectionId: string): void {
    const unitId = this.rootUnitIdOf(sectionId);
    if (this.isCollapsed(unitId)) this.expandOnly(unitId);
    else this.collapseAll();
  }

  toggleAll(): void {
    if (this.allCollapsed()) this.collapsed.set([]);
    else this.collapseAll();
  }

  /** Opens one unit and collapses the rest: the map never grows in every direction at once. */
  private expandOnly(unitId: string): void {
    const keep = new Set(this.unitIdsOf(unitId));
    const next = this.allUnitIds().filter(id => !keep.has(id));
    const current = this.collapsed();
    if (next.length === current.length && next.every((id, index) => id === current[index])) return;
    this.collapsed.set(next);
  }

  private collapseAll(): void {
    this.collapsed.set(this.allUnitIds());
  }

  /** Opens a unit without closing the others; used when a node is selected. */
  private expandUnit(unitId: string): void {
    const expand = new Set(this.unitIdsOf(unitId));
    const current = this.collapsed();
    const next = current.filter(id => !expand.has(id));
    if (next.length !== current.length) this.collapsed.set(next);
  }

  /** Ids of a unit and every zone inside it. */
  private unitIdsOf(sectionId: string): string[] {
    const section = this.store.sectionById(sectionId);
    return section ? withSubsections([section]).map(candidate => candidate.id) : [sectionId];
  }

  private allUnitIds(): string[] {
    return this.store.sections().flatMap(section => this.unitIdsOf(section.id));
  }

  private rootUnitIdOf(sectionId: string): string {
    let section = this.store.sectionById(sectionId);
    while (section?.parentSectionId) section = this.store.sectionById(section.parentSectionId);
    return section?.id ?? sectionId;
  }

  /** Nodes of a unit and its zones, in the order the map draws them. */
  nodesOf(unitId: string): N[] {
    const section = this.store.sectionById(unitId);
    if (!section) return [];
    const ids = new Set(withSubsections([section]).map(candidate => candidate.id));
    return this.nodes().filter(
      node => node.kind === 'node' && !!node.sectionId && ids.has(node.sectionId),
    );
  }

  /** Keeps the side list and the map circles in sync when a unit is opened or closed there. */
  onUnitDisclosure(unitId: string, open: boolean): void {
    if (open) this.expandOnly(unitId);
    else this.collapseAll();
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
    return (
      this.allActivities().find(activity => activity.id === nodeId)?.challengeId ??
      this.nodes().find(node => node.id === nodeId)?.challengeId
    );
  }

  /**
   * Opens the challenge read-only view of the Motor (HU-62): the staff enters the node as the
   * student would, without starting an attempt. Returns false when the node has no challenge.
   */
  openChallengePreview(nodeId = this.selected()?.id ?? ''): boolean {
    const challengeId = this.challengeIdOf(nodeId);
    if (!challengeId || !this.canPreviewChallenges()) return false;
    // The challenge route has the same capability guard; offering the preview without it would
    // only send the person to a redirect. Double-click falls back to the editor when false.
    void this.router.navigate(['/challenges', challengeId, 'preview'], {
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
    // Another anchor closes the multi-selection: its draft belongs to the node selected before.
    if (this.multiOwnerId() && this.multiOwnerId() !== id) this.cancelMultiSelection(false);
    if (id) {
      const section = this.store.sectionById(id);
      if (section) {
        // Selecting a unit opens it without closing the others; the accordion is explicit, from
        // its own control, not a side effect of selecting it on the map.
        this.expandUnit(this.rootUnitIdOf(id));
      } else {
        // A node only opens its own unit: another unit may stay open so a cross-unit connection
        // or drag still finds both ends on the map.
        const owner = withSubsections(this.store.sections()).find(candidate =>
          candidate.activities.some(activity => activity.id === id),
        );
        if (owner) this.expandUnit(this.rootUnitIdOf(owner.id));
      }
    }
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
    return (
      this.allActivities().find(node => node.id === nodeId)?.name ??
      withSubsections(this.sections()).find(section => section.id === nodeId)?.name ??
      ''
    );
  }

  /** What the panel lists about the selected relation, before the actions it offers. */
  edgeFacts(edge: E): SideFact[] {
    const facts: SideFact[] = [
      { label: this.i18n.t('courseMap.edgeSource'), value: this.nodeNameOf(edge.source) },
      { label: this.i18n.t('courseMap.edgeTarget'), value: this.nodeNameOf(edge.target) },
      { label: this.i18n.t('courseMap.edgeType'), value: edge.typeLabel },
    ];
    if (edge.ownLabel) {
      facts.push({ label: this.i18n.t('courseMap.edgeLabel'), value: edge.ownLabel });
    }
    return facts;
  }

  /**
   * Size of the selected unit. It is read once here so the two stats of the panel never disagree
   * with each other nor with the map.
   */
  readonly selectedUnitCounts = computed<{ nodes: number; done: number }>(() => {
    const unit = this.selected();
    return unit?.kind === 'section' ? this.countsFor(unit.id) : { nodes: 0, done: 0 };
  });

  /** The rule that opens the selected unit, as the panel lists it under its counters. */
  unitFacts(s: N): SideFact[] {
    return [
      {
        label: this.i18n.t('courseMap.ruleSummaryTitle'),
        value: this.requirementsSummary('section', s.id),
        wide: true,
      },
    ];
  }

  /** Keyboard shortcuts of the map, as the help modal lists them. */
  readonly shortcutRows = computed<{ keys: string[]; label: string }[]>(() => {
    this.i18n.lang();
    return [
      { keys: ['Tab'], label: this.i18n.t('courseMap.shortcutTab') },
      {
        keys: [this.i18n.t('courseMap.shortcutKeyArrows')],
        label: this.i18n.t('courseMap.shortcutArrows'),
      },
      {
        keys: [this.i18n.t('courseMap.shortcutKeySpace')],
        label: this.i18n.t('courseMap.shortcutSelect'),
      },
      {
        keys: ['Ctrl / ⌘', '+', this.i18n.t('courseMap.shortcutKeyClick')],
        label: this.i18n.t('courseMap.shortcutMulti'),
      },
      { keys: ['Enter'], label: this.i18n.t('courseMap.shortcutOpenPanel') },
      { keys: ['C'], label: this.i18n.t('courseMap.shortcutConnect') },
      { keys: ['E'], label: this.i18n.t('courseMap.shortcutEdges') },
      {
        keys: [this.i18n.t('courseMap.shortcutKeyDelete')],
        label: this.i18n.t('courseMap.shortcutDelete'),
      },
      { keys: ['+', '-', '0'], label: this.i18n.t('courseMap.shortcutZoom') },
    ];
  });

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

  /**
   * The rule of the selected node as the side panel paints it: every element the student has to
   * complete, in the order the rule keeps. The picker and the map show the same list.
   */
  readonly requirementRows = computed<RequirementsRuleRow[]>(() => {
    const node = this.selected();
    if (node?.kind !== 'node' || node.boundary) return [];
    const rule = this.savedRuleOf(node.id);
    const ids = rule ? ruleLeaves(rule) : this.savedPrerequisitesOf(node.id);
    return ids.map(id => this.requirementRowOf(id));
  });

  /** All / any of the selected node's rule; a flat list starts with `AND`. */
  readonly requirementMode = computed<PrerequisiteMode>(() => {
    const node = this.selected();
    return node?.kind === 'node' ? this.savedModeOf(node.id) : 'AND';
  });

  private requirementRowOf(id: string): RequirementsRuleRow {
    const unit = this.store.sectionById(id);
    if (unit) return { id, name: unit.name, kind: 'unit' };
    const activity = this.allActivities().find(candidate => candidate.id === id);
    const parent = withSubsections(this.sections()).find(section =>
      section.activities.some(item => item.id === id),
    );
    return { id, name: activity?.name ?? id, kind: 'node', unitName: parent?.name ?? '' };
  }

  removeRequirement(itemId: string): void {
    this.changeRequirements(draft => removeDraftLeaf(draft, itemId));
  }

  setRequirementMode(mode: PrerequisiteMode): void {
    this.changeRequirements(draft => setDraftOp(draft, 0, mode));
  }

  /**
   * Rewrites the rule of the selected node and saves it: the panel keeps no draft, so what the
   * teacher removes or switches is what the next read shows.
   */
  private changeRequirements(change: (draft: RequirementDraft) => RequirementDraft): void {
    const node = this.selected();
    if (node?.kind !== 'node' || node.boundary) return;
    const rule =
      this.savedRuleOf(node.id) ??
      flatRule(this.savedModeOf(node.id), this.savedPrerequisitesOf(node.id));
    const order = new Map(ruleLeaves(rule).map((id, index) => [id, index]));
    const { draft } = draftFromRule(rule, new Set(order.keys()));
    const next = change(draft);
    const ids = draftLeafIds(next);
    // An empty list with no tree clears the rule; a tree with no operands is not a rule.
    const tree =
      ids.length === 0 ? undefined : draftToRule(next, id => order.get(id) ?? ids.length);
    this.store.saveRules(
      node.id,
      tree
        ? { mode: next.op, prerequisiteIds: ids, rule: tree }
        : { mode: next.op, prerequisiteIds: [] },
      () => undefined,
    );
  }

  // -------------------------------------------------------------------------------------------
  // Multi-selection of prerequisites on the graph (PR 4). It is the same rule the fold and the
  // picker read, only picked with the map instead of with the canvas: the draft comes from
  // `draftFromRule`, every change goes through the picker helpers and the save through
  // `draftToRule`, so the two screens can never build different rules.
  // -------------------------------------------------------------------------------------------

  /** Whether the side panel is building a rule instead of reading the selected node. */
  readonly multiSelecting = computed(() => this.multiOwnerId() !== null);

  /**
   * The operands of the rule in the order they will be saved and numbered on the map: an element
   * is one row, and a group already built is one row of its own with what it holds inside.
   */
  readonly multiRows = computed<RequirementsRuleOperand[]>(() => {
    const draft = this.multiDraft();
    return draft ? draft.operands.map(operand => this.operandRowOf(operand)) : [];
  });

  /**
   * Operands of the first level marked to be combined. The mark never removes anything: it only
   * says what the next «Agrupar en Y / O» wraps, so a group can be nested with another element.
   */
  readonly multiMarked = signal<readonly string[]>([]);

  /** All / any of the rule being built; a flat list starts with the saved one. */
  readonly multiMode = computed<PrerequisiteMode>(() => this.multiDraft()?.op ?? 'AND');

  /**
   * The rule being built, in words. The panel prints it so marking a group and a node and then
   * grouping them never leaves the teacher guessing what the saved rule will look like.
   */
  readonly multiSummary = computed(() => {
    const draft = this.multiDraft();
    if (!draft) return '';
    this.i18n.lang();
    return requirementSummary(draft, elementId => this.elementNameOf(elementId), {
      and: this.i18n.t('rulesWizard.group.and'),
      or: this.i18n.t('rulesWizard.group.or'),
      xp: minXp => this.i18n.t('requirementsPicker.xpValue', { xp: minXp }),
    });
  });

  /** 1-based place of a node in the rule, 0 when it is not part of it; the map prints it. */
  private readonly multiOrder = computed<ReadonlyMap<string, number>>(() => {
    const order = new Map<string, number>();
    const draft = this.multiDraft();
    if (draft) draftLeafIds(draft).forEach((id, index) => order.set(id, index + 1));
    return order;
  });

  multiOrderOf(nodeId: string): number {
    return this.multiOrder().get(nodeId) ?? 0;
  }

  /** What the accessible name of a node adds when it is one of the prerequisites picked. */
  multiOrderLabel(nodeId: string): string {
    const order = this.multiOrderOf(nodeId);
    return order ? ` · ${this.i18n.t('courseMap.multiSelectedOrder', { n: order })}` : '';
  }

  /**
   * Action of the panel by what the rule is: one operator is a rule, mixed AND and OR is a group of
   * rules. The text follows the same call the save makes, so it never promises another thing.
   */
  readonly multiSubmitLabel = computed(() => {
    this.i18n.lang();
    const draft = this.multiDraft();
    if (!draft) return '';
    const operators = new Set(
      requirementGroupViews(
        draft,
        id => this.elementNameOf(id),
        id => this.i18n.t('requirementsPicker.groupLabel', { n: id }),
      ).map(group => group.op),
    );
    return this.i18n.t(
      operators.size > 1 ? 'courseMap.multiCreateGroup' : 'courseMap.multiCreateRule',
    );
  });

  /**
   * Ctrl/Cmd + click, or Space / Enter on the focused node: the node joins the rule of the selected
   * node or leaves it. The plain selection never moves, so the panel keeps saying whose rule is
   * being built, and a refused node says why in the live region instead of disappearing silently.
   */
  toggleRequirementSelection(node: N): void {
    const owner = this.selected();
    if (owner?.kind !== 'node' || owner.boundary) {
      this.liveAnnouncement.set(this.i18n.t('courseMap.multiNeedsNode'));
      return;
    }
    if (node.boundary) {
      this.liveAnnouncement.set(this.i18n.t('courseMap.multiNotAllowed', { name: node.label }));
      return;
    }
    if (this.multiOwnerId() !== owner.id) this.startMultiSelection(owner);
    const draft = this.multiDraft();
    if (!draft) return;
    if (draftLeafIds(draft).includes(node.id)) {
      this.setMultiDraft(removeDraftLeaf(draft, node.id));
      this.liveAnnouncement.set(this.i18n.t('courseMap.multiRemoved', { name: node.label }));
      return;
    }
    if (node.id === owner.id || !this.canRequire(owner.id, node.id)) {
      // Same rule as the picker and the rules editor: the node must come before the owner in its
      // unit and the new edge must close no `requires` cycle.
      this.liveAnnouncement.set(this.i18n.t('courseMap.multiNotAllowed', { name: node.label }));
      return;
    }
    this.setMultiDraft(toggleDraftLeaf(draft, node.id));
    this.liveAnnouncement.set(this.i18n.t('courseMap.multiAdded', { name: node.label }));
  }

  /** Opens the mode from the selected node, starting from its saved rule: nothing is lost. */
  private startMultiSelection(owner: N): void {
    if (owner.kind !== 'node' || owner.boundary) return;
    if (this.multiOwnerId() === owner.id) return;
    const saved =
      this.savedRuleOf(owner.id) ??
      flatRule(this.savedModeOf(owner.id), this.savedPrerequisitesOf(owner.id));
    // Everything the roadmap knows is a valid reference. A prerequisite of another unit stays; only
    // an element that no longer exists is dropped, and the live region says how many.
    const known = new Set([
      ...this.allActivities().map(activity => activity.id),
      ...this.sections().map(section => section.id),
    ]);
    // The shared draft model keeps unknown leaves (to show them); this editor drops them instead.
    const { draft: read, invalid: dropped } = draftFromRule(saved, known);
    const draft = dropped.reduce((current, id) => removeDraftLeaf(current, id), read);
    this.multiOwnerId.set(owner.id);
    this.multiMarked.set([]);
    this.multiDraft.set(this.flattenSingleGroups(draft));
    this.liveAnnouncement.set(
      dropped.length
        ? this.i18n.t('courseMap.multiDropped', { n: dropped.length })
        : this.i18n.t('courseMap.multiStarted', { name: owner.label }),
    );
  }

  /**
   * A group of one operand says nothing and its minimum XP would be lost if it vanished, so only
   * those without a minimum are dissolved. Empty groups never reach the draft: removing a leaf
   * prunes them and `draftFromRule` leaves them out, so the saved rule never grows a group the
   * picker would not create.
   */
  private flattenSingleGroups(draft: RequirementDraft): RequirementDraft {
    const flatten = (node: RequirementDraftNode): RequirementDraftNode[] => {
      if (node.kind === 'leaf') return [node];
      const saysNothing = node.operands.length <= 1 && node.minXpText.trim() === '';
      return saysNothing
        ? node.operands.flatMap(flatten)
        : [{ ...node, operands: node.operands.flatMap(flatten) }];
    };
    return { ...draft, operands: draft.operands.flatMap(flatten) };
  }

  /**
   * Whether the owner's rule can require the node. Order stopped mattering (PR #1424): any other
   * mandatory node of the roadmap qualifies, in the same or another unit and before or after the
   * owner. Only the owner itself, boundary nodes, optional nodes and a cycle are refused.
   */
  private canRequire(ownerId: string, nodeId: string): boolean {
    if (nodeId === ownerId) return false;
    const target = this.allActivities().find(activity => activity.id === nodeId);
    if (!target || !isEditableActivity(target) || !target.isMandatory) return false;
    return !closesRequiresCycle(nodeId, ownerId, this.relationLinks());
  }

  /**
   * Marks or unmarks a first-level operand so «Agrupar en Y / O» can wrap it with another one:
   * the mark is for grouping, never for removing, and it is said in the live region.
   */
  toggleMultiOperand(operandId: string): void {
    const row = this.multiRows().find(operand => operand.id === operandId);
    if (!row || !this.multiDraft()) return;
    const marked = this.multiMarked();
    const wasMarked = marked.includes(operandId);
    this.multiMarked.set(
      wasMarked ? marked.filter(id => id !== operandId) : [...marked, operandId],
    );
    this.liveAnnouncement.set(this.markAnnouncementOf(row, !wasMarked));
  }

  /**
   * Wraps what is marked in a new group with the given operator: an element and a whole group can
   * be combined, which is how a group nests inside another one. The marks are cleared afterwards.
   */
  groupMultiOperands(mode: PrerequisiteMode): void {
    const draft = this.multiDraft();
    if (!draft) return;
    const refs = this.markedRefs();
    if (refs.length === 0) return;
    const markedGroups = refs.filter(
      (ref): ref is { kind: 'group'; groupId: number } => ref.kind === 'group',
    );
    const markedLeaves = refs.filter(ref => ref.kind === 'leaf').map(ref => ref.itemId);
    // One existing group plus loose elements: the elements join that group instead of nesting a
    // group inside another, so "A o B, o C" stays one readable rule.
    if (markedGroups.length === 1 && markedLeaves.length > 0) {
      const targetId = markedGroups[0].groupId;
      const target = draft.operands.find(
        (operand): operand is Extract<RequirementDraftNode, { kind: 'group' }> =>
          operand.kind === 'group' && operand.id === targetId,
      );
      if (target?.op === mode) {
        const inside = new Set<string>();
        const collect = (nodes: readonly RequirementDraftNode[]): void => {
          for (const node of nodes) {
            if (node.kind === 'leaf') inside.add(node.itemId);
            else collect(node.operands);
          }
        };
        collect(target.operands);
        const added = markedLeaves.filter(itemId => !inside.has(itemId));
        if (added.length > 0) {
          const operands = draft.operands.map(operand =>
            operand.kind === 'group' && operand.id === targetId
              ? {
                  ...operand,
                  op: mode,
                  operands: [
                    ...operand.operands,
                    ...added.map(itemId => ({ kind: 'leaf' as const, itemId })),
                  ],
                }
              : operand,
          );
          this.setMultiDraft({ ...draft, operands });
          this.multiMarked.set([]);
          this.liveAnnouncement.set(
            this.i18n.t('requirementsPicker.announce.grouped', {
              n: targetId,
              count: added.length,
            }),
          );
          return;
        }
      }
    }
    const groupId = lastGroupId(draft) + 1;
    this.setMultiDraft(groupMarkedOperands(draft, refs, mode, groupId));
    this.multiMarked.set([]);
    this.liveAnnouncement.set(
      this.i18n.t('requirementsPicker.announce.grouped', { n: groupId, count: refs.length }),
    );
  }

  /**
   * Takes an operand out of the rule from the panel: a leaf wherever it sits, or the whole group of
   * the first level, which leaves its elements in the rule instead of losing what was picked.
   */
  removeMultiRequirement(operandId: string): void {
    const draft = this.multiDraft();
    const row = this.multiRows().find(operand => operand.id === operandId);
    if (!draft || !row) return;
    if (row.kind === 'group') {
      this.setMultiDraft(dissolveDraftGroup(draft, row.groupId));
      this.liveAnnouncement.set(
        this.i18n.t('requirementsPicker.announce.groupRemoved', { n: row.groupId }),
      );
      return;
    }
    this.setMultiDraft(removeDraftLeaf(draft, row.id));
    this.liveAnnouncement.set(
      this.i18n.t('courseMap.multiRemoved', { name: this.elementNameOf(row.id) }),
    );
  }

  /** What is marked, as the domain points at it: a leaf by its element, a group by its id. */
  private markedRefs(): RequirementRef[] {
    const marked = this.multiMarked();
    const rows = this.multiRows();
    return rows.flatMap<RequirementRef>(row => {
      if (!marked.includes(row.id)) return [];
      return row.kind === 'group'
        ? [{ kind: 'group', groupId: row.groupId }]
        : [{ kind: 'leaf', itemId: row.id }];
    });
  }

  /** Writes the draft and drops the marks of the operands it no longer has. */
  private setMultiDraft(draft: RequirementDraft): void {
    this.multiDraft.set(draft);
    const ids = new Set(draft.operands.map(operand => operandRowId(operand)));
    this.multiMarked.update(marked => marked.filter(id => ids.has(id)));
  }

  /** One operand of the first level as the panel paints it: a leaf with its place, or a group. */
  private operandRowOf(operand: RequirementDraftNode): RequirementsRuleOperand {
    if (operand.kind === 'leaf') {
      return {
        ...this.requirementRowOf(operand.itemId),
        order: this.multiOrder().get(operand.itemId),
      };
    }
    return {
      id: operandRowId(operand),
      kind: 'group',
      groupId: operand.id,
      op: operand.op,
      memberCount: operand.operands.length,
      members: operand.operands.map(child => this.ruleMemberOf(child)),
    };
  }

  /** An element a group holds: a nested group is named as such, never taken apart one by one. */
  private ruleMemberOf(operand: RequirementDraftNode): RequirementsRuleMember {
    if (operand.kind === 'group') {
      return {
        id: operandRowId(operand),
        kind: 'group',
        name: this.i18n.t('requirementsPicker.groupLabel', { n: operand.id }),
      };
    }
    const row = this.requirementRowOf(operand.itemId);
    return { id: row.id, kind: row.kind, name: row.name };
  }

  /** What the live region says when a mark changes: a group by its number, an element by its name. */
  private markAnnouncementOf(row: RequirementsRuleOperand, marked: boolean): string {
    if (row.kind === 'group') {
      return this.i18n.t(
        marked
          ? 'requirementsPicker.announce.groupMarked'
          : 'requirementsPicker.announce.groupUnmarked',
        { n: row.groupId },
      );
    }
    return this.i18n.t(
      marked ? 'requirementsPicker.announce.marked' : 'requirementsPicker.announce.unmarked',
      { name: row.name },
    );
  }

  /** All / any of the picked elements; the groups keep their own operator. */
  setMultiMode(mode: PrerequisiteMode): void {
    this.multiDraft.update(draft => (draft ? setDraftOp(draft, 0, mode) : draft));
  }

  /** Esc, the close button or another anchor: the mode closes and nothing is saved. */
  cancelMultiSelection(announce = true): void {
    const wasOpen = this.multiOwnerId() !== null;
    this.multiOwnerId.set(null);
    this.multiDraft.set(null);
    this.multiMarked.set([]);
    this.multiSaving.set(false);
    if (wasOpen && announce) {
      this.liveAnnouncement.set(this.i18n.t('courseMap.multiCancelled'));
    }
  }

  /** The groups are still edited in the shared rules editor, which owns their minimum XP. */
  /**
   * Saves the picked prerequisites as the node's rule, keeping the all / any mode. An empty list
   * saves a clean rule without a tree, exactly like the fold's removal does.
   */
  saveMultiRequirements(): void {
    const ownerId = this.multiOwnerId();
    const draft = this.multiDraft();
    if (!ownerId || !draft || this.multiSaving()) return;
    if (invalidMinXpGroupIds(draft).length > 0) {
      this.liveAnnouncement.set(this.i18n.t('courseMap.multiInvalidXp'));
      return;
    }
    const ids = draftLeafIds(draft);
    const order = new Map(this.nodeCandidates(ownerId).map((entry, index) => [entry.id, index]));
    const rule =
      ids.length === 0 ? undefined : draftToRule(draft, id => order.get(id) ?? ids.length);
    // The flat form is what the backend already knows: only a nested group or a minimum XP needs
    // the tree, exactly as the picker decides. An empty list clears the rule without a tree.
    const choice =
      rule && needsRuleTree(rule)
        ? { mode: draft.op, prerequisiteIds: ids, rule }
        : { mode: draft.op, prerequisiteIds: ids };
    this.multiSaving.set(true);
    this.store.saveRules(
      ownerId,
      choice,
      () => {
        this.multiSaving.set(false);
        this.graphTick.update(tick => tick + 1);
        this.cancelMultiSelection(false);
        this.liveAnnouncement.set(this.i18n.t('courseMap.multiSaved'));
      },
      () => {
        this.multiSaving.set(false);
        this.liveAnnouncement.set(this.i18n.t('courseMap.multiSaveFailed'));
      },
    );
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
      queryParams: { owner, id, roadmap: this.store.roadmapId(), returnUrl: this.router.url },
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
    // Hand-placed nodes and units return to the automatic layout, now and on the next visit.
    const key = this.layoutStorageKey();
    if (key) {
      try {
        localStorage.removeItem(key);
        localStorage.removeItem(key + MAP_RELOCATED_STORAGE_SUFFIX);
      } catch {
        // The in-memory reset below still works.
      }
    }
    this.freePoints.set(new Map());
    this.relocatedNodes.set(new Set());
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

  /**
   * Creates the recovery node every unit owes, at random. Without challenges to assign, it opens
   * the node editor of each unit in turn so the teacher adds one.
   */
  openRecoveryNode(): void {
    const outcome = this.recoveryNodes.createForMissingSections();
    if (outcome === 'loading') {
      // The catalog is on its way: the same click runs once it arrives.
      this.pendingRecovery.set(true);
      return;
    }
    if (outcome !== 'manual') return;
    this.recoveryQueue.set(this.store.sectionsMissingRecovery().map(unit => unit.id));
    this.openNextRecoveryEditor();
  }

  private readonly pendingRecovery = signal(false);

  private readonly retryRecoveryWhenReady = effect(() => {
    if (!this.pendingRecovery()) return;
    const catalog = this.challengePoolStore.catalog();
    if (catalog.PRACTICAL.status === 'loading' || catalog.THEORETICAL.status === 'loading') return;
    untracked(() => {
      this.pendingRecovery.set(false);
      this.openRecoveryNode();
    });
  });

  private openNextRecoveryEditor(): void {
    const next = this.recoveryQueue()[0];
    if (!next) {
      this.closeRecoveryEditor();
      return;
    }
    this.recoveryUnitId.set(next);
    this.dlg.set({
      isNew: true,
      sectionId: next,
      heading: 'recoveryRequired.createHeading',
      title: '',
      description: '',
      biome: 'meadow',
      nodeType: 'practical-challenge',
      url: '',
      livesPolicy: 'RECOVERY',
      recoveryOnly: true,
    });
  }

  private closeRecoveryEditor(): void {
    this.dlg.set(null);
    this.recoveryUnitId.set('');
    this.recoveryQueue.set([]);
  }

  readonly assistantSaving = signal(false);
  readonly contentUploadPending = signal(false);
  readonly contentUploadError = signal<string | null>(null);
  readonly uploadedContent = signal<CourseContent | null>(null);

  /**
   * Closes the node assistant without saving. The wizard itself is mounted only from
   * «Añadir contenido» in the courses workspace; the map keeps no assistant of its own.
   */
  closeAssistant(): void {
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
      usesAi: a.usesAi ?? null,
      aiRoles: a.aiRoles,
    });
  }

  onSave(r: EditorResult): void {
    const d = this.dlg();
    if (!d) return;
    if (d.isNew) {
      if (!r.title.trim()) return;
      // The manual recovery flow walks the units: the node goes in the one it is on.
      if (d.recoveryOnly) {
        const unitId = this.recoveryUnitId();
        if (!unitId) return;
        const rule =
          r.ruleIds === undefined
            ? undefined
            : (r.rule ?? flatRule(r.ruleMode ?? 'AND', r.ruleIds));
        this.store.addActivityAt(
          unitId,
          newNodeFromEditor(r),
          '__end',
          () => {
            this.recoveryQueue.update(units => units.slice(1));
            this.openNextRecoveryEditor();
          },
          undefined,
          rule,
        );
        return;
      }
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
    // A node without an override allows every item, so only a different list is a change; an
    // empty one is not the same as no override.
    const effectsChanged =
      r.allowedItemEffects !== undefined &&
      !sameEffects(r.allowedItemEffects, current.allowedItemEffects ?? ITEM_EFFECTS);
    // The AI flag is a tri-state: null inherits the challenge's decision, false is the node
    // turning it off, and absent means the dialog did not change it (the course forbids the AI).
    const nextUsesAi = r.usesAi === undefined ? (current.usesAi ?? null) : r.usesAi;
    const usesAiChanged = nextUsesAi !== (current.usesAi ?? null);
    this.store.editActivity(d.sectionId, nodeId, editedNodeFromEditor(r, current), () => {
      // The AI flag travels on its own endpoint, last: a backend without it yet says so without
      // undoing the node that is already stored.
      const afterAi = (): void => {
        if (usesAiChanged) {
          this.store.updateAiUsage(nodeId, nextUsesAi, close, close);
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

  /**
   * A node nothing depends on is removed at once. One that is a prerequisite of other nodes opens a
   * dialog instead: edit those nodes' rules first, or remove it anyway.
   */
  requestRemoveSelected(): void {
    const s = this.selected();
    if (s?.kind !== 'node' || !s.sectionId || s.boundary) return;
    const dependents = [
      ...new Set(
        this.store
          .connections()
          .filter(connection => connection.nodeOriginId === s.id)
          .map(connection => connection.nodeDestinationId),
      ),
    ];
    const target = { sectionId: s.sectionId, id: s.id, label: s.label };
    if (dependents.length === 0) {
      this.removeNow(target);
      return;
    }
    this.removeDependents.set(dependents.map(id => ({ id, name: this.nodeNameOf(id) })));
    this.removeTarget.set(target);
  }

  /** «Borrar igual»: the backend drops the plain requirements on it; saved rule groups keep it. */
  confirmRemoveSelected(): void {
    const target = this.removeTarget();
    this.removeTarget.set(null);
    this.removeDependents.set([]);
    if (target) this.removeNow(target);
  }

  cancelRemoveSelected(): void {
    this.removeTarget.set(null);
    this.removeDependents.set([]);
  }

  /**
   * «Editar dependientes»: opens the requirements picker of each node that depends on the one to
   * remove, one after the other (each picker returns to the next), and finally comes back to this
   * map with that node selected, so it can be removed once nothing depends on it.
   */
  editRemoveDependents(): void {
    const target = this.removeTarget();
    const dependents = this.removeDependents();
    if (!target || dependents.length === 0) return;
    this.removeTarget.set(null);
    this.removeDependents.set([]);
    const course = this.store.courseCohortId() ?? '';
    const back = this.router.createUrlTree([], {
      relativeTo: this.route,
      queryParams: { select: target.id },
      queryParamsHandling: 'merge',
    });
    const first = dependents.reduceRight<UrlTree>(
      (next, dependent) =>
        this.router.createUrlTree(['/roadmap/teacher/course', course, 'requirements'], {
          queryParams: {
            owner: 'node',
            id: dependent.id,
            roadmap: this.store.roadmapId(),
            returnUrl: this.router.serializeUrl(next),
          },
        }),
      back,
    );
    void this.router.navigateByUrl(first);
  }

  private removeNow(target: { sectionId: string; id: string; label: string }): void {
    this.store.removeActivity(target.sectionId, target.id, () => {
      if (this.selId() === target.id) this.selId.set('');
      // The rule being built belonged to the node that is gone.
      if (this.multiOwnerId() === target.id) this.cancelMultiSelection(false);
    });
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
    // The target may be in any unit: show every node while the connection is being drawn.
    this.collapsedBeforeConnect = this.collapsed();
    this.collapsed.set([]);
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
    this.restoreCollapseAfterConnect();
  }

  private restoreCollapseAfterConnect(): void {
    if (this.collapsedBeforeConnect) this.collapsed.set(this.collapsedBeforeConnect);
    this.collapsedBeforeConnect = null;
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
      this.restoreCollapseAfterConnect();
      return;
    }
    this.connectSourceId.set(null);
    // A successful connection keeps every unit open so the new edge is visible where it lands.
    this.collapsedBeforeConnect = null;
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

  onNodeClick(n: N, event?: MouseEvent): void {
    if (this.connectSourceId()) {
      if (this.connectSourceId() === n.id) {
        this.cancelConnectMode();
      } else {
        this.confirmConnect(n.id);
      }
      return;
    }
    // Ctrl / Cmd + click picks prerequisites: it never drags and never moves the plain selection.
    if (event && (event.ctrlKey || event.metaKey)) {
      this.toggleRequirementSelection(n);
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
      } else if (this.multiOwnerId()) {
        // Leaving the mode clears what was picked; nothing was saved before pressing the action.
        this.cancelMultiSelection();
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
      } else if (this.selected()?.kind === 'node') {
        // Enter and Space pick prerequisites, exactly like Ctrl + click (PR 4).
        this.toggleRequirementSelection(n);
      } else {
        // Actions live in the panel: the keyboard opens it, it never triggers an action directly.
        this.select(n.id);
      }
    } else if (e.key === ' ') {
      e.preventDefault();
      if (this.connectSourceId()) {
        this.select(n.id);
      } else if (this.selected()?.kind === 'node') {
        this.toggleRequirementSelection(n);
      } else {
        this.select(n.id);
      }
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
      // With the multi-selection open the plain selection is the anchor of the rule: moving the
      // focus must not change it, or the draft would be saved onto another node.
      if (!this.multiOwnerId()) this.select(best.id);
      const el = document.getElementById(`node-elem-${best.id}`);
      el?.focus();
    }
  }

  startPan(e: PointerEvent): void {
    // The modifier belongs to the prerequisite picker: it never pans the map under the pointer.
    if (e.ctrlKey || e.metaKey) return;
    // Dragging a node or a unit is its own gesture: the canvas does not pan under it.
    if (this.draggingNodeId() || this.draggingUnitId()) return;
    this.dragging = true;
    this.last = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  /** Pointer moved over the canvas: it drags a node, moves a unit, or pans the map. */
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
    const unitId = this.draggingUnitId();
    if (unitId) {
      const point = this.canvasPoint(e);
      if (!point || !this.unitDragStart) return;
      const dx = point.x - this.unitDragStart.x;
      const dy = point.y - this.unitDragStart.y;
      if (Math.abs(dx) + Math.abs(dy) > 1) {
        this.unitDragMoved = true;
        this.suppressUnitClick = true;
      }
      // The whole branch moves: the circle, its zones and the nodes drawn at a saved position.
      const next = new Map(this.freePoints());
      next.set(unitId, { x: this.unitDragOrigin.x + dx, y: this.unitDragOrigin.y + dy });
      for (const [id, origin] of this.unitDragCarried) {
        next.set(id, { x: origin.x + dx, y: origin.y + dy });
      }
      this.freePoints.set(next);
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
    if (this.draggingUnitId()) {
      this.finishUnitDrag();
      return;
    }
    this.endPan();
  }

  endPan(): void {
    // Leaving the canvas keeps whatever the pointer last reached, never a stale gesture.
    if (this.draggingNodeId()) this.finishNodeDrag();
    if (this.draggingUnitId()) this.finishUnitDrag();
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
    const ctm = svg?.getScreenCTM?.();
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

/** Whether both lists allow the same item effects, in any order. */
function sameEffects(next: readonly ItemEffect[], current: readonly ItemEffect[]): boolean {
  const nextSet = new Set(next);
  const currentSet = new Set(current);
  return nextSet.size === currentSet.size && [...nextSet].every(effect => currentSet.has(effect));
}
