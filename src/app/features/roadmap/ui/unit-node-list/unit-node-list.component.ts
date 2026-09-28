import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericBadge } from '@2026-p4-fe/ui';

import type { NodeDetail } from '../../data-access/roadmap/roadmap.models';
import { NODE_TYPE_LABEL } from '../labels';

type StatusTone = 'green' | 'neutral' | 'gold';

/** One row of the list, already resolved for the template. */
interface NodeRow {
  id: string;
  locked: boolean;
  title: string;
  meta: string;
  statusLabel: string;
  statusTone: StatusTone;
  selected: boolean;
}

/**
 * Content nodes of a unit with their status (HU-05, T-05.4), shown as a panel of the unit's world:
 * the student's entry point to the detail. Each visible node links to the same world with
 * `?node=<id>`, which takes the character to that node's chest (where the detail and the reading
 * are). The status is always written ("Leído" / "Pendiente" / "Bloqueado"), never only a color.
 * A locked node only says that it exists — it has no title and no link (CA2).
 */
@Component({
  selector: 'app-unit-node-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, GenericBadge],
  styles: `
    .node-list {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .node-row {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      padding: 0.625rem 0.75rem;
      border: 1px solid var(--border-subtle);
      border-radius: 4px;
      background: var(--bg-surface);
      color: var(--text-primary);
      text-decoration: none;
    }
    a.node-row:hover,
    .node-row[aria-current='location'] {
      border-color: var(--accent-secondary);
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
      gap: 0.25rem;
    }
    .node-title {
      font-size: 0.875rem;
      font-weight: 600;
    }
    .node-meta {
      font-size: 0.75rem;
      color: var(--text-muted);
    }
  `,
  template: `
    <ul class="node-list" aria-label="Contenidos de la unidad">
      @for (row of rows(); track row.id) {
        <li>
          @if (row.locked) {
            <div class="node-row node-row-locked">
              <span class="node-main">
                <span class="node-title">{{ row.title }}</span>
              </span>
              <generic-badge [tone]="row.statusTone" size="sm">{{ row.statusLabel }}</generic-badge>
            </div>
          } @else {
            <a
              class="node-row"
              [routerLink]="worldLink()"
              [queryParams]="{ node: row.id }"
              [attr.aria-current]="row.selected ? 'location' : null"
            >
              <span class="node-main">
                <span class="node-title">{{ row.title }}</span>
                <span class="node-meta">{{ row.meta }}</span>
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
  readonly nodes = input.required<readonly NodeDetail[]>();
  readonly courseCohortId = input.required<string>();
  readonly sectionId = input.required<string>();
  /** Node whose chest the character is at, if any. */
  readonly selectedNodeId = input<string | null>();

  /** The unit's world; each row adds `?node=<id>` so the character goes to that chest. */
  protected readonly worldLink = computed(() => [
    '/roadmap/play',
    this.courseCohortId(),
    this.sectionId(),
  ]);

  protected readonly rows = computed((): NodeRow[] =>
    this.nodes().map((node, index): NodeRow => {
      if (node.status === 'locked') {
        return {
          id: node.id,
          locked: true,
          title: `Contenido ${index + 1} · bloqueado`,
          meta: '',
          statusLabel: 'Bloqueado',
          statusTone: 'gold',
          selected: false,
        };
      }
      return {
        id: node.id,
        locked: false,
        title: node.title,
        meta: `${NODE_TYPE_LABEL[node.type]} · ${node.isMandatory ? 'Obligatorio' : 'Opcional'}`,
        statusLabel: node.readByMe ? 'Leído' : 'Pendiente',
        statusTone: node.readByMe ? 'green' : 'neutral',
        selected: node.id === this.selectedNodeId(),
      };
    }),
  );
}
