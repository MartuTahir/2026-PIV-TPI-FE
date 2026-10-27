import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  type GenericIconName,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { NodeCountedAttempt } from '../../data-access/challenge-attempt/node-feedback.service';
import type { MissingRule, NodeType } from '../../data-access/roadmap/roadmap.models';
import type { UnitNodeEntry } from '../../data-access/roadmap/unit-content';
import { VisitService } from '../../data-access/roadmap/visit.service';
import { explainRule, type ExplainedGroup } from '../../domain/missing-rule';
import { resolveStudentNodeStatus } from '../../domain/node-student-status';
import { NODE_BLOCK_REASON_LABEL, NODE_TYPE_LABEL } from '../labels';
import { MissingRuleComponent } from '../missing-rule/missing-rule.component';

function formatUnlockDate(availableAt: string, locale: string): { date: string; time: string } {
  if (!availableAt) return { date: '', time: '' };
  if (availableAt.includes(' ') && !availableAt.includes('T')) {
    const parts = availableAt.split(' ');
    return { date: parts[0], time: parts.slice(1).join(' ') };
  }
  const timestamp = Date.parse(availableAt);
  if (!isNaN(timestamp)) {
    const d = new Date(timestamp);
    const date = new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
    const time = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
    return { date, time };
  }
  return { date: availableAt, time: '' };
}

type StatusTone = 'success' | 'neutral' | 'gold' | 'danger';

/** Where a row sits in the list: to do now, blocked, or already done (read or passed). */
type RowGroup = 'open' | 'locked' | 'done';

/** Icon that tells the kind of node at a glance (the type is also written in the row). */
const TYPE_ICON: Record<NodeType, GenericIconName> = {
  theory: 'book',
  'theoretical-challenge': 'quiz',
  'practical-challenge': 'swords',
  boss: 'trophy',
  milestone: 'star',
};

/**
 * A node of the unit that sits under the fog of its stretch, with the node to complete first when
 * it is known: the page works it out from the world, the list only writes it.
 */
export interface FoggedNode {
  blockerId?: string;
  blockerName?: string;
  /** Unit of the blocker, only when it lives in another unit than the list's. */
  blockerUnit?: string;
}

/**
 * Where a row takes the character and how it reads. The whole card is a link to its node or, when
 * blocked, to the visible prerequisite that explains how to continue.
 */
interface RowAction {
  targetId: string;
  label: string;
  ariaLabel: string;
  button: boolean;
}

/** One row of the list, already resolved for the template. */
interface NodeRow {
  id: string;
  group: RowGroup;
  locked: boolean;
  title: string;
  meta: string;
  /** Why the node is locked, in words; empty when it is not. */
  reason: string;
  typeIcon: GenericIconName;
  statusLabel: string;
  statusTone: StatusTone;
  statusIcon: GenericIconName;
  selected: boolean;
  /** The one the student should do next. */
  next: boolean;
  /** What a locked node still waits for, written line by line; empty when it cannot be told. */
  notes: string[];
  /** Written note for a node under the fog; empty when it is not. */
  fog: string;
  /** The rule marked with what the student did, when the backend says what is left (T-59.3). */
  missingRule?: { explained: ExplainedGroup; missing: MissingRule };
  action?: RowAction;
}

/** A titled block of rows. */
interface RowGroupView {
  key: RowGroup;
  title: string;
  rows: NodeRow[];
}

/** Whether the student already did the node: a challenge passed, or a content read. */
export function isDone(node: UnitNodeEntry): boolean {
  if (node.type === 'theory') return node.readByMe === true || node.status === 'completed';
  return node.status === 'completed';
}

/** Every node a rule still waits for, in its elements and in its nested groups. */
function missingIdsOf(missing: MissingRule): string[] {
  return [...missing.missingElements, ...missing.missingGroups.flatMap(missingIdsOf)];
}

/**
 * Every node of a unit with its status and, when locked, why (HU-05 T-05.4, HU-14 T-14.2): the
 * student's entry point to each node of the unit's world. Each card links to that node (its chest,
 * its tower or, on the moon, the character that has it), and a locked card links to its visible
 * prerequisite when available. A locked node never reveals its title (HU-05 CA2) but always says why
 * it is locked and, when it can, which node to complete first (that one is visible, so it may be
 * named). Status and reason are always written, never only a color or an icon.
 *
 * Rows are grouped by what the student does with them: do now (the next step first), blocked and
 * done (folded). Pointing at a row lights its node on the map.
 */
