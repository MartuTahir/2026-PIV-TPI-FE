import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { I18nPort, TPipe } from '../../../../core/i18n';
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
import { prerequisiteModeOf } from '../../data-access/roadmap/roadmap.models';
import { combinedRuleOf } from '../../domain/rule-tree';
import { nodeRuleCandidates, prerequisitesOf, type RuleCandidate } from '../../domain/unlock-rules';
import type { Biome as EditorBiome } from '../../domain/world-gen/world-types';
import { VisitService } from '../../data-access/roadmap/visit.service';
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
  GenericEmptyState,
  GenericIconButton,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

interface N {
  id: string;
  label: string;
  kind: 'course' | 'section' | 'node';
  detail: string;
  color: string;
  x: number;
  y: number;
  r: number;
  sectionId?: string;
  nodeType?: NodeType;
  url?: string;
  available?: boolean;
  challengeUnavailable?: boolean;
  visited?: boolean;
  passed?: boolean;
}

interface E {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** `tree` is the course→unit→node containment; `prereq` is a node prerequisite (`connections`). */
  kind: 'tree' | 'prereq';
}

/** Node dialog of the map: units are managed in Courses, so it never edits one (T-37.1). */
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

const DX = 220;
const DY = 150;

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
  if (type === 'theory') return 15;
  if (type === 'boss') return 22;
  return 18;
}

function linesFor(s: string, untitled: string): string[] {
  const t = s.trim() || untitled;
  if (t.length <= 16) return [t];
  const words = t.split(/\s+/);
  const l1: string[] = [];
  let len = 0;
  for (const w of words) {
    if (!l1.length || len + 1 + w.length <= 16) {
      l1.push(w);
      len += (l1.length > 1 ? 1 : 0) + w.length;
    } else break;
  }
  const rest = t.slice(l1.join(' ').length).trim();
  if (!rest) return [l1.join(' ')];
  return [l1.join(' '), rest.length > 17 ? rest.slice(0, 16) + '…' : rest];
}

/**
 * Map view of the course editor (`teacher/course/:id/map`): the roadmap of the open course drawn
 * as a tree (course, units, nodes and prerequisites) on the `RoadmapStore` the editor page opened.
 * Nodes are edited, moved and given rules from the side panel; units are managed in Courses, so
 * here they can only be selected and collapsed (HU-37, T-37.1).
 */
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
    GenericEmptyState,
    GenericIconButton,
    GenericSpinner,
    TPipe,
  ],
  templateUrl: './course-map-page.component.html',
  styleUrl: './course-map-page.component.css',
})
export class CourseMapPageComponent {
  protected readonly kindLabel = ENTITY_KIND_LABEL;
  private readonly i18n = inject(I18nPort);
  readonly store = inject(RoadmapStore);

  /** Files and links of a unit, read from Courses: a reading node links to one of them. */
  readonly materialsOf = (sectionId: string): MaterialChoices =>
    this.store.materialChoicesOf(sectionId);
  /** Name of the course for the root node, from Courses (the roadmap only carries the id). */
  protected readonly courseName = injectCourseName(() => this.store.roadmap()?.courseCohortId);
  /** Motor challenge pool (HU-47) read for the node dialog. */
  readonly challengePoolStore = inject(ChallengePoolStore);
  private readonly visits = inject(VisitService);
  readonly sections = this.store.sections;
  readonly zoom = signal(1);
  readonly pan = signal({ x: 0, y: 0 });
  /** Zoom limits: `1` is the whole graph fitting the canvas, `4` the closest the map goes. */
  private static readonly MIN_ZOOM = 1;
  private static readonly MAX_ZOOM = 4;
  private readonly svgRef = viewChild<ElementRef<SVGSVGElement>>('svg');
  readonly selId = signal('');
  readonly collapsed = signal<string[]>([]);
  /** Nodes visited and passed in the open course, as the role switch left them in this browser. */
  readonly visitedIds = computed(() => {
    const id = this.store.courseCohortId();
    return id ? this.visits.list(id) : [];
  });
  readonly passedIds = computed(() => {
    const id = this.store.courseCohortId();
    return id ? this.visits.passed(id) : [];
  });
  readonly dlg = signal<Dlg | null>(null);
  lines = (s: string): string[] => linesFor(s, this.i18n.t('courseMap.untitled'));
  private dragging = false;
  private last = { x: 0, y: 0 };

