import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge, GenericCallout } from '@2026-p4-fe/ui';

import type { NodeDetail, UnlockedNodeDetail } from '../../data-access/roadmap/roadmap.models';
import { NODE_TYPE_LABEL } from '../labels';

/**
 * Detail of a content node for the student (HU-05). Every state is written in text, never only
 * as an icon or color: "Leído"/"Pendiente" and the type go inside the badge. A locked node only
 * says that it exists — it never receives a title to show (CA2).
 */
@Component({
  selector: 'app-node-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge, GenericCallout],
  styles: `
    .node-detail {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.5rem 1rem;
      align-items: center;
      margin: 0 0 1rem;
      font-size: 0.875rem;
      color: var(--text-primary);
    }
    .node-detail dt {
      font-weight: 600;
      opacity: 0.8;
    }
    .node-detail dd {
      margin: 0;
    }
  `,
  template: `
    @if (unlocked(); as d) {
      <dl class="node-detail">
        <dt>Título</dt>
        <dd>{{ d.title }}</dd>
        <dt>Tipo</dt>
        <dd>
          <generic-badge tone="cyan" size="sm">{{ typeLabel(d) }}</generic-badge>
        </dd>
        <dt>Estado</dt>
        <dd>
          <generic-badge [tone]="d.readByMe ? 'green' : 'neutral'" size="sm">
            {{ d.readByMe ? 'Leído' : 'Pendiente' }}
          </generic-badge>
        </dd>
        <dt>Obligatoriedad</dt>
        <dd>{{ d.isMandatory ? 'Obligatorio' : 'Opcional' }}</dd>
      </dl>
    } @else {
      <generic-callout tone="gold" title="Contenido bloqueado">
        Este contenido existe, pero está bloqueado.
      </generic-callout>
    }
  `,
})
export class NodeDetailComponent {
  readonly detail = input.required<NodeDetail>();

  protected readonly unlocked = computed((): UnlockedNodeDetail | undefined => {
    const detail = this.detail();
    return detail.status === 'unlocked' ? detail : undefined;
  });

  protected typeLabel(detail: UnlockedNodeDetail): string {
    return NODE_TYPE_LABEL[detail.type];
  }
}
