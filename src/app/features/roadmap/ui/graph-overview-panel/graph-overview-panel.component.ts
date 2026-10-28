import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericCard, GenericEmptyState } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

export interface GraphOverviewNodeCount {
  /** Localized node type label. */
  readonly label: string;
  readonly count: number;
}

export interface GraphOverviewCounts {
  readonly units: number;
  readonly subsections: number;
  readonly nodesByType: readonly GraphOverviewNodeCount[];
  readonly rules: number;
}

export interface GraphOverviewReviewItem {
  readonly id: string;
  readonly kind: 'section' | 'node';
  readonly name: string;
}

@Component({
  selector: 'app-graph-overview-panel',
  imports: [GenericButton, GenericCard, GenericEmptyState, TPipe],
  templateUrl: './graph-overview-panel.component.html',
  styleUrl: './graph-overview-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GraphOverviewPanelComponent {
  readonly counts = input.required<GraphOverviewCounts>();
  readonly reviewItems = input.required<readonly GraphOverviewReviewItem[]>();
  readonly reviewItemSelected = output<Pick<GraphOverviewReviewItem, 'id' | 'kind'>>();
}
