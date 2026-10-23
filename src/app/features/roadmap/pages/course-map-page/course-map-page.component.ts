import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { injectCourseName } from '../../data-access/course-name';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import type { MaterialChoices, Section } from '../../data-access/roadmap/roadmap.models';
import { unitWithZoneNodes, zonesOf } from '../../data-access/roadmap/roadmap.models';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import type {
  Activity,
  Difficulty,
  IconKey,
  NodeType,
  PrerequisiteMode,
  RuleGroup,
} from '../../data-access/roadmap/roadmap.models';
import { prerequisiteModeOf } from '../../data-access/roadmap/roadmap.models';
import { combinedRuleOf } from '../../domain/rule-tree';
import {
  nodeRuleCandidates,
  prerequisitesOf,
  unitRuleCandidates,
  type RuleCandidate,
} from '../../domain/unlock-rules';
import type { Biome as EditorBiome } from '../../domain/world-gen/world-types';
import { VisitService } from '../../data-access/roadmap/visit.service';
import {
  type CatalogRelationType,
  validateGraphConnection,
} from '../../data-access/roadmap/generic-graph.models';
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
  GenericIcon,
  GenericInput,
  GenericModal,
  GenericPageLoading,
  GenericTitle,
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
  orderNumber?: number;
  url?: string;
  available?: boolean;
  challengeUnavailable?: boolean;
  visited?: boolean;
  passed?: boolean;
  ruleSummary?: string;
}

export interface E {
  id: string;
  source: string;
  target: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'tree' | 'prereq';
  relationType: CatalogRelationType;
  label?: string;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  directed: boolean;
  variant: 'default' | 'accent' | 'muted';
  pathD?: string;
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
}

/** Box of a zone (subsection) inside its unit on the map (HU-58). */
export interface ZoneBounds {
  id: string;
  unitId: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  nodeCount: number;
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
}

const SECTION_COLOR = '#6366f1';

const NODE_COLOR: Record<NodeType, string> = {
  theory: 'var(--accent-gold-fill)',
  'theoretical-challenge': 'var(--accent-success-fill)',
  'practical-challenge': '#0ea5e9',
  boss: 'var(--accent-danger-fill)',
  milestone: '#8b5cf6',
};

const NODE_EMOJI: Record<NodeType, string> = {
  theory: '📄',
  'theoretical-challenge': '✏️',
  'practical-challenge': '🧪',
  boss: '👹',
  milestone: '🏁',
};

function nodeRadius(type: NodeType): number {
  if (type === 'theory') return 18;
  if (type === 'boss') return 24;
  return 20;
}

