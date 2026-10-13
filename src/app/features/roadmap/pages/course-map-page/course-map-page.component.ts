import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import type {
  Activity,
  IconKey,
  NodeType,
  Section,
} from '../../data-access/roadmap/roadmap.models';
import type { Biome as EditorBiome } from '../../domain/world-gen/world-types';
import { VisitService } from '../../data-access/roadmap/visit.service';
import {
  EntityEditorDialogComponent,
  type EditorKind,
  type EditorResult,
} from '../../ui/entity-editor-dialog/entity-editor-dialog.component';
import {
  editedNodeFromEditor,
  newNodeFromEditor,
  toEditorBiome,
  toRoadmapBiome,
} from '../../ui/entity-editor-dialog/editor-mappers';
import { ENTITY_KIND_LABEL, NODE_TYPE_LABEL } from '../../ui/labels';
import { RoleSwitchComponent } from '../../ui/role-switch/role-switch.component';
import {
  UnlockRulesFormComponent,
  type UnlockRulesChange,
} from '../../ui/unlock-rules-form/unlock-rules-form.component';

import { GenericBadge, GenericButton, GenericEmptyState } from '@2026-p4-fe/ui';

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
  visited?: boolean;
  passed?: boolean;
}

interface E {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface Dlg {
  isNew: boolean;
  kind: EditorKind;
  sectionId?: string;
  nodeId?: string;
  heading: string;
  title: string;
  description: string;
  biome: EditorBiome;
  nodeType: NodeType;
  url: string;
  challengeId?: string;
  isMandatory?: boolean;
  iconKey?: IconKey;
  contentId?: string;
}

const DX = 220;
const DY = 150;

const SECTION_COLOR = '#6366f1';

const NODE_COLOR: Record<NodeType, string> = {
  theory: '#f59e0b',
  'theoretical-challenge': '#22c55e',
  'practical-challenge': '#0ea5e9',
  boss: '#ef4444',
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

/** Text for a rejected rules save: 403 has its own message, the rest carries the server's. */
function rulesErrorMessage(i18n: I18nPort, err: unknown): string {
  const status = (err as { status?: unknown } | null)?.status;
  if (status === 403) return i18n.t('courseMap.rulesForbidden');
  if (err instanceof Error && err.message) return err.message;
  return i18n.t('courseMap.rulesFailed');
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
    RouterLink,
    EntityEditorDialogComponent,
    RoleSwitchComponent,
    UnlockRulesFormComponent,
    GenericBadge,
    GenericButton,
    GenericEmptyState,
    TPipe,
  ],
  template: `
    @if (store.roadmap(); as a) {
      <!-- Top bar -->
      <div class="map-toolbar">
        <generic-button
          variant="ghost"
          size="sm"
          [routerLink]="['/roadmap/teacher/build', a.courseCohortId]"
        >
          {{ 'courseMap.back' | t }}
        </generic-button>
        <span class="dim-40">|</span>
        <generic-badge tone="neutral" size="sm">🏰 {{ a.name }}</generic-badge>
        <generic-badge tone="neutral" size="sm">🌍 {{ counts().sections }}</generic-badge>
        <generic-badge tone="neutral" size="sm">🎯 {{ counts().nodes }}</generic-badge>
        <generic-badge tone="neutral" size="sm">🔗 {{ counts().edges }}</generic-badge>
        <span class="spacer"></span>
        <app-role-switch />
        <generic-button variant="cyan" size="sm" (click)="openNewSection()">
          {{ 'courseMap.unit' | t }}
        </generic-button>
        <generic-button variant="ghost" size="sm" (click)="toggleAll()">
          {{ (allCollapsed() ? 'courseMap.expandAll' : 'courseMap.collapseAll') | t }}
        </generic-button>
      </div>

      <div class="map-body">
        <!-- Interactive SVG canvas -->
        <div
          #wrap
          class="map-canvas"
          tabindex="-1"
          (pointerdown)="startPan($event)"
          (pointermove)="doPan($event)"
          (pointerup)="endPan()"
          (pointerleave)="endPan()"
          (wheel)="onWheel($event)"
          (keydown.escape)="select('')"
        >
          <svg
            id="map"
            [attr.viewBox]="viewBox()"
            class="map-svg"
            role="img"
            [attr.aria-label]="'courseMap.mapOf' | t: { name: a.name }"
          >
            <g
              [attr.transform]="'translate(' + pan().x + ' ' + pan().y + ') scale(' + zoom() + ')'"
            >
              @for (e of edges(); track e.x1 + '-' + e.y1 + '-' + e.x2) {
                <line
                  [attr.x1]="e.x1"
                  [attr.y1]="e.y1"
                  [attr.x2]="e.x2"
                  [attr.y2]="e.y2"
                  stroke="#6b7280"
                  stroke-width="2"
                  stroke-dasharray="6 4"
                  opacity="0.6"
                />
              }
              @for (n of nodes(); track n.id) {
                <g
                  [attr.transform]="'translate(' + n.x + ' ' + n.y + ')'"
                  (click)="select(n.id)"
                  (dblclick)="onDbl(n)"
                  (keydown.enter)="select(n.id)"
                  tabindex="0"
                  role="button"
                  [attr.aria-label]="n.label"
                  class="map-node-hit"
                >
                  <title>{{ n.label }} · {{ kindLabel[n.kind] | t }}</title>
                  <circle
                    [attr.r]="n.r"
                    [attr.fill]="n.color"
                    stroke="#ffffff"
                    stroke-width="2.5"
                  />
                  @if (n.visited) {
                    <circle
                      [attr.r]="n.r + 4"
                      fill="none"
                      stroke="#22c55e"
                      stroke-width="2"
                      stroke-dasharray="4 3"
                    />
                  }
                  <text y="5" text-anchor="middle" font-size="16">{{ emojiFor(n) }}</text>
                  @if (n.passed) {
                    <text [attr.x]="n.r - 6" [attr.y]="-n.r + 2" font-size="13">✅</text>
                  }
                  @if (n.kind === 'section' && isCollapsed(n.id)) {
                    <text y="-5" text-anchor="middle" font-size="11" fill="#fff">
                      ＋{{ hiddenCount(n.id) }}
                    </text>
                  }
                  @for (ln of lines(n.label); track $index) {
                    <text
                      [attr.y]="n.r + 16 + $index * 14"
                      text-anchor="middle"
                      font-size="11"
                      class="map-node-label"
                    >
                      {{ ln }}
                    </text>
                  }
                  @if (selected()?.id === n.id) {
                    <circle [attr.r]="n.r + 6" fill="none" stroke="#38bdf8" stroke-width="3" />
                  }
                </g>
              }
            </g>
          </svg>

          <!-- Zoom and Export controls -->
          <div class="map-zoom">
            <button
              (click)="zoom.set(zoom() * 1.2)"
              class="icon-btn"
              [attr.aria-label]="'courseMap.zoomIn' | t"
            >
              +
            </button>
            <button
              (click)="zoom.set(zoom() / 1.2)"
              class="icon-btn"
              [attr.aria-label]="'courseMap.zoomOut' | t"
            >
              −
            </button>
            <generic-button variant="ghost" size="sm" (click)="reset()">
              {{ 'courseMap.reset' | t }}
            </generic-button>
            <generic-button variant="ghost" size="sm" (click)="exportSvg()">SVG</generic-button>
            <generic-button variant="ghost" size="sm" (click)="exportPng()">PNG</generic-button>
          </div>
        </div>

        <!-- Side Detail and Editing Panel -->
        <aside class="map-side" aria-live="polite">
          @if (selected(); as s) {
            <div class="side-head">
              <generic-badge tone="neutral" appearance="outline" size="sm">
                {{ kindLabel[s.kind] | t }}
              </generic-badge>
              <generic-button variant="ghost" size="sm" (click)="select('')">✕</generic-button>
            </div>

            <h2 class="side-title title-font">{{ emojiFor(s) }} {{ s.label }}</h2>
            @if (s.kind === 'node' && s.available === false) {
              <generic-badge tone="gold" appearance="outline" size="sm">
                {{ 'courseMap.unavailable' | t }}
              </generic-badge>
            }
            <p class="side-text">{{ s.detail }}</p>

            @if (s.kind === 'section') {
              <div class="side-box">
                <p>{{ 'courseMap.nodesCount' | t: { n: countsFor(s.id).nodes } }}</p>
                <p>{{ 'courseMap.visitedCount' | t: { n: countsFor(s.id).done } }}</p>
              </div>
            }

            @if (s.kind === 'node' && s.url) {
              <a [href]="s.url" target="_blank" rel="noopener" class="side-link">↗ {{ s.url }}</a>
            }

            <div class="side-actions">
              <generic-button variant="cyan" size="sm" (click)="openEdit()">
                {{ 'courseMap.edit' | t }}
              </generic-button>
              <generic-button variant="magenta" size="sm" (click)="removeSelected()">
                {{ 'courseMap.delete' | t }}
              </generic-button>

              @if (s.kind === 'section' || s.kind === 'node') {
                <generic-button variant="ghost" size="sm" (click)="moveSelected(-1)">
                  {{ 'courseMap.moveUp' | t }}
                </generic-button>
                <generic-button variant="ghost" size="sm" (click)="moveSelected(1)">
                  {{ 'courseMap.moveDown' | t }}
                </generic-button>
              }

              @if (s.kind === 'section') {
                <generic-button variant="gold" size="sm" class="wide" (click)="openNewNode(s.id)">
                  {{ 'courseMap.newNodeHere' | t }}
                </generic-button>
                <generic-button
                  variant="ghost"
                  size="sm"
                  class="wide"
                  (click)="toggleCollapse(s.id)"
                >
                  {{
                    (isCollapsed(s.id) ? 'courseMap.expandBranch' : 'courseMap.collapseBranch') | t
                  }}
                </generic-button>
              }
            </div>

            @if (selectedActivity(); as activity) {
              <app-unlock-rules-form
                [node]="activity"
                [sections]="sections()"
                [connections]="store.connections()"
                [error]="rulesError()"
                [saving]="savingRules()"
                (saved)="saveRules(activity.id, $event)"
              />
            }
          } @else {
            <h2 class="side-heading title-font">{{ 'courseMap.mapView' | t }}</h2>
            <p class="side-text">{{ 'courseMap.mapHint' | t }}</p>
            <p class="side-count">
              {{ 'courseMap.summary' | t: { nodes: nodes().length, edges: edges().length } }}
            </p>

            <div class="unit-list">
              @for (u of sections(); track u.id) {
                <button (click)="select(u.id)" class="unit-item">
                  <span class="unit-dot" [style.background]="sectionColor()"></span>
                  <span class="unit-name">{{ u.name }}</span>
                  <span class="unit-count">{{ countsFor(u.id).nodes }}🎯</span>
                </button>
              }
            </div>
          }
        </aside>
      </div>

      <!-- Editing modal -->
      @if (dlg(); as d) {
        <app-entity-editor-dialog
          [kind]="d.kind"
          [heading]="d.heading | t"
          [initialTitle]="d.title"
          [initialDescription]="d.description"
          [initialBiome]="d.biome"
          [initialNodeType]="d.nodeType"
          [initialUrl]="d.url"
          [initialChallengeId]="d.challengeId ?? ''"
          [initialIsMandatory]="d.isMandatory ?? true"
          [initialIconKey]="d.iconKey"
          [initialContentId]="d.contentId"
          [materials]="store.materialChoicesOf(d.sectionId ?? '')"
          [challengePool]="challengePoolStore.catalog()"
          (retryMaterials)="store.loadMaterials()"
          (retryChallengePool)="challengePoolStore.reload()"
          (cancelled)="dlg.set(null)"
          (saveResult)="onSave($event)"
        />
      }
    } @else {
      <generic-empty-state [title]="'courseMap.notFound' | t">
        <generic-button action variant="cyan" size="sm" routerLink="/roadmap/teacher">
          {{ 'courseMap.toList' | t }}
        </generic-button>
      </generic-empty-state>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .map-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 0.75rem;
      padding: 0.5rem 1rem;
      border-bottom: 1px solid var(--border-subtle);
      background: var(--bg-surface-alt);
      font-size: 0.75rem;
    }
    .dim-40 {
      opacity: 0.4;
    }
    .spacer {
      flex: 1;
    }
    .map-body {
      display: flex;
      flex-direction: column;
      height: calc(100vh - var(--roadmap-navbar-h) - 49px);
      overflow: hidden;
    }
    .map-canvas {
      position: relative;
      flex: 1;
      min-height: 0;
      overflow: hidden;
      background: var(--bg-surface-alt);
      touch-action: none;
      user-select: none;
    }
    .map-svg {
      width: 100%;
      height: 100%;
    }
    .map-node-hit {
      cursor: pointer;
    }
    .map-node-label {
      fill: var(--text-primary);
      font-weight: 700;
    }
    .map-zoom {
      position: absolute;
      bottom: 1rem;
      left: 1rem;
      display: flex;
      gap: 0.375rem;
      padding: 0.375rem;
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface);
      border-radius: 0.5rem;
      box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.2);
    }
    .icon-btn {
      padding: 0.125rem 0.5rem;
      border: 0;
      border-radius: 0.25rem;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    .icon-btn:hover {
      background: var(--bg-surface-alt);
    }
    .map-side {
      width: 100%;
      padding: 1rem;
      overflow-y: auto;
      border-top: 1px solid var(--border-subtle);
      background: var(--bg-surface);
    }
    .side-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .side-title {
      margin-top: 0.5rem;
      font-size: 1rem;
      font-weight: 700;
      color: var(--accent-primary);
      overflow-wrap: anywhere;
    }
    .side-text {
      margin-top: 0.25rem;
      font-size: 0.75rem;
      opacity: 0.7;
    }
    .side-box {
      margin-top: 0.75rem;
      padding: 0.5rem;
      border-radius: 0.25rem;
      background: var(--bg-surface-alt);
      font-size: 0.75rem;
    }
    .side-link {
      display: block;
      margin-top: 0.5rem;
      overflow: hidden;
      font-size: 0.75rem;
      color: var(--accent-primary);
      text-decoration: underline;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .side-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.5rem;
      margin-top: 1rem;
      font-size: 0.75rem;
    }
    .wide {
      grid-column: span 2;
    }
    .side-heading {
      font-size: 0.875rem;
      font-weight: 700;
      color: var(--accent-primary);
    }
    .side-count {
      margin-top: 0.75rem;
      font-size: 0.75rem;
      opacity: 0.6;
    }
    .unit-list {
      display: grid;
      gap: 0.375rem;
      margin-top: 1rem;
    }
    .unit-item {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem;
      border: 1px solid var(--border-subtle);
      border-radius: 0.25rem;
      background: transparent;
      font-size: 0.75rem;
      text-align: left;
      color: inherit;
      cursor: pointer;
      transition: background 0.15s;
    }
    .unit-item:hover {
      background: var(--bg-surface-alt);
    }
    .unit-dot {
      flex-shrink: 0;
      width: 0.625rem;
      height: 0.625rem;
      border-radius: 50%;
    }
    .unit-name {
      flex: 1;
      overflow: hidden;
      font-weight: 500;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .unit-count {
      font-size: 0.75rem;
      opacity: 0.6;
    }
    @media (min-width: 768px) {
      .map-body {
        flex-direction: row;
      }
      .map-side {
        width: 20rem;
        border-top: 0;
        border-left: 1px solid var(--border-subtle);
      }
    }
  `,
})
export class CourseMapPageComponent {
  protected readonly kindLabel = ENTITY_KIND_LABEL;
  private readonly i18n = inject(I18nPort);
  readonly store = inject(RoadmapStore);
  /** Motor challenge pool (HU-47) read for the node dialog. */
  readonly challengePoolStore = inject(ChallengePoolStore);
  private readonly visits = inject(VisitService);
  readonly sections = this.store.sections;
  readonly zoom = signal(1);
  readonly pan = signal({ x: 40, y: 40 });
  readonly selId = signal('');
  readonly collapsed = signal<string[]>([]);
  readonly visitedIds = signal<string[]>([]);
  readonly passedIds = signal<string[]>([]);
  readonly dlg = signal<Dlg | null>(null);
  lines = (s: string): string[] => linesFor(s, this.i18n.t('courseMap.untitled'));
  private dragging = false;
  private last = { x: 0, y: 0 };

