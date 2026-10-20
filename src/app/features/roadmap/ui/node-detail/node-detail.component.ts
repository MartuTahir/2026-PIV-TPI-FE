import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import type { NodeDetail, UnlockedNodeDetail } from '../../data-access/roadmap/roadmap.models';

/**
 * Detail of a content node for the student (HU-05). Every state is written in text, never only
 * as an icon or color: "Leído"/"Pendiente" and the obligation go inside a badge, so the panel
 * keeps only what the student needs at a glance.
 * A locked node only says that it exists — it never receives a title to show (CA2).
 */
@Component({
  selector: 'app-node-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge, GenericCallout, TPipe],
  styles: `
    .node-detail {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      margin: 0 0 var(--space-4);
      color: var(--text-primary);
    }
    .node-detail-title {
      margin: 0;
      font-size: 0.95rem;
      font-weight: 600;
      line-height: 1.35;
      text-align: center;
      /* Long titles (file names) wrap inside the panel instead of overflowing it */
      overflow-wrap: anywhere;
    }
    .node-detail-badges {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-1);
    }
  `,
  template: `
    @if (unlocked(); as d) {
      <section class="node-detail">
        <p class="node-detail-title">{{ displayTitle(d.title) }}</p>
        <div class="node-detail-badges">
          <generic-badge [tone]="d.readByMe ? 'success' : 'neutral'" size="sm">
            {{ (d.readByMe ? 'nodeDetail.read' : 'nodeDetail.pending') | t }}
          </generic-badge>
          <generic-badge [tone]="d.isMandatory ? 'gold' : 'neutral'" size="sm">
            {{ (d.isMandatory ? 'nodeDetail.mandatory' : 'nodeDetail.optional') | t }}
          </generic-badge>
        </div>
      </section>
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

  private static readonly DOCUMENT_EXTENSION =
    /\.(pdf|docx?|pptx?|xlsx?|odt|ods|odp|txt|md|csv|zip|rar|7z|mp4|mp3|png|jpe?g|gif|webp)$/i;

  /** Backend titles are material file names: drop the extension and the " (2)" copy suffix. */
  protected displayTitle(title: string): string {
    const cleaned = title
      .replace(/\s*\(\d+\)$/, '')
      .replace(NodeDetailComponent.DOCUMENT_EXTENSION, '')
      .trim();
    return cleaned || title;
  }
}
