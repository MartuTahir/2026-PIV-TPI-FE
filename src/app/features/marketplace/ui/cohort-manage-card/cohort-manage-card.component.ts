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

export const ROLE_LABELS: Record<CohortProfessorRole, string> = {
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
 * decided by the pure eligibility rule. Takes the status accent bar and the
 * cohort's configured color from the Courses cohort card, on a raised
 * surface with a highlighted panel for the vitrina figures.
 */
@Component({
  selector: 'app-cohort-manage-card',
  standalone: true,
  imports: [RouterLink, GenericBadge, GenericButton, GenericIcon, GenericProgress],
  template: `
    <article
      class="cohort-manage-card"
      [class.mode-enter]="mode() === 'enter'"
      [class.mode-manage]="mode() === 'manage'"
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
        @if (mode() === 'enter') {
          <div class="info-chip market-hero-chip">
            <dt class="chip-label hero-chip-label">
              <generic-icon name="chest" [size]="14" />
              Mercado del curso
            </dt>
            <dd class="chip-value">Canjeá tus monedas por escudos, vidas y potenciadores</dd>
          </div>
        }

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
            class="enter-action-btn"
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
      padding: 1.25rem;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 4px 12px color-mix(in srgb, var(--text-primary) 8%, transparent);
      transition:
        transform 0.2s ease,
        box-shadow 0.2s ease,
        border-color 0.2s ease;
    }

    .cohort-manage-card:hover,
    .cohort-manage-card:focus-within {
      transform: translateY(-3px);
      border-color: var(--border-highlight);
      box-shadow: 0 10px 24px color-mix(in srgb, var(--text-primary) 16%, transparent);
    }

    .card-accent-bar {
      position: absolute;
      inset: 0 0 auto 0;
      height: 4px;
      background: var(--border-subtle);
    }

    .status-active .card-accent-bar {
      background: var(--accent-success-fill);
      /* Offset into the card: the article clips (overflow: hidden) whatever
         would glow outside it, so a centered glow would not show. */
      box-shadow: 0 3px 10px color-mix(in srgb, var(--accent-success-fill) 60%, transparent);
    }

    .status-draft .card-accent-bar {
      background: var(--accent-gold-fill);
    }

    /* Configured cohort color: tints the card, as in the Courses cohort card. */
    .cohort-manage-card.has-color {
      background: linear-gradient(
        165deg,
        color-mix(in srgb, var(--cohort-color) 16%, var(--bg-surface)),
        color-mix(in srgb, var(--cohort-color) 5%, var(--bg-surface))
      );
      border-color: color-mix(in srgb, var(--cohort-color) 45%, var(--border-subtle));
    }

    .cohort-manage-card.has-color:hover,
    .cohort-manage-card.has-color:focus-within {
      border-color: var(--cohort-color);
    }

    .cohort-manage-card.has-color .card-accent-bar,
    .color-mark {
      background: var(--cohort-color);
    }

    .card-header,
    .card-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }

    .card-header {
      align-items: flex-start;
      padding-bottom: 0.75rem;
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
    }

    .title-link {
      color: inherit;
      text-decoration: none;
    }

    .title-link:hover {
      color: var(--accent-gold);
      text-decoration: underline;
    }

    .title-link:focus-visible {
      outline: 2px solid var(--border-highlight);
      outline-offset: 2px;
    }

    .color-mark {
      display: inline-block;
      width: 0.75rem;
      height: 0.75rem;
      margin-right: 0.4rem;
      border-radius: 50%;
      vertical-align: middle;
    }

    .course-base-name {
      margin: 0.25rem 0 0;
      font-size: 0.8125rem;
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
      padding: 0.85rem 0;
      flex-grow: 1;
    }

    /* dt and dd are direct children of each group, as a <dl> requires. */
    .info-chip {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
      padding: 0.5rem 0.75rem;
      background: var(--bg-surface-alt);
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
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
      color: var(--text-muted);
    }

    .summary-chip {
      background: color-mix(in srgb, var(--accent-gold) 10%, var(--bg-surface-alt));
      border: 1px solid color-mix(in srgb, var(--accent-gold) 35%, var(--border-subtle));
      border-left: 4px solid var(--accent-gold);
    }

    .summary-chip .chip-label {
      color: var(--accent-gold);
      font-weight: 700;
    }

    .summary-chip .chip-value {
      font-size: 0.875rem;
      font-weight: 700;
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

    /* Enter mode reuses the chip styles and only adds the gold market accent. */
    .mode-enter:hover,
    .mode-enter:focus-within {
      border-color: var(--accent-gold);
    }

    .hero-chip-label {
      color: var(--accent-gold);
    }

    .enter-action-btn {
      flex: 1;
    }

    .card-footer {
      justify-content: flex-end;
      padding-top: 0.75rem;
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