  sectionColor(): string {
    return SECTION_COLOR;
  }

  readonly nodes = computed<N[]>(() => {
    const roadmap = this.store.roadmap();
    if (!roadmap) return [];
    this.i18n.lang();
    const done = new Set(this.visitedIds());
    const passed = new Set(this.passedIds());
    void this.collapsed();
    const hide = new Set(this.collapsed());
    // Blank while Courses answers (the title above shows a placeholder); a fallback only if it fails.
    const name = this.courseName();
    const courseName = name === undefined ? '' : name || this.i18n.t('courseEditor.newCourse');
    const ns: N[] = [
      {
        id: roadmap.courseCohortId,
        label: courseName,
        kind: 'course',
        detail: courseName,
        color: '#8b5cf6',
        x: 0,
        y: 0,
        r: 34,
      },
    ];
    let ux = 0;
    for (const u of roadmap.sections) {
      const uNode: N = {
        id: u.id,
        label: u.name,
        kind: 'section',
        detail: u.name,
        color: SECTION_COLOR,
        x: ux,
        y: DY * 1.4,
        r: 26,
      };
      ns.push(uNode);
      if (hide.has(u.id)) {
        ux += DX * 1.5;
        continue;
      }
      const leafCount = Math.max(1, u.activities.length);
      let nx = ux - ((leafCount - 1) * DX) / 2;
      for (const a of u.activities) {
        ns.push({
          id: a.id,
          label: a.name,
          kind: 'node',
          detail: nodeDetail(this.i18n, a),
          color: NODE_COLOR[a.type],
          x: nx,
          y: DY * 2.8,
          r: nodeRadius(a.type),
          sectionId: u.id,
          nodeType: a.type,
          url: a.resourceUrl,
          available: a.available ?? true,
          challengeUnavailable: a.challengeUnavailable ?? false,
          visited: done.has(a.id),
          passed: passed.has(a.id),
        });
        nx += DX;
      }
      ux = (u.activities.length ? nx : ux + DX) + DX / 2;
    }
    const kids = ns.filter(n => n.kind === 'section');
    if (kids.length) ns[0].x = (kids[0].x + kids[kids.length - 1].x) / 2;
    return ns;
  });

