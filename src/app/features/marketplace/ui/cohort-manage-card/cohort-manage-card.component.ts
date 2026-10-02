import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericBadge, GenericButton, GenericIcon, GenericProgress } from '@2026-p4-fe/ui';

import {
  COHORT_MODALITY_OPTIONS,
  cohortDisplayName,
  readCohortSettings,
} from '../../../courses/data-access/cohort-settings.models';
import {
  CohortProfessorRole,
  CohortRole,
  CohortStatus,
  CourseCohortItem,
} from '../../../courses/data-access/course-cohort.models';
import {
  CATALOG_MANAGE_BLOCK_LABELS,
  catalogManageEligibility,
  formatCohortPeriod,
} from '../../data-access/catalog-manage-eligibility';
import {
  CohortCatalogSummaryState,
  activeOffersLabel,
  inactiveOffersLabel,
  lastUpdatedLabel,
} from '../../data-access/catalog-summary.models';
import { CohortTimelinePhase, cohortTimeline } from '../../data-access/cohort-timeline';

/** How the card is used: managing a cohort's vitrina, or entering its market. */
export type CohortCardMode = 'manage' | 'enter';

interface StatusConfig {
  label: string;
  tone: 'green' | 'gold' | 'neutral';
  icon: 'check' | 'clock' | 'folder';
}

const STATUS_CONFIGS: Record<CohortStatus, StatusConfig> = {
  ACTIVE: { label: 'Activa', tone: 'green', icon: 'check' },
  DRAFT: { label: 'Borrador', tone: 'gold', icon: 'clock' },
  ARCHIVED: { label: 'Archivada', tone: 'neutral', icon: 'folder' },
};

const ROLE_LABELS: Record<CohortProfessorRole, string> = {
  [CohortRole.Manager]: 'Gestor',
  [CohortRole.Professor]: 'Profesor',
  [CohortRole.ReadOnlyProfessor]: 'Profesor · lectura',
};

const TIMELINE_TONES: Record<CohortTimelinePhase, 'cyan' | 'green' | 'gold'> = {
  upcoming: 'gold',
  ongoing: 'cyan',
  finished: 'green',
};

/**
 * Presentational card for the marketplace cohort picker. Shows the cohort
 * name (its configured display name when set), status and the user's role in
 * the cohort, the period with how far it has run, and the modality when
 * configured; then either a "Gestionar vitrina" action or a block label,
 * decided by the pure eligibility rule. Follows the look of the Courses
 * cohort card: status accent bar and the cohort's configured color.
 */