@Component({
  selector: 'app-unit-node-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericIcon,
    MissingRuleComponent,
    TPipe,
  ],
  styleUrl: './unit-node-list.component.css',
  template: `
    <div class="panel" role="group" [attr.aria-label]="listLabel()">
      @for (group of groups(); track group.key) {
        <section class="group">
          @if (group.key === 'done') {
            <generic-button
              block
              variant="quiet"
              size="sm"
              [ariaExpanded]="doneOpen()"
              [ariaControls]="'unit-node-done'"
              (click)="doneOpen.set(!doneOpen())"
            >
              <generic-icon name="check" [size]="14" />
              {{ group.title }}
              <span class="group-count">{{ group.rows.length }}</span>
              <generic-icon
                class="done-chevron"
                [class.done-chevron-open]="doneOpen()"
                name="chevron"
                [size]="14"
              />
            </generic-button>
            @if (doneOpen()) {
              <div id="unit-node-done">
                <ng-container
                  [ngTemplateOutlet]="list"
                  [ngTemplateOutletContext]="{ rows: group.rows, label: group.title }"
                />
              </div>
            }
          } @else {
            <h3 class="group-title">
              {{ group.title }}
              <span class="group-count">{{ group.rows.length }}</span>
            </h3>
            <ng-container
              [ngTemplateOutlet]="list"
              [ngTemplateOutletContext]="{ rows: group.rows, label: group.title }"
            />
          }
        </section>
      }
    </div>

    <ng-template #list let-rows="rows" let-label="label">
      <ul class="node-list" [attr.aria-label]="label">
        @for (row of rows; track row.id) {
          <li>
            <generic-card padding="sm">
              <div
                class="node-card"
                [class.node-card-locked]="row.locked"
                (mouseenter)="highlighted.emit(row.id)"
                (mouseleave)="highlighted.emit(null)"
                (focusin)="highlighted.emit(row.id)"
                (focusout)="highlighted.emit(null)"
              >
                <div class="node-head">
                  <generic-icon class="node-type" [name]="row.typeIcon" [size]="18" />
                  <h4 class="node-title">
                    @if (row.action && !row.action.button) {
                      <a
                        class="node-title-link"
                        [routerLink]="worldLink()"
                        [queryParams]="{ node: row.action.targetId }"
                        queryParamsHandling="merge"
                        [attr.aria-label]="row.action.ariaLabel"
                        [attr.aria-current]="row.selected ? 'location' : null"
                        (click)="picked.emit(row.action.targetId)"
                      >
                        {{ row.title }}
                      </a>
                    } @else {
                      {{ row.title }}
                    }
                  </h4>
                  <generic-badge [tone]="row.statusTone" size="sm" class="node-status-badge">
                    <generic-icon [name]="row.statusIcon" [size]="12" />
                    {{ row.statusLabel }}
                  </generic-badge>
                </div>

                @if (row.next) {
                  <p class="node-next">
                    <generic-icon name="star" [size]="12" />
                    {{ 'unitNodeList.next' | t }}
                  </p>
                }
                @if (row.selected) {
                  <p class="node-here">
                    <generic-icon name="map" [size]="12" />
                    {{ 'unitNodeList.here' | t }}
                  </p>
                }
                @if (row.meta) {
                  <p class="node-meta">{{ row.meta }}</p>
                }
                @if (row.locked) {
                  @if (row.reason) {
                    <p class="node-reason">
                      {{ 'unitNodeList.reason' | t: { reason: row.reason } }}
                    </p>
                  }
                  @if (row.missingRule; as rule) {
                    <app-missing-rule
                      [explained]="rule.explained"
                      [missing]="rule.missing"
                      [names]="visibleNames()"
                    />
                  } @else {
                    @for (note of row.notes; track note) {
                      <p class="node-pending">{{ note }}</p>
                    }
                  }
                }
                @if (row.fog) {
                  <p class="node-fog">
                    <span aria-hidden="true">🌫️</span>
                    {{ row.fog }}
                  </p>
                }
                @if (row.action; as action) {
                  @if (action.button) {
                    <a
                      genericButton
                      size="sm"
                      class="node-action"
                      variant="secondary"
                      [routerLink]="worldLink()"
                      [queryParams]="{ node: action.targetId }"
                      queryParamsHandling="merge"
                      [attr.aria-label]="action.ariaLabel"
                      (click)="picked.emit(action.targetId)"
                    >
                      {{ action.label }}
                      <generic-icon name="arrow-right" [size]="14" />
                    </a>
                  }
                }
              </div>
            </generic-card>
          </li>
        }
      </ul>
    </ng-template>
  `,
})
export class UnitNodeListComponent {
  private readonly i18n = inject(I18nPort);
  private readonly visits = inject(VisitService);
  readonly nodes = input.required<readonly UnitNodeEntry[]>();
  readonly courseCohortId = input.required<string>();
  readonly sectionId = input.required<string>();
  readonly countedAttempts = input<ReadonlyMap<string, NodeCountedAttempt>>(new Map());
  /** Node whose chest the character is at, if any. */
  readonly selectedNodeId = input<string | null>();
  /**
   * Names of the nodes of the whole roadmap the student can see, by id: a rule may require a node
   * of another unit. The titles of this unit's own visible nodes win over them.
   */
  readonly nodeNames = input<ReadonlyMap<string, string>>(new Map());
  /** Name of the unit, so the list is announced as "Nodos de <name>"; optional. */
  readonly unitName = input<string | null>();
  /**
   * What the unit still waits for in words (HU-58, T-58.4): the units to complete and the XP
   * missing. A node locked by a previous unit shows it instead of the generic reason.
   */
  readonly unitLockReason = input<string | null>(null);
  /** The node the student should do next, if any: it goes first and is highlighted. */
  readonly nextNodeId = input<string | null>(null);
  /** Nodes whose stretch is still under the fog, by id, with what to complete first when known. */
  readonly fogged = input<ReadonlyMap<string, FoggedNode>>(new Map());
  /**
   * Prerequisites of each node of the unit, by id. Used to say which nodes are missing when the
   * backend does not tell (an older one sends no `missing`).
   */
  readonly prerequisiteIds = input<ReadonlyMap<string, readonly string[]>>(new Map());
  /**
   * Fires on every tap of a node, also when its `?node=` is already in the URL: tapping the same
   * node again does not change the URL, so the page would not notice it otherwise.
   */
  readonly picked = output<string>();
  /** The node the pointer or the focus is on, or null when it leaves: the map lights it. */
  readonly highlighted = output<string | null>();

