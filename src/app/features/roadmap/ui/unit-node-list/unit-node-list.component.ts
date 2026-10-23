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
import type { MissingRule, NodeType } from '../../data-access/roadmap/roadmap.models';
import type { UnitNodeEntry } from '../../data-access/roadmap/unit-content';
import { explainRule, type ExplainedGroup } from '../../domain/missing-rule';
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

type StatusTone = 'success' | 'neutral' | 'gold';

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
 * Where a row takes the character and how it reads. Its title is the link, so the keyboard can
 * reach it and the action stays explicit.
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

/**
 * Every node of a unit with its status and, when locked, why (HU-05 T-05.4, HU-14 T-14.2): the
 * student's entry point to each node of the unit's world. Each row has a button that takes the
 * character to that node (its chest, its tower or, on the moon, the character that has it), and
 * so does a tap on the row. A locked node never reveals its title (HU-05 CA2) but always says why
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
                [class.node-card-next]="row.next"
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
                  <generic-badge [tone]="row.statusTone" size="sm">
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
                  }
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

  readonly nodes = input.required<readonly UnitNodeEntry[]>();
  readonly courseCohortId = input.required<string>();
  readonly sectionId = input.required<string>();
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
  /** The node the student should do next, if any: it goes first and gets the main button. */
  readonly nextNodeId = input<string | null>(null);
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
    const lockedPerType = new Map<string, number>();
    return entries.map((node): NodeRow => {
      if (node.status === 'locked') {
        const position = (lockedPerType.get(node.type) ?? 0) + 1;
        lockedPerType.set(node.type, position);
        return this.lockedRow(node, position);
      }
      return this.openRow(node);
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
  private lockedRow(node: UnitNodeEntry, position: number): NodeRow {
    const missingRule = this.missingRuleOf(node);
    return {
      id: node.id,
      group: 'locked',
      locked: true,
      title: this.i18n.t('unitNodeList.lockedTitle', {
        type: this.i18n.t(NODE_TYPE_LABEL[node.type]),
        position,
      }),
      meta: '',
      reason: this.lockReasonOf(node),
      typeIcon: TYPE_ICON[node.type],
      statusLabel: this.i18n.t('unitNodeList.locked'),
      statusTone: 'gold',
      statusIcon: 'lock',
      selected: false,
      next: false,
      missingRule,
    };
  }

  /** A node the student can see: its title, kind, status and the button that takes them there. */
  private openRow(node: UnitNodeEntry): NodeRow {
    const done = isDone(node);
    const status = this.statusOf(node);
    const label = this.i18n.t(
      node.type === 'theory' ? 'unitNodeList.goContent' : 'unitNodeList.goChallenge',
    );
    return {
      id: node.id,
      group: done ? 'done' : 'open',
      locked: false,
      title: node.title ?? '',
      meta: this.i18n.t('unitNodeList.meta', {
        type: this.i18n.t(NODE_TYPE_LABEL[node.type]),
        requirement: this.i18n.t(
          node.isMandatory ? 'unitNodeList.mandatory' : 'unitNodeList.optional',
        ),
      }),
      reason: '',
      typeIcon: TYPE_ICON[node.type],
      statusLabel: status.label,
      statusTone: status.tone,
      statusIcon: status.icon,
      selected: node.id === this.selectedNodeId(),
      next: !done && node.id === this.nextNodeId(),
      action: {
        targetId: node.id,
        label,
        ariaLabel: this.i18n.t('unitNodeList.goAria', { label, title: node.title ?? '' }),
        button: false,
      },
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

  /** The rule of a node waiting for its prerequisites marked with what is done, if it can be told. */
  private missingRuleOf(node: UnitNodeEntry): NodeRow['missingRule'] {
    if (node.blockReason !== 'prerequisite_pending' || !node.rule || !node.missing)
      return undefined;
    const explained = explainRule(node.rule, node.missing);
    return explained ? { explained, missing: node.missing } : undefined;
  }

  /** Written status of a visible node: content is read/pending, the rest available/done/failed. */
  private statusOf(node: UnitNodeEntry): {
    label: string;
    tone: StatusTone;
    icon: GenericIconName;
  } {
    if (node.type === 'theory') {
      return isDone(node)
        ? { label: this.i18n.t('unitNodeList.read'), tone: 'success', icon: 'check' }
        : { label: this.i18n.t('unitNodeList.pending'), tone: 'neutral', icon: 'clock' };
    }
    if (node.status === 'completed')
      return { label: this.i18n.t('unitNodeList.completed'), tone: 'success', icon: 'check' };
    if (node.status === 'failed')
      return { label: this.i18n.t('unitNodeList.failed'), tone: 'gold', icon: 'alert' };
    return { label: this.i18n.t('unitNodeList.available'), tone: 'neutral', icon: 'arrow-right' };
  }
}
