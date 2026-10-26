import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { DagreLayoutEngine } from '../../domain/map-layout/dagre-layout.engine';
import { ARROW_GAP, routeEdges, type RoutedEdge } from '../../domain/map-layout/edge-router';
import {
  MAP_LAYOUT_ENGINE,
  MAP_METRICS,
  type LayoutResult,
  type MapRect,
} from '../../domain/map-layout/map-layout';
import {
  centreOn,
  clampCamera,
  fitCamera,
  visibleWorld,
  zoomAt,
  type MapCamera,
} from '../../domain/map-layout/map-camera';
import type { RegionAccent } from '../../domain/region-theme';

/** A learning node drawn as a compact card inside its region. */
export interface LearningMapNode {
  readonly id: string;
  readonly name: string;
  /** Translated type, e.g. «Desafío práctico». */
  readonly typeLabel: string;
  /** Decorative glyph of the stored type. */
  readonly glyph: string;
  /** Boss or milestone: kept visible when the region is summarised. */
  readonly landmark: boolean;
  readonly optional: boolean;
  /** The node's rule in words (`A y (B o C) · ≥ 200 XP`); empty when it has none. */
  readonly summary: string;
  /** The rule shown is an unsaved draft. */
  readonly draft: boolean;
}

/** A unit or subsection drawn as a region of the world; empty ones too. */
export interface LearningMapUnit {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly accent: RegionAccent;
  readonly nodes: readonly LearningMapNode[];
}

/** One relation to draw. `requires` points from the prerequisite to the node that needs it. */
export interface LearningMapRelation {
  readonly key: string;
  readonly sourceId: string;
  readonly targetId: string;
  readonly kind: 'requires' | 'info';
  readonly lineStyle: 'solid' | 'dashed' | 'dotted';
  /** Symmetric relations (RELATED_TO) have no arrowhead. */
  readonly directed: boolean;
  /** Label already translated, with «(oculta)» appended when hidden. */
  readonly label: string;
  /** The relation as a sentence, e.g. «Entrega final requiere Introducción». */
  readonly sentence: string;
  readonly hidden: boolean;
}

/**
 * A connection the teacher asked for in connect mode (drag from a card's port, or two clicks); the
 * page validates and types it. Direction follows the map: `from` is the prerequisite side and the
 * arrow points to `to` (so a «requires» reads «to requires from»). `x`/`y` place the type picker
 * near the drop, in viewport pixels.
 */
export interface LearningMapConnection {
  readonly from: string;
  readonly to: string;
  readonly x?: number;
  readonly y?: number;
  readonly viewportWidth?: number;
  readonly viewportHeight?: number;
}

/** A relation drawn as pending (not saved yet): a plain dashed line outside the routing. */
export interface LearningMapPendingLink {
  readonly from: string;
  readonly to: string;
}

/** The relation being dragged; kept apart from the map's normal state. */
interface RelationDragState {
  readonly source: string;
  /** Pointer in world coordinates (through the camera). */
  readonly pointer: { readonly x: number; readonly y: number };
  readonly target: string | null;
  readonly valid: boolean;
  readonly pointerId: number;
}

/** Dependency between regions (a unit rule), which orders regions on the map. */
export interface LearningMapRegionLink {
  readonly source: string;
  readonly target: string;
}

/** How much of a region is shown. */
export type RegionView = 'collapsed' | 'summary' | 'expanded';

type Emphasis = 'focus' | 'normal' | 'dim';

interface DrawnRelation {
  /** The relation drawn; for a group, the first one with the group's label. */
  readonly relation: LearningMapRelation;
  /** Keys of every relation this line stands for: more than one when grouped. */
  readonly members: readonly string[];
  /** Regions to expand when a grouped line is chosen. */
  readonly hiddenRegions: readonly string[];
  readonly route: RoutedEdge;
  readonly emphasis: Emphasis;
  readonly showLabel: boolean;
}

/** Elements whose own interaction wins over panning: the pan starts only on empty space. */
const NO_PAN =
  'button, a, input, select, textarea, [role="button"], [data-node], [data-handle], .edge-hit, .zoom-tools, .minimap';
/** Regions with more nodes open summarised, so a large unit never floods the map. */
const SUMMARY_THRESHOLD = 8;
/** Cards a summarised region shows before «+N». */
const SUMMARY_SIZE = 4;
/** Below this zoom no relation label is drawn; between both, only focus and informational ones. */
const LABELS_NONE_BELOW = 0.6;
const LABELS_ALL_FROM = 0.95;