  /** Whether the folded block of done nodes is open; it starts closed. */
  protected readonly doneOpen = signal(false);

  /** Accessible name of the list: the unit's own name when it is known. */
  protected readonly listLabel = computed(() => {
    const name = this.unitName()?.trim();
    this.i18n.lang();
    return name
      ? this.i18n.t('unitNodeList.listNamed', { name })
      : this.i18n.t('unitNodeList.list');
  });

  /** The unit's world; each row adds `?node=<id>` so the character goes to that node. */
  protected readonly worldLink = computed(() => [
    '/roadmap/play',
    this.courseCohortId(),
    this.sectionId(),
  ]);

  /** Names of the nodes the student sees; a locked one never reveals its title (HU-05 CA2). */
  protected readonly visibleNames = computed(
    () =>
      new Map([
        ...this.nodeNames(),
        ...this.nodes().flatMap(node => (node.title ? [[node.id, node.title] as const] : [])),
      ]),
  );

  protected readonly rows = computed((): NodeRow[] => {
    this.i18n.lang();
    const entries = this.nodes();
    const byId = new Map(entries.map(node => [node.id, node] as const));
    const lockedPerType = new Map<string, number>();
    return entries.map((node): NodeRow => {
      const isFogged = node.status !== 'locked' && !isDone(node) && this.fogged().has(node.id);
      if (isFogged) {
        const position = (lockedPerType.get(node.type) ?? 0) + 1;
        lockedPerType.set(node.type, position);
        return this.openRow(node, byId, position);
      }
      if (node.status === 'locked') {
        const position = (lockedPerType.get(node.type) ?? 0) + 1;
        lockedPerType.set(node.type, position);
        return this.lockedRow(node, position, byId);
      }
      return this.openRow(node, byId);
    });
  });

  /** Rows by block: what to do now (the next step first), what is blocked, what is done. */
  protected readonly groups = computed((): RowGroupView[] => {
    this.i18n.lang();
    const rows = this.rows();
    const open = rows.filter(row => row.group === 'open');
    const blocks: RowGroupView[] = [
      {
        key: 'open',
        title: this.i18n.t('unitNodeList.groupOpen'),
        // Stable sort: the next step goes first and the rest keep the order of the unit
        rows: [...open].sort((a, b) => Number(b.next) - Number(a.next)),
      },
      {
        key: 'locked',
        title: this.i18n.t('unitNodeList.groupLocked'),
        rows: rows.filter(row => row.group === 'locked'),
      },
      {
        key: 'done',
        title: this.i18n.t('unitNodeList.groupDone'),
        rows: rows.filter(row => row.group === 'done'),
      },
    ];
    return blocks.filter(block => block.rows.length > 0);
  });

