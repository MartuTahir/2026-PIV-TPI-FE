/**
 * Geometry of the teacher's map, shared by the automatic layout and the drawing.
 *
 * The map is a force-directed graph per unit: every unit is a large translucent circle that holds
 * its nodes, the units repel each other around the centre of the canvas, and the nodes of one unit
 * repel each other while the prerequisite edges pull them together. Everything here is pure math
 * with a fixed seed, so the same roadmap always draws the same map and it can be tested without a
 * browser.
 */

import type { RuleGroup } from '../../data-access/roadmap/roadmap.models';
import { formatRule, isRuleGroup, type RuleWords } from '../../domain/rule-tree';

/** Radius of the circle that carries the type glyph. */
export const NODE_RADIUS = 66;
/** Width of the slot a node occupies: the circle plus the two title lines under it. */
export const NODE_SLOT_WIDTH = 208;
/** Height of the slot: the badges above the circle and the title below it. */
export const NODE_SLOT_HEIGHT = 196;
/** Empty space the separation pass keeps between two slots of the same unit. */
export const NODE_MIN_GAP = 12;
/** Distance the edge keeps from the circle it leaves or reaches, so the arrow head stays clear. */
export const EDGE_ANCHOR_GAP = 3;
/** Smallest circle a unit may draw, so an empty unit still has room for its title. */
export const MIN_UNIT_RADIUS = 120;
/** Empty space between two unit circles. */
export const UNIT_GAP = 52;
/** Radius of a collapsed unit: only its badge and title are drawn. */
export const COLLAPSED_UNIT_RADIUS = 58;
/** Separation between two parallel edges of the same pair of nodes. */
export const PARALLEL_EDGE_GAP = 14;
/** Empty space a parent keeps around the zones drawn inside it. */
export const NESTED_UNIT_MARGIN = 28;

/** Two nodes of one unit where the first has to be done before the second. */
export interface NodePair {
  from: string;
  to: string;
}

export interface Point {
  x: number;
  y: number;
}

/** Curve that joins two circular nodes, with the point where its label is drawn. */
export interface EdgeGeometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  pathD: string;
  midX: number;
  midY: number;
}

/** Options of the force layout of one unit. */
export interface ForceLayoutOptions {
  /** Centre of the unit circle in canvas coordinates. Defaults to the origin. */
  center?: Point;
  /** Fixed seed: the same roadmap always draws the same unit. */
  seed?: number;
  /** Positions the teacher saved, in canvas coordinates; they win over the layout. */
  saved?: ReadonlyMap<string, Point>;
  /** Simulation rounds; the default is enough for a unit of a couple of dozen nodes. */
  iterations?: number;
}

/** Initial spread of the nodes before the simulation: a golden-angle spiral, not a grid. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const DEFAULT_ITERATIONS = 260;
/** Distance under which two nodes of a unit start repelling each other. */
const REPULSION_RADIUS = 170;
const REPULSION_STRENGTH = 3200;
/** Rest length of the spring of a prerequisite. */
const SPRING_REST = NODE_SLOT_WIDTH * 0.85;
const SPRING_STRENGTH = 0.035;
/** Horizontal pull that makes a prerequisite read left to right. */
const DIRECTION_BIAS = 0.055;
/** Pull towards the centre of the unit, so the circle stays round instead of a sprawl. */
const GRAVITY = 0.02;
const DAMPING = 0.55;
const MAX_STEP = 32;