  readonly counts = computed(() => {
    const sections = this.store.sections();
    return {
      sections: sections.length,
      nodes: sections.reduce((n: number, s: Section) => n + s.activities.length, 0),
      edges: this.store.connections().length,
    };
  });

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
    const ns: N[] = [
      {
        id: roadmap.courseCohortId,
        label: roadmap.name,
        kind: 'course',
        detail: roadmap.name,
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
    const link = (f: string, t: string): void => {
      const p = byId.get(f);
      const q = byId.get(t);
      if (p && q) es.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y });
    };
    for (const u of roadmap.sections) {
      link(roadmap.courseCohortId, u.id);
      for (const a of u.activities) link(u.id, a.id);
    }
    for (const c of roadmap.connections) link(c.nodeOriginId, c.nodeDestinationId);
    return es;
  });

  readonly selected = computed(() => this.nodes().find(n => n.id === this.selId()) ?? null);
  /** Roadmap node behind the selection, when a node (not a section or the course) is selected. */
  readonly selectedActivity = computed<Activity | null>(() => {
    const s = this.selected();
    if (s?.kind !== 'node' || !s.sectionId) return null;
    return this.store.sectionById(s.sectionId)?.activities.find(a => a.id === s.id) ?? null;
  });
  /** Unlock rules form (HU-13): last rejected save and in-flight flag. */
  readonly rulesError = signal<string | null>(null);
  readonly savingRules = signal(false);
  readonly allCollapsed = computed(() => {
    const sections = this.store.sections();
    return !!sections.length && sections.every(u => this.collapsed().includes(u.id));
  });
  readonly viewBox = computed(() => {
    const ns = this.nodes();
    if (!ns.length) return '0 0 800 600';
    const xs = ns.map(n => n.x);
    const ys = ns.map(n => n.y);
    const w = Math.max(...xs) - Math.min(...xs) + 480;
    const h = Math.max(...ys) - Math.min(...ys) + 340;
    return `${Math.min(...xs) - 240} -130 ${Math.max(w, 900)} ${Math.max(h, 760)}`;
  });

  /** Units as Courses pairs them (id and name): the materials are read again when they change. */
  private readonly unitsKey = computed(() =>
    this.store
      .sections()
      .map(section => `${section.id}:${section.name}`)
      .join('|'),
  );

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
    this.store.open(id);
    this.refreshProgress();
    // Courses files the reading nodes can link (HU-04, T-04.3), for the node dialog.
    effect(() => {
      if (this.unitsKey()) untracked(() => this.store.loadMaterials());
    });
  }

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
    this.rulesError.set(null);
  }

  /** Saves the unlock rules of a node (HU-13); the map redraws its edges from the store. */
  saveRules(nodeId: string, change: UnlockRulesChange): void {
    this.savingRules.set(true);
    this.rulesError.set(null);
    this.store.updateRules(
      nodeId,
      change.mode,
      change.prerequisiteNodeIds,
      () => this.savingRules.set(false),
      err => {
        this.savingRules.set(false);
        this.rulesError.set(rulesErrorMessage(this.i18n, err));
      },
    );
  }

  reset(): void {
    this.zoom.set(1);
    this.pan.set({ x: 40, y: 40 });
  }

  openNewSection(): void {
    this.dlg.set({
      isNew: true,
      kind: 'section',
      heading: 'courseMap.newUnit',
      title: '',
      description: '',
      biome: 'meadow',
      nodeType: 'theory',
      url: '',
    });
  }

  openNewNode(sectionId: string): void {
    this.dlg.set({
      isNew: true,
      kind: 'node',
      sectionId,
      heading: 'courseMap.newNode',
      title: '',
      description: '',
      biome: 'meadow',
      nodeType: 'theory',
      url: '',
    });
  }

  openEdit(): void {
    const s = this.selected();
    if (!s) return;
    if (s.kind === 'course') return;
    if (s.kind === 'section') {
      const u = this.store.sectionById(s.id);
      if (!u) return;
      this.dlg.set({
        isNew: false,
        kind: 'section',
        sectionId: u.id,
        heading: 'courseMap.editUnit',
        title: u.name,
        description: '',
        biome: toEditorBiome(u.biome),
        nodeType: 'theory',
        url: '',
      });
    } else if (s.kind === 'node' && s.sectionId) {
      const a = this.store.sectionById(s.sectionId)?.activities.find(x => x.id === s.id);
      if (!a) return;
      this.dlg.set({
        isNew: false,
        kind: 'node',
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
      });
    }
  }

  onSave(r: EditorResult): void {
    const d = this.dlg();
    if (!d) return;
    if (d.isNew) {
      if (!r.title.trim()) return;
      if (d.kind === 'section') {
        this.store.addSection(
          { name: r.title.trim(), xpThreshold: 0, biome: toRoadmapBiome(r.biome ?? 'meadow') },
          () => {
            const all = this.store.sections();
            const u = all[all.length - 1];
            if (u) this.selId.set(u.id);
          },
        );
      } else if (d.kind === 'node' && d.sectionId) {
        this.store.addActivity(d.sectionId, newNodeFromEditor(r), () => {
          const activities = this.store.sectionById(d.sectionId ?? '')?.activities ?? [];
          const a = activities[activities.length - 1];
          if (a) this.selId.set(a.id);
        });
      }
    } else {
      if (d.kind === 'section' && d.sectionId) {
        const current = this.store.sectionById(d.sectionId);
        if (!current) return;
        this.store.editSection(
          d.sectionId,
          {
            name: r.title.trim() || current.name,
            xpThreshold: current.xpThreshold,
            biome: toRoadmapBiome(r.biome ?? 'meadow'),
          },
          () => this.dlg.set(null),
        );
        return;
      }
      if (d.kind === 'node' && d.sectionId && d.nodeId) {
        const current = this.store
          .sectionById(d.sectionId)
          ?.activities.find(x => x.id === d.nodeId);
        if (!current) return;
        this.store.editActivity(d.sectionId, d.nodeId, editedNodeFromEditor(r, current), () =>
          this.dlg.set(null),
        );
        return;
      }
    }
    this.dlg.set(null);
  }

  removeSelected(): void {
    const s = this.selected();
    if (!s || s.kind === 'course') return;
    if (s.kind === 'section') this.store.removeSection(s.id);
    else if (s.kind === 'node' && s.sectionId) this.store.removeActivity(s.sectionId, s.id);
    this.selId.set('');
  }

  moveSelected(dir: -1 | 1): void {
    const s = this.selected();
    if (!s) return;
    if (s.kind === 'section') this.store.moveSection(s.id, dir === -1 ? 'up' : 'down');
    else if (s.kind === 'node' && s.sectionId)
      this.store.moveActivity(s.sectionId, s.id, dir === -1 ? 'up' : 'down');
  }

  private refreshProgress(): void {
    const id = this.store.courseCohortId();
    if (!id) return;
    this.visitedIds.set(this.visits.list(id));
    this.passedIds.set(this.visits.passed(id));
  }

  startPan(e: PointerEvent): void {
    this.dragging = true;
    this.last = { x: e.clientX, y: e.clientY };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  doPan(e: PointerEvent): void {
    if (!this.dragging) return;
    const p = this.pan();
    this.pan.set({ x: p.x + (e.clientX - this.last.x), y: p.y + (e.clientY - this.last.y) });
    this.last = { x: e.clientX, y: e.clientY };
  }

  endPan(): void {
    this.dragging = false;
  }

  onWheel(e: WheelEvent): void {
    e.preventDefault();
    this.zoom.set(Math.min(3, Math.max(0.3, this.zoom() * (e.deltaY < 0 ? 1.1 : 0.9))));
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