  readonly edges = computed<E[]>(() => {
    const roadmap = this.store.roadmap();
    if (!roadmap) return [];
    const byId = new Map(this.nodes().map(n => [n.id, n]));
    const es: E[] = [];
    const link = (f: string, t: string, kind: E['kind']): void => {
      const p = byId.get(f);
      const q = byId.get(t);
      if (p && q) es.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y, kind });
    };
    for (const u of roadmap.sections) {
      link(roadmap.courseCohortId, u.id, 'tree');
      for (const a of u.activities) link(u.id, a.id, 'tree');
    }
    for (const c of roadmap.connections) link(c.nodeOriginId, c.nodeDestinationId, 'prereq');
    return es;
  });

  readonly selected = computed(() => this.nodes().find(n => n.id === this.selId()) ?? null);
  /** Roadmap node behind the selection, when a node (not a section or the course) is selected. */
  readonly selectedActivity = computed<Activity | null>(() => {
    const s = this.selected();
    if (s?.kind !== 'node' || !s.sectionId) return null;
    return this.store.sectionById(s.sectionId)?.activities.find(a => a.id === s.id) ?? null;
  });
  /** Node whose unlock rules are open (HU-13), or null. */
  readonly rulesNodeId = signal<string | null>(null);
  readonly allCollapsed = computed(() => {
    const sections = this.store.sections();
    return !!sections.length && sections.every(u => this.collapsed().includes(u.id));
  });
  /** Frame that contains the whole graph, in SVG units; `zoom = 1` draws it fitting the canvas. */
  readonly frame = computed(() => {
    const ns = this.nodes();
    if (!ns.length) return { minX: 0, minY: 0, w: 900, h: 760 };
    const xs = ns.map(n => n.x);
    const ys = ns.map(n => n.y);
    const minX = Math.min(...xs) - 240;
    const minY = Math.min(...ys) - 170;
    const w = Math.max(Math.max(...xs) - Math.min(...xs) + 480, 900);
    const h = Math.max(Math.max(...ys) - Math.min(...ys) + 340, 760);
    return { minX, minY, w, h };
  });
  readonly viewBox = computed(() => {
    const f = this.frame();
    return `${f.minX} ${f.minY} ${f.w} ${f.h}`;
  });

  emojiFor(n: Pick<N, 'kind' | 'nodeType'>): string {
    if (n.kind === 'course') return '🏰';
    if (n.kind === 'section') return '🌍';
    return NODE_EMOJI[n.nodeType ?? 'theory'];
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

  onDbl(n: N): void {
    if (n.kind === 'section') this.toggleCollapse(n.id);
  }

  select(id: string): void {
    this.selId.set(id);
  }

  /** Opens the unlock rules of a node: the same editor as the course content. */
  openRules(nodeId: string): void {
    this.rulesNodeId.set(nodeId);
  }

  /** Saves the rules; the map redraws its edges from the store. On error the editor stays open. */
  onRulesSave(nodeId: string, choice: RulesChoice): void {
    this.store.saveRules(nodeId, choice, () => this.rulesNodeId.set(null));
  }

  /** Name of a node, for the title of its rules. */
  nodeNameOf(nodeId: string): string {
    return this.allActivities().find(node => node.id === nodeId)?.name ?? '';
  }

  /** What the rule of a node can require: the nodes above it in its unit. */
  nodeCandidates(nodeId: string): RuleCandidate[] {
    return nodeRuleCandidates(this.sections(), this.store.connections(), nodeId);
  }

  savedPrerequisitesOf(nodeId: string): string[] {
    return prerequisitesOf(this.store.connections(), nodeId);
  }

  /** The saved rule of a node when it has groups; a flat rule is read from the edges instead. */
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
    this.zoom.set(CourseMapPageComponent.MIN_ZOOM);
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

  /** Node assistant of the map toolbar: the unit is chosen in its stepper, outside the units. */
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

  /** Saves the unit (section) the assistant asked for, then its prerequisites; closes on success. */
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

  /** Opens the dialog of the selected node; units and the course have nothing to edit here. */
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

  /** Saves the node dialog; it only closes once the store confirms, so an error keeps the input. */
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
    // Availability travels on its own endpoint (PATCH /nodes/{id}/availability), chained after the
    // edit like in the course nodes list: the node PUT does not carry it (T-32.2).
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

  removeSelected(): void {
    const s = this.selected();
    if (s?.kind !== 'node' || !s.sectionId) return;
    this.store.removeActivity(s.sectionId, s.id);
    this.selId.set('');
  }

  moveSelected(dir: -1 | 1): void {
    const s = this.selected();
    if (s?.kind !== 'node' || !s.sectionId) return;
    this.store.moveActivity(s.sectionId, s.id, dir === -1 ? 'up' : 'down');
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
    // `pan` lives in SVG (viewBox) units, so the pointer delta is converted to keep the drag 1:1.
    const p = this.pan();
    const k = this.viewBoxPerScreenPixel();
    this.pan.set({ x: p.x + dx * k, y: p.y + dy * k });
  }

  endPan(): void {
    this.dragging = false;
  }

  onWheel(e: WheelEvent): void {
    e.preventDefault();
    // A gentle, pointer-centred zoom: the point under the cursor stays put.
    this.zoomTowards(Math.exp(-e.deltaY * 0.0012), e.clientX, e.clientY);
  }

  zoomIn(): void {
    this.zoomTowards(1.25);
  }

  zoomOut(): void {
    this.zoomTowards(1 / 1.25);
  }

  /** Applies a zoom step, clamped to the fit..closest range, keeping a screen point fixed. */
  private zoomTowards(factor: number, screenX?: number, screenY?: number): void {
    const current = this.zoom();
    const next = Math.min(
      CourseMapPageComponent.MAX_ZOOM,
      Math.max(CourseMapPageComponent.MIN_ZOOM, current * factor),
    );
    if (next === current) return;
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
      this.pan.set({
        x: anchor.x - (anchor.x - p.x) * ratio,
        y: anchor.y - (anchor.y - p.y) * ratio,
      });
    }
    this.zoom.set(next);
  }

  /** SVG (viewBox) units the pointer travels per screen pixel, so panning matches the cursor. */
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
