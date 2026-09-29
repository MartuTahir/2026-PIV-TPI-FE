import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { CohortStatus, CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import {
  CATALOG_MANAGE_BLOCK_LABELS,
  catalogManageEligibility,
  formatCohortPeriod,
} from '../../data-access/catalog-manage-eligibility';

interface StatusConfig {
  label: string;
  tone: 'green' | 'gold' | 'neutral';
}

const STATUS_CONFIGS: Record<CohortStatus, StatusConfig> = {
  ACTIVE: { label: 'Activa', tone: 'green' },
  DRAFT: { label: 'Borrador', tone: 'gold' },
  ARCHIVED: { label: 'Archivada', tone: 'neutral' },
};

/**
 * Presentational card for the professor's catalog-manage cohort picker.
 * Shows courseBaseName, status badge and period, plus either a "Gestionar
 * vitrina" action or a block label, decided by the pure eligibility rule.
 */
@Component({
  selector: 'app-cohort-manage-card',
  standalone: true,
  imports: [RouterLink, GenericBadge, GenericButton],
  template: `
    <article class="cohort-manage-card">
      <header class="card-header">
        <h2 class="course-name">{{ cohort().courseBaseName }}</h2>
        <generic-badge [tone]="statusInfo().tone" appearance="solid" size="sm">
          {{ statusInfo().label }}
        </generic-badge>
      </header>

      <p class="period">{{ period() }}</p>

      <footer class="card-footer">
        @if (eligibility().canManage) {
          <generic-button
            variant="gold"
            size="sm"
            [attr.aria-label]="'Gestionar vitrina de ' + cohort().courseBaseName"
            [routerLink]="['/marketplace/manage', cohort().id]"
          >
            Gestionar vitrina
          </generic-button>
        } @else {
          <span class="manage-block-label">{{ blockLabel() }}</span>
        }
      </footer>
    </article>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }

    .cohort-manage-card {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      height: 100%;
      padding: 1.25rem;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 12px;
    }

    .card-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .course-name {
      margin: 0;
      font-size: 1.05rem;
      font-weight: 700;
    }

    .period {
      margin: 0;
      color: var(--text-muted);
      font-size: 0.875rem;
    }

    .card-footer {
      margin-top: auto;
      display: flex;
      justify-content: flex-end;
    }

    .manage-block-label {
      font-size: 0.8rem;
      color: var(--text-muted);
      font-style: italic;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortManageCardComponent {
  readonly cohort = input.required<CourseCohortItem>();

  readonly statusInfo = computed<StatusConfig>(
    () => STATUS_CONFIGS[this.cohort().status] ?? STATUS_CONFIGS.DRAFT,
  );

  readonly period = computed(() =>
    formatCohortPeriod(this.cohort().startDate, this.cohort().endDate),
  );

  readonly eligibility = computed(() => catalogManageEligibility(this.cohort()));

  readonly blockLabel = computed(() => {
    const eligibility = this.eligibility();
    return eligibility.canManage ? '' : CATALOG_MANAGE_BLOCK_LABELS[eligibility.reason];
  });
}
