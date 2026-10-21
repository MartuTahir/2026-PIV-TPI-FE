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
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

export type CatalogRelationType =
  'REQUIRES' | 'RECOMMENDS' | 'BELONGS_TO' | 'PART_OF' | 'RELATED_TO';

export interface N {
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

const DX = 230;
const DY = 160;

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

  readonly materialsOf = (sectionId: string): MaterialChoices =>
    this.store.materialChoicesOf(sectionId);
  protected readonly courseName = injectCourseName(() => this.store.roadmap()?.courseCohortId);
  readonly challengePoolStore = inject(ChallengePoolStore);
  private readonly visits = inject(VisitService);
  readonly sections = this.store.sections;
  readonly zoom = signal(1);
  readonly pan = signal({ x: 0, y: 0 });
  private static readonly MIN_ZOOM = 0.5;
  private static readonly MAX_ZOOM = 4;
  private readonly svgRef = viewChild<ElementRef<SVGSVGElement>>('svg');
  readonly selId = signal('');
  readonly selectedEdgeId = signal<string | null>(null);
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
          ruleSummary,
        });
        nx += DX;
      }
      ux = (u.activities.length ? nx : ux + DX) + DX / 2;
    }
    const kids = ns.filter(n => n.kind === 'section');
    if (kids.length) ns[0].x = (kids[0].x + kids[kids.length - 1].x) / 2;
    return ns;
  });

  readonly groupBounds = computed<SectionGroupBounds[]>(() => {
    const roadmap = this.store.roadmap();
    if (!roadmap) return [];
    const hide = new Set(this.collapsed());
    const ns = this.nodes();
    const bySection = new Map<string, N[]>();
    for (const n of ns) {
      if (n.kind === 'node' && n.sectionId) {
        const list = bySection.get(n.sectionId) ?? [];
        list.push(n);
        bySection.set(n.sectionId, list);
      }
    }

    return roadmap.sections.map(section => {
      const sectionNode = ns.find(n => n.id === section.id);
      const isCollapsed = hide.has(section.id);
      const childNodes = bySection.get(section.id) ?? [];
      const sx = sectionNode ? sectionNode.x : 0;
      const sy = sectionNode ? sectionNode.y : 0;

      if (isCollapsed || childNodes.length === 0) {
        return {
          id: section.id,
          name: section.name,
          x: sx - 100,
          y: sy - 40,
          width: 200,
          height: 80,
          collapsed: isCollapsed,
          nodeCount: section.activities.length,
          biome: section.biome,
        };
      }

      const xs = [sx, ...childNodes.map(c => c.x)];
      const ys = [sy, ...childNodes.map(c => c.y)];
      const minX = Math.min(...xs) - 80;
      const maxX = Math.max(...xs) + 80;
      const minY = Math.min(...ys) - 50;
      const maxY = Math.max(...ys) + 70;

      return {
        id: section.id,
        name: section.name,
        x: minX,
        y: minY,
        width: Math.max(220, maxX - minX),
        height: Math.max(120, maxY - minY),
        collapsed: false,
        nodeCount: section.activities.length,
        biome: section.biome,
      };
    });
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
        });
      }
    };

    for (const u of roadmap.sections) {
      link(
        `tree-${roadmap.courseCohortId}-${u.id}`,
        roadmap.courseCohortId,
        u.id,
        'tree',
        'PART_OF',
      );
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

  removeSelected(): void {
    const s = this.selected();
    if (s?.kind !== 'node' || !s.sectionId) return;
    this.store.removeActivity(s.sectionId, s.id);
    this.selId.set('');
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
    if (sourceId === targetId) return false;
    const all = this.nodes();
    const src = all.find(n => n.id === sourceId);
    const dst = all.find(n => n.id === targetId);
    if (!src || !dst) return false;
    if (src.kind !== 'node' || dst.kind !== 'node') return false;
    const existing = this.store.connections();
    if (existing.some(c => c.nodeOriginId === sourceId && c.nodeDestinationId === targetId)) {
      return false;
    }
    if (this.reaches(targetId, sourceId)) {
      return false;
    }
    return true;
  }

  private reaches(fromId: string, toId: string): boolean {
    if (fromId === toId) return true;
    const visited = new Set<string>();
    const queue = [fromId];
    visited.add(fromId);
    const conns = this.store.connections();
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const c of conns) {
        if (c.nodeOriginId === curr) {
          if (c.nodeDestinationId === toId) return true;
          if (!visited.has(c.nodeDestinationId)) {
            visited.add(c.nodeDestinationId);
            queue.push(c.nodeDestinationId);
          }
        }
      }
    }
    return false;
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
        this.removeSelected();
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
