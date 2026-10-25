import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

/** A learning node drawn as a card inside its unit band. */
export interface LearningMapNode {
  readonly id: string;
  readonly name: string;
  /** Translated type, e.g. «Desafío práctico». */
  readonly typeLabel: string;
  readonly optional: boolean;
  /** The node's rule in words (`A y (B o C) · ≥ 200 XP`); empty when it has none. */
  readonly summary: string;
  /** The rule shown is an unsaved draft. */
  readonly draft: boolean;
}

/** A unit or subsection: a band with its cards; empty bands are drawn too. */
export interface LearningMapUnit {
  readonly id: string;
  readonly name: string;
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
  readonly hidden: boolean;
}

/** A connection the teacher asked for in connect mode; the page validates and types it. */
export interface LearningMapConnection {
  readonly from: string;
  readonly to: string;
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface DrawnRelation {
  readonly relation: LearningMapRelation;
  readonly path: string;
  readonly labelX: number;
  readonly labelY: number;
  readonly highlighted: boolean;
  readonly showLabel: boolean;
}

/** Distance between parallel relations of the same pair, in pixels. */
const PARALLEL_OFFSET = 14;

/**
 * Learning map canvas: one band per unit (collapsible, empty ones included) with node cards that
 * show type, optional flag and rule summary, and an SVG layer with the relations between cards.
 * Prerequisites are solid with an arrow at the node that requires; informational relations keep
 * their line style and label, symmetric ones have no arrow, and parallel relations between the
 * same pair get separate routes. Presentational only: it emits selection, connection intents and
 * nothing else; collapsing is presentation state and never edits membership or rules.
 *
 * Keyboard: every card is a real button; arrow keys move between cards in reading order, `Home` /
 * `End` jump to the first and last. In connect mode the first activation picks the source and the
 * second emits the connection; `Escape` cancels. Changes are announced in a polite live region, and
 * selection, source and hidden relations are also said in words, never by colour alone.
 *
 * TEMPORARY: the institutional `GenericCurriculumGraph` has no unit containers, typed or parallel
 * edges or node templates; replace this canvas once the UI kit provides them.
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

  readonly units = input.required<readonly LearningMapUnit[]>();
  readonly relations = input<readonly LearningMapRelation[]>([]);
  readonly selectedId = input<string | null>(null);
  /** Clicks pick a source and then a target instead of selecting. */
  readonly connectMode = input(false);

  readonly selectNode = output<string>();
  readonly connect = output<LearningMapConnection>();

  private readonly surface = viewChild.required<ElementRef<HTMLElement>>('surface');

  /** Units the teacher collapsed: presentation only. */
  protected readonly collapsed = signal<ReadonlySet<string>>(new Set());
  /** Source picked in connect mode. */
  protected readonly connectFrom = signal<string | null>(null);
  protected readonly announcement = signal('');
  /** Card and unit-header boxes relative to the surface, measured after each render. */
  private readonly boxes = signal<ReadonlyMap<string, Box>>(new Map());
  protected readonly size = signal({ width: 0, height: 0 });

  /** Unit that holds each node, so a relation into a collapsed unit can end at its header. */
  private readonly unitOfNode = computed(() => {
    const map = new Map<string, string>();
    for (const unit of this.units()) for (const node of unit.nodes) map.set(node.id, unit.id);
    return map;
  });

  private readonly nodeNames = computed(() => {
    const map = new Map<string, string>();
    for (const unit of this.units()) for (const node of unit.nodes) map.set(node.id, node.name);
    return map;
  });

  protected readonly drawn = computed<DrawnRelation[]>(() => {
    const boxes = this.boxes();
    const collapsed = this.collapsed();
    const selected = this.selectedId();
    const endpoint = (nodeId: string): { key: string; box: Box } | null => {
      const unitId = this.unitOfNode().get(nodeId);
      if (unitId && collapsed.has(unitId)) {
        const box = boxes.get(`unit:${unitId}`);
        return box ? { key: `unit:${unitId}`, box } : null;
      }
      const box = boxes.get(`node:${nodeId}`);
      return box ? { key: `node:${nodeId}`, box } : null;
    };
    const resolved = this.relations().flatMap(relation => {
      const from = endpoint(relation.sourceId);
      const to = endpoint(relation.targetId);
      // Both ends inside one collapsed unit, or not measured yet: nothing to draw.
      if (!from || !to || from.key === to.key) return [];
      return [{ relation, from, to }];
    });
    const pairCount = new Map<string, number>();
    const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
    for (const item of resolved) {
      const key = pairKey(item.from.key, item.to.key);
      pairCount.set(key, (pairCount.get(key) ?? 0) + 1);
    }
    const pairSeen = new Map<string, number>();
    return resolved.map(({ relation, from, to }) => {
      const key = pairKey(from.key, to.key);
      const index = pairSeen.get(key) ?? 0;
      pairSeen.set(key, index + 1);
      const offset = (index - ((pairCount.get(key) ?? 1) - 1) / 2) * PARALLEL_OFFSET;
      const route = routeBetween(from.box, to.box, offset);
      const highlighted = relation.sourceId === selected || relation.targetId === selected;
      return {
        relation,
        ...route,
        highlighted,
        showLabel: relation.kind === 'info' || highlighted,
      };
    });
  });