@Component({
  selector: 'app-cohort-manage-card',
  standalone: true,
  imports: [RouterLink, GenericBadge, GenericButton, GenericIcon, GenericProgress],
  template: `
    <article
      class="cohort-manage-card"
      [class.status-active]="cohort().status === 'ACTIVE'"
      [class.status-draft]="cohort().status === 'DRAFT'"
      [class.status-archived]="cohort().status === 'ARCHIVED'"
      [class.has-color]="!!color()"
      [style.--cohort-color]="color() || null"
      [attr.aria-labelledby]="titleId()"
    >
      <div class="card-accent-bar" aria-hidden="true"></div>

      <header class="card-header">
        <div class="header-main">
          <h2 class="course-name" [id]="titleId()">
            @if (color()) {
              <span class="color-mark" aria-hidden="true"></span>
            }
            @if (primaryLink(); as link) {
              <a class="title-link" [routerLink]="link">{{ displayName() }}</a>
            } @else {
              {{ displayName() }}
            }
          </h2>
          @if (displayName() !== cohort().courseBaseName) {
            <p class="course-base-name">{{ cohort().courseBaseName }}</p>
          }
        </div>

        <div class="badges">
          <generic-badge [tone]="statusInfo().tone" appearance="solid" size="sm">
            <span class="badge-content">
              <generic-icon [name]="statusInfo().icon" [size]="12" />
              {{ statusInfo().label }}
            </span>
          </generic-badge>
          @if (mode() === 'manage' && roleLabel(); as role) {
            <generic-badge class="role-badge" tone="cyan" appearance="outline" size="sm">
              {{ role }}
            </generic-badge>
          }
        </div>
      </header>

      <dl class="card-body">
        <div class="info-chip">
          <dt class="chip-label">
            <generic-icon name="clock" [size]="14" />
            Período
          </dt>
          <dd class="chip-value period">{{ period() }}</dd>
        </div>

        @if (modalityLabel(); as modality) {
          <div class="info-chip">
            <dt class="chip-label">
              <generic-icon name="user" [size]="14" />
              Modalidad
            </dt>
            <dd class="chip-value">{{ modality }}</dd>
          </div>
        }

        @if (mode() === 'manage' && summary() !== undefined) {
          <div class="info-chip summary-chip">
            <dt class="chip-label">
              <generic-icon name="chest" [size]="14" />
              Vitrina
            </dt>
            @if (summary(); as figures) {
              <dd class="chip-value">
                {{ activeLabel() }}
                @if (inactiveLabel(); as inactive) {
                  <span class="chip-hint">· {{ inactive }}</span>
                }
              </dd>
              @if (updatedLabel(); as updated) {
                <dd class="chip-hint">{{ updated }}</dd>
              }
            } @else {
              <dd class="chip-value" aria-label="Resumen no disponible">—</dd>
            }
          </div>
        }

        @if (timeline(); as progress) {
          <div class="timeline">
            <dt class="visually-hidden">Avance de la cursada</dt>
            <dd>
              <generic-progress
                [value]="progress.percent"
                [max]="100"
                [tone]="timelineTone()"
                size="sm"
                [label]="progress.label"
                [showPercent]="progress.phase === 'ongoing'"
              />
            </dd>
          </div>
        }
      </dl>

      <footer class="card-footer">
        @if (mode() === 'enter') {
          <generic-button
            variant="gold"
            size="sm"
            [routerLink]="['/marketplace/course', cohort().id]"
          >
            Entrar al mercado
          </generic-button>
        } @else if (eligibility().canManage) {
          <generic-button
            variant="gold"
            size="sm"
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
      position: relative;
      display: flex;
      flex-direction: column;
      height: 100%;
      padding: 1.35rem;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 4px 16px -2px rgba(0, 0, 0, 0.05);
      transition:
        transform 0.18s cubic-bezier(0.16, 1, 0.3, 1),
        box-shadow 0.18s cubic-bezier(0.16, 1, 0.3, 1),
        border-color 0.18s ease;
    }

    .cohort-manage-card:hover,
    .cohort-manage-card:focus-within {
      transform: translateY(-4px);
      border-color: var(--border-highlight);
      box-shadow:
        0 12px 28px -4px rgba(0, 0, 0, 0.12),
        0 0 0 1px var(--border-highlight);
    }

    .card-accent-bar {
      position: absolute;
      inset: 0 0 auto;
      height: 4px;
      background: var(--border-subtle);
      transition:
        height 0.2s ease,
        box-shadow 0.2s ease;
    }

    .status-active .card-accent-bar {
      background: linear-gradient(90deg, var(--accent-success-fill), var(--accent-secondary-fill));
      box-shadow: 0 0 8px color-mix(in srgb, var(--accent-success-fill) 50%, transparent);
    }

    .status-draft .card-accent-bar {
      background: linear-gradient(90deg, var(--accent-gold-fill), var(--accent-gold));
    }

    .cohort-manage-card:hover .card-accent-bar,
    .cohort-manage-card:focus-within .card-accent-bar {
      height: 5px;
    }

    .status-active:hover .card-accent-bar {
      box-shadow: 0 0 14px var(--accent-success-fill);
    }

    /* Configured cohort color: tints the card, as in the Courses cohort card. */
    .cohort-manage-card.has-color {
      background: linear-gradient(
        165deg,
        color-mix(in srgb, var(--cohort-color) 16%, var(--bg-surface)) 0%,
        color-mix(in srgb, var(--cohort-color) 5%, var(--bg-surface)) 100%
      );
      border-color: color-mix(in srgb, var(--cohort-color) 45%, var(--border-subtle));
    }

    .cohort-manage-card.has-color:hover,
    .cohort-manage-card.has-color:focus-within {
      border-color: var(--cohort-color);
      box-shadow:
        0 14px 30px -4px rgba(0, 0, 0, 0.15),
        0 0 0 1px var(--cohort-color);
    }

    .cohort-manage-card.has-color .card-accent-bar,
    .color-mark {
      background: var(--cohort-color);
    }

    .title-link {
      color: inherit;
      text-decoration: none;
      border-radius: 4px;
      transition: color 0.15s ease;
    }

    .title-link:hover {
      color: var(--accent-gold);
      text-decoration: underline;
    }

    .title-link:focus-visible {
      outline: 2px solid var(--border-highlight);
      outline-offset: 2px;
    }

    .card-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.85rem;
      padding-bottom: 0.85rem;
      border-bottom: 1px solid var(--border-subtle);
    }

    .header-main {
      flex: 1;
      min-width: 0;
    }

    .course-name {
      margin: 0;
      font-size: 1.125rem;
      font-weight: 700;
      color: var(--text-primary);
      line-height: 1.35;
      letter-spacing: -0.01em;
    }

    .color-mark {
      display: inline-block;
      width: 0.75rem;
      height: 0.75rem;
      margin-right: 0.4rem;
      border-radius: 50%;
      vertical-align: middle;
      box-shadow: 0 0 6px var(--cohort-color);
    }

    .course-base-name {
      margin: 0.25rem 0 0;
      font-size: 0.8125rem;
      font-weight: 500;
      color: var(--text-muted);
    }

    .badges {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 0.35rem;
      flex-shrink: 0;
    }

    .badge-content,
    .chip-label {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .card-body {
      display: grid;
      gap: 0.65rem;
      margin: 0;
      padding: 0.95rem 0;
      flex-grow: 1;
    }

    /* dt and dd are direct children of each group, as a <dl> requires. */
    .info-chip {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
      padding: 0.55rem 0.85rem;
      background: var(--bg-surface-alt);
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      color: var(--text-muted);
      transition:
        background-color 0.15s ease,
        border-color 0.15s ease;
    }

    .info-chip:hover {
      border-color: color-mix(in srgb, var(--border-highlight) 60%, var(--border-subtle));
    }

    .cohort-manage-card.has-color .info-chip {
      background: color-mix(in srgb, var(--cohort-color) 8%, var(--bg-surface-alt));
      border-color: color-mix(in srgb, var(--cohort-color) 25%, var(--border-subtle));
    }

    .chip-label {
      font-size: 0.6875rem;
      font-weight: 600;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: var(--text-muted);
    }

    .chip-value {
      margin: 0;
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--text-primary);
    }

    .chip-hint {
      margin: 0;
      font-size: 0.75rem;
      font-weight: 400;
      color: var(--text-muted);
    }

    /* Vitrina Summary Chip - Featured Showcase */
    .summary-chip {
      background: linear-gradient(
        135deg,
        color-mix(in srgb, var(--accent-gold) 10%, var(--bg-surface-alt)) 0%,
        color-mix(in srgb, var(--accent-gold) 4%, var(--bg-surface-alt)) 100%
      );
      border: 1px solid color-mix(in srgb, var(--accent-gold) 40%, var(--border-subtle));
      border-left: 4px solid var(--accent-gold);
      box-shadow: 0 2px 8px color-mix(in srgb, var(--accent-gold) 8%, transparent);
    }

    .summary-chip .chip-label {
      color: var(--accent-gold);
      font-weight: 700;
    }

    .summary-chip .chip-value {
      font-size: 0.875rem;
      font-weight: 700;
      color: var(--text-primary);
    }

    .timeline {
      padding: 0.2rem 0;
    }

    .timeline dd {
      margin: 0;
    }

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    .card-footer {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      padding-top: 0.85rem;
      border-top: 1px solid var(--border-subtle);
    }

    .manage-block-label {
      font-size: 0.8125rem;
      color: var(--text-muted);
      font-style: italic;
    }

    @media (prefers-reduced-motion: reduce) {
      .cohort-manage-card {
        transition: none;
      }

      .cohort-manage-card:hover,
      .cohort-manage-card:focus-within {
        transform: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortManageCardComponent {
  readonly cohort = input.required<CourseCohortItem>();

  /**
   * `manage` (professors): role badge, vitrina summary and "Gestionar vitrina".
   * `enter` (students and other roles): "Entrar al mercado" to the course market.
   */
  readonly mode = input<CohortCardMode>('manage');

  /**
   * Where the card title leads: the manage page of a cohort the professor can
   * manage, or the course market in enter mode; no link for a blocked cohort.
   */
  readonly primaryLink = computed<string[] | null>(() => {
    const id = this.cohort().id;
    if (this.mode() === 'enter') {
      return ['/marketplace/course', id];
    }
    return this.eligibility().canManage ? ['/marketplace/manage', id] : null;
  });

  /**
   * Catalog figures of the cohort's vitrina: hidden while `undefined`
   * (loading or not requested), a dash when `null` (unavailable).
   */
  readonly summary = input<CohortCatalogSummaryState>(undefined);

  readonly activeLabel = computed(() => activeOffersLabel(this.summary()?.activeOffers ?? 0));

  readonly inactiveLabel = computed(() => inactiveOffersLabel(this.summary()?.inactiveOffers ?? 0));

  readonly updatedLabel = computed(() => lastUpdatedLabel(this.summary()?.lastUpdatedAt ?? null));

  readonly titleId = computed(() => `cohort-manage-title-${this.cohort().id}`);

  readonly displayName = computed(() => cohortDisplayName(this.cohort()));

  private readonly settings = computed(() => readCohortSettings(this.cohort().settings));

  readonly color = computed(() => this.settings().color);

  readonly modalityLabel = computed(() => {
    const modality = this.settings().modality;
    return modality ? (COHORT_MODALITY_OPTIONS.find(o => o.value === modality)?.label ?? '') : '';
  });

  readonly statusInfo = computed<StatusConfig>(
    () => STATUS_CONFIGS[this.cohort().status] ?? STATUS_CONFIGS.DRAFT,
  );

  readonly roleLabel = computed(() => ROLE_LABELS[this.cohort().professorRole] ?? '');

  readonly period = computed(() =>
    formatCohortPeriod(this.cohort().startDate, this.cohort().endDate),
  );

  /**
   * Course progress, only for an ACTIVE cohort: a draft has not started running
   * and an archived one is closed even if its end date is still ahead, so a
   * progress bar there would contradict the status badge.
   */
  readonly timeline = computed(() =>
    this.cohort().status === 'ACTIVE'
      ? cohortTimeline(this.cohort().startDate, this.cohort().endDate)
      : null,
  );

  readonly timelineTone = computed(() => TIMELINE_TONES[this.timeline()?.phase ?? 'ongoing']);

  readonly eligibility = computed(() => catalogManageEligibility(this.cohort()));

  readonly blockLabel = computed(() => {
    const eligibility = this.eligibility();
    return eligibility.canManage ? '' : CATALOG_MANAGE_BLOCK_LABELS[eligibility.reason];
  });
}
