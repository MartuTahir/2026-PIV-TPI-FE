import { DOCUMENT, Location } from '@angular/common';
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
import { Router } from '@angular/router';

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
import { ToastService } from '../../../../core/services/toast.service';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import type { Challenge } from '../../../challenges/types/challenge-response';
import {
  CREATED_CHALLENGE_STATE_KEY,
  type CreatedChallengeForNode,
  NODE_EDITOR_DRAFT_STATE_KEY,
  type NodeEditorDraft,
} from '../../../challenges/utils/challenge-authoring-context.util';
import {
  type ChallengePoolCatalog,
  type ChallengePoolChoices,
  type ChallengePoolItem,
  emptyChallengePoolCatalog,
} from '../../data-access/challenge-pool/challenge-pool.models';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import { SaveFeedbackService } from '../../data-access/feedback/save-feedback.service';
import { type NodeDraft, NodeDraftStorage } from '../../data-access/node-draft/node-draft.storage';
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
  type PendingLink,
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
  challengeUnavailable?: boolean;
  iconKey?: IconKey;
  contentId?: string;
  difficulty?: Difficulty;
  /** Coming back from creating the challenge or resource: the dialog links it once listed. */
  pendingLink?: PendingLink;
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

/** Never a decorative name (trophy, medal…): GenericIcon hides those in the sober appearance. */
const NODE_ICON: Record<NodeType, GenericIconName> = {
  theory: 'book',
  'theoretical-challenge': 'quiz',
  'practical-challenge': 'swords',
  boss: 'survey',
  milestone: 'star',
};

/**
 * Types whose mandatory/optional status can be configured or applies to the student:
 * readings, challenges and exams.
 */
function canBeMandatory(type: NodeType): boolean {
  return type !== 'milestone';
}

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
  templateUrl: './roadmap-section-nodes.component.html',
  styleUrl: './roadmap-section-nodes.component.css',
})
export class RoadmapSectionNodesComponent {
  readonly store = inject(RoadmapStore);
  private readonly i18n = inject(I18nPort);
  private readonly challenges = inject(ChallengesService);
  private readonly feedback = inject(SaveFeedbackService);
  /** Motor challenge pool (HU-47) read for the assistant. */
  readonly challengePoolStore = inject(ChallengePoolStore);
  private readonly drafts = inject(NodeDraftStorage);
  private readonly toast = inject(ToastService);

  /**
   * Whether the page can take the teacher to upload the resource of a new reading and bring them
   * back: only then does the dialog offer it.
   */
  readonly canLeaveToCreate = input(false);
  /** Courses section these nodes belong to, so the page reopens it on the way back. */
  readonly courseSectionId = input('');
  /** The teacher leaves to upload the resource of a new reading; the draft waits for them. */
  readonly addResource = output<void>();
  /** The teacher's own published challenges, listed by the node dialog. */
  readonly ownChallenges = signal<ChallengePoolCatalog>(emptyChallengePoolCatalog());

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
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private dialogOutlet: DomPortalOutlet | null = null;

