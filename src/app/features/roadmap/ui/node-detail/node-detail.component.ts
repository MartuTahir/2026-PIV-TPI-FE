import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericCallout } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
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
  imports: [GenericBadge, GenericCallout, TPipe],
  styles: `
    .node-detail {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: var(--space-2) var(--space-4);
      align-items: center;
      margin: 0 0 var(--space-4);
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
        <dt>{{ 'nodeDetail.title' | t }}</dt>
        <dd>{{ d.title }}</dd>
        <dt>{{ 'nodeDetail.type' | t }}</dt>
        <dd>
          <generic-badge tone="primary" size="sm">{{ typeLabel(d) }}</generic-badge>
        </dd>
        <dt>{{ 'nodeDetail.status' | t }}</dt>
        <dd>
          <generic-badge [tone]="d.readByMe ? 'success' : 'neutral'" size="sm">
            {{ (d.readByMe ? 'nodeDetail.read' : 'nodeDetail.pending') | t }}
          </generic-badge>
        </dd>
        <dt>{{ 'nodeDetail.mandatoryness' | t }}</dt>
        <dd>{{ (d.isMandatory ? 'nodeDetail.mandatory' : 'nodeDetail.optional') | t }}</dd>
      </dl>
    } @else {
      <generic-callout tone="warning" [title]="'nodeDetail.lockedTitle' | t">
        {{ 'nodeDetail.lockedBody' | t }}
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

  private readonly i18n = inject(I18nPort);

  protected typeLabel(detail: UnlockedNodeDetail): string {
    this.i18n.lang();
    return this.i18n.t(NODE_TYPE_LABEL[detail.type]);
  }
}
