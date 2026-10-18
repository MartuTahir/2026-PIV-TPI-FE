import { DOCUMENT } from '@angular/common';
import { HttpContext } from '@angular/common/http';
import {
  ApplicationRef,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  Injector,
  input,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChild,
  ViewContainerRef,
} from '@angular/core';
import { DomPortalOutlet, TemplatePortal } from '@angular/cdk/portal';

import {
  GenericBadge,
  GenericButton,
  GenericIcon,
  type GenericIconName,
  GenericModal,
  GenericSelect,
  type GenericSelectOption,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import type {
  Activity,
  Difficulty,
  IconKey,
  LivesPolicy,
  NewActivity,
  NodeType,
  PrerequisiteMode,
  RuleGroup,
} from '../../data-access/roadmap/roadmap.models';
import { prerequisiteModeOf, XP_BY_DIFFICULTY } from '../../data-access/roadmap/roadmap.models';
import { combinedRuleOf, describeRuleTree } from '../../domain/rule-tree';
import {
  nodeRuleCandidates,
  prerequisitesOf,
  type RuleCandidate,
  unitRuleCandidates,
} from '../../domain/unlock-rules';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import type { Biome as EditorBiome } from '../../domain/world-gen/world-types';
import {
  editedNodeFromEditor,
  newNodeFromEditor,
} from '../../ui/entity-editor-dialog/editor-mappers';
import {
  EntityEditorDialogComponent,
  type EditorResult,
} from '../../ui/entity-editor-dialog/entity-editor-dialog.component';
import type { Biome } from '../../data-access/roadmap/biomes';
import { BIOME_LABEL, DIFFICULTY_LABEL, NODE_TYPE_LABEL } from '../../ui/labels';
import {
  NodeCreationWizardComponent,
  type NodeWizardResult,
  type SectionWizardResult,
} from '../../ui/node-creation-wizard/node-creation-wizard.component';
import {
  describeRule,
  type RulesChoice,
  RulesWizardComponent,
} from '../../ui/rules-wizard/rules-wizard.component';
import type { SectionResource } from './section-resource';

interface Editing {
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
  livesPolicy?: LivesPolicy;
  available?: boolean;
  iconKey?: IconKey;
  contentId?: string;
  difficulty?: Difficulty;
}

/**
 * One row of the list: a roadmap node (with the resource it reads, if any) or a resource of the
 * section that has no node yet. Both look and act the same; the node of a resource is created the
 * first time it is edited or given rules.
 */
type NodeRow =
  | { readonly kind: 'node'; readonly node: Activity; readonly resource?: SectionResource }
  | { readonly kind: 'resource'; readonly resource: SectionResource };

/** Page size of the fallback catalogue read; the Motor caps `size` at 100. */
const CATALOG_PAGE_SIZE = 100;

const NODE_ICON: Record<NodeType, GenericIconName> = {
  theory: 'book',
  'theoretical-challenge': 'quiz',
  'practical-challenge': 'swords',
  boss: 'trophy',
  milestone: 'star',
};

/**
 * Nodes of one Courses section, edited where the section lives (the course content of Courses).
 * Its resources are its reading nodes: they are listed together with the challenges, all with the
 * look of a Courses resource and the same actions (move, edit, rules, remove). The section is the
 * roadmap unit named after it (HU-36); the `RoadmapStore` must already be open on the cohort,
 * which `RoadmapCourseStatusComponent` does once for the whole page.
 */
@Component({
  selector: 'app-roadmap-section-nodes',
  standalone: true,
  imports: [
    EntityEditorDialogComponent,
    NodeCreationWizardComponent,
    OverlayFocusDirective,
    RulesWizardComponent,
    GenericBadge,
    GenericButton,
    GenericIcon,
    GenericModal,
    GenericSelect,
    GenericTitle,
    TPipe,
  ],
  template: `
    <section class="nodes" [attr.aria-label]="'roadmapNodes.aria' | t: { title: sectionTitle() }">
      @let un = unit();
      @if (canWrite() && un) {
        <div class="unit-head">
          <!-- The biome is the roadmap's own: only it changes, never the name or order of Courses. -->
          <generic-select
            class="biome-select"
            [label]="'roadmapNodes.biome' | t"
            [options]="biomeOptions()"
            [value]="un.biome ?? defaultBiome"
            (valueChange)="changeBiome($event)"
          />
          <!-- Unit rules: the units to complete (all their mandatory nodes) before this one. The
               dialog is opened from the section menu, which also works with the unit collapsed. -->
          <p class="unit-rule-text">{{ unitRuleText() }}</p>
          @if (un.visible === false) {
            <!-- Hidden in Courses: the unit and its nodes stay here, but no student receives it. -->
            <generic-badge
              tone="neutral"
              size="sm"
              [attr.title]="'roadmapNodes.hiddenUnitHint' | t"
            >
              {{ 'roadmapNodes.hiddenUnit' | t }}
            </generic-badge>
          }
        </div>
      }

      <generic-title [level]="3" class="nodes-heading">
        {{ 'roadmapNodes.heading' | t }}
      </generic-title>
      @if (canWrite() && un && rows().length > 1) {
        <p class="drag-hint">{{ 'roadmapNodes.dragHint' | t }}</p>
      }

      @if (!un) {
        <p class="nodes-hint">{{ 'roadmapNodes.notInRoadmap' | t }}</p>
      }

      <ul>
        @for (row of rows(); track rowKey(row)) {
          @let node = row.kind === 'node' ? row.node : null;
          @let resource = row.resource;
          <li
            [class.pending]="!node"
            [class.dragging]="canWrite() && !!dragRow() && rowKey(dragRow()!) === rowKey(row)"
            [class.drop-before]="canWrite() && dropKey() === rowKey(row) && dropBefore()"
            [class.drop-after]="canWrite() && dropKey() === rowKey(row) && !dropBefore()"
            [draggable]="canWrite() && !isDropping()"
            (mousedown)="canWrite() && onRowMouseDown($event)"
            (dragstart)="canWrite() && onRowDragStart($event, row)"
            (dragover)="canWrite() && onRowDragOver($event, row)"
            (drop)="canWrite() && un && onRowDrop(un.id, row)"
            (dragend)="canWrite() && onRowDragEnd()"
          >
            <span class="node-icon" aria-hidden="true">
              <generic-icon [name]="iconOf(row)" [size]="20" />
            </span>
            <span class="node-copy">
              @if (resource?.kind === 'FILE' && resource) {
                <generic-button
                  class="node-title-link"
                  variant="link"
                  size="sm"
                  [ariaLabel]="'roadmapNodes.openFileAria' | t: { title: resource.title }"
                  (click)="openResource.emit(resource.id)"
                >
                  {{ node?.name ?? resource.title }}
                </generic-button>
              } @else if (resource?.url; as url) {
                <a class="node-title-link" [href]="url" target="_blank" rel="noopener noreferrer">
                  {{ node?.name ?? resource?.title }}
                  <span class="sr-only">{{ 'roadmapNodes.newTab' | t }}</span>
                </a>
              } @else if (node?.challengeId) {
                <generic-button
                  class="node-title-link"
                  variant="link"
                  size="sm"
                  (click)="openChallenge.emit(node!)"
                >
                  {{ node!.name }}
                </generic-button>
              } @else {
                <span class="node-title">{{ node?.name }}</span>
              }
            </span>
            @if (canWrite()) {
              <span class="node-actions">
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="!node || !un || !canMoveUp(row) || isDropping()"
                  [ariaLabel]="'courseBuilder.moveUp' | t"
                  (click)="node && un && moveNode(un.id, node.id, 'up')"
                >
                  ↑
                </generic-button>
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="!node || !un || !canMoveDown(row) || isDropping()"
                  [ariaLabel]="'courseBuilder.moveDown' | t"
                  (click)="node && un && moveNode(un.id, node.id, 'down')"
                >
                  ↓
                </generic-button>
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="!un"
                  [ariaLabel]="'roadmapNodes.editAria' | t: { name: titleOf(row) }"
                  (click)="edit(row)"
                >
                  {{ 'courseBuilder.edit' | t }}
                </generic-button>
                <generic-button
                  variant="danger"
                  size="sm"
                  [disabled]="node ? !un : false"
                  [ariaLabel]="
                    (node ? 'roadmapNodes.removeAria' : 'roadmapNodes.removeResourceAria')
                      | t: { name: titleOf(row) }
                  "
                  (click)="removeRow(row)"
                >
                  ✕
                </generic-button>
              </span>
            }
          </li>
        } @empty {
          <li class="empty">{{ 'courseBuilder.noNodes' | t }}</li>
        }
      </ul>
    </section>

    <!--
      Dialogs are rendered at the end of the body while one is open (see attachDialogs): inside the
      section card, its stacking context would leave them under the app header.
    -->
    <ng-template #dialogs>
      @if (editing(); as e) {
        <app-entity-editor-dialog
          kind="node"
          [heading]="e.heading | t"
          [initialTitle]="e.title"
          [initialDescription]="e.description"
          [initialBiome]="e.biome"
          [initialNodeType]="e.nodeType"
          [initialUrl]="e.url"
          [initialChallengeId]="e.challengeId ?? ''"
          [initialIsMandatory]="e.isMandatory ?? true"
          [initialLivesPolicy]="e.livesPolicy ?? 'STANDARD'"
          [initialAvailable]="e.available ?? true"
          [initialIconKey]="e.iconKey"
          [initialContentId]="e.contentId"
          [initialDifficulty]="e.difficulty"
          [materials]="store.materialChoicesOf(e.sectionId)"
          [challengePool]="challengePoolStore.catalog()"
          [isNew]="e.isNew"
          [ruleCandidates]="e.nodeId ? nodeCandidates(e.nodeId) : []"
          [initialRuleIds]="e.nodeId ? savedPrerequisitesOf(e.nodeId) : []"
          [initialRuleMode]="e.nodeId ? savedModeOf(e.nodeId) : 'AND'"
          [rulesCombined]="!!e.nodeId && !!savedRuleOf(e.nodeId)"
          [retriesFromMotor]="retriesFromMotor()"
          (cancelled)="cancelEditing()"
          (retryMaterials)="store.loadMaterials()"
          (retryChallengePool)="challengePoolStore.reload()"
          (saveResult)="onSave($event)"
        />
      }

      @if (wizardSectionId(); as sectionId) {
        <app-node-creation-wizard
          [sections]="store.sections()"
          [initialSectionId]="sectionId"
          [challengePool]="challengePoolStore.catalog()"
          [materialsOf]="materialsOf"
          [saving]="wizardSaving()"
          (cancelled)="closeWizard()"
          (retryChallengePool)="challengePoolStore.reload()"
          (retryMaterials)="store.loadMaterials()"
          (completed)="onWizardSave($event)"
          (sectionCompleted)="onWizardSectionSave($event)"
        />
      }

      @if (rulesNodeId(); as nodeId) {
        <app-rules-wizard
          kind="node"
          [subject]="nodeNameOf(nodeId)"
          [candidates]="nodeCandidates(nodeId)"
          [selected]="savedPrerequisitesOf(nodeId)"
          [mode]="savedModeOf(nodeId)"
          [rule]="savedRuleOf(nodeId)"
          (cancelled)="closeRules()"
          (completed)="onRulesSave(nodeId, $event)"
        />
      }

      @if (unitRulesOpen() && unit(); as un) {
        <app-rules-wizard
          kind="unit"
          [subject]="un.name"
          [candidates]="unitCandidates(un.id)"
          [selected]="un.prerequisiteSectionIds ?? []"
          [mode]="un.prerequisiteMode ?? 'AND'"
          (cancelled)="unitRulesOpen.set(false)"
          (completed)="onUnitRulesSave(un.id, $event)"
        />
      }

      @if (pendingRemoval(); as row) {
        <!-- A node only leaves the map; a material without node is deleted from Courses. -->
        @let removal = removalTexts(row);
        <generic-modal
          [open]="true"
          [title]="removal.title | t"
          [subtitle]="titleOf(row)"
          size="sm"
          [closeLabel]="'courses.common.close' | t"
          (closed)="cancelRemoval()"
        >
          <p class="remove-confirm-lead">{{ removal.lead | t }}</p>
          <div class="modal-actions" footer>
            <generic-button variant="ghost" cdkFocusInitial (click)="cancelRemoval()">
              {{ 'courses.common.cancel' | t }}
            </generic-button>
            <generic-button
              variant="danger"
              [attr.aria-label]="removal.aria | t: { name: titleOf(row) }"
              (click)="confirmRemoval()"
            >
              {{ removal.confirm | t }}
            </generic-button>
          </div>
        </generic-modal>
      }
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
    }
    .nodes {
      margin-top: var(--space-4);
    }
    .nodes-heading {
      display: block;
      margin: 0 0 0.6rem;
    }
    .drag-hint {
      margin: -0.35rem 0 0.6rem;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }
    .unit-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 0.75rem 1.25rem;
      margin-bottom: var(--space-3);
    }
    .biome-select {
      display: block;
      flex: 0 1 16rem;
    }
    .unit-rule-text {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }
    .nodes-hint {
      margin: 0 0 0.6rem;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-micro);
    }
    ul {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--space-3);
      padding: 0.65rem 0.75rem;
      border: 1px solid var(--tpi-border);
      border-radius: 8px;
      background: var(--tpi-surface);
    }
    li.pending {
      border-style: dashed;
    }
    li[draggable='true'] {
      cursor: grab;
    }
    li.dragging {
      opacity: 0.5;
      cursor: grabbing;
    }
    li.drop-before {
      box-shadow: inset 0 3px 0 0 var(--tpi-primary);
    }
    li.drop-after {
      box-shadow: inset 0 -3px 0 0 var(--tpi-primary);
    }
    li.empty {
      display: block;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-micro);
    }
    .node-icon {
      display: grid;
      place-items: center;
      color: var(--tpi-primary);
    }
    .node-copy {
      display: grid;
      min-width: 0;
      gap: 0.15rem;
    }
    .node-title,
    .node-title-link {
      overflow: hidden;
      color: var(--tpi-primary);
      font-weight: 700;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .node-title-link {
      display: inline-flex;
      max-width: 100%;
      color: var(--tpi-primary);
      text-decoration: underline;
    }
    .node-title-link ::ng-deep .tpi-linkbtn {
      color: var(--tpi-primary);
    }
    .node-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 0.375rem;
    }
    .add-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-top: var(--space-3);
    }
    .remove-confirm-lead {
      margin: 0 0 0.75rem;
    }
    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
    }
    @media (max-width: 560px) {
      li {
        grid-template-columns: auto minmax(0, 1fr);
      }
      .node-actions {
        grid-column: 1 / -1;
        justify-content: flex-start;
      }
    }
    @media (max-width: 32rem) {
      .modal-actions {
        flex-direction: column-reverse;
      }
    }
  `,
})
export class RoadmapSectionNodesComponent {
  readonly store = inject(RoadmapStore);
  private readonly i18n = inject(I18nPort);
  private readonly challenges = inject(ChallengesService);
  /** Motor challenge pool (HU-47) read for the node dialog and the assistant. */
  readonly challengePoolStore = inject(ChallengePoolStore);

  /** Whether the user can edit nodes: false for students (read-only without actions or drag). */
  readonly canWrite = input(true);
  /** Emitted when a challenge node is clicked (typically by a student). */
  readonly openChallenge = output<Activity>();

  /** Title of the Courses section: the roadmap unit is the one named after it. */
  readonly sectionTitle = input.required<string>();
  /** Files and links of the section: each one is a reading node of the unit. */
  readonly resources = input<readonly SectionResource[]>([]);
  /** A file was clicked: the page opens it through Courses. Carries the resource id. */
  readonly openResource = output<string>();

  /** Files and links of a unit, read from Courses: a reading node links to one of them. */
  readonly materialsOf = (sectionId: string): ReturnType<RoadmapStore['materialChoicesOf']> =>
    this.store.materialChoicesOf(sectionId);

  /** A material of the section that is not a node yet is removed from Courses (not the roadmap). */
  readonly removeResource = output<string>();

  /** Roadmap unit of the section; undefined until the sync brings it, or if the name is ambiguous. */
  readonly unit = computed(() => this.store.unitOfCourseSection(this.sectionTitle()));

  /** Biome of a unit that never chose one, as the worlds draw it. */
  protected readonly defaultBiome: Biome = 'Forest';

  /** Every biome the roadmap draws, with its name. */
  readonly biomeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (Object.keys(BIOME_LABEL) as Biome[]).map(biome => ({
      value: biome,
      label: this.i18n.t(BIOME_LABEL[biome].label),
    }));
  });

  /**
   * Changes only the biome of the unit (RF-CUR-04): the biome belongs to the roadmap, while the
   * name and order come from Courses, so they travel as they are.
   */
  changeBiome(value: string): void {
    const unit = this.unit();
    if (!unit || !(value in BIOME_LABEL) || value === (unit.biome ?? this.defaultBiome)) return;
    this.store.editSection(unit.id, {
      name: unit.name,
      xpThreshold: unit.xpThreshold,
      biome: value as Biome,
    });
  }

  /**
   * Nodes of the unit in their order, each with the resource it reads, followed by the resources
   * that are not a node yet.
   */
  readonly rows = computed<NodeRow[]>(() => {
    const resources = this.resources();
    const nodes = this.unit()?.activities ?? [];
    const used = new Set<string>();
    const rows: NodeRow[] = nodes.map(node => {
      const resource = resources.find(r => readsResource(node, r));
      if (resource) used.add(resource.id);
      return resource ? { kind: 'node', node, resource } : { kind: 'node', node };
    });
    for (const resource of resources) {
      if (!used.has(resource.id)) rows.push({ kind: 'resource', resource });
    }
    return rows;
  });

  readonly editing = signal<Editing | null>(null);
  readonly wizardSectionId = signal<string | null>(null);
  /** A node is being created from the assistant: a second click must not create it again. */
  readonly wizardSaving = signal(false);
  readonly rulesNodeId = signal<string | null>(null);
  /** Retries reported by the Motor for the node being edited (P-23): read-only, never saved. */
  readonly retriesFromMotor = signal<number | null>(null);

  /** Row (a node or a material without node) whose removal is waiting for the confirmation. */
  readonly pendingRemoval = signal<NodeRow | null>(null);

  /** Whether the node dialog, the assistant, the rules or a removal confirmation are open. */
  readonly dialogOpen = computed(
    () =>
      !!this.editing() ||
      !!this.wizardSectionId() ||
      !!this.rulesNodeId() ||
      !!this.pendingRemoval() ||
      this.unitRulesOpen(),
  );

  private readonly dialogs = viewChild.required<TemplateRef<unknown>>('dialogs');
  private readonly viewContainer = inject(ViewContainerRef);
  private readonly document = inject(DOCUMENT);
  private readonly appRef = inject(ApplicationRef);
  private readonly injector = inject(Injector);
  private dialogOutlet: DomPortalOutlet | null = null;

  constructor() {
    effect(() => {
      const open = this.dialogOpen();
      untracked(() => this.attachDialogs(open));
    });
    inject(DestroyRef).onDestroy(() => this.dialogOutlet?.dispose());
  }

  /**
   * Shows the dialogs at the end of the body, out of every section card, so no stacking context
   * of the page can leave them under the app header; their bindings stay those of this component.
   */
  private attachDialogs(open: boolean): void {
    if (open && !this.dialogOutlet?.hasAttached()) {
      // An own container: disposing an outlet removes its element, so it is never the body.
      if (!this.dialogOutlet) {
        const host = this.document.createElement('div');
        host.className = 'roadmap-node-dialogs';
        this.document.body.appendChild(host);
        this.dialogOutlet = new DomPortalOutlet(host, this.appRef, this.injector);
      }
      this.dialogOutlet.attach(new TemplatePortal(this.dialogs(), this.viewContainer));
    } else if (!open && this.dialogOutlet?.hasAttached()) {
      this.dialogOutlet.detach();
    }
  }

  rowKey(row: NodeRow): string {
    return row.kind === 'node' ? row.node.id : `resource:${row.resource.id}`;
  }

  titleOf(row: NodeRow): string {
    return row.kind === 'node' ? row.node.name : row.resource.title;
  }

  iconOf(row: NodeRow): GenericIconName {
    if (row.resource) return row.resource.icon;
    return row.kind === 'node' ? NODE_ICON[row.node.type] : 'book';
  }

  /** Rows that are nodes, in order: the arrows move a node only among these. */
  private nodeRows(): NodeRow[] {
    return this.rows().filter(r => r.kind === 'node');
  }

  /** Position of a node row among the node rows (-1 when it is not a node). */
  private nodePosition(row: NodeRow): number {
    const key = this.rowKey(row);
    return this.nodeRows().findIndex(r => this.rowKey(r) === key);
  }

  /** A node can move up only if another node precedes it (ignores pending resource rows). */
  canMoveUp(row: NodeRow): boolean {
    return this.nodePosition(row) > 0;
  }

  /** A node can move down only if another node follows it (ignores pending resource rows). */
  canMoveDown(row: NodeRow): boolean {
    const position = this.nodePosition(row);
    return position >= 0 && position < this.nodeRows().length - 1;
  }

  /** Node being dragged in the list (drag-and-drop reorder); null when not dragging. */
  /** Row being dragged (a node or a material), for the drop cue and the move. */
  readonly dragRow = signal<NodeRow | null>(null);
  /** Row the dragged item hovers, and the half of it (before/after) it would land on. */
  readonly dropKey = signal<string | null>(null);
  readonly dropBefore = signal(true);
  readonly isDropping = signal(false);

  onRowDragStart(event: DragEvent, row: NodeRow): void {
    // The row is draggable, so a press that starts on the action buttons (arrows, edit, rules,
    // remove) would begin a drag and swallow the click. Cancel that drag: the buttons keep working.
    if (this.pressedOnActions || this.isDropping()) {
      event.preventDefault();
      return;
    }
    this.dragRow.set(row);
  }

  /** Whether the press that may start a drag began on the row's action buttons. */
  private pressedOnActions = false;
  onRowMouseDown(event: MouseEvent): void {
    this.pressedOnActions = !!(event.target as HTMLElement | null)?.closest('.node-actions');
  }

  /** Accepts the drop (rejected by default) and marks which half of the row is under the pointer. */
  onRowDragOver(event: DragEvent, row: NodeRow): void {
    const dragged = this.dragRow();
    if (!dragged || this.rowKey(dragged) === this.rowKey(row)) return;
    event.preventDefault();
    const el = event.currentTarget as HTMLElement | null;
    if (el) {
      const rect = el.getBoundingClientRect();
      this.dropBefore.set(event.clientY < rect.top + rect.height / 2);
    }
    this.dropKey.set(this.rowKey(row));
  }

  onRowDragEnd(): void {
    this.dragRow.set(null);
    this.dropKey.set(null);
  }

  /**
   * Drops the dragged row next to the target one, before or after it. A node moves in the unit's
   * order; a material without a node yet creates its reading node at that position, so a reading
   * can sit between two challenges instead of always landing at the end of the unit.
   */
  onRowDrop(sectionId: string, target: NodeRow): void {
    const dragged = this.dragRow();
    const before = this.dropBefore();
    this.onRowDragEnd();
    const unit = this.unit();
    if (!dragged || unit?.id !== sectionId) return;
    if (this.rowKey(dragged) === this.rowKey(target)) return;
    if (this.isDropping()) return;

    this.isDropping.set(true);
    const reset = (): void => this.isDropping.set(false);

    // Node ids in order, to resolve where a material lands.
    const nodeIds: string[] = [];
    for (const row of this.rows()) if (row.kind === 'node') nodeIds.push(row.node.id);

    if (dragged.kind === 'node') {
      if (target.kind === 'node') {
        // Before/after the target node, by its own order (works with sort_order gaps).
        this.store.moveActivityTo(sectionId, dragged.node.id, target.node.id, before, reset, reset);
      } else {
        // Dropped onto a material row: send it to the end of the unit.
        const last = nodeIds[nodeIds.length - 1];
        if (last) {
          this.store.moveActivityTo(sectionId, dragged.node.id, last, false, reset, reset);
        } else {
          reset();
        }
      }
      return;
    }

    // A material without a node yet: create its reading node next to the target node.
    if (target.kind === 'node') {
      const index = nodeIds.indexOf(target.node.id);
      const afterId = before ? nodeIds[index - 1] : target.node.id;
      this.store.addActivityAt(
        sectionId,
        readingNodeOf(dragged.resource),
        afterId ?? '__start',
        reset,
        reset,
      );
      return;
    }
    this.store.addActivityAt(sectionId, readingNodeOf(dragged.resource), '__end', reset, reset);
  }

  moveNode(sectionId: string, nodeId: string, direction: 'up' | 'down'): void {
    if (this.isDropping()) return;
    this.isDropping.set(true);
    const reset = (): void => this.isDropping.set(false);
    this.store.moveActivity(sectionId, nodeId, direction, reset, reset);
  }

  /** Second line of a row: what the resource is, then what the node asks of the student. */
  detailsOf(row: NodeRow): string {
    this.i18n.lang();
    const parts: string[] = [];
    if (row.resource) parts.push(row.resource.detail);
    if (row.kind === 'resource') {
      parts.push(this.i18n.t('roadmapNodes.noNodeYet'));
      return parts.join(' · ');
    }
    const node = row.node;
    if (!row.resource) parts.push(this.i18n.t(NODE_TYPE_LABEL[node.type]));
    if (node.type === 'theory') {
      parts.push(
        this.i18n.t(node.isMandatory ? 'courseBuilder.mandatory' : 'courseBuilder.optional'),
      );
      if (node.contentId && !row.resource) {
        parts.push(this.i18n.t('courseBuilder.material', { label: this.materialLabel(node) }));
      }
    }
    if (node.difficulty) {
      parts.push(
        this.i18n.t('courseBuilder.xp', {
          label: DIFFICULTY_LABEL[node.difficulty],
          xp: XP_BY_DIFFICULTY[node.difficulty],
        }),
      );
    }
    const combined = combinedRuleOf(node);
    if (combined) {
      const names = new Map(
        this.store
          .sections()
          .flatMap(s => s.activities)
          .map(a => [a.id, a.name]),
      );
      parts.push(
        describeRuleTree(
          combined,
          id => names.get(id) ?? id,
          (key, params) => this.i18n.t(key, params),
        ),
      );
    } else {
      const rule = describeRule(this.prerequisiteNamesOf(node.id), prerequisiteModeOf(node));
      parts.push(this.i18n.t(rule.key, rule.params));
    }
    parts.push(
      this.i18n.t(
        node.available === false ? 'courseBuilder.unavailable' : 'courseBuilder.available',
      ),
    );
    return parts.join(' · ');
  }

  /** Title Courses gives to the material of a reading node, or why there is none to show. */
  private materialLabel(node: Activity): string {
    const sectionId = this.unit()?.id ?? '';
    if (!node.contentId) return this.i18n.t('courseBuilder.noMaterial');
    const title = this.store.materialTitle(sectionId, node.contentId);
    if (title) return title;
    return this.i18n.t(
      this.store.materialChoicesOf(sectionId).status === 'loading'
        ? 'courseBuilder.loadingMaterial'
        : 'courseBuilder.materialMissing',
    );
  }

  prerequisiteCountFor(nodeId: string): number {
    return this.store.connections().filter(c => c.nodeDestinationId === nodeId).length;
  }

  /** Names of what a node requires, in course order, for its «Requiere: …» line. */
  private prerequisiteNamesOf(nodeId: string): string[] {
    const required = new Set(prerequisitesOf(this.store.connections(), nodeId));
    return this.store
      .sections()
      .flatMap(section => section.activities)
      .filter(activity => required.has(activity.id))
      .map(activity => activity.name);
  }

  /**
   * Asks to remove a node (from the roadmap) or a material (from Courses, when it is not a node
   * yet). Both are destructive — a material without node is deleted from the course, not just
   * unlinked — so both wait for the confirmation modal.
   */
  removeRow(row: NodeRow): void {
    if (row.kind === 'node' && !this.unit()) return;
    this.pendingRemoval.set(row);
  }

  /** Texts of the confirmation: a node only leaves the map, a material is deleted from Courses. */
  removalTexts(row: NodeRow): { title: string; lead: string; aria: string; confirm: string } {
    return row.kind === 'node'
      ? {
          title: 'roadmapNodes.removeConfirmTitle',
          lead: 'roadmapNodes.removeConfirmLead',
          aria: 'roadmapNodes.removeConfirmAria',
          confirm: 'roadmapNodes.removeConfirm',
        }
      : {
          title: 'roadmapNodes.removeResourceConfirmTitle',
          lead: 'roadmapNodes.removeResourceConfirmLead',
          aria: 'roadmapNodes.removeResourceConfirmAria',
          confirm: 'roadmapNodes.removeResourceConfirm',
        };
  }

  /** Closes the removal confirmation without touching anything. */
  cancelRemoval(): void {
    this.pendingRemoval.set(null);
  }

  /** Removes the node or deletes the material the confirmation was about. */
  confirmRemoval(): void {
    const row = this.pendingRemoval();
    this.pendingRemoval.set(null);
    if (!row) return;
    if (row.kind === 'resource') {
      this.removeResource.emit(row.resource.id);
      return;
    }
    const unit = this.unit();
    if (unit) this.store.removeActivity(unit.id, row.node.id);
  }

  edit(row: NodeRow): void {
    const unit = this.unit();
    if (!unit) return;
    if (row.kind === 'node') {
      this.editNode(unit.id, row.node);
      return;
    }
    this.retriesFromMotor.set(null);
    const resource = row.resource;
    this.editing.set({
      isNew: true,
      sectionId: unit.id,
      heading: 'courseBuilder.newNodeHeading',
      title: resource.title,
      description: '',
      biome: 'meadow',
      nodeType: 'theory',
      url: resource.url ?? '',
      isMandatory: true,
      contentId: resource.kind === 'FILE' ? resource.id : undefined,
    });
  }

  /** Rules of the node of the row; a resource without node becomes its reading node first. */
  rules(row: NodeRow): void {
    const unit = this.unit();
    if (!unit) return;
    if (row.kind === 'node') {
      this.openRules(row.node.id);
      return;
    }
    const resource = row.resource;
    this.store.addActivityAfterPrevious(unit.id, readingNodeOf(resource), () => {
      const created = this.store
        .sectionById(unit.id)
        ?.activities.find(node => readsResource(node, resource));
      if (created) this.openRules(created.id);
    });
  }

  /**
   * «Añadir contenido → Desafío» of the section: the node dialog, with everything it offers, for a
   * new node of the unit (a theoretical challenge to start with). Nothing to do until the section
   * is a unit of the roadmap.
   */
  addChallenge(): void {
    const unit = this.unit();
    if (unit) this.newNode(unit.id, 'theoretical-challenge', 'roadmapNodes.newChallengeHeading');
  }

  newNode(
    sectionId: string,
    nodeType: NodeType = 'theory',
    heading = 'courseBuilder.newNodeHeading',
  ): void {
    this.retriesFromMotor.set(null);
    this.editing.set({
      isNew: true,
      sectionId,
      heading,
      title: '',
      description: '',
      biome: 'meadow',
      nodeType,
      url: '',
    });
  }

  editNode(sectionId: string, node: Activity): void {
    this.editing.set({
      isNew: false,
      sectionId,
      nodeId: node.id,
      heading: 'courseBuilder.editNodeHeading',
      title: node.name,
      description: node.description ?? '',
      biome: 'meadow',
      nodeType: node.type,
      url: node.resourceUrl ?? '',
      challengeId: node.challengeId,
      isMandatory: node.isMandatory,
      livesPolicy: node.livesPolicy,
      available: node.available,
      iconKey: node.iconKey,
      contentId: node.contentId,
      difficulty: node.difficulty,
    });
    this.loadRetriesFromMotor(node.challengeId);
  }

  /** Reads the retries from the Motor (P-23, owner of the data): shown read-only in the panel. */
  private loadRetriesFromMotor(challengeId: string | undefined): void {
    this.retriesFromMotor.set(null);
    if (!challengeId) return;
    // Retries live in the academic version, and only its author (or an admin) can read
    // the history. A professor editing someone else's node falls back to the catalogue,
    // so that refusal is not worth a toast.
    this.challenges
      .getChallengeVersions(challengeId, {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .subscribe({
        next: versions => this.retriesFromMotor.set(versions[0]?.retries ?? null),
        error: () => this.loadRetriesFromCatalog(challengeId),
      });
  }

  /** Retries of a foreign challenge, read from the published catalogue instead of its history. */
  private loadRetriesFromCatalog(challengeId: string): void {
    this.challenges.getOwnChallenges({ status: 'PUBLISHED', size: CATALOG_PAGE_SIZE }).subscribe({
      next: page =>
        this.retriesFromMotor.set(
          page.content.find(item => item.id === challengeId)?.retries ?? null,
        ),
      error: () => this.retriesFromMotor.set(null),
    });
  }

  /** Closes the editor discarding the Motor retries preview. */
  cancelEditing(): void {
    this.editing.set(null);
    this.retriesFromMotor.set(null);
  }

  /** Opens the node assistant with the unit preselected. */
  openWizard(sectionId: string): void {
    this.wizardSectionId.set(sectionId);
  }

  /** Closes the assistant without saving. */
  closeWizard(): void {
    this.wizardSectionId.set(null);
    this.wizardSaving.set(false);
  }

  /** Saves the assistant node once, at the chosen position; a second click is ignored. */
  onWizardSave(result: NodeWizardResult): void {
    if (this.wizardSaving()) return;
    this.wizardSaving.set(true);
    this.store.addActivityAt(
      result.sectionId,
      result.node,
      result.position,
      () => this.closeWizard(),
      () => this.wizardSaving.set(false),
    );
  }

  /** Saves the unit (section) the assistant asked for, then its prerequisites; closes on success. */
  onWizardSectionSave(result: SectionWizardResult): void {
    this.store.addSection(result.section, result.position, created => {
      if (result.ruleIds.length === 0) {
        this.closeWizard();
        return;
      }
      this.store.updateSectionRules(created.id, result.ruleMode, result.ruleIds, () =>
        this.closeWizard(),
      );
    });
  }

  /** Opens the rules assistant with the node preselected. */
  openRules(nodeId: string): void {
    this.rulesNodeId.set(nodeId);
  }

  /** Closes the rules assistant without saving. */
  closeRules(): void {
    this.rulesNodeId.set(null);
  }

  /** Saves the rules of a node; on error the editor stays open with the choice. */
  onRulesSave(nodeId: string, choice: RulesChoice): void {
    this.store.saveRules(nodeId, choice, () => this.closeRules());
  }

  /** Name of a node of the roadmap, for the title of its rules. */
  nodeNameOf(nodeId: string): string {
    return (
      this.store
        .sections()
        .flatMap(section => section.activities)
        .find(node => node.id === nodeId)?.name ?? ''
    );
  }

  /** What the rule of a node can require: the nodes above it in its unit. */
  nodeCandidates(nodeId: string): RuleCandidate[] {
    return nodeRuleCandidates(this.store.sections(), this.store.connections(), nodeId);
  }

  savedPrerequisitesOf(nodeId: string): string[] {
    return prerequisitesOf(this.store.connections(), nodeId);
  }

  /** The saved rule of a node when it has groups; a flat rule is read from the edges instead. */
  savedRuleOf(nodeId: string): RuleGroup | undefined {
    const node = this.store
      .sections()
      .flatMap(section => section.activities)
      .find(candidate => candidate.id === nodeId);
    return node ? combinedRuleOf(node) : undefined;
  }

  savedModeOf(nodeId: string): PrerequisiteMode {
    const node = this.store
      .sections()
      .flatMap(section => section.activities)
      .find(candidate => candidate.id === nodeId);
    return node ? prerequisiteModeOf(node) : 'AND';
  }

  /** Whether the rules of the unit are open. */
  readonly unitRulesOpen = signal(false);

  /** The rule of the unit in words: open, or which units it waits for. */
  readonly unitRuleText = computed(() => {
    this.i18n.lang();
    const unit = this.unit();
    if (!unit) return '';
    const required = new Set(unit.prerequisiteSectionIds ?? []);
    const names = this.store
      .sections()
      .filter(section => required.has(section.id))
      .map(section => section.name);
    const rule = describeRule(names, unit.prerequisiteMode ?? 'AND', 'unit');
    return this.i18n.t(rule.key, rule.params);
  });

  /** Opens the rules of the unit; a no-op when the section is not a roadmap unit yet. */
  openUnitRules(): void {
    if (!this.unit()) return;
    this.unitRulesOpen.set(true);
  }

  /** What the rule of a unit can require: the units before it in the course. */
  unitCandidates(sectionId: string): RuleCandidate[] {
    return unitRuleCandidates(this.store.sections(), sectionId);
  }

  /** Saves the rules of the unit; on error the editor stays open with the choice. */
  onUnitRulesSave(sectionId: string, choice: RulesChoice): void {
    this.store.updateSectionRules(sectionId, choice.mode, choice.prerequisiteIds, () =>
      this.unitRulesOpen.set(false),
    );
  }

  /** Saves the dialog; it only closes once the store confirms, so an error keeps what was typed. */
  onSave(r: EditorResult): void {
    const e = this.editing();
    if (!e) return;
    const close = (): void => this.cancelEditing();
    if (e.isNew) {
      if (!r.title.trim()) return;
      this.store.addActivityAfterPrevious(e.sectionId, newNodeFromEditor(r), close);
    } else if (e.nodeId) {
      const nodeId: string = e.nodeId;
      const current = this.store.sectionById(e.sectionId)?.activities.find(a => a.id === nodeId);
      if (!current) return;
      const dto = editedNodeFromEditor(r, current);
      // Availability travels on its own endpoint (T-41.3, PATCH /nodes/{id}/availability),
      // chained after the edit: if the edit fails, availability stays untouched.
      const availabilityChanged =
        r.available !== undefined && r.available !== (current.available ?? true);
      // The rule (edited in the same dialog) travels last, on its own endpoint too.
      const saveRules = (): void => {
        if (r.ruleIds === undefined) {
          close();
          return;
        }
        this.store.updateRules(nodeId, r.ruleMode ?? 'AND', [...r.ruleIds], close);
      };
      const saveAvailability = (): void => {
        if (availabilityChanged && r.available !== undefined) {
          this.store.updateAvailability(nodeId, r.available, saveRules);
        } else {
          saveRules();
        }
      };
      this.store.editActivity(e.sectionId, nodeId, dto, saveAvailability);
    }
  }
}

/** Whether a node is the reading node of a resource: a file by its content id, a link by its URL. */
function readsResource(node: Activity, resource: SectionResource): boolean {
  if (node.type !== 'theory') return false;
  if (resource.kind === 'FILE') return node.contentId === resource.id;
  return !!resource.url && node.resourceUrl === resource.url;
}

/** Mandatory reading node of a resource, named after it. */
function readingNodeOf(resource: SectionResource): NewActivity {
  return {
    name: resource.title,
    type: 'theory',
    isMandatory: true,
    allowedRetries: 1,
    resourceUrl: resource.kind === 'FILE' ? undefined : (resource.url ?? undefined),
    contentId: resource.kind === 'FILE' ? resource.id : undefined,
  };
}