/** Deterministic 32-bit generator (mulberry32): the map never jumps between reloads. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable numeric seed of a unit id, so its layout never depends on the order of the units. */
export function seedOf(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Places the nodes of one unit with forces: every pair repels, every prerequisite is a spring and
 * pulls its target to the right of its source, and a weak gravity keeps the unit compact. A final
 * separation pass guarantees that two slots never overlap, whatever the simulation did.
 *
 * The nodes the teacher saved keep exactly the position they came with.
 *
 * @param ids nodes of this unit, in their order.
 * @param pairs prerequisite pairs; the ones outside `ids` are ignored.
 * @param options centre, seed and saved positions.
 * @returns the centre of every node in canvas coordinates.
 */
export function layoutForceNodes(
  ids: readonly string[],
  pairs: readonly NodePair[],
  options: ForceLayoutOptions = {},
): Map<string, Point> {
  const center = options.center ?? { x: 0, y: 0 };
  const saved = options.saved ?? new Map<string, Point>();
  const iterations = options.iterations ?? DEFAULT_ITERATIONS;
  const fixed = new Map<string, Point>();
  const moving: string[] = [];
  for (const id of ids) {
    const position = saved.get(id);
    if (position) fixed.set(id, position);
    else moving.push(id);
  }

  const random = seededRandom(options.seed ?? 1);
  const local = new Map<string, Point>();
  moving.forEach((id, index) => {
    const radius = 42 * Math.sqrt(index + 1) + random() * 12;
    const angle = index * GOLDEN_ANGLE + random() * 0.35;
    local.set(id, { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
  });

  const links = pairs.filter(pair => local.has(pair.from) && local.has(pair.to));

  for (let round = 0; round < iterations && local.size > 1; round++) {
    const displacement = new Map<string, Point>(moving.map(id => [id, { x: 0, y: 0 }] as const));

    for (let a = 0; a < moving.length; a++) {
      for (let b = a + 1; b < moving.length; b++) {
        const first = local.get(moving[a]);
        const second = local.get(moving[b]);
        if (!first || !second) continue;
        let dx = second.x - first.x;
        let dy = second.y - first.y;
        let distance = Math.hypot(dx, dy);
        if (distance < 0.01) {
          // Two nodes on the same point: a deterministic nudge, never a random one.
          dx = a % 2 === 0 ? 1 : -1;
          dy = b % 2 === 0 ? 1 : -1;
          distance = Math.SQRT2;
        }
        if (distance > REPULSION_RADIUS) continue;
        const force = REPULSION_STRENGTH / (distance * distance);
        const pushX = (dx / distance) * force;
        const pushY = (dy / distance) * force;
        const firstDelta = displacement.get(moving[a]);
        const secondDelta = displacement.get(moving[b]);
        if (firstDelta) {
          firstDelta.x -= pushX;
          firstDelta.y -= pushY;
        }
        if (secondDelta) {
          secondDelta.x += pushX;
          secondDelta.y += pushY;
        }
      }
    }

    for (const link of links) {
      const from = local.get(link.from);
      const to = local.get(link.to);
      const delta = displacement.get(link.to);
      if (!from || !to || !delta) continue;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const distance = Math.hypot(dx, dy) || 0.01;
      const stretch = (distance - SPRING_REST) * SPRING_STRENGTH;
      delta.x += (dx / distance) * stretch;
      delta.y += (dy / distance) * stretch;
      // The target always drifts to the right side of its source: direction is read by eye.
      delta.x += (SPRING_REST - dx) * DIRECTION_BIAS;
    }

    for (const id of moving) {
      const position = local.get(id);
      const delta = displacement.get(id);
      if (!position || !delta) continue;
      delta.x -= position.x * GRAVITY;
      delta.y -= position.y * GRAVITY;
      const stepX = Math.max(-MAX_STEP, Math.min(MAX_STEP, delta.x));
      const stepY = Math.max(-MAX_STEP, Math.min(MAX_STEP, delta.y));
      position.x += stepX * DAMPING;
      position.y += stepY * DAMPING;
    }
  }

  separateNodeSlots(moving, local);

  const result = new Map<string, Point>();
  for (const id of ids) {
    const kept = fixed.get(id);
    const placed = local.get(id);
    if (kept) result.set(id, kept);
    else if (placed) result.set(id, { x: center.x + placed.x, y: center.y + placed.y });
  }
  return result;
}

/**
 * Deterministic separation pass: while two slots of the unit overlap, the pair is pushed apart on
 * the axis with less penetration. Bounded, so a pathological input can never hang the map.
 */
export function separateNodeSlots(ids: readonly string[], points: Map<string, Point>): void {
  const width = NODE_SLOT_WIDTH + NODE_MIN_GAP;
  const height = NODE_SLOT_HEIGHT + NODE_MIN_GAP;
  for (let pass = 0; pass < 240; pass++) {
    let moved = false;
    for (let a = 0; a < ids.length; a++) {
      for (let b = a + 1; b < ids.length; b++) {
        const first = points.get(ids[a]);
        const second = points.get(ids[b]);
        if (!first || !second) continue;
        let dx = second.x - first.x;
        let dy = second.y - first.y;
        if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
          dx = a % 2 === 0 ? 0.5 : -0.5;
          dy = b % 2 === 0 ? 0.5 : -0.5;
        }
        const overlapX = width - Math.abs(dx);
        const overlapY = height - Math.abs(dy);
        if (overlapX <= 0 || overlapY <= 0) continue;
        if (overlapX <= overlapY) {
          const shift = (overlapX / 2) * (dx >= 0 ? 1 : -1);
          first.x -= shift;
          second.x += shift;
        } else {
          const shift = (overlapY / 2) * (dy >= 0 ? 1 : -1);
          first.y -= shift;
          second.y += shift;
        }
        moved = true;
      }
    }
    if (!moved) return;
  }
}

/**
 * Radius of a unit circle: it wraps the spread of its node slots, so a wide unit never clips its
 * children. The node count alone never inflates the circle: a tight layout keeps its empty ring
 * small, which leaves the nodes readable when the course has many units.
 *
 * @param spread greatest distance from the centre of the layout to a node.
 */
export function unitRadiusOf(spread: number): number {
  return Math.max(MIN_UNIT_RADIUS, spread + NODE_SLOT_WIDTH / 2 + 16);
}

/**
 * Places a unit's nodes as a grid in course order: columns fill first, so branches between
 * consecutive nodes stay short and cross less than in a force layout. The spacing is the node
 * slot, so two nodes can never overlap.
 */
export function layoutOrderedGrid(
  ids: readonly string[],
  center: Point = { x: 0, y: 0 },
): Map<string, Point> {
  const result = new Map<string, Point>();
  if (ids.length === 0) return result;
  const columns = Math.max(1, Math.ceil(Math.sqrt(ids.length)));
  const rows = Math.ceil(ids.length / columns);
  const dx = NODE_SLOT_WIDTH + NODE_MIN_GAP;
  const dy = NODE_SLOT_HEIGHT + NODE_MIN_GAP;
  ids.forEach((id, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    result.set(id, {
      x: center.x + (column - (columns - 1) / 2) * dx,
      y: center.y + (row - (rows - 1) / 2) * dy,
    });
  });
  return result;
}

/**
 * Radius a unit of `count` nodes needs when they sit in a compact block: half the side of the
 * smallest square grid that fits them. It never depends on the simulation, so a unit cannot start
 * larger than its own nodes justify.
 */
export function compactSpread(count: number): number {
  const columns = Math.max(1, Math.ceil(Math.sqrt(count)));
  return (columns * (NODE_SLOT_WIDTH + NODE_MIN_GAP)) / 2;
}

/** Circle a unit is placed with, before its nodes are laid out. */
export interface UnitSeed {
  id: string;
  radius: number;
}

/** Options of the placement of the unit circles. */
export interface UnitPlacementOptions {
  /** Empty space kept between two circles. */
  gap?: number;
  /** Fixed seed, so a reload never moves a unit. */
  seed?: number;
  iterations?: number;
}

/**
 * Places the collapsed units in one ordered ring, evenly spaced in roadmap order. It is used only
 * while every unit is collapsed, so expanding them can return to the normal layout unchanged.
 *
 * @param ids units in roadmap order.
 * @param radius radius of each collapsed circle.
 * @param gap empty space kept between two circles.
 * @returns the centre of every collapsed unit.
 */
export function layoutCollapsedRing(
  ids: readonly string[],
  radius = COLLAPSED_UNIT_RADIUS,
  gap = UNIT_GAP,
): Map<string, Point> {
  const centers = new Map<string, Point>();
  if (ids.length === 0) return centers;
  if (ids.length === 1) {
    centers.set(ids[0], { x: 0, y: 0 });
    return centers;
  }
  const perimeter = ids.length * (2 * radius + gap);
  const ring = Math.max(MIN_UNIT_RADIUS, perimeter / (2 * Math.PI));
  ids.forEach((id, index) => {
    const angle = -Math.PI / 2 + (index / ids.length) * Math.PI * 2;
    centers.set(id, { x: Math.cos(angle) * ring, y: Math.sin(angle) * ring });
  });
  return centers;
}

/**
 * Places the zones of a unit around it, so a subzone reads as part of its parent instead of as
 * another unit of the roadmap. The ring starts outside the nodes of the unit, so a zone never covers
 * them, and the parent is then grown until it holds the whole ring.
 *
 * @param children zones of the unit, with the radius each one needs.
 * @param parentRadius radius that already wraps the nodes of the unit, without its zones.
 * @param gap empty space kept between two circles.
 * @returns the centre of every zone, relative to the centre of its unit.
 */
export function layoutChildCircles(
  children: readonly UnitSeed[],
  parentRadius: number,
  gap = UNIT_GAP,
): Map<string, Point> {
  const centers = new Map<string, Point>();
  if (children.length === 0) return centers;
  const widest = Math.max(...children.map(child => child.radius));
  // Outside the nodes of the parent, and far enough from each other that the circles do not touch.
  const perimeter = children.reduce((total, child) => total + 2 * child.radius + gap, 0);
  const ring = Math.max(parentRadius + gap + widest, perimeter / (2 * Math.PI));
  children.forEach((child, index) => {
    // A single zone sits to the right of the nodes, the way its parent reads.
    const angle =
      children.length === 1 ? 0 : -Math.PI / 2 + (index / children.length) * Math.PI * 2;
    centers.set(child.id, { x: Math.cos(angle) * ring, y: Math.sin(angle) * ring });
  });
  return centers;
}

/**
 * Radius that wraps the circle of a unit and every zone drawn inside it, plus the margin that keeps
 * a zone from touching the border of its parent.
 *
 * @param ownRadius radius that wraps the nodes of the unit, before its zones.
 * @param children centre and radius of each zone, relative to the centre of the unit.
 */
export function nestedUnitRadius(
  ownRadius: number,
  children: readonly { offset: Point; radius: number }[],
): number {
  return children.reduce(
    (radius, child) =>
      Math.max(
        radius,
        Math.hypot(child.offset.x, child.offset.y) + child.radius + NESTED_UNIT_MARGIN,
      ),
    ownRadius,
  );
}

/**
 * Places the unit circles around a common centre with a repulsion pass: the units drift away from
 * each other and settle in a ring instead of a grid. Deterministic for a given list of radii.
 *
 * @param units circles to place, in the order the roadmap shows them.
 * @param options gap, seed and simulation rounds.
 * @returns the centre of every unit.
 */
export function layoutUnitCircles(
  units: readonly UnitSeed[],
  options: UnitPlacementOptions = {},
): Map<string, Point> {
  const centers = new Map<string, Point>();
  if (units.length === 0) return centers;
  if (units.length === 1) {
    centers.set(units[0].id, { x: 0, y: 0 });
    return centers;
  }

  const gap = options.gap ?? UNIT_GAP;
  const iterations = options.iterations ?? 180;
  const perimeter = units.reduce((total, unit) => total + 2 * unit.radius + gap, 0);
  const ring = Math.max(perimeter / (2 * Math.PI), Math.max(...units.map(unit => unit.radius)));
  const random = seededRandom(options.seed ?? 7);

  units.forEach((unit, index) => {
    const angle = -Math.PI / 2 + (index / units.length) * Math.PI * 2 + random() * 0.12;
    centers.set(unit.id, {
      x: Math.cos(angle) * ring,
      y: Math.sin(angle) * ring,
    });
  });

  for (let round = 0; round < iterations; round++) {
    const displacement = new Map<string, Point>(
      units.map(unit => [unit.id, { x: 0, y: 0 }] as const),
    );
    for (let a = 0; a < units.length; a++) {
      for (let b = a + 1; b < units.length; b++) {
        const first = centers.get(units[a].id);
        const second = centers.get(units[b].id);
        if (!first || !second) continue;
        let dx = second.x - first.x;
        let dy = second.y - first.y;
        let distance = Math.hypot(dx, dy);
        const wanted = units[a].radius + units[b].radius + gap;
        if (distance >= wanted) continue;
        if (distance < 0.01) {
          dx = a % 2 === 0 ? 1 : -1;
          dy = b % 2 === 0 ? 1 : -1;
          distance = Math.SQRT2;
        }
        const push = (wanted - distance) / 2;
        const firstDelta = displacement.get(units[a].id);
        const secondDelta = displacement.get(units[b].id);
        if (firstDelta) {
          firstDelta.x -= (dx / distance) * push;
          firstDelta.y -= (dy / distance) * push;
        }
        if (secondDelta) {
          secondDelta.x += (dx / distance) * push;
          secondDelta.y += (dy / distance) * push;
        }
      }
    }
    for (const unit of units) {
      const position = centers.get(unit.id);
      const delta = displacement.get(unit.id);
      if (!position || !delta) continue;
      position.x += delta.x * 0.9;
      position.y += delta.y * 0.9;
    }
  }

  return centers;
}

/** Straight lane of an edge: zero for a single edge, symmetric for a bundle of parallels. */
export function parallelOffset(index: number, count: number): number {
  if (count <= 1) return 0;
  return (index - (count - 1) / 2) * PARALLEL_EDGE_GAP;
}

/**
 * Lane of every edge: the edges that join the same unordered pair are treated as a bundle and
 * separated symmetrically, so two arrows between the same nodes never draw on top of each other.
 *
 * @param edges edges to group, in drawing order.
 * @returns the offset in canvas units of every edge id.
 */
export function parallelLanes(
  edges: readonly { id: string; source: string; target: string }[],
): Map<string, number> {
  const groups = new Map<string, { id: string }[]>();
  for (const edge of edges) {
    const key = [edge.source, edge.target].sort().join('|');
    const group = groups.get(key);
    if (group) group.push(edge);
    else groups.set(key, [edge]);
  }
  const lanes = new Map<string, number>();
  for (const group of groups.values()) {
    group.forEach((edge, index) => lanes.set(edge.id, parallelOffset(index, group.length)));
  }
  return lanes;
}

/** Point of a cubic Bezier at `t`, used for the label of an edge. */
function bezierPoint(from: Point, control1: Point, control2: Point, to: Point, t: number): Point {
  const inverse = 1 - t;
  return {
    x:
      inverse ** 3 * from.x +
      3 * inverse ** 2 * t * control1.x +
      3 * inverse * t ** 2 * control2.x +
      t ** 3 * to.x,
    y:
      inverse ** 3 * from.y +
      3 * inverse ** 2 * t * control1.y +
      3 * inverse * t ** 2 * control2.y +
      t ** 3 * to.y,
  };
}

/**
 * Curve from the border of one circle to the border of another, with the point its type label sits
 * on. `offset` bows the curve sideways, which is how the parallel edges of one pair stay apart.
 * An edge that goes forward leaves and enters from the side; an edge to an earlier node dips below
 * both circles instead of crossing them.
 */
export function edgeGeometry(
  from: Point,
  to: Point,
  fromRadius: number = NODE_RADIUS,
  toRadius: number = NODE_RADIUS,
  offset = 0,
): EdgeGeometry {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const start: Point = {
    x: from.x + ux * (fromRadius + EDGE_ANCHOR_GAP),
    y: from.y + uy * (fromRadius + EDGE_ANCHOR_GAP),
  };
  const end: Point = {
    x: to.x - ux * (toRadius + EDGE_ANCHOR_GAP),
    y: to.y - uy * (toRadius + EDGE_ANCHOR_GAP),
  };
  // Normal of the straight line: the bow of a parallel edge is applied along it.
  const normalX = -uy;
  const normalY = ux;
  const bow = offset * 1.8;

  let control1: Point;
  let control2: Point;
  if (end.x >= start.x) {
    const reach = Math.max((end.x - start.x) * 0.5, 30);
    control1 = { x: start.x + reach + normalX * bow, y: start.y + normalY * bow };
    control2 = { x: end.x - reach + normalX * bow, y: end.y + normalY * bow };
  } else {
    // The curve leaves and enters from the bottom, wide enough to clear the circles between them.
    const bulge = Math.max(start.y, end.y) + Math.abs(start.x - end.x) * 0.25 + 90;
    control1 = { x: start.x + 60 + normalX * bow, y: bulge + normalY * bow };
    control2 = { x: end.x - 60 + normalX * bow, y: bulge + normalY * bow };
  }

  const middle = bezierPoint(start, control1, control2, end, 0.5);
  return {
    x1: start.x,
    y1: start.y,
    x2: end.x,
    y2: end.y,
    pathD: `M ${start.x} ${start.y} C ${control1.x} ${control1.y}, ${control2.x} ${control2.y}, ${end.x} ${end.y}`,
    midX: middle.x,
    midY: middle.y,
  };
}

/** Rectangle a label or a node occupies, in canvas coordinates. */
export interface MapBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Label of an edge, with the point it would like to sit on. */
export interface EdgeLabelCandidate {
  id: string;
  x: number;
  y: number;
  width: number;
  height?: number;
}

const LABEL_HEIGHT = 22;
/** Vertical nudge tried before hiding a crowded label. */
const LABEL_NUDGES = [0, -16, 16];

function overlaps(first: MapBox, second: MapBox): boolean {
  return (
    first.x < second.x + second.width &&
    first.x + first.width > second.x &&
    first.y < second.y + second.height &&
    first.y + first.height > second.y
  );
}

/**
 * Chooses which edge labels can be drawn without covering each other or a node: the first one
 * keeps its place, the next ones are nudged vertically a couple of times and, if there is still no
 * room, hidden. The panel always names the type of the selected edge, so a hidden label is never
 * the only way to know what an arrow means.
 *
 * @param candidates labels in drawing order, with their centre and width.
 * @param obstacles boxes of the nodes and units the labels must not cover.
 * @returns ids of the labels that fit.
 */
export function visibleEdgeLabels(
  candidates: readonly EdgeLabelCandidate[],
  obstacles: readonly MapBox[],
): Set<string> {
  const visible = new Set<string>();
  const placed: MapBox[] = [];
  for (const candidate of candidates) {
    const height = candidate.height ?? LABEL_HEIGHT;
    let fits = false;
    for (const nudge of LABEL_NUDGES) {
      const box: MapBox = {
        x: candidate.x - candidate.width / 2,
        y: candidate.y - height / 2 + nudge,
        width: candidate.width,
        height,
      };
      const collides =
        obstacles.some(obstacle => overlaps(box, obstacle)) ||
        placed.some(other => overlaps(box, other));
      if (collides) continue;
      placed.push(box);
      fits = true;
      break;
    }
    if (fits) visible.add(candidate.id);
  }
  return visible;
}

/** Greatest `minXp` any group of the rule asks for, or undefined when it asks for none. */
function minXpOf(rule: RuleGroup): number | undefined {
  if (rule.minXp !== undefined) return rule.minXp;
  for (const operand of rule.operands) {
    if (!isRuleGroup(operand)) continue;
    const nested = minXpOf(operand);
    if (nested !== undefined) return nested;
  }
  return undefined;
}

/**
 * The rule of a node in words, with the XP it also asks for: `A y (B o C) · 200 XP`. It is what the
 * node shows inside its circle and what the panel repeats in full.
 *
 * @param rule rule of the node, when it has one.
 * @param labelOf name of the node a leaf points at.
 * @param words translated word of AND and OR.
 * @returns the summary, or undefined when the node has no rule.
 */
export function nodeRuleSummary(
  rule: RuleGroup | undefined,
  labelOf: (elementId: string) => string,
  words: RuleWords,
): string | undefined {
  if (!rule) return undefined;
  if (rule.operands.length === 0) {
    const minXp = minXpOf(rule);
    return minXp === undefined ? undefined : `${minXp} XP`;
  }
  const text = formatRule(rule, labelOf, words);
  const minXp = minXpOf(rule);
  return minXp === undefined ? text : `${text} · ${minXp} XP`;
}
