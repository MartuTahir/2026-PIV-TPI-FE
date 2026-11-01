import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCheckbox,
  GenericIconButton,
  GenericInput,
  GenericRadioGroup,
  GenericSegmented,
  GenericSelect,
  GenericTabs,
  type GenericRadioOption,
  type GenericSegmentedOption,
  type GenericSelectOption,
  type GenericTabItem,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import type { PrerequisiteMode } from '../../data-access/roadmap/roadmap.models';
import { ROADMAP_HELP_TOPICS } from '../../help-topics';
import {
  RequirementPopoverComponent,
  type RequirementCandidateRow,
} from '../requirement-popover/requirement-popover.component';

/** Tabs of the node view: «Datos» (`data`) and «Desbloqueo» (`rule`). */
export type NodeInspectorTab = 'data' | 'rule';

/**
 * «¿Cómo se desbloquea?»: on its own (`auto`), or once the requirements are met (`rules`). The page
 * infers it from the draft; it is never stored on the node.
 */
export type UnlockChoice = 'auto' | 'rules';

/**
 * State shown by the fixed footer, also its `data-tone` for the styles: `clean` («Guardado»),
 * `dirty` («Sin guardar» with a dot), `busy` (saving) and `error` (the open tab's failure message).
 */
export type FooterTone = 'clean' | 'dirty' | 'busy' | 'error';

/** The footer status: its tone and its text. */
export interface FooterStatus {
  /** Style and dot of the status. */
  readonly tone: FooterTone;
  /** Translated status, or the open tab's failure. */
  readonly text: string;
}

/** The status line under the name: «🔒 2 requisitos · Todos · ≥ 100 XP». */
export interface UnlockStateView {
  /** Whether the node asks for something: the lock and its colour. */
  readonly locked: boolean;
  /** The short line. */
  readonly text: string;
  /** The whole rule in words, for the tooltip and screen readers; empty when open. */
  readonly full: string;
}

/** The group being edited, as the unlock tab needs it. */
export interface ActiveGroupSummary {
  /** Group id: 0 for the root. */
  readonly id: number;
  /** «Cumplimiento» of the group. */
  readonly op: PrerequisiteMode;
  /** «XP mínimo» as typed. */
  readonly minXpText: string;
}

/** One row of «REQUISITOS»: a prerequisite of the active group, or one of its subgroups. */
export interface RequirementRow {
  /** A prerequisite (`leaf`) or a subgroup (`group`). */
  readonly kind: 'leaf' | 'group';
  /** Unique key of the row in the list. */
  readonly key: string;
  /** Node id of a prerequisite; empty for a subgroup. */
  readonly id: string;
  /** Group id of a subgroup; -1 for a prerequisite. */
  readonly groupId: number;
  /** Node name, or the subgroup's title. */
  readonly name: string;
  /** Why the policy refuses a prerequisite, or the mode and size of a subgroup; may be empty. */
  readonly note: string;
}

/** One prerequisite connection, directed from leaf to owner. */
export interface InspectorConnection {
  readonly ownerId: string;
  readonly ownerKind: 'node' | 'section';
  readonly leafId: string;
  readonly leafKind: 'node' | 'section';
  /** Name of the other endpoint relative to the inspected element. */
  readonly name: string;
}

/** A minimum XP typed for one group. */
export interface GroupXpChange {
  /** Group whose minimum changes. */
  readonly groupId: number;
  /** The text as typed; it is validated on save. */
  readonly text: string;
}

/**
 * The node view of the learning map inspector: one compact work panel with a fixed head (name,
 * type and unit, one unlock status line, and whatever the page projects there: «Conexiones»), the
 * «Datos» and «Desbloqueo» tabs over one scrolling body, and a fixed footer that saves or discards
 * the open tab only.
 *
 * - «Datos»: the name (its error once a save was tried) and «Obligatorio para completar la
 *   unidad», disabled for node types that have no mandatory choice.
 * - «Desbloqueo»: «¿Cómo se desbloquea?» (Automático / Con requisitos) and, with requirements,
 *   the group select once there are subgroups, «Cumplimiento» (Todos / Cualquiera), the optional
 *   «XP mínimo» (its help only while focused), «REQUISITOS» with «+ Agregar», three rows before
 *   «+ N más», and «Configurar prerrequisitos» of the unit.
 *
 * Purely presentational: the page owns the per-node drafts, the typed «Datos», the save states,
 * the prerequisite policy and every announcement; this view renders what it gets and emits each
 * intent. Only the focus of the XP field is its own.
 *
 * Accessibility: the name is `#graph-panel-title`, the inspector's accessible name and focus
 * target; the lock is said in words, never only with its icon; the tab panels are labelled by
 * their tabs; every × says what it removes; the footer status is a polite live region.
 */