  constructor() {
    effect(() => {
      const open = this.dialogOpen();
      untracked(() => this.attachDialogs(open));
    });
    // The challenge creation opened from this unit's node editor comes back here: a created
    // challenge becomes its node, a cancelled one reopens the editor as it was.
    effect(() => {
      const unit = this.unit();
      if (unit) {
        untracked(() => {
          this.assignCreatedChallenge(unit.id);
          this.reopenNodeEditor(unit.id);
        });
      }
    });
    inject(DestroyRef).onDestroy(() => this.dialogOutlet?.dispose());
    // Back from uploading the resource of a new reading of this unit: the
    // dialog opens again with what was typed. Taking the draft forgets it, so it opens only once.
    effect(() => {
      const unit = this.unit();
      if (!unit || !this.canLeaveToCreate()) return;
      untracked(() => this.resumeDraft(unit.id));
    });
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

  /** Position of a row among all rows (-1 when not found). */
  private rowIndex(row: NodeRow): number {
    const key = this.rowKey(row);
    return this.rows().findIndex(r => this.rowKey(r) === key);
  }

  /** A row can move up only if another row precedes it. */
  canMoveUp(row: NodeRow): boolean {
    return this.rowIndex(row) > 0;
  }

  /** A row can move down only if another row follows it. */
  canMoveDown(row: NodeRow): boolean {
    const position = this.rowIndex(row);
    return position >= 0 && position < this.rows().length - 1;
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
    if (event.dataTransfer) {
      event.dataTransfer.setData('text/plain', this.rowKey(row));
      event.dataTransfer.effectAllowed = 'move';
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
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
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
   * Places the dragged/moved row next to the target one, before or after it. A node moves in the unit's
   * order; a material without a node yet creates its reading node at that position, so a reading
   * can sit between two challenges instead of always landing at the end of the unit.
   */
  private placeRow(sectionId: string, dragged: NodeRow, target: NodeRow, before: boolean): void {
    if (this.isDropping()) return;
    this.isDropping.set(true);
    const reset = (): void => this.isDropping.set(false);

    // Node ids in order, to resolve where a material lands.
    const nodeIds: string[] = [];
    for (const row of this.rows()) if (row.kind === 'node') nodeIds.push(row.node.id);

    if (dragged.kind === 'node') {
      if (target.kind === 'node') {
        if (dragged.node.id === target.node.id) {
          reset();
          return;
        }
        // Before/after the target node, by its own order (works with sort_order gaps).
        this.store.moveActivityTo(sectionId, dragged.node.id, target.node.id, before, reset, reset);
      } else {
        // Dropped onto or moved towards a material row: send it to after the last node.
        const last = nodeIds[nodeIds.length - 1];
        if (last && last !== dragged.node.id) {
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

    // Both are materials without a node yet: create reading node so it advances in order.
    this.store.addActivityAt(sectionId, readingNodeOf(dragged.resource), '__end', reset, reset);
  }

  /**
   * Drops the dragged row next to the target one, before or after it.
   */
  onRowDrop(sectionId: string, target: NodeRow): void {
    const dragged = this.dragRow();
    const before = this.dropBefore();
    this.onRowDragEnd();
    const unit = this.unit();
    if (!dragged || unit?.id !== sectionId) return;
    if (this.rowKey(dragged) === this.rowKey(target)) return;

    this.placeRow(sectionId, dragged, target, before);
  }

  moveRow(sectionId: string, row: NodeRow, direction: 'up' | 'down'): void {
    const rows = this.rows();
    const index = this.rowIndex(row);
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const target = rows[targetIndex];
    if (index < 0 || !target) return;

    this.placeRow(sectionId, row, target, direction === 'up');
  }

  moveNode(sectionId: string, nodeId: string, direction: 'up' | 'down'): void {
    const row = this.rows().find(r => r.kind === 'node' && r.node.id === nodeId);
    if (!row) return;
    const unit = this.unit();
    if (unit?.id !== sectionId) return;
    this.moveRow(sectionId, row, direction);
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
    if (canBeMandatory(node.type)) {
      parts.push(
        this.i18n.t(node.isMandatory ? 'courseBuilder.mandatory' : 'courseBuilder.optional'),
      );
    }
    if (node.type === 'theory' && node.contentId && !row.resource) {
      parts.push(this.i18n.t('courseBuilder.material', { label: this.materialLabel(node) }));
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
        node.challengeUnavailable
          ? 'courseBuilder.challengeUnavailable'
          : node.available === false
            ? 'courseBuilder.unavailable'
            : 'courseBuilder.available',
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

  /**
   * «Añadir contenido → Actividad o recurso» of the section: the node dialog for a new reading of
   * the unit. False until the section is a unit of the roadmap, so the page can do what it did
   * before (its resources page).
   */
  addContent(): boolean {
    const unit = this.unit();
    if (!unit) return false;
    this.newNode(unit.id, 'theory', 'roadmapNodes.newContentHeading');
    return true;
  }

  /**
   * The dialog sends the teacher to upload the resource of a new reading: keep what was typed,
   * with the files listed now so the uploaded one can be told apart, and let the page go.
   */
  leaveToAddResource(r: EditorResult): void {
    const e = this.editing();
    if (!e?.isNew) return;
    this.drafts.save({
      unitId: e.sectionId,
      courseSectionId: this.courseSectionId(),
      knownIds: this.store.materialChoicesOf(e.sectionId).materials.map(m => m.contentId),
      savedAt: Date.now(),
      form: {
        title: r.title,
        description: r.description,
        url: r.url ?? '',
        isMandatory: r.isMandatory ?? true,
      },
    });
    this.cancelEditing();
    this.addResource.emit();
  }

  /** The resource uploaded meanwhile got linked: a short floating confirmation, like the errors. */
  confirmMaterialLinked(): void {
    this.toast.show('success', this.i18n.t('entityEditor.linkedResourceToast'), undefined, 3000);
  }

  /**
   * Opens the dialog again on the reading waiting for this unit, if any, and reads the unit's files
   * again so the resource uploaded meanwhile shows up and gets linked.
   */
  private resumeDraft(unitId: string): void {
    const draft: NodeDraft | null = this.drafts.take(unitId);
    if (!draft) return;
    this.store.loadMaterials();
    this.retriesFromMotor.set(null);
    this.editing.set({
      isNew: true,
      sectionId: unitId,
      heading: 'roadmapNodes.newContentHeading',
      title: draft.form.title,
      description: draft.form.description,
      biome: 'meadow',
      nodeType: 'theory',
      url: draft.form.url,
      isMandatory: draft.form.isMandatory,
      pendingLink: { knownIds: draft.knownIds },
    });
  }

  newNode(
    sectionId: string,
    nodeType: NodeType = 'theory',
    heading = 'courseBuilder.newNodeHeading',
  ): void {
    this.retriesFromMotor.set(null);
    this.loadOwnChallenges();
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
    this.loadOwnChallenges();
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
      challengeUnavailable: node.challengeUnavailable,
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

  /**
   * Opens the challenge creation form filled with what the node editor holds. Once the challenge
   * is created, the form comes back to this page and the node is created with it.
   */
  onCreateChallenge(sectionId: string, r: EditorResult): void {
    const returnUrl = this.router.url;
    this.cancelEditing();
    void this.router.navigate(['/challenges', 'new'], {
      queryParams: {
        title: r.title || null,
        description: r.description || null,
        difficulty: r.difficulty ?? null,
        origin: 'course',
        courseCohortId: this.store.courseCohortId(),
        nodeUnitId: sectionId,
        // Only to reopen the editor as it was on cancel; it does not fix the form's modality.
        nodeChallengeType: r.nodeType === 'practical-challenge' ? 'PRACTICAL' : 'THEORETICAL',
        returnUrl,
      },
    });
  }

  /**
   * Creates the node of a challenge authored from this unit's editor: its id travels in the history
   * state when the author leaves the authoring flow, and the rest is read from the Motor. The state
   * is cleared first, so a reload never creates it twice, and a node that already has that
   * challenge is not added again. A draft gives an unavailable node: students cannot start it
   * until the professor turns it on from the node editor.
   */
  private assignCreatedChallenge(unitId: string): void {
    const state = this.location.getState() as Record<string, unknown> | null;
    const created = state?.[CREATED_CHALLENGE_STATE_KEY] as CreatedChallengeForNode | undefined;
    if (!state || created?.nodeUnitId !== unitId) return;
    const { [CREATED_CHALLENGE_STATE_KEY]: _consumed, ...rest } = state;
    this.location.replaceState(this.location.path(true), '', rest);
    const activities = this.store.sectionById(unitId)?.activities ?? [];
    if (activities.some(node => node.challengeId === created.challengeId)) return;
    const missing = (): void =>
      this.feedback.error(this.i18n.t('roadmapNodes.createdChallengeMissing'));
    this.challenges.getOwnChallenges({ size: CATALOG_PAGE_SIZE }).subscribe({
      next: page => {
        const challenge = page.content.find(c => c.id === created.challengeId);
        if (!challenge || challenge.status === 'ARCHIVED') {
          missing();
          return;
        }
        this.challengePoolStore.reload();
        const description = challenge.description?.trim();
        this.store.addActivityAfterPrevious(unitId, {
          name: challenge.title.trim(),
          type: challenge.type === 'PRACTICAL' ? 'practical-challenge' : 'theoretical-challenge',
          isMandatory: true,
          allowedRetries: 1,
          description: description === '' ? undefined : description,
          difficulty: challenge.difficulty,
          challengeId: challenge.id,
          available: challenge.status === 'PUBLISHED',
        });
      },
      error: missing,
    });
  }

  /**
   * Reads the teacher's own published challenges of the Motor: the only ones the list offers.
   * ponytail: one page of 100, paginate if a teacher ever has more.
   */
  loadOwnChallenges(): void {
    this.ownChallenges.set(emptyChallengePoolCatalog());
    this.challenges.getOwnChallenges({ status: 'PUBLISHED', size: CATALOG_PAGE_SIZE }).subscribe({
      next: page => this.ownChallenges.set(catalogOf(page.content)),
      error: () => {
        const failed: ChallengePoolChoices = { status: 'error', challenges: [] };
        this.ownChallenges.set({ PRACTICAL: failed, THEORETICAL: failed });
      },
    });
  }

  /** Reopens the node editor the teacher left to create a challenge and then cancelled. */
  private reopenNodeEditor(unitId: string): void {
    const state = this.location.getState() as Record<string, unknown> | null;
    const draft = state?.[NODE_EDITOR_DRAFT_STATE_KEY] as NodeEditorDraft | undefined;
    if (!state || draft?.nodeUnitId !== unitId) return;
    const { [NODE_EDITOR_DRAFT_STATE_KEY]: _consumed, ...rest } = state;
    this.location.replaceState(this.location.path(true), '', rest);
    this.newNode(
      unitId,
      draft.type === 'PRACTICAL' ? 'practical-challenge' : 'theoretical-challenge',
      'roadmapNodes.newChallengeHeading',
    );
    this.editing.update(e =>
      e ? { ...e, title: draft.title, description: draft.description } : e,
    );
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

/** The teacher's published challenges by modality (drafts and archived ones are left out). */
function catalogOf(challenges: readonly Challenge[]): ChallengePoolCatalog {
  const choices = (type: Challenge['type']): ChallengePoolChoices => {
    const items: ChallengePoolItem[] = challenges
      .filter(c => c.type === type && c.status === 'PUBLISHED')
      .map(c => ({
        challengeId: c.id,
        type: c.type,
        title: c.title,
        difficulty: c.difficulty,
        authorId: c.authorId,
      }));
    return { status: items.length ? 'ready' : 'empty', challenges: items };
  };
  return { PRACTICAL: choices('PRACTICAL'), THEORETICAL: choices('THEORETICAL') };
}

/** Whether a node is the reading node of a resource: a file by its content id, a link by its URL. */
function readsResource(node: Activity, resource: SectionResource): boolean {
  if (node.type !== 'theory') return false;
  if (node.contentId && node.contentId === resource.id) return true;
  if (resource.kind === 'FILE') return node.contentId === resource.id;
  const nodeUrl = node.resourceUrl?.trim().replace(/\/+$/, '');
  const resUrl = resource.url?.trim().replace(/\/+$/, '');
  return !!resUrl && nodeUrl === resUrl;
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