function linesFor(s: string, untitled: string): string[] {
  const t = s.trim() || untitled;
  const MAX_LINE = 18;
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
    GenericConfirmModal,
    GenericEmptyState,
    GenericIcon,
    GenericInput,
    GenericModal,
    GenericPageLoading,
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
  private readonly visits = inject(VisitService);
  readonly sections = this.store.sections;
  readonly zoom = signal(1);
  readonly pan = signal({ x: 0, y: 0 });
  private static readonly MIN_ZOOM = 1.0;
  private static readonly MAX_ZOOM = 4;
  private static readonly NODE_WIDTH = 230;
  private readonly svgRef = viewChild<ElementRef<SVGSVGElement>>('svg');
  readonly selId = signal('');
  readonly selectedEdgeId = signal<string | null>(null);
  /** Node waiting for the user's confirmation to be removed; kept apart from the selection. */
  readonly removeTarget = signal<{ sectionId: string; id: string; label: string } | null>(null);
  readonly collapsed = signal<string[]>([]);
  readonly showMinimap = signal(true);
  readonly connectSourceId = signal<string | null>(null);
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
   * Where every unit, zone and node sits on the map. A unit lays its own nodes in columns by their
   * prerequisites and, below them, one box per zone (HU-58) with the zone's nodes laid out the same
   * way, so the teacher sees which challenges belong to which zone.
   */
  private readonly layout = computed((): { nodes: N[]; zones: ZoneBounds[] } => {
    const roadmap = this.store.roadmap();
    if (!roadmap) return { nodes: [], zones: [] };
    this.i18n.lang();
    const done = new Set(this.visitedIds());
    const passed = new Set(this.passedIds());
    const hide = new Set(this.collapsed());

    const NODE_WIDTH = 230;
    const NODE_HEIGHT = 74;
    const COL_GAP = 50;
    const ROW_GAP = 24;
    const PADDING_X = 24;
    const HEADER_H = 44;
    const PADDING_Y = 20;
    const SECTION_GAP = 80;
    const ZONE_HEADER_H = 34;
    const ZONE_GAP = 18;

    const ns: N[] = [];
    const zones: ZoneBounds[] = [];
    let activityIndex = 0;

    /** Columns of a group of nodes by their prerequisites among themselves. */
    const columnsOf = (activities: readonly Activity[]): Map<number, Activity[]> => {
      const colMap = new Map<string, number>();
      for (const a of activities) {
        colMap.set(a.id, 0);
      }
      let changed = true;
      let it = 0;
      while (changed && it < activities.length) {
        changed = false;
        it++;
        for (const conn of roadmap.connections) {
          if (colMap.has(conn.nodeOriginId) && colMap.has(conn.nodeDestinationId)) {
            const originCol = colMap.get(conn.nodeOriginId)!;
            const destCol = colMap.get(conn.nodeDestinationId)!;
            if (destCol <= originCol) {
              colMap.set(conn.nodeDestinationId, originCol + 1);
              changed = true;
            }
          }
        }
      }
      const byCol = new Map<number, Activity[]>();
      for (const a of activities) {
        const c = colMap.get(a.id) ?? 0;
        const list = byCol.get(c) ?? [];
        list.push(a);
        byCol.set(c, list);
      }
      return byCol;
    };
    /** Width and height the nodes of a group take, laid in their columns. */
    const sizeOf = (byCol: Map<number, Activity[]>): { width: number; height: number } => {
      const totalCols = byCol.size > 0 ? Math.max(...byCol.keys()) + 1 : 1;
      let maxRowsInCol = byCol.size > 0 ? 1 : 0;
      for (const acts of byCol.values()) {
        if (acts.length > maxRowsInCol) maxRowsInCol = acts.length;
      }
      return {
        width: totalCols * NODE_WIDTH + (totalCols - 1) * COL_GAP,
        height: maxRowsInCol > 0 ? maxRowsInCol * NODE_HEIGHT + (maxRowsInCol - 1) * ROW_GAP : 0,
      };
    };
    /** Places the nodes of a group from its top-left corner, under the given section or zone. */
    const place = (
      byCol: Map<number, Activity[]>,
      left: number,
      top: number,
      ownerId: string,
    ): void => {
      for (const [col, acts] of byCol.entries()) {
        acts.forEach((a, row) => {
          activityIndex++;
          const ruleNode = combinedRuleOf(a);
          const ruleSummary = ruleNode
            ? `${prerequisiteModeOf(a)} (${prerequisitesOf(roadmap.connections, a.id).length})`
            : undefined;

          ns.push({
            id: a.id,
            label: a.name,
            kind: 'node',
            detail: nodeDetail(this.i18n, a),
            color: NODE_COLOR[a.type],
            x: left + col * (NODE_WIDTH + COL_GAP) + NODE_WIDTH / 2,
            y: top + row * (NODE_HEIGHT + ROW_GAP) + NODE_HEIGHT / 2,
            r: nodeRadius(a.type),
            width: NODE_WIDTH,
            height: NODE_HEIGHT,
            sectionId: ownerId,
            nodeType: a.type,
            url: a.resourceUrl,
            available: a.available ?? true,
            challengeUnavailable: a.challengeUnavailable ?? false,
            visited: done.has(a.id),
            passed: passed.has(a.id),
            ruleSummary,
            orderNumber: activityIndex,
          });
        });
      }
    };
    /** Height of a zone's own nodes: a short gap when it only holds other zones, or nothing. */
    const zoneNodesHeightOf = (zone: Section): number => {
      const height = sizeOf(columnsOf(zone.activities)).height;
      if (height > 0) return height;
      return (zone.subsections?.length ?? 0) > 0 ? 0 : NODE_HEIGHT / 2;
    };
    /** Width a zone's box needs: its name, its nodes and the boxes of the zones inside it. */
    const zoneWidthOf = (zone: Section): number =>
      Math.max(
        NODE_WIDTH,
        zone.name.length * 8 + 60,
        sizeOf(columnsOf(zone.activities)).width,
        ...zonesOf(zone).map(inner => zoneWidthOf(inner) + PADDING_X * 2),
      ) +
      PADDING_X * 2;
    /** Height of a zone's box, with the boxes of the zones inside it. */
    const zoneHeightOf = (zone: Section): number =>
      ZONE_HEADER_H +
      PADDING_Y +
      zoneNodesHeightOf(zone) +
      zonesOf(zone).reduce((sum, inner) => sum + ZONE_GAP + zoneHeightOf(inner), 0) +
      PADDING_Y;
    /**
     * Places a zone's box, its nodes and, inside it, the boxes of its own zones (HU-58: a zone may
     * hold zones). Returns the box's height.
     */
    const placeZone = (
      zone: Section,
      unitId: string,
      left: number,
      top: number,
      width: number,
    ): number => {
      const height = zoneHeightOf(zone);
      zones.push({
        id: zone.id,
        unitId,
        name: zone.name,
        x: left,
        y: top,
        width,
        height,
        nodeCount: zone.activities.length,
      });
      place(columnsOf(zone.activities), left + PADDING_X, top + ZONE_HEADER_H + PADDING_Y, zone.id);
      let innerTop = top + ZONE_HEADER_H + PADDING_Y + zoneNodesHeightOf(zone);
      for (const inner of zonesOf(zone)) {
        innerTop += ZONE_GAP;
        innerTop += placeZone(inner, unitId, left + PADDING_X, innerTop, width - PADDING_X * 2);
      }
      return height;
    };

    let currentSectionX = 0;
    for (const u of roadmap.sections) {
      if (hide.has(u.id)) {
        const uWidth = 260;
        const uHeight = 60;
        ns.push({
          id: u.id,
          label: u.name,
          kind: 'section',
          detail: u.name,
          color: SECTION_COLOR,
          x: currentSectionX + uWidth / 2,
          y: 70,
          r: 26,
          width: uWidth,
          height: uHeight,
        });
        currentSectionX += uWidth + SECTION_GAP;
        continue;
      }

      const own = columnsOf(u.activities);
      const ownSize = sizeOf(own);
      const unitZones = zonesOf(u);

      const minHeaderWidth = Math.max(240, u.name.length * 8 + 80);
      const contentWidth = Math.max(
        PADDING_X * 2 + ownSize.width,
        ...unitZones.map(zone => zoneWidthOf(zone) + PADDING_X * 2),
      );
      const uWidth = Math.max(minHeaderWidth, contentWidth);
      // A unit with only zones keeps a short gap where its own nodes would go
      const ownHeight =
        u.activities.length > 0 || unitZones.length === 0 ? ownSize.height || NODE_HEIGHT : 0;
      const zonesHeight = unitZones.reduce((sum, zone) => sum + ZONE_GAP + zoneHeightOf(zone), 0);
      const uHeight = HEADER_H + PADDING_Y + ownHeight + zonesHeight + PADDING_Y;

      ns.push({
        id: u.id,
        label: u.name,
        kind: 'section',
        detail: u.name,
        color: SECTION_COLOR,
        x: currentSectionX + uWidth / 2,
        y: 70,
        r: 26,
        width: uWidth,
        height: uHeight,
      });

      place(own, currentSectionX + PADDING_X, 70 + HEADER_H + PADDING_Y, u.id);

      let zoneTop = 70 + HEADER_H + PADDING_Y + ownHeight;
      for (const zone of unitZones) {
        zoneTop += ZONE_GAP;
        zoneTop += placeZone(
          zone,
          u.id,
          currentSectionX + PADDING_X,
          zoneTop,
          uWidth - PADDING_X * 2,
        );
      }

      currentSectionX += uWidth + SECTION_GAP;
    }

    return { nodes: ns, zones };
  });

  readonly nodes = computed<N[]>(() => this.layout().nodes);

  /** Boxes of the units' zones (HU-58), drawn inside their unit. */
  readonly zoneBounds = computed<ZoneBounds[]>(() => this.layout().zones);

  readonly groupBounds = computed<SectionGroupBounds[]>(() => {
    const roadmap = this.store.roadmap();
    if (!roadmap) return [];
    const hide = new Set(this.collapsed());
    const ns = this.nodes();

    return roadmap.sections.map(section => {
      const sectionNode = ns.find(n => n.id === section.id);
      const isCollapsed = hide.has(section.id);
      const sx = sectionNode ? sectionNode.x : 0;
      const sy = sectionNode ? sectionNode.y : 70;
      const sw = sectionNode?.width ?? 300;
      const sh = sectionNode?.height ?? (isCollapsed ? 60 : 150);

      return {
        id: section.id,
        name: section.name,
        x: sx - sw / 2,
        y: sy,
        width: sw,
        height: sh,
        collapsed: isCollapsed,
        // The nodes of its zones count too (HU-58)
        nodeCount: unitWithZoneNodes(section).activities.length,
        biome: section.biome,
      };
    });
  });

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
    const roadmap = this.store.roadmap();
    if (!roadmap) return [];
    this.i18n.lang();
    const byId = new Map(this.nodes().map(n => [n.id, n]));
    const hide = new Set(this.collapsed());
    const es: E[] = [];

    const link = (
      id: string,
      f: string,
      t: string,
      kind: E['kind'],
      relType: CatalogRelationType,
      label?: string,
    ): void => {
      const p = byId.get(f);
      const q = byId.get(t);
      if (p && q) {
        let x1 = p.x;
        let y1 = p.y;
        let x2 = q.x;
        let y2 = q.y;

        if (kind === 'prereq') {
          if (p.kind === 'node' && p.sectionId && hide.has(p.sectionId)) {
            const groupNode = byId.get(p.sectionId);
            if (groupNode) {
              x1 = groupNode.x;
              y1 = groupNode.y;
            }
          }
          if (q.kind === 'node' && q.sectionId && hide.has(q.sectionId)) {
            const groupNode = byId.get(q.sectionId);
            if (groupNode) {
              x2 = groupNode.x;
              y2 = groupNode.y;
            }
          }
        }

        const halfW = CourseMapPageComponent.NODE_WIDTH / 2;
        const startX = p.kind === 'node' ? x1 + halfW : x1;
        const startY = y1;
        const endX = q.kind === 'node' ? x2 - halfW : x2;
        const endY = y2;
        const dx = Math.abs(endX - startX);

        let pathD = '';
        if (endX >= startX) {
          const cx1 = startX + Math.max(dx * 0.45, 30);
          const cx2 = endX - Math.max(dx * 0.45, 30);
          pathD = `M ${startX} ${startY} C ${cx1} ${startY}, ${cx2} ${endY}, ${endX} ${endY}`;
        } else {
          const cy = Math.max(startY, endY) + 70;
          pathD = `M ${startX} ${startY} C ${startX + 50} ${cy}, ${endX - 50} ${cy}, ${endX} ${endY}`;
        }

        const lineStyle =
          relType === 'REQUIRES' ? 'solid' : relType === 'RECOMMENDS' ? 'dashed' : 'dotted';
        const directed = relType !== 'RELATED_TO';
        const defaultLabel = this.i18n.t(`courseMap.edgeTypes.${relType}`);

        es.push({
          id,
          source: f,
          target: t,
          x1,
          y1,
          x2,
          y2,
          kind,
          relationType: relType,
          label: label ?? defaultLabel,
          lineStyle,
          directed,
          variant: 'default',
          pathD,
        });
      }
    };

    for (const u of roadmap.sections) {
      for (const a of u.activities) {
        link(`tree-${u.id}-${a.id}`, u.id, a.id, 'tree', 'PART_OF');
      }
    }

    for (const c of roadmap.connections) {
      link(c.id, c.nodeOriginId, c.nodeDestinationId, 'prereq', 'REQUIRES');
    }
    return es;
  });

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

  emojiFor(n: Pick<N, 'kind' | 'nodeType'>): string {
    if (n.kind === 'course') return '🏰';
    if (n.kind === 'section') return '🌍';
    return NODE_EMOJI[n.nodeType ?? 'theory'];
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
      this.openEdit();
    }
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
    if (s?.kind !== 'node' || !s.sectionId) return;
    const a = this.store.sectionById(s.sectionId)?.activities.find(x => x.id === s.id);
    if (!a) return;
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
      available: a.available,
      challengeUnavailable: a.challengeUnavailable,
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
    if (!nodeId || !current) return;
    const close = (): void => this.dlg.set(null);
    const availabilityChanged =
      r.available !== undefined && r.available !== (current.available ?? true);
    this.store.editActivity(d.sectionId, nodeId, editedNodeFromEditor(r, current), () => {
      if (availabilityChanged && r.available !== undefined) {
        this.store.updateAvailability(nodeId, r.available, close);
      } else {
        close();
      }
    });
  }

  /** Asks for confirmation; nothing is removed until {@link confirmRemoveSelected}. */
  requestRemoveSelected(): void {
    const s = this.selected();
    if (s?.kind !== 'node' || !s.sectionId) return;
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
    if (edge?.kind !== 'prereq') return;
    this.store.removeConnection(edge.id);
    this.selectedEdgeId.set(null);
  }

  moveSelected(dir: -1 | 1): void {
    const s = this.selected();
    if (s?.kind !== 'node' || !s.sectionId) return;
    this.store.moveActivity(s.sectionId, s.id, dir === -1 ? 'up' : 'down');
  }

  canConnect(sourceId: string, targetId: string): boolean {
    const all = this.nodes();
    const src = all.find(n => n.id === sourceId);
    const dst = all.find(n => n.id === targetId);
    if (!src || !dst || src.kind !== 'node' || dst.kind !== 'node') return false;
    return validateGraphConnection(sourceId, targetId, all, this.store.connections());
  }

  startConnectMode(): void {
    const cur = this.selected();
    if (cur?.kind !== 'node') return;
    this.connectSourceId.set(cur.id);
    this.liveAnnouncement.set(this.i18n.t('courseMap.connecting'));
  }

  cancelConnectMode(): void {
    this.connectSourceId.set(null);
  }

  confirmConnect(targetId: string): void {
    const srcId = this.connectSourceId();
    if (!srcId) return;
    if (!this.canConnect(srcId, targetId)) {
      this.liveAnnouncement.set(this.i18n.t('courseMap.cannotConnect'));
      this.connectSourceId.set(null);
      return;
    }
    this.connectSourceId.set(null);
    this.store.addConnection(
      srcId,
      targetId,
      () => {
        this.liveAnnouncement.set(this.i18n.t('courseMap.connected'));
      },
      () => {
        this.liveAnnouncement.set(this.i18n.t('courseMap.cannotConnect'));
      },
    );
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
  const parts = [i18n.t(NODE_TYPE_LABEL[a.type])];
  if (a.description) parts.push(a.description);
  if (a.resourceUrl) parts.push(a.resourceUrl);
  return parts.join(' — ');
}