  /** A locked node: no title (HU-05 CA2), why it is locked and, if it can, what to do first. */
  private lockedRow(
    node: UnitNodeEntry,
    position: number,
    byId: ReadonlyMap<string, UnitNodeEntry>,
  ): NodeRow {
    const names = this.visibleNames();
    const pendingIds = this.pendingIdsOf(node, byId);
    const pendingNames = pendingIds.flatMap(id => {
      const name = names.get(id);
      return name ? [`«${name}»`] : [];
    });
    const notes = this.lockNotesOf(node, pendingNames, pendingIds.length - pendingNames.length);
    const missingRule = this.missingRuleOf(node);
    // The reason is the generic "a previous node is missing": the notes say it better
    const reason =
      node.blockReason === 'prerequisite_pending' && (notes.length > 0 || missingRule)
        ? ''
        : this.lockReasonOf(node);
    // The first one the student can do right now, in this unit: the card links there.
    const target = pendingIds.find(id => {
      const entry = byId.get(id);
      return !!entry && entry.status !== 'locked' && !!names.get(id);
    });
    const targetName = target ? names.get(target) : undefined;
    return {
      id: node.id,
      group: 'locked',
      locked: true,
      title: this.i18n.t('unitNodeList.lockedTitle', {
        type: this.i18n.t(NODE_TYPE_LABEL[node.type]),
        position,
      }),
      meta: '',
      reason,
      typeIcon: TYPE_ICON[node.type],
      statusLabel: this.i18n.t('unitNodeList.locked'),
      statusTone: 'gold',
      statusIcon: 'lock',
      selected: false,
      next: false,
      notes,
      fog: '',
      missingRule,
      action: target && targetName ? this.goToAction(target, targetName) : undefined,
    };
  }

  /**
   * What a node locked by prerequisites waits for, in words: the nodes it can name, how many it
   * cannot (they are not shown to the student, so they stay unnamed, HU-05 CA2) and the XP it lacks.
   */
  private lockNotesOf(node: UnitNodeEntry, named: readonly string[], unnamed: number): string[] {
    if (node.blockReason !== 'prerequisite_pending') return [];
    const notes: string[] = [];
    if (named.length > 0) {
      notes.push(this.i18n.t('unitNodeList.completeFirst', { names: named.join(', ') }));
    }
    if (unnamed > 0) {
      const key =
        named.length > 0
          ? unnamed === 1
            ? 'unitNodeList.hiddenAlsoOne'
            : 'unitNodeList.hiddenAlsoMany'
          : unnamed === 1
            ? 'unitNodeList.hiddenOne'
            : 'unitNodeList.hiddenMany';
      notes.push(this.i18n.t(key, { count: unnamed }));
    }
    const xp = node.missing?.missingXp ?? 0;
    if (xp > 0) notes.push(this.i18n.t('unitNodeList.missingXp', { xp }));
    return notes;
  }

