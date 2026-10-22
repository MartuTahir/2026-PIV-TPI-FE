import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericBadge, GenericIcon } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { MissingRule } from '../../data-access/roadmap/roadmap.models';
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

type StatusTone = 'green' | 'neutral' | 'gold';

/** One row of the list, already resolved for the template. */
interface NodeRow {
  id: string;
  locked: boolean;
  title: string;
  meta: string;
  /** Why the node is locked, in words; empty when it is not. */
  reason: string;
  statusLabel: string;
  statusTone: StatusTone;
  selected: boolean;
  /** The rule marked with what the student did, when the backend says what is left (T-59.3). */
  missingRule?: { explained: ExplainedGroup; missing: MissingRule };
}

/**
 * Every node of a unit with its status and, when locked, why (HU-05 T-05.4, HU-14 T-14.2): the
 * student's entry point to each node of the unit's world. Each visible node links to the same world
 * with `?node=<id>`, which takes the character to that node (its chest, its tower or, on the moon,
 * the character that has it). Status and reason are always
 * written, never only a color or an icon. A locked node never reveals its title and has no link
 * (HU-05 CA2), but it always says why it is locked: a missing reason reads as the generic one.
 */
@Component({
  selector: 'app-unit-node-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, GenericBadge, GenericIcon, MissingRuleComponent, TPipe],
  styles: `
    .node-list {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .node-row {
      display: flex;
      align-items: center;
      gap: calc(var(--space-2) + (var(--space-1) / 2));
      padding: calc(var(--space-2) + (var(--space-1) / 2)) var(--space-3);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-control);
      background: var(--bg-surface);
      color: var(--text-primary);
      text-decoration: none;
    }
    a.node-row:hover,
    a.node-row:focus-visible,
    .node-row[aria-current='location'] {
      border-color: var(--accent-secondary);
    }
    a.node-row:focus-visible {
      outline: 2px solid var(--accent-secondary);
      outline-offset: 2px;
    }
    .node-row-locked {
      border-style: dashed;
      background: var(--bg-surface-alt);
      color: var(--text-muted);
    }
    .node-main {
      display: flex;
      flex-grow: 1;
      flex-direction: column;
      gap: var(--space-1);
      /* Long titles (file names) must wrap inside the row instead of overflowing the panel */
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .node-title {
      font-size: 0.875rem;
      font-weight: 600;
    }
    .node-meta {
      font-size: 0.75rem;
      color: var(--text-muted);
    }
    /* Text cue for the current node: its border alone matches hover and focus. */
    .node-here {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--text-primary);
    }
    .node-reason {
      font-size: 0.75rem;
      color: var(--text-primary);
    }
  `,
  template: `
    <ul class="node-list" [attr.aria-label]="listLabel()">
      @for (row of rows(); track row.id) {
        <li>
          @if (row.locked) {
            <div class="node-row node-row-locked">
              <span class="node-main">
                <span class="node-title">{{ row.title }}</span>
                <span class="node-reason">
                  {{ 'unitNodeList.reason' | t: { reason: row.reason } }}
                </span>
                @if (row.missingRule; as rule) {
                  <app-missing-rule
                    [explained]="rule.explained"
                    [missing]="rule.missing"
                    [names]="visibleNames()"
                  />
                }
              </span>
              <generic-badge [tone]="row.statusTone" size="sm">{{ row.statusLabel }}</generic-badge>
            </div>
          } @else {
            <a
              class="node-row"
              [routerLink]="worldLink()"
              [queryParams]="{ node: row.id }"
              queryParamsHandling="merge"
              [attr.aria-current]="row.selected ? 'location' : null"
              (click)="picked.emit(row.id)"
            >
              <span class="node-main">
                <span class="node-title">{{ row.title }}</span>
                <span class="node-meta">{{ row.meta }}</span>
                @if (row.selected) {
                  <span class="node-here">
                    <generic-icon name="map" [size]="12" />
                    {{ 'unitNodeList.here' | t }}
                  </span>
                }
              </span>
              <generic-badge [tone]="row.statusTone" size="sm">{{ row.statusLabel }}</generic-badge>
            </a>
          }
        </li>
      }
    </ul>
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
  /**
   * Fires on every tap of a node, also when its `?node=` is already in the URL: tapping the same
   * node again does not change the URL, so the page would not notice it otherwise.
   */
  readonly picked = output<string>();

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
    const lockedPerType = new Map<string, number>();
    return this.nodes().map((node): NodeRow => {
      if (node.status === 'locked') {
        const position = (lockedPerType.get(node.type) ?? 0) + 1;
        lockedPerType.set(node.type, position);
        return {
          id: node.id,
          locked: true,
          title: this.i18n.t('unitNodeList.lockedTitle', {
            type: this.i18n.t(NODE_TYPE_LABEL[node.type]),
            position,
          }),
          meta: '',
          reason: ((): string => {
            const unitLockReason = this.unitLockReason();
            if (node.blockReason === 'unit_prerequisite_pending' && unitLockReason) {
              return unitLockReason;
            }
            if (node.blockReason === 'date_restricted' && node.availableAt) {
              const { date } = formatUnlockDate(node.availableAt, this.i18n.locale());
              return this.i18n.t(NODE_BLOCK_REASON_LABEL[node.blockReason], { date });
            }
            if (node.blockReason === 'exam_date_restricted' && node.availableAt) {
              const { date, time } = formatUnlockDate(node.availableAt, this.i18n.locale());
              return this.i18n.t(NODE_BLOCK_REASON_LABEL[node.blockReason], { date, time });
            }
            return this.i18n.t(NODE_BLOCK_REASON_LABEL[node.blockReason ?? 'unknown']);
          })(),
          statusLabel: this.i18n.t('unitNodeList.locked'),
          statusTone: 'gold',
          selected: false,
          missingRule: this.missingRuleOf(node),
        };
      }
      const status = this.statusOf(node);
      return {
        id: node.id,
        locked: false,
        title: node.title ?? '',
        meta: this.i18n.t('unitNodeList.meta', {
          type: this.i18n.t(NODE_TYPE_LABEL[node.type]),
          requirement: this.i18n.t(
            node.isMandatory ? 'unitNodeList.mandatory' : 'unitNodeList.optional',
          ),
        }),
        reason: '',
        statusLabel: status.label,
        statusTone: status.tone,
        selected: node.id === this.selectedNodeId(),
      };
    });
  });

  /** The rule of a node waiting for its prerequisites marked with what is done, if it can be told. */
  private missingRuleOf(node: UnitNodeEntry): NodeRow['missingRule'] {
    if (node.blockReason !== 'prerequisite_pending' || !node.rule || !node.missing)
      return undefined;
    const explained = explainRule(node.rule, node.missing);
    return explained ? { explained, missing: node.missing } : undefined;
  }

  /** Written status of a visible node: content is read/pending, the rest available/done/failed. */
  private statusOf(node: UnitNodeEntry): { label: string; tone: StatusTone } {
    if (node.type === 'theory') {
      const read = node.readByMe === true || node.status === 'completed';
      return read
        ? { label: this.i18n.t('unitNodeList.read'), tone: 'green' }
        : { label: this.i18n.t('unitNodeList.pending'), tone: 'neutral' };
    }
    if (node.status === 'completed')
      return { label: this.i18n.t('unitNodeList.completed'), tone: 'green' };
    if (node.status === 'failed')
      return { label: this.i18n.t('unitNodeList.failed'), tone: 'gold' };
    return { label: this.i18n.t('unitNodeList.available'), tone: 'neutral' };
  }
}