@Component({
  selector: 'app-node-inspector',
  standalone: true,
  imports: [
    HelpHintComponent,
    GenericButton,
    GenericButtonStyle,
    GenericCheckbox,
    GenericIconButton,
    GenericInput,
    GenericRadioGroup,
    GenericSegmented,
    GenericSelect,
    GenericTabs,
    RequirementPopoverComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './node-inspector.component.html',
  styleUrl: './node-inspector.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NodeInspectorComponent {
  protected readonly helpTopics = ROADMAP_HELP_TOPICS;
  // --- Head -----------------------------------------------------------------------------------

  /** Saved name of the node: the heading. */
  readonly name = input.required<string>();
  /** Translated node type («Desafío práctico»); empty for a node without a type. */
  readonly typeLabel = input('');
  /** Name of the unit that owns the node. */
  readonly unitName = input('');
  /** The status line under the name, from the draft being edited. */
  readonly unlockState = input.required<UnlockStateView>();

  // --- Tabs -----------------------------------------------------------------------------------

  /** «Datos» and «Desbloqueo», each with a dot while it has unsaved changes. */
  readonly tabs = input.required<GenericTabItem[]>();
  /** The open tab. */
  readonly tab = input.required<NodeInspectorTab>();

  /** A tab picked in the tab bar, by id. */
  readonly tabChange = output<string>();

  // --- «Datos» --------------------------------------------------------------------------------

  /** Name as typed. */
  readonly dataName = input('');
  /** Why the typed name cannot be saved, once a save was tried; empty otherwise. */
  readonly nameError = input('');
  /** `maxlength` of the name. */
  readonly nameMax = input.required<number>();
  /** «Obligatorio para completar la unidad» as ticked. */
  readonly dataMandatory = input(true);
  /** Whether the node type has a mandatory choice; otherwise the checkbox is disabled. */
  readonly mandatoryEditable = input(false);
  /** A «Datos» save in flight: disables the fields. */
  readonly dataSaving = input(false);
  /** Failure of the last «Datos» save; empty when none. */
  readonly dataError = input('');
  readonly canMoveUp = input(false);
  readonly canMoveDown = input(false);
  readonly moveUp = output<void>();
  readonly moveDown = output<void>();
  readonly connectRequested = output<void>();
  readonly moveSectionOptions = input<GenericSelectOption[]>([]);
  readonly moveSectionValue = input('');
  readonly moveSectionBusy = input(false);
  readonly moveSectionReason = input('');
  readonly moveSectionBlocked = input(false);
  readonly moveSectionValueChange = output<string>();
  readonly moveSectionRequested = output<void>();

  /** Every change of the name. */
  readonly dataNameChange = output<string>();
  /** The mandatory checkbox ticked or unticked. */
  readonly dataMandatoryChange = output<boolean>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Saved prerequisite and dependent connections, without informational relations. */
  readonly prerequisites = input<readonly InspectorConnection[]>([]);
  readonly dependents = input<readonly InspectorConnection[]>([]);
  readonly pickMode = input(false);
  readonly pickModeRequested = output<void>();
  readonly removeConnectionLeaf = output<Omit<InspectorConnection, 'name'>>();
  protected readonly confirming = signal<InspectorConnection | null>(null);
  private returnFocus: HTMLElement | null = null;

  protected requestRemoval(connection: InspectorConnection, event: Event): void {
    this.returnFocus = event.currentTarget as HTMLElement;
    this.confirming.set(connection);
    setTimeout(() =>
      this.host.nativeElement.querySelector<HTMLElement>('[data-confirm-removal]')?.focus(),
    );
  }

  protected cancelRemoval(): void {
    this.confirming.set(null);
    const trigger = this.returnFocus;
    setTimeout(() => trigger?.focus());
    this.returnFocus = null;
  }

  protected confirmRemoval(connection: InspectorConnection): void {
    this.confirming.set(null);
    const { ownerId, ownerKind, leafId, leafKind } = connection;
    this.removeConnectionLeaf.emit({ ownerId, ownerKind, leafId, leafKind });
    const trigger = this.returnFocus;
    setTimeout(() => trigger?.focus());
    this.returnFocus = null;
  }

  // --- «Desbloqueo» ---------------------------------------------------------------------------

  /** Options of «¿Cómo se desbloquea?». */
  readonly unlockOptions = input<GenericRadioOption[]>([]);
  /** The choice the draft reads as. */
  readonly unlockChoice = input.required<UnlockChoice>();
  /** The group being edited; `null` hides the requirements. */
  readonly group = input<ActiveGroupSummary | null>(null);
  /** Number of saved prerequisites the policy refuses now: a note above the rows. */
  readonly invalidCount = input(0);
  /** Groups of the draft; the select shows only once there is more than one. */
  readonly groupOptions = input<GenericSelectOption[]>([]);
  /** Options of «Cumplimiento»: Todos (AND) and Cualquiera (OR). */
  readonly matchOptions = input<GenericSegmentedOption[]>([]);
  /** Group whose minimum XP blocked the last save, marked on its field; -1 for none. */
  readonly invalidXpGroup = input(-1);
  /** Every row of «REQUISITOS» for the active group. */
  readonly requirementRows = input<readonly RequirementRow[]>([]);
  /** The rows shown: the first three, or all of them after «+ N más». */
  readonly visibleRequirementRows = input<readonly RequirementRow[]>([]);
  /** The N of «+ N más»; 0 hides the link. */
  readonly hiddenRequirementCount = input(0);
  /** Whether «+ N más» was pressed: shows «Mostrar menos» while there are more than three. */
  readonly showAllRequirements = input(false);
  /** Route of the prerequisites screen, for «Configurar prerrequisitos». */
  readonly unitRulesLink = input('');
  /** Query params of «Configurar prerrequisitos» for the node's unit; `null` hides the link. */
  readonly unitRulesQuery = input<Record<string, string> | null>(null);

  /** «¿Cómo se desbloquea?» picked. */
  readonly unlockChoiceChange = output<string>();
  /** «Grupo de requisitos» picked: the group id as text. */
  readonly activeGroupChange = output<string>();
  /** «Cumplimiento» of the active group picked. */
  readonly matchChange = output<string>();
  /** «XP mínimo» of a group typed. */
  readonly xpChange = output<GroupXpChange>();
  /** × on a prerequisite row: its node id. */
  readonly removeLeaf = output<string>();
  /** × on a subgroup row: its group id. */
  readonly removeGroup = output<number>();
  /** A subgroup row pressed: that group becomes the active one. */
  readonly openGroup = output<number>();
  /** «+ N más» (`true`) or «Mostrar menos» (`false`). */
  readonly showAllRequirementsChange = output<boolean>();

  // --- «+ Agregar» popover, passed through to `app-requirement-popover` -----------------------

  /** Whether the popover is open. */
  readonly pickerOpen = input(false);
  /** Search text of the popover. */
  readonly pickerQuery = input('');
  /** «Unidad» options of the popover. */
  readonly unitOptions = input<GenericSelectOption[]>([]);
  /** Value of the popover's «Unidad» filter. */
  readonly unitFilter = input('');
  /** Rows of the popover, already capped. */
  readonly pickerResults = input<readonly RequirementCandidateRow[]>([]);
  /** Every match of the popover before the cap. */
  readonly pickerTotal = input(0);

  /** The popover opened or closed by itself. */
  readonly pickerOpenChange = output<boolean>();
  /** Search text typed in the popover. */
  readonly pickerQueryChange = output<string>();
  /** A unit picked in the popover's filter. */
  readonly unitFilterChange = output<string>();
  /** A candidate pressed: the node id to add to the active group. */
  readonly addRequirement = output<string>();
  /** «+ Crear grupo» at the foot of the popover. */
  readonly createGroup = output<void>();
  /** «Listo» at the foot of the popover. */
  readonly pickerDone = output<void>();

  // --- Footer ---------------------------------------------------------------------------------

  /** Status at the left of the footer. */
  readonly footerStatus = input.required<FooterStatus>();
  /** Unsaved changes in the open tab: shows «Descartar» and enables «Guardar». */
  readonly footerDirty = input(false);
  /** A save of the open tab in flight: disables both buttons. */
  readonly footerBusy = input(false);
  /** The open tab cannot be saved as it is: disables «Guardar». */
  readonly footerBlocked = input(false);
  /** Names of every node with a rule draft: the status tooltip when there is more than one. */
  readonly dirtyNames = input<readonly string[]>([]);

  /** Footer «Guardar»: the open tab only. */
  readonly save = output<void>();
  /** Footer «Descartar»: the open tab only. */
  readonly discard = output<void>();

  /** «XP mínimo»: its help shows only while the field has focus. */
  protected readonly xpFocused = signal(false);
}
