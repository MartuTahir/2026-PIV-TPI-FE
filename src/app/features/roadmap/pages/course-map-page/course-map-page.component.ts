import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import type {
  Activity,
  IconKey,
  NodeType,
  PrerequisiteMode,
} from '../../data-access/roadmap/roadmap.models';
import { prerequisiteModeOf } from '../../data-access/roadmap/roadmap.models';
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
} from '../../ui/node-creation-wizard/node-creation-wizard.component';
import {
  type RulesChoice,
  RulesWizardComponent,
} from '../../ui/rules-wizard/rules-wizard.component';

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
  iconKey?: IconKey;
  contentId?: string;
}

const DX = 220;
const DY = 150;

const SECTION_COLOR = 'var(--accent-primary)';

const NODE_COLOR: Record<NodeType, string> = {
  theory: 'var(--accent-gold)',
  'theoretical-challenge': 'var(--accent-success)',
  'practical-challenge': 'var(--accent-primary)',
  boss: 'var(--accent-danger)',
  milestone: 'var(--accent-secondary)',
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
    RouterLink,
    EntityEditorDialogComponent,
    RulesWizardComponent,
    NodeCreationWizardComponent,
    GenericBadge,
    GenericButton,
    GenericEmptyState,
    TPipe,
  ],
  template: `
    @if (store.roadmap(); as a) {
      <div class="map-toolbar">
        <ul class="map-legend">
          <li class="legend-item">
            <span class="legend-line legend-tree" aria-hidden="true"></span>
            {{ 'courseMap.legendUnits' | t }}
          </li>
          <li class="legend-item">
            <span class="legend-line legend-prereq" aria-hidden="true"></span>
            {{ 'courseMap.legendPrereq' | t }}
          </li>
          <li class="legend-item">
            <span class="legend-node" aria-hidden="true"></span>
            {{ 'courseMap.legendNode' | t }}
          </li>
        </ul>
        <span class="spacer"></span>
        <generic-button variant="cyan" size="sm" (click)="openAssistant()">
          {{ 'courseBuilder.wizard' | t }}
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
            [attr.aria-label]="'courseMap.mapOf' | t: { name: courseName() || a.name }"
          >
            <g
              [attr.transform]="'translate(' + pan().x + ' ' + pan().y + ') scale(' + zoom() + ')'"
            >
              <defs>
                <marker
                  id="map-edge-arrow"
                  markerWidth="9"
                  markerHeight="9"
                  refX="8"
                  refY="4.5"
                  orient="auto"
                >
                  <path d="M0 0 L9 4.5 L0 9 Z" style="fill: var(--accent-primary)" />
                </marker>
              </defs>
              @for (e of edges(); track e.x1 + '-' + e.y1 + '-' + e.x2 + '-' + e.kind) {
                <line
                  [attr.x1]="e.x1"
                  [attr.y1]="e.y1"
                  [attr.x2]="e.x2"
                  [attr.y2]="e.y2"
                  [attr.marker-end]="e.kind === 'prereq' ? 'url(#map-edge-arrow)' : null"
                  [style.stroke]="
                    e.kind === 'prereq' ? 'var(--accent-primary)' : 'var(--tpi-text-secondary)'
                  "
                  [style.stroke-width]="e.kind === 'prereq' ? '2.5' : '2'"
                  [style.stroke-dasharray]="e.kind === 'prereq' ? null : '6 4'"
                  [style.opacity]="e.kind === 'prereq' ? '1' : '0.6'"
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
                  <circle class="map-node-ring" [attr.r]="n.r" [attr.fill]="n.color" />
                  @if (n.visited) {
                    <circle class="map-node-visited" [attr.r]="n.r + 4" />
                  }
                  <text y="5" text-anchor="middle" font-size="16">{{ emojiFor(n) }}</text>
                  @if (n.passed) {
                    <text [attr.x]="n.r - 6" [attr.y]="-n.r + 2" font-size="13">✅</text>
                  }
                  @if (n.kind === 'section' && isCollapsed(n.id)) {
                    <text class="map-node-count" y="-5" text-anchor="middle" font-size="11">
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
                    <circle class="map-node-selected" [attr.r]="n.r + 6" />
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
              @if (s.kind === 'node') {
                <generic-button variant="cyan" size="sm" (click)="openEdit()">
                  {{ 'courseMap.edit' | t }}
                </generic-button>
                <generic-button variant="magenta" size="sm" (click)="removeSelected()">
                  {{ 'courseMap.delete' | t }}
                </generic-button>
                <generic-button variant="ghost" size="sm" (click)="moveSelected(-1)">
                  {{ 'courseMap.moveUp' | t }}
                </generic-button>
                <generic-button variant="ghost" size="sm" (click)="moveSelected(1)">
                  {{ 'courseMap.moveDown' | t }}
                </generic-button>
                <generic-button variant="cyan" size="sm" class="wide" (click)="openRules(s.id)">
                  {{ 'courseBuilder.rules' | t }}
                </generic-button>
              }

              @if (s.kind === 'section') {
                <p class="side-text wide">{{ 'courseMap.unitInCourses' | t }}</p>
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

      <!-- Unlock rules of the selected node: the same editor as the course content. -->
      @if (rulesNodeId(); as nodeId) {
        <app-rules-wizard
          kind="node"
          [subject]="nodeNameOf(nodeId)"
          [candidates]="nodeCandidates(nodeId)"
          [selected]="savedPrerequisitesOf(nodeId)"
          [mode]="savedModeOf(nodeId)"
          (cancelled)="rulesNodeId.set(null)"
          (completed)="onRulesSave(nodeId, $event)"
        />
      }

      <!-- Editing modal -->
      @if (dlg(); as d) {
        <app-entity-editor-dialog
          kind="node"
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
          [materials]="store.materialChoicesOf(d.sectionId)"
          [challengePool]="challengePoolStore.catalog()"
          (retryMaterials)="store.loadMaterials()"
          (retryChallengePool)="challengePoolStore.reload()"
          (cancelled)="dlg.set(null)"
          (saveResult)="onSave($event)"
        />
      }
      @if (assistantOpen()) {
        <app-node-creation-wizard
          [sections]="store.sections()"
          [challengePool]="challengePoolStore.catalog()"
          [saving]="assistantSaving()"
          (cancelled)="closeAssistant()"
          (retryChallengePool)="challengePoolStore.reload()"
          (completed)="onAssistantSave($event)"
        />
      }
    } @else {
      <generic-empty-state [title]="'courseMap.notFound' | t">
        <generic-button
          action
          variant="cyan"
          size="sm"
          [routerLink]="['/courses', store.courseCohortId(), 'general']"
        >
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
      color: var(--text-primary);
    }
    .map-node-ring {
      stroke: var(--text-primary);
      stroke-width: 2.5;
    }
    .map-node-visited {
      fill: none;
      stroke: var(--accent-success);
      stroke-width: 2;
      stroke-dasharray: 4 3;
    }
    .map-node-count {
      fill: var(--text-primary);
    }
    .map-node-selected {
      fill: none;
      stroke: var(--border-highlight, var(--accent-primary));
      stroke-width: 3;
    }
    .edge {
      fill: none;
    }
    .edge-tree {
      stroke: var(--tpi-text-secondary);
      stroke-width: 2;
      stroke-dasharray: 6 4;
      opacity: 0.6;
    }
    .edge-prereq {
      stroke: var(--tpi-primary);
      stroke-width: 2.5;
    }
    .edge-arrow {
      fill: var(--tpi-primary);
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
      box-shadow: var(--shadow-card);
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
    .map-legend {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.25rem 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .map-legend li {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      color: var(--tpi-text-secondary);
      font-size: 0.8125rem;
    }
    .legend-line {
      width: 1.75rem;
      height: 0;
      border-top: 2px solid var(--tpi-text-secondary);
    }
    .legend-tree {
      border-top-style: dashed;
      opacity: 0.6;
    }
    .legend-prereq {
      border-top: 2.5px solid var(--tpi-primary);
    }
    .legend-node {
      width: 0.75rem;
      height: 0.75rem;
      border-radius: 50%;
      background: var(--accent-secondary);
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
  private readonly coursesService = inject(CoursesService);
  /**
   * Course name from Courses (the roadmap contract only carries the id): the map header and the
   * course node show it instead of the UUID, and fall back to the id until it arrives.
   */
  readonly courseName = toSignal(
    toObservable(this.store.courseCohortId).pipe(
      switchMap(id =>
        id
          ? this.coursesService.getCohortById(id).pipe(
              map(cohort => cohortDisplayName(cohort)),
              catchError(() => of('')),
            )
          : of(''),
      ),
    ),
    { initialValue: '' },
  );
  readonly sections = this.store.sections;
  readonly zoom = signal(1);
  readonly pan = signal({ x: 40, y: 40 });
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
    const ns: N[] = [
      {
        id: roadmap.courseCohortId,
        label: this.courseName() || roadmap.name,
        kind: 'course',
        detail: this.courseName() || roadmap.name,
        color: 'var(--accent-secondary)',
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
    const link = (f: string, t: string, kind: E['kind']): void => {
      const p = byId.get(f);
      const q = byId.get(t);
      if (p && q) es.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y, kind });
    };
    // Containment tree (course → unit → node): dashed. Prerequisites (`connections`): solid with
    // an arrowhead, a cue that does not rely on color (accessibility §1.4).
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
  readonly viewBox = computed(() => {
    const ns = this.nodes();
    if (!ns.length) return '0 0 800 600';
    const xs = ns.map(n => n.x);
    const ys = ns.map(n => n.y);
    const w = Math.max(...xs) - Math.min(...xs) + 480;
    const h = Math.max(...ys) - Math.min(...ys) + 340;
    return `${Math.min(...xs) - 240} -130 ${Math.max(w, 900)} ${Math.max(h, 760)}`;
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
    this.store.updateRules(nodeId, choice.mode, choice.prerequisiteIds, () =>
      this.rulesNodeId.set(null),
    );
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

  savedModeOf(nodeId: string): PrerequisiteMode {
    const node = this.allActivities().find(candidate => candidate.id === nodeId);
    return node ? prerequisiteModeOf(node) : 'AND';
  }

  private allActivities(): Activity[] {
    return this.sections().flatMap(section => section.activities);
  }

  reset(): void {
    this.zoom.set(1);
    this.pan.set({ x: 40, y: 40 });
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
    this.store.editActivity(d.sectionId, nodeId, editedNodeFromEditor(r, current), () =>
      this.dlg.set(null),
    );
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