  /** A node the student can see: its title, kind, status and card destination. */
  private openRow(
    node: UnitNodeEntry,
    byId: ReadonlyMap<string, UnitNodeEntry>,
    lockedPosition?: number,
  ): NodeRow {
    const done = isDone(node);
    const status = this.statusOf(node);
    const fogged = done ? undefined : this.fogged().get(node.id);
    const blockerTarget =
      fogged?.blockerId && fogged.blockerName
        ? this.goToAction(fogged.blockerId, fogged.blockerName, fogged.blockerUnit)
        : undefined;
    const label = this.i18n.t(
      node.type === 'theory' ? 'unitNodeList.goContent' : 'unitNodeList.goChallenge',
    );
    return {
      id: node.id,
      group: done ? 'done' : fogged ? 'locked' : 'open',
      locked: false,
      title:
        fogged && lockedPosition
          ? this.i18n.t('unitNodeList.lockedTitle', {
              type: this.i18n.t(NODE_TYPE_LABEL[node.type]),
              position: lockedPosition,
            })
          : (node.title ?? ''),
      meta: this.i18n.t('unitNodeList.meta', {
        type: this.i18n.t(NODE_TYPE_LABEL[node.type]),
        requirement: this.i18n.t(
          node.isMandatory ? 'unitNodeList.mandatory' : 'unitNodeList.optional',
        ),
      }),
      reason: '',
      typeIcon: TYPE_ICON[node.type],
      statusLabel: fogged ? this.i18n.t('unitNodeList.locked') : status.label,
      statusTone: fogged ? 'gold' : status.tone,
      statusIcon: fogged ? 'lock' : status.icon,
      selected: node.id === this.selectedNodeId(),
      next: !done && !fogged && node.id === this.nextNodeId(),
      notes: [],
      fog: fogged
        ? fogged.blockerName
          ? fogged.blockerUnit
            ? this.i18n.t('unitNodeList.fogByInUnit', {
                name: fogged.blockerName,
                unit: fogged.blockerUnit,
              })
            : this.i18n.t('unitNodeList.fogBy', { name: fogged.blockerName })
          : this.i18n.t('unitNodeList.fogPlain')
        : '',
      action: blockerTarget ?? {
        targetId: node.id,
        label,
        ariaLabel: this.i18n.t('unitNodeList.goAria', { label, title: node.title ?? '' }),
        button: false,
      },
    };
  }

  private goToAction(targetId: string, name: string, unit?: string): RowAction {
    const label = unit
      ? this.i18n.t('unitNodeList.goToInUnit', { name, unit })
      : this.i18n.t('unitNodeList.goTo', { name });
    return {
      targetId,
      label,
      ariaLabel: this.i18n.t('unitNodeList.goAria', { label, title: name }),
      button: true,
    };
  }

  /** Why the node is locked, written: the generic reason, or the date or unit it waits for. */
  private lockReasonOf(node: UnitNodeEntry): string {
    const unitLockReason = this.unitLockReason();
    if (node.blockReason === 'unit_prerequisite_pending' && unitLockReason) return unitLockReason;
    if (node.blockReason === 'date_restricted' && node.availableAt) {
      const { date } = formatUnlockDate(node.availableAt, this.i18n.locale());
      return this.i18n.t(NODE_BLOCK_REASON_LABEL[node.blockReason], { date });
    }
    if (node.blockReason === 'exam_date_restricted' && node.availableAt) {
      const { date, time } = formatUnlockDate(node.availableAt, this.i18n.locale());
      return this.i18n.t(NODE_BLOCK_REASON_LABEL[node.blockReason], { date, time });
    }
    return this.i18n.t(NODE_BLOCK_REASON_LABEL[node.blockReason ?? 'unknown']);
  }

  /**
   * Nodes a locked one still waits for: what the backend says is left, or, on an older backend
   * that says nothing, the prerequisites of its rule that are not done yet in this unit.
   */
  private pendingIdsOf(node: UnitNodeEntry, byId: ReadonlyMap<string, UnitNodeEntry>): string[] {
    if (node.blockReason !== 'prerequisite_pending') return [];
    if (node.missing) return missingIdsOf(node.missing);
    return (this.prerequisiteIds().get(node.id) ?? []).filter(id => {
      const entry = byId.get(id);
      return !!entry && !isDone(entry);
    });
  }

  /** The rule of a node waiting for its prerequisites marked with what is done, if it can be told. */
  private missingRuleOf(node: UnitNodeEntry): NodeRow['missingRule'] {
    if (node.blockReason !== 'prerequisite_pending' || !node.rule || !node.missing)
      return undefined;
    const explained = explainRule(node.rule, node.missing);
    return explained ? { explained, missing: node.missing } : undefined;
  }

  /** Written status of a visible node: unified student badge or available. */
  private statusOf(node: UnitNodeEntry): {
    label: string;
    tone: StatusTone;
    icon: GenericIconName;
  } {
    const isVisited = this.visits.isChallengeOpened(this.courseCohortId(), node.id);
    const counted = this.countedAttempts().get(node.id);
    const badge = resolveStudentNodeStatus({
      nodeType: node.type,
      isRead: isDone(node),
      progressStatus: node.status,
      countedAttempt: counted,
      isVisited,
    });
    if (badge) {
      return {
        label: this.i18n.t(badge.labelKey, badge.labelParams),
        tone: badge.tone,
        icon: badge.icon,
      };
    }
    return { label: this.i18n.t('unitNodeList.available'), tone: 'neutral', icon: 'arrow-right' };
  }
}