  constructor() {
    // Width changes reflow the cards, so the lines follow them; without the API, render only.
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.measure());
    afterRenderEffect(() => {
      // Re-measure whenever the drawn content changes.
      this.units();
      this.collapsed();
      observer?.disconnect();
      observer?.observe(this.surface().nativeElement);
      this.measure();
    });
    this.destroyRef.onDestroy(() => observer?.disconnect());
  }

  protected isCollapsed(unitId: string): boolean {
    return this.collapsed().has(unitId);
  }

  protected toggleUnit(unit: LearningMapUnit): void {
    const next = new Set(this.collapsed());
    const collapsing = !next.has(unit.id);
    if (collapsing) next.add(unit.id);
    else next.delete(unit.id);
    this.collapsed.set(next);
    this.announcement.set(
      this.i18n.t(collapsing ? 'graphEditor.canvas.collapsed' : 'graphEditor.canvas.expanded', {
        unit: unit.name,
      }),
    );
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
    this.connect.emit({ from, to: node.id });
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.connectFrom()) {
      event.preventDefault();
      this.connectFrom.set(null);
      this.announcement.set(this.i18n.t('graphEditor.graph.cancelled'));
      return;
    }
    const keys = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const cards = Array.from(
      this.surface().nativeElement.querySelectorAll<HTMLButtonElement>('button[data-node]'),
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
  }

  protected relationTitle(item: DrawnRelation): string {
    const source = this.nodeNames().get(item.relation.sourceId) ?? item.relation.sourceId;
    const target = this.nodeNames().get(item.relation.targetId) ?? item.relation.targetId;
    return `${source} → ${target}: ${item.relation.label}`;
  }

  /** Measures cards and unit headers relative to the surface; drawing follows from the boxes. */
  private measure(): void {
    const surface = this.surface().nativeElement;
    const origin = surface.getBoundingClientRect();
    const boxes = new Map<string, Box>();
    surface.querySelectorAll<HTMLElement>('[data-box]').forEach(element => {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;
      boxes.set(element.dataset['box'] ?? '', {
        // The SVG layer starts inside the surface border.
        x: rect.left - origin.left - surface.clientLeft,
        y: rect.top - origin.top - surface.clientTop,
        width: rect.width,
        height: rect.height,
      });
    });
    this.boxes.set(boxes);
    this.size.set({ width: surface.scrollWidth, height: surface.scrollHeight });
  }
}

/**
 * A curve from the side of `from` facing `to` to the side of `to` facing `from`, shifted sideways
 * by `offset` so parallel relations stay apart. The label sits on the curve's midpoint.
 */
function routeBetween(
  from: Box,
  to: Box,
  offset: number,
): { path: string; labelX: number; labelY: number } {
  const fromCenter = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const toCenter = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  const dx = toCenter.x - fromCenter.x;
  const dy = toCenter.y - fromCenter.y;
  const horizontal = Math.abs(dx) > Math.abs(dy);
  const start = horizontal
    ? { x: dx > 0 ? from.x + from.width : from.x, y: fromCenter.y + offset }
    : { x: fromCenter.x + offset, y: dy > 0 ? from.y + from.height : from.y };
  const end = horizontal
    ? { x: dx > 0 ? to.x : to.x + to.width, y: toCenter.y + offset }
    : { x: toCenter.x + offset, y: dy > 0 ? to.y : to.y + to.height };
  const bend = Math.max(
    30,
    (horizontal ? Math.abs(end.x - start.x) : Math.abs(end.y - start.y)) / 2,
  );
  const c1 = horizontal
    ? { x: start.x + Math.sign(dx) * bend, y: start.y }
    : { x: start.x, y: start.y + Math.sign(dy) * bend };
  const c2 = horizontal
    ? { x: end.x - Math.sign(dx) * bend, y: end.y }
    : { x: end.x, y: end.y - Math.sign(dy) * bend };
  const path = `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`;
  // Midpoint of a cubic Bézier at t = 0.5.
  const labelX = (start.x + 3 * c1.x + 3 * c2.x + end.x) / 8;
  const labelY = (start.y + 3 * c1.y + 3 * c2.y + end.y) / 8;
  return { path, labelX, labelY };
}