/**
 * Learning map canvas: a navigable world of regions (units, with biome icon and accent, three
 * views) holding compact node cards, and relations routed between card ports.
 *
 * Positions come from an injected {@link MAP_LAYOUT_ENGINE} (dagre by default) and relations from
 * the orthogonal edge router, so the map looks right without anyone arranging it. Prerequisites are
 * solid and heavier with a clear arrow, recommendations dashed, symmetric relations dotted without
 * arrow. Selecting a node brings its incoming and outgoing relations forward and dims the rest;
 * selecting a relation focuses only that relation and its two ends. Labels follow the zoom.
 *
 * Keyboard: cards and region controls are real buttons; arrow keys move between cards; `+`, `-`
 * and `0` zoom when the map has focus. In connect mode the first activation picks the source and
 * the second emits the connection; `Escape` cancels. Every relation is also reachable from the
 * inspector's connection list, and each card says in words whether it is on the selected path.
 *
 * TEMPORARY: the institutional `GenericCurriculumGraph` has no regions, typed or parallel edges or
 * node templates; replace this canvas once the UI kit provides them.
 */
@Component({
  selector: 'app-learning-map-canvas',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericButtonStyle, TPipe],
  templateUrl: './learning-map-canvas.component.html',
  styleUrl: './learning-map-canvas.component.css',
})
export class LearningMapCanvasComponent {
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);
  private readonly engine =
    inject(MAP_LAYOUT_ENGINE, { optional: true }) ?? new DagreLayoutEngine();

  readonly units = input.required<readonly LearningMapUnit[]>();
  readonly relations = input<readonly LearningMapRelation[]>([]);
  readonly regionLinks = input<readonly LearningMapRegionLink[]>([]);
  readonly selectedId = input<string | null>(null);
  readonly selectedRelationKey = input<string | null>(null);
  readonly selectedUnitId = input<string | null>(null);
  /** Clicks pick a source and then a target instead of selecting. */
  readonly connectMode = input(false);
  /** Whether a relation from one card to another could be created (any type): drag feedback only. */
  readonly canConnect = input<(from: string, to: string) => boolean>(() => true);
  /** Relations waiting for confirmation, drawn dashed until saved. */
  readonly pendingLinks = input<readonly LearningMapPendingLink[]>([]);

  readonly selectNode = output<string>();
  readonly selectRelation = output<string>();
  readonly selectUnit = output<string>();
  readonly connect = output<LearningMapConnection>();
  /** «+ Agregar primer nodo» of an empty region. */
  readonly addNode = output<string>();

  private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');

  protected readonly metrics = MAP_METRICS;
  protected readonly arrowGap = ARROW_GAP;

  /** Views the teacher chose; regions not listed use their default. Presentation only. */
  private readonly views = signal<ReadonlyMap<string, RegionView>>(new Map());
  protected readonly connectFrom = signal<string | null>(null);
  protected readonly announcement = signal('');
  /** The camera over the world: the only thing that moves when the teacher navigates. */
  private readonly camera = signal<MapCamera>({ x: 0, y: 0, zoom: 1 });
  protected readonly zoom = computed(() => this.camera().zoom);
  protected readonly pan = computed(() => ({ x: this.camera().x, y: this.camera().y }));
  protected readonly dragging = signal(false);
  private minimapPointer: number | null = null;
  protected readonly relationDrag = signal<RelationDragState | null>(null);
  private autoPanFrame: number | null = null;
  private lastClient = { x: 0, y: 0 };
  private readonly viewportSize = signal({ width: 0, height: 0 });
  private fitted = false;
  /** Region to keep in view once the next layout lands. */
  private pendingReveal: string | null = null;
  private drag: { pointer: number; x: number; y: number; panX: number; panY: number } | null = null;

  protected readonly zoomPercent = computed(() => Math.round(this.zoom() * 100));

  private readonly unitOfNode = computed(() => {
    const map = new Map<string, string>();
    for (const unit of this.units()) for (const node of unit.nodes) map.set(node.id, unit.id);
    return map;
  });

  /** Nodes of each region that its current view shows. */
  protected readonly visibleNodes = computed(() => {
    const map = new Map<string, readonly LearningMapNode[]>();
    const withPrerequisite = new Set(
      this.relations()
        .filter(relation => relation.kind === 'requires')
        .map(relation => relation.targetId),
    );
    const selected = this.selectedId();
    for (const unit of this.units()) {
      const view = this.viewOf(unit);
      if (view === 'collapsed') {
        map.set(unit.id, []);
        continue;
      }
      if (view === 'expanded') {
        map.set(unit.id, unit.nodes);
        continue;
      }
      // Possible entry points (no prerequisite) and landmarks first, in display order; the
      // selected node always stays so the focus never points at a hidden card.
      const picked = new Set<string>();
      if (selected && unit.nodes.some(node => node.id === selected)) picked.add(selected);
      const preferred = unit.nodes.filter(node => node.landmark || !withPrerequisite.has(node.id));
      for (const node of [...preferred, ...unit.nodes]) {
        if (picked.size >= SUMMARY_SIZE) break;
        picked.add(node.id);
      }
      map.set(
        unit.id,
        unit.nodes.filter(node => picked.has(node.id)),
      );
    }
    return map;
  });

  /** Viewport proportion the packing aims at, rounded so small resizes do not reflow the map. */
  private readonly aspect = computed(() => {
    const size = this.viewportSize();
    return size.width > 0 && size.height > 0 ? Math.round((size.width / size.height) * 5) / 5 : 1.6;
  });

  /**
   * One pipeline: inner layout of every region (from its full graph, showing the current view),
   * measured regions packed into the map, then relations routed on the reserved channels.
   */
  protected readonly layout = computed<LayoutResult>(() => {
    const visible = this.visibleNodes();
    return this.engine.calculate({
      regions: this.units().map(unit => ({
        id: unit.id,
        nodeIds: unit.nodes.map(node => node.id),
        shownIds: (visible.get(unit.id) ?? []).map(node => node.id),
        collapsed: this.viewOf(unit) === 'collapsed' && unit.nodes.length > 0,
      })),
      edges: this.relations().map(relation => ({
        id: relation.key,
        source: relation.sourceId,
        target: relation.targetId,
        kind: relation.kind,
      })),
      regionLinks: this.regionLinks(),
      aspect: this.aspect(),
      labelWidth: this.labelWidth(),
    });
  });

  /** What the selection brings forward: nodes and relations at full strength. */
  private readonly focus = computed<{
    nodes: ReadonlySet<string>;
    relations: ReadonlySet<string>;
  } | null>(() => {
    const relationKey = this.selectedRelationKey();
    if (relationKey) {
      const relation = this.relations().find(candidate => candidate.key === relationKey);
      return relation
        ? {
            nodes: new Set([relation.sourceId, relation.targetId]),
            relations: new Set([relation.key]),
          }
        : null;
    }
    const selected = this.selectedId();
    if (!selected) return null;
    const touching = this.relations().filter(
      relation => relation.sourceId === selected || relation.targetId === selected,
    );
    return {
      nodes: new Set([selected, ...touching.flatMap(r => [r.sourceId, r.targetId])]),
      relations: new Set(touching.map(relation => relation.key)),
    };
  });

  /**
   * Relations to draw. A relation whose end is hidden by its region's view is grouped with the
   * others between the same two ends (a card or a region), so a summarised map shows «4 relaciones»
   * instead of a tangle; choosing that line expands the regions involved.
   */
  protected readonly drawn = computed<DrawnRelation[]>(() => {
    const layout = this.layout();
    const units = this.unitOfNode();
    const focus = this.focus();
    const zoom = this.zoom();
    const groups = new Map<
      string,
      {
        relations: LearningMapRelation[];
        source: string;
        target: string;
        sourceRegion: string;
        targetRegion: string;
      }
    >();
    for (const relation of this.relations()) {
      const sourceRegion = units.get(relation.sourceId);
      const targetRegion = units.get(relation.targetId);
      if (!sourceRegion || !targetRegion) continue;
      const sourceShown = layout.nodes.has(relation.sourceId);
      const targetShown = layout.nodes.has(relation.targetId);
      if (sourceRegion === targetRegion && (!sourceShown || !targetShown)) continue;
      const source = sourceShown ? relation.sourceId : `region:${sourceRegion}`;
      const target = targetShown ? relation.targetId : `region:${targetRegion}`;
      const key =
        sourceShown && targetShown ? relation.key : `${source}->${target}:${relation.kind}`;
      const group = groups.get(key) ?? {
        relations: [],
        source,
        target,
        sourceRegion,
        targetRegion,
      };
      group.relations.push(relation);
      groups.set(key, group);
    }
    // Informational relations first, prerequisites on top: those hop over the others.
    const ordered = [...groups.entries()].sort(([, a], [, b]) =>
      a.relations[0].kind === b.relations[0].kind ? 0 : a.relations[0].kind === 'info' ? -1 : 1,
    );
    const routes = new Map(
      routeEdges(
        layout,
        ordered.map(([key, group]) => ({
          id: key,
          source: group.source,
          target: group.target,
          sourceRegion: group.sourceRegion,
          targetRegion: group.targetRegion,
          kind: group.relations[0].kind,
        })),
      ).map(route => [route.id, route]),
    );
    const placed: MapRect[] = [];
    const labelledBuses = new Set<string>();
    const selectedRelation = this.selectedRelationKey();
    // Bus members are drawn first so the shared run is labelled once, by its first member.
    return ordered.flatMap(([key, group]) => {
      const route = routes.get(key);
      if (!route) return [];
      const first = group.relations[0];
      const members = group.relations.map(relation => relation.key);
      const count = members.length;
      const busKind = first.kind === 'requires' ? 'requires' : 'info';
      const text =
        route.bundle && route.bundleSize > 1
          ? this.i18n.t(`graphEditor.canvas.bus.${busKind}`, { n: route.bundleSize })
          : count > 1
            ? this.i18n.t('graphEditor.canvas.grouped', { n: count })
            : first.label;
      const relation: LearningMapRelation = {
        ...first,
        key,
        label: text,
        sentence: count > 1 ? text : first.sentence,
      };
      const emphasis: Emphasis =
        focus === null
          ? 'normal'
          : members.some(member => focus.relations.has(member))
            ? 'focus'
            : 'dim';
      const hiddenRegions = [
        ...new Set([
          ...(group.source.startsWith('region:') ? [group.sourceRegion] : []),
          ...(group.target.startsWith('region:') ? [group.targetRegion] : []),
        ]),
      ];
      // The selected relation always says what it is, whatever the zoom or the room.
      const forced = selectedRelation !== null && members.includes(selectedRelation);
      const secondOnBus = route.bundle !== null && labelledBuses.has(route.bundle);
      const wanted =
        forced ||
        (!secondOnBus &&
          (zoom >= LABELS_ALL_FROM
            ? emphasis !== 'dim'
            : zoom >= LABELS_NONE_BELOW &&
              (emphasis === 'focus' || relation.kind === 'info' || count > 1)));
      let showLabel = false;
      if (wanted && (!secondOnBus || forced)) {
        const width = labelWidthOf(relation.label);
        const fits = route.labelRoom >= width + 8;
        const box = { x: route.label.x - width / 2, y: route.label.y - 9, width, height: 18 };
        const overlaps = placed.some(
          other =>
            box.x < other.x + other.width &&
            other.x < box.x + box.width &&
            box.y < other.y + other.height &&
            other.y < box.y + box.height,
        );
        if (forced || (fits && !overlaps)) {
          placed.push(box);
          showLabel = true;
          if (route.bundle) labelledBuses.add(route.bundle);
        }
      }
      return [{ relation, members, hiddenRegions, route, emphasis, showLabel }];
    });
  });

  /** Widest label the map may show, so the layout leaves room for it between columns. */
  private readonly labelWidth = computed(() => {
    const relations = this.relations();
    const fanIn = new Map<string, number>();
    for (const relation of relations) {
      if (relation.kind === 'requires') {
        fanIn.set(relation.targetId, (fanIn.get(relation.targetId) ?? 0) + 1);
      }
    }
    const busy = Math.max(0, ...fanIn.values());
    const texts = relations.map(relation => relation.label);
    if (busy > 1) texts.push(this.i18n.t('graphEditor.canvas.bus.requires', { n: busy }));
    return Math.max(0, ...texts.map(labelWidthOf));
  });

  /** The viewport's rectangle in world coordinates, for the minimap. */
  protected readonly visibleArea = computed(() => visibleWorld(this.camera(), this.viewportSize()));

  /** The minimap shows the regions with some world around them, and the viewport inside it. */
  protected readonly minimapBox = computed(() => {
    const content = this.layout().content;
    const view = this.visibleArea();
    const margin = 120;
    const x = Math.min(content.x - margin, view.x);
    const y = Math.min(content.y - margin, view.y);
    const right = Math.max(content.x + content.width + margin, view.x + view.width);
    const bottom = Math.max(content.y + content.height + margin, view.y + view.height);
    return x + ' ' + y + ' ' + (right - x) + ' ' + (bottom - y);
  });

  constructor() {
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(entries => {
            const rect = entries[0]?.contentRect;
            if (rect) this.viewportSize.set({ width: rect.width, height: rect.height });
          });
    afterNextRender(() => {
      const element = this.viewport().nativeElement;
      this.viewportSize.set({ width: element.clientWidth, height: element.clientHeight });
      observer?.observe(element);
    });
    this.destroyRef.onDestroy(() => observer?.disconnect());
    // First layout with a known viewport: frame the whole map once; later changes keep the view.
    effect(() => {
      const layout = this.layout();
      const size = this.viewportSize();
      // Only once the viewport has a real size: fitting into a zero-height box picks the minimum zoom.
      if (this.fitted || size.width === 0 || size.height === 0 || layout.width === 0) return;
      this.fitted = true;
      untracked(() => this.fit());
    });
    effect(() => {
      this.layout();
      const unitId = this.pendingReveal;
      if (!unitId) return;
      this.pendingReveal = null;
      untracked(() => this.revealRegion(unitId));
    });
  }

  protected viewOf(unit: LearningMapUnit): RegionView {
    return (
      this.views().get(unit.id) ?? (unit.nodes.length > SUMMARY_THRESHOLD ? 'summary' : 'expanded')
    );
  }

  protected regionRect(unitId: string): MapRect {
    return this.layout().regions.get(unitId) ?? { x: 0, y: 0, width: 0, height: 0 };
  }

  /** Card position relative to its region. */
  protected cardRect(unitId: string, nodeId: string): MapRect {
    const region = this.regionRect(unitId);
    const node = this.layout().nodes.get(nodeId);
    return node
      ? { x: node.x - region.x, y: node.y - region.y, width: node.width, height: node.height }
      : { x: 0, y: 0, width: 0, height: 0 };
  }

  protected hiddenCount(unit: LearningMapUnit): number {
    return unit.nodes.length - (this.visibleNodes().get(unit.id)?.length ?? 0);
  }

  protected setView(unit: LearningMapUnit, view: RegionView): void {
    const next = new Map(this.views());
    next.set(unit.id, view);
    this.views.set(next);
    // The map reflows; keep the region the teacher just changed in view.
    this.pendingReveal = unit.id;
    this.announcement.set(
      this.i18n.t(`graphEditor.canvas.view.${view}Announce`, { unit: unit.name }),
    );
  }

  /** Collapse toggle of the header: collapsed ↔ the region's default open view. */
  protected toggleCollapsed(unit: LearningMapUnit): void {
    if (this.viewOf(unit) !== 'collapsed') {
      this.setView(unit, 'collapsed');
      return;
    }
    this.setView(unit, unit.nodes.length > SUMMARY_THRESHOLD ? 'summary' : 'expanded');
  }

  protected nodeEmphasis(nodeId: string): Emphasis {
    const focus = this.focus();
    if (focus === null) return 'normal';
    return focus.nodes.has(nodeId) ? 'focus' : 'dim';
  }

  protected regionDimmed(unit: LearningMapUnit): boolean {
    const focus = this.focus();
    return focus !== null && !unit.nodes.some(node => focus.nodes.has(node.id));
  }

  protected cardDescription(node: LearningMapNode): string {
    const parts = [node.typeLabel];
    if (node.optional) parts.push(this.i18n.t('graphEditor.node.optional'));
    parts.push(
      node.summary
        ? this.i18n.t('graphEditor.canvas.unlocksWith', { rule: node.summary })
        : this.i18n.t('requirementsPicker.summaryEmpty'),
    );
    if (node.draft) parts.push(this.i18n.t('graphEditor.canvas.draft'));
    if (node.id !== this.selectedId() && this.nodeEmphasis(node.id) === 'focus') {
      parts.push(this.i18n.t('graphEditor.canvas.onPath'));
    }
    if (this.connectFrom() === node.id) parts.push(this.i18n.t('graphEditor.canvas.source'));
    return parts.filter(Boolean).join('. ');
  }

  protected activate(node: LearningMapNode): void {
    if (!this.connectMode()) {
      this.selectNode.emit(node.id);
      return;
    }
    const from = this.connectFrom();
    if (!from) {
      this.connectFrom.set(node.id);
      this.announcement.set(this.i18n.t('graphEditor.canvas.pickTarget', { name: node.name }));
      return;
    }
    this.connectFrom.set(null);
    if (from === node.id) {
      this.announcement.set(this.i18n.t('graphEditor.graph.cancelled'));
      return;
    }
    // Keyboard and clicks: the picker opens next to the target card.
    const target = this.layout().nodes.get(node.id);
    const camera = this.camera();
    this.emitConnect(
      from,
      node.id,
      target ? (target.x + target.width) * camera.zoom + camera.x : 0,
      target ? (target.y + target.height / 2) * camera.zoom + camera.y : 0,
    );
  }

  // ---------------------------------------------------------------------------------------------
  // Relation drag (connect mode): a temporary, separate interaction on top of the map. It only
  // produces source + target; the page types it, and once saved the normal pipeline draws it.
  // ---------------------------------------------------------------------------------------------

  /** Screen point (viewport pixels) → world point, through the camera. */
  private toWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.viewport().nativeElement.getBoundingClientRect();
    const camera = this.camera();
    return {
      x: (clientX - rect.left - camera.x) / camera.zoom,
      y: (clientY - rect.top - camera.y) / camera.zoom,
    };
  }

  /** The shown card under a world point; hidden nodes are never targets. */
  private nodeAt(point: { x: number; y: number }): string | null {
    for (const [id, node] of this.layout().nodes) {
      if (
        point.x >= node.x &&
        point.x <= node.x + node.width &&
        point.y >= node.y &&
        point.y <= node.y + node.height
      ) {
        return id;
      }
    }
    return null;
  }

  /** Card state while a relation is dragged: source, valid or invalid target, or nothing. */
  protected dropState(nodeId: string): 'source' | 'valid' | 'invalid' | null {
    const drag = this.relationDrag();
    if (!drag) return null;
    if (nodeId === drag.source) return 'source';
    return this.canConnect()(drag.source, nodeId) ? 'valid' : 'invalid';
  }

  protected startRelationDrag(event: PointerEvent, node: LearningMapNode): void {
    if (event.button !== 0 || !this.connectMode()) return;
    event.preventDefault();
    event.stopPropagation();
    this.connectFrom.set(null);
    this.lastClient = { x: event.clientX, y: event.clientY };
    this.relationDrag.set({
      source: node.id,
      pointer: this.toWorld(event.clientX, event.clientY),
      target: null,
      valid: false,
      pointerId: event.pointerId,
    });
    this.viewport().nativeElement.setPointerCapture?.(event.pointerId);
    this.announcement.set(this.i18n.t('graphEditor.canvas.dragStarted', { name: node.name }));
    this.scheduleAutoPan();
  }

  private updateRelationDrag(clientX: number, clientY: number): void {
    const drag = this.relationDrag();
    if (!drag) return;
    this.lastClient = { x: clientX, y: clientY };
    const pointer = this.toWorld(clientX, clientY);
    const target = this.nodeAt(pointer);
    const valid =
      target !== null && target !== drag.source && this.canConnect()(drag.source, target);
    this.relationDrag.set({ ...drag, pointer, target, valid });
  }

  private finishRelationDrag(): void {
    const drag = this.relationDrag();
    this.stopRelationDrag();
    if (!drag) return;
    if (!drag.target || !drag.valid) {
      this.announcement.set(this.i18n.t('graphEditor.graph.cancelled'));
      return;
    }
    const rect = this.viewport().nativeElement.getBoundingClientRect();
    this.emitConnect(
      drag.source,
      drag.target,
      this.lastClient.x - rect.left,
      this.lastClient.y - rect.top,
    );
  }

  protected cancelRelationDrag(): void {
    if (!this.relationDrag()) return;
    this.stopRelationDrag();
    this.announcement.set(this.i18n.t('graphEditor.graph.cancelled'));
  }

  private stopRelationDrag(): void {
    const drag = this.relationDrag();
    if (drag && this.viewport().nativeElement.hasPointerCapture?.(drag.pointerId)) {
      this.viewport().nativeElement.releasePointerCapture?.(drag.pointerId);
    }
    this.relationDrag.set(null);
    if (this.autoPanFrame !== null) cancelAnimationFrame(this.autoPanFrame);
    this.autoPanFrame = null;
  }

  private emitConnect(from: string, to: string, x: number, y: number): void {
    const size = this.viewportSize();
    this.connect.emit({ from, to, x, y, viewportWidth: size.width, viewportHeight: size.height });
  }

  /**
   * Near a viewport edge the camera drifts towards it, faster the closer the pointer gets, so a
   * relation can reach a card that is off screen. The temporary line follows through the camera.
   */
  private scheduleAutoPan(): void {
    if (typeof requestAnimationFrame === 'undefined') return;
    const step = (): void => {
      const drag = this.relationDrag();
      if (!drag) return;
      const rect = this.viewport().nativeElement.getBoundingClientRect();
      const edge = 48;
      const speed = (distance: number): number =>
        distance < edge ? ((edge - distance) / edge) * 14 : 0;
      const dx = speed(this.lastClient.x - rect.left) - speed(rect.right - this.lastClient.x);
      const dy = speed(this.lastClient.y - rect.top) - speed(rect.bottom - this.lastClient.y);
      if (dx !== 0 || dy !== 0) {
        const camera = this.camera();
        this.setCamera({ ...camera, x: camera.x + dx, y: camera.y + dy });
        this.updateRelationDrag(this.lastClient.x, this.lastClient.y);
      }
      this.autoPanFrame = requestAnimationFrame(step);
    };
    this.autoPanFrame = requestAnimationFrame(step);
  }

  /** The temporary line: from the source's port to the pointer, or to a valid target's port. */
  protected readonly previewPath = computed(() => {
    const drag = this.relationDrag();
    if (!drag) return null;
    const source = this.layout().nodes.get(drag.source);
    if (!source) return null;
    const start = { x: source.x + source.width, y: source.y + source.height / 2 };
    const target = drag.valid && drag.target ? this.layout().nodes.get(drag.target) : undefined;
    const end = target
      ? { x: target.x - ARROW_GAP, y: target.y + target.height / 2 }
      : drag.pointer;
    const middle = (start.x + end.x) / 2;
    return `M ${start.x} ${start.y} C ${middle} ${start.y}, ${middle} ${end.y}, ${end.x} ${end.y}`;
  });

  /** Relations not saved yet: a plain dashed line between both cards, outside the routing. */
  protected readonly pendingPaths = computed(() =>
    this.pendingLinks().flatMap(link => {
      const source = this.layout().nodes.get(link.from);
      const target = this.layout().nodes.get(link.to);
      if (!source || !target) return [];
      const start = { x: source.x + source.width, y: source.y + source.height / 2 };
      const end = { x: target.x - ARROW_GAP, y: target.y + target.height / 2 };
      const middle = (start.x + end.x) / 2;
      return [
        {
          key: `${link.from}->${link.to}`,
          d: `M ${start.x} ${start.y} C ${middle} ${start.y}, ${middle} ${end.y}, ${end.x} ${end.y}`,
        },
      ];
    }),
  );

  // ---------------------------------------------------------------------------------------------
  // Camera: the world never scrolls, the camera moves over it (translate + scale).
  // ---------------------------------------------------------------------------------------------

  /** Moves the camera; it may go past the map, never so far that the map leaves the screen. */
  private setCamera(next: MapCamera): void {
    this.camera.set(clampCamera(next, this.layout().content, this.viewportSize()));
  }

  protected zoomBy(factor: number): void {
    const size = this.viewportSize();
    this.setCamera(
      zoomAt(this.camera(), this.camera().zoom * factor, size.width / 2, size.height / 2),
    );
  }

  /**
   * «Ajustar»: frames the regions' bounding box plus some air, never enlarged past 100%. It does
   * not define the world's limits; the camera stays free afterwards. Relations are left out, so a
   * long route never shrinks the whole map.
   */
  protected fit(): void {
    const content = this.layout().content;
    const size = this.viewportSize();
    if (size.width === 0 || content.width <= 0) return;
    this.setCamera(fitCamera(content, size));
  }

  /** A line that stands for hidden ends expands their regions; any other selects the relation. */
  protected chooseRelation(item: DrawnRelation): void {
    if (item.hiddenRegions.length > 0) {
      const next = new Map(this.views());
      for (const id of item.hiddenRegions) next.set(id, 'expanded');
      this.views.set(next);
      this.pendingReveal = item.hiddenRegions[0];
      this.announcement.set(this.i18n.t('graphEditor.canvas.groupExpanded'));
      return;
    }
    this.selectRelation.emit(item.members[0]);
  }

  /** Pans just enough to bring a rectangle (a region, a card) into view, keeping the zoom. */
  private revealRect(rect: MapRect, margin = 24): void {
    const camera = this.camera();
    const size = this.viewportSize();
    const left = rect.x * camera.zoom + camera.x;
    const top = rect.y * camera.zoom + camera.y;
    const right = left + rect.width * camera.zoom;
    const bottom = top + rect.height * camera.zoom;
    let x = camera.x;
    let y = camera.y;
    if (right > size.width - margin) x -= right - (size.width - margin);
    if (left + (x - camera.x) < margin) x += margin - (left + (x - camera.x));
    if (bottom > size.height - margin) y -= bottom - (size.height - margin);
    if (top + (y - camera.y) < margin) y += margin - (top + (y - camera.y));
    this.setCamera({ ...camera, x, y });
  }

  private revealRegion(unitId: string): void {
    const region = this.layout().regions.get(unitId);
    if (region) this.revealRect(region);
  }

  /** The wheel zooms like a map: the point under the pointer stays where it is. */
  protected onWheel(event: WheelEvent): void {
    event.preventDefault();
    const rect = this.viewport().nativeElement.getBoundingClientRect();
    const factor = Math.exp(-Math.max(-60, Math.min(60, event.deltaY)) * 0.004);
    this.setCamera(
      zoomAt(
        this.camera(),
        this.camera().zoom * factor,
        event.clientX - rect.left,
        event.clientY - rect.top,
      ),
    );
    // A relation being dragged keeps following the pointer through the new camera.
    if (this.relationDrag()) this.updateRelationDrag(event.clientX, event.clientY);
  }

  /** A cancelled pointer (system gesture, lost window) ends a relation drag without creating it. */
  protected onPointerCancel(event: PointerEvent): void {
    if (this.relationDrag()?.pointerId === event.pointerId) {
      this.cancelRelationDrag();
      return;
    }
    this.onPointerUp(event);
  }

  /**
   * Dragging an empty spot (the background or a region's body) moves the camera. Anything
   * interactive under the pointer — a card, a relation, a button, a control, a future handle —
   * wins: it keeps its own gesture and the pan never starts.
   */
  protected onPointerDown(event: PointerEvent): void {
    const target = event.target as Element | null;
    if (event.button !== 0 || target?.closest(NO_PAN)) return;
    this.drag = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      panX: this.camera().x,
      panY: this.camera().y,
    };
    this.dragging.set(true);
    this.viewport().nativeElement.setPointerCapture?.(event.pointerId);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (this.relationDrag()) {
      this.updateRelationDrag(event.clientX, event.clientY);
      return;
    }
    if (this.drag?.pointer !== event.pointerId) return;
    this.setCamera({
      zoom: this.camera().zoom,
      x: this.drag.panX + event.clientX - this.drag.x,
      y: this.drag.panY + event.clientY - this.drag.y,
    });
  }

  protected onPointerUp(event: PointerEvent): void {
    if (this.relationDrag()?.pointerId === event.pointerId) {
      this.finishRelationDrag();
      return;
    }
    if (this.drag?.pointer !== event.pointerId) return;
    this.drag = null;
    this.dragging.set(false);
  }

  /** Minimap: a click centres the camera there; dragging keeps centring it, like a handle. */
  protected onMinimapPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    this.minimapPointer = event.pointerId;
    (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    this.centreFromMinimap(event);
  }

  protected onMinimapPointerMove(event: PointerEvent): void {
    if (this.minimapPointer === event.pointerId) this.centreFromMinimap(event);
  }

  protected onMinimapPointerUp(event: PointerEvent): void {
    if (this.minimapPointer === event.pointerId) this.minimapPointer = null;
  }

  private centreFromMinimap(event: PointerEvent): void {
    const svg = event.currentTarget as SVGSVGElement;
    const point = svg.createSVGPoint?.();
    const matrix = svg.getScreenCTM?.();
    if (!point || !matrix) return;
    point.x = event.clientX;
    point.y = event.clientY;
    const world = point.matrixTransform(matrix.inverse());
    this.setCamera(centreOn(this.camera(), world.x, world.y, this.viewportSize()));
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.relationDrag()) {
      event.preventDefault();
      this.cancelRelationDrag();
      return;
    }
    if (event.key === 'Escape' && this.connectFrom()) {
      event.preventDefault();
      this.connectFrom.set(null);
      this.announcement.set(this.i18n.t('graphEditor.graph.cancelled'));
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        this.zoomBy(1.15);
        return;
      }
      if (event.key === '-') {
        event.preventDefault();
        this.zoomBy(1 / 1.15);
        return;
      }
      if (event.key === '0') {
        event.preventDefault();
        this.fit();
        return;
      }
    }
    const keys = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const cards = Array.from(
      this.viewport().nativeElement.querySelectorAll<HTMLButtonElement>('button[data-node]'),
    );
    const current = cards.findIndex(card => card === event.target);
    if (current < 0 || cards.length === 0) return;
    event.preventDefault();
    let next = current;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown')
      next = (current + 1) % cards.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (current - 1 + cards.length) % cards.length;
    }
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = cards.length - 1;
    cards[next].focus();
    const node = this.layout().nodes.get(cards[next].dataset['node'] ?? '');
    if (node) this.revealRect(node);
  }
}

/** Width of a compact label badge (10–11 px text, 6 px padding each side). */
function labelWidthOf(text: string): number {
  return Math.min(176, Math.ceil(text.length * 6.2 + 12));
}
