import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { httpStatusOf } from '../../../../core/models/problem-details.model';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { LocalDateTimePipe, LocalDayPipe } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { valueOr } from '../../../../core/http';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { StatusFamily, statusView } from '../../../../core/ui/status/status-tone';
import { CourseLookupService } from '../../../admin/data-access/course-lookup.service';
import { UserLookupService } from '../../../admin/data-access/user-lookup.service';
import { joinedPersonName } from '../../../chat/data-access/person-name';
import { CalibrationStatus, ProjectedCourseStatus } from '../../data-access/ia-governance.models';
import { IaGovernanceService } from '../../data-access/ia-governance.service';

/** i18n key of the label shown for each calibration status. */
const STATUS_LABELS: Record<CalibrationStatus, string> = {
  NO_CALIBRADA: 'iaGovernance.calibration.status.NO_CALIBRADA',
  EN_PROCESO: 'iaGovernance.calibration.status.EN_PROCESO',
  APROBADA: 'iaGovernance.calibration.status.APROBADA',
};

/** Status family per calibration status (`status-tone`): only an approved calibration reads as safe. */
const STATUS_FAMILIES: Record<CalibrationStatus, StatusFamily> = {
  NO_CALIBRADA: 'failed',
  EN_PROCESO: 'attention',
  APROBADA: 'done',
};

/** i18n key of the label shown for each projected course lifecycle status. */
const COURSE_STATUS_LABELS: Record<ProjectedCourseStatus, string> = {
  DRAFT: 'iaGovernance.calibration.courseStatus.DRAFT',
  ACTIVE: 'iaGovernance.calibration.courseStatus.ACTIVE',
  CLOSED: 'iaGovernance.calibration.courseStatus.CLOSED',
};

/**
 * Calibration console of one course (G02 HU2/6, T06).
 *
 * This is the screen the alerts deep-link to: the backend builds the target as
 * `/admin/ia-governance/calibration/{courseId}`, so the path is an external
 * contract and cannot be renamed without coordinating with notifications-service.
 *
 * The underlying endpoint is restricted to admins, so a docente titular
 * following their own alert is told what happened instead of being stranded on
 * a generic error.
 */
@Component({
  selector: 'app-course-calibration-page',
  standalone: true,
  imports: [
    DecimalPipe,
    LocalDateTimePipe,
    LocalDayPipe,
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    TPipe,
  ],
  template: `
    <main class="calibration-page" aria-labelledby="calibration-heading">
      <header class="page-header">
        <div class="header-titles">
          <h1 id="calibration-heading" class="page-title">
            {{ 'iaGovernance.calibration.title' | t }}
          </h1>
          <p class="course-name">{{ courseName() }}</p>
        </div>
        @if (canSeeAlerts()) {
          <a
            genericButton
            variant="ghost"
            size="sm"
            routerLink="/admin/alerts"
            [attr.aria-label]="'iaGovernance.calibration.seeAllAria' | t"
          >
            {{ 'iaGovernance.calibration.seeAll' | t }}
          </a>
        }
      </header>

      @if (calibrationResource.isLoading()) {
        <div class="state-container" role="status" aria-live="polite">
          <generic-spinner [label]="'iaGovernance.calibration.loading' | t" />
        </div>
      } @else if (isForbidden()) {
        <div class="state-container" role="alert" aria-live="assertive">
          <generic-callout tone="danger" [title]="'iaGovernance.calibration.restrictedTitle' | t">
            <p>{{ 'iaGovernance.calibration.restrictedText' | t }}</p>
          </generic-callout>
        </div>
      } @else if (isNotFound()) {
        <div
          class="state-container"
          role="region"
          [attr.aria-label]="'iaGovernance.calibration.notFoundRegion' | t"
        >
          <generic-empty-state
            [title]="'iaGovernance.calibration.noDataTitle' | t"
            [description]="'iaGovernance.calibration.noDataText' | t"
          />
        </div>
      } @else if (calibrationResource.error()) {
        <div class="state-container" role="alert" aria-live="assertive">
          <generic-callout tone="danger" [title]="'iaGovernance.calibration.errorTitle' | t">
            <p>{{ errorMessage() }}</p>
            <div class="callout-actions">
              <generic-button
                variant="ghost"
                size="sm"
                (click)="onRetry()"
                [ariaLabel]="'iaGovernance.calibration.retryAria' | t"
              >
                {{ 'iaGovernance.calibration.retry' | t }}
              </generic-button>
            </div>
          </generic-callout>
        </div>
      } @else if (calibration()) {
        @let data = calibration()!;
        <section
          class="calibration-card"
          [attr.aria-label]="'iaGovernance.calibration.cardAria' | t"
        >
          <div class="status-row">
            <generic-badge
              [tone]="statusView().tone"
              [appearance]="statusView().appearance"
              size="sm"
            >
              <span class="tpi-sr-only">
                {{ 'iaGovernance.calibration.statusAria' | t: { status: statusLabel() } }}
              </span>
              <span aria-hidden="true">{{ statusLabel() }}</span>
            </generic-badge>
            <span class="course-status">{{ courseStatusLabel() }}</span>
          </div>

          <dl class="facts">
            <div class="fact">
              <dt>{{ 'iaGovernance.calibration.lastDeviation' | t }}</dt>
              <dd>
                @if (data.lastDeviationScore !== null) {
                  {{ data.lastDeviationScore | number: '1.0-2' : locale() }}%
                } @else {
                  {{ 'iaGovernance.calibration.noMeasurements' | t }}
                }
              </dd>
            </div>
            <div class="fact">
              <dt>{{ 'iaGovernance.calibration.courseStart' | t }}</dt>
              <dd>
                {{
                  data.startsAt
                    ? (data.startsAt | localDay)
                    : ('iaGovernance.calibration.noProjectedDate' | t)
                }}
              </dd>
            </div>
            <div class="fact">
              <dt>{{ 'iaGovernance.calibration.approvedOn' | t }}</dt>
              <dd>
                {{
                  data.approvedAt
                    ? (data.approvedAt | localDateTime)
                    : ('iaGovernance.calibration.notApproved' | t)
                }}
              </dd>
            </div>
            <div class="fact">
              <dt>{{ 'iaGovernance.calibration.approvedBy' | t }}</dt>
              <dd>
                @if (data.approvedByDocenteId) {
                  {{ personLabel(data.approvedByDocenteId) }}
                } @else {
                  —
                }
              </dd>
            </div>
            <div class="fact">
              <dt>{{ 'iaGovernance.calibration.titular' | t }}</dt>
              <dd>
                @if (data.titularDocenteId) {
                  {{ personLabel(data.titularDocenteId) }}
                } @else {
                  {{ 'iaGovernance.calibration.unassigned' | t }}
                }
              </dd>
            </div>
            <div class="fact">
              <dt>{{ 'iaGovernance.calibration.lastUpdate' | t }}</dt>
              <dd>{{ data.updatedAt | localDateTime }}</dd>
            </div>
          </dl>
        </section>
      }
    </main>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .calibration-page {
        display: grid;
        gap: var(--page-gap);
      }

      .page-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 1rem;
        flex-wrap: wrap;
      }

      .page-title {
        font-size: 1.5rem;
        font-weight: 700;
        margin: 0;
        color: var(--tpi-text, #111827);
      }

      .course-name {
        margin: 0.25rem 0 0;
        color: var(--tpi-text-secondary, #374151);
      }

      .state-container {
        padding: 3rem 1rem;
        display: flex;
        justify-content: center;
        align-items: center;
      }

      .callout-actions {
        margin-top: 0.75rem;
      }

      .calibration-card {
        display: grid;
        gap: 1.25rem;
        padding: 1.25rem;
        background: var(--tpi-surface, #ffffff);
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.5rem);
      }

      .status-row {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        flex-wrap: wrap;
      }

      .course-status {
        font-size: 0.875rem;
        color: var(--tpi-text-secondary, #6b7280);
      }

      .facts {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
        gap: 1rem;
        margin: 0;
      }

      .fact dt {
        font-size: 0.75rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.02em;
        color: var(--tpi-text-secondary, #6b7280);
      }

      .fact dd {
        margin: 0.25rem 0 0;
        font-size: 0.9375rem;
        color: var(--tpi-text, #111827);
      }
    `,
  ],
  // The page owns the lookups, so the names it has read live as long as the page does.
  providers: [CourseLookupService, UserLookupService],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseCalibrationPageComponent {
  private readonly governanceService = inject(IaGovernanceService);
  private readonly courseLookup = inject(CourseLookupService);
  private readonly userLookup = inject(UserLookupService);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);

  /** The alerts screen is admin-only: a teacher following their own alert must not be sent to it. */
  readonly canSeeAlerts = computed(() => this.permissions.can('manageAlertThresholds'));

  /** Locale of the language, for the numbers of the template. */
  protected readonly locale = computed(() => this.i18n.locale());

  /** Course to inspect, bound from the `:courseId` route parameter. */
  readonly courseId = input.required<string>();

  /** Projected calibration state of the course. */
  readonly calibrationResource = this.governanceService.calibrationResource(() => this.courseId());

  /** Loaded projection, or undefined while loading or on failure. */
  readonly calibration = computed(() => valueOr(this.calibrationResource, undefined));

  /** Name of the course on screen: the page never shows its id. */
  readonly courseName = computed(() => this.courseLookup.label(this.courseId()));

  constructor() {
    // The course and the docentes of the projection are asked for by name.
    effect(() => {
      const courseId = this.courseId();
      const data = this.calibration();
      untracked(() => {
        this.courseLookup.request([courseId]);
        this.userLookup.request(
          [data?.titularDocenteId, data?.approvedByDocenteId].filter((id): id is string => !!id),
        );
      });
    });
  }

  /**
   * Full name of a docente of the projection: "..." while it is being read and
   * "Unnamed teacher" when it cannot be read. Never the id.
   */
  personLabel(id: string): string {
    const person = this.userLookup.users().get(id);
    const name = person ? joinedPersonName(person.firstNames, person.lastNames) : null;
    if (name) {
      return name;
    }
    const answered = this.userLookup.unknown().has(id) || this.userLookup.failed().has(id);
    return person || answered ? this.i18n.t('iaGovernance.calibration.unnamedTeacher') : '...';
  }

  /** HTTP status of the failure, when the resource failed with one. */
  private readonly errorStatus = computed(() => {
    const error: unknown = this.calibrationResource.error();
    return httpStatusOf(error);
  });

  /** User-facing message depending on server failure vs connection issue. */
  readonly errorMessage = computed(() => {
    this.i18n.lang();
    const status = this.errorStatus();
    if (status === 0) return this.i18n.t('iaGovernance.calibration.errors.offline');
    if (status !== null && status >= 500)
      return this.i18n.t('iaGovernance.calibration.errors.server');
    return this.i18n.t('iaGovernance.calibration.errors.generic');
  });

  /** The endpoint is admin-only, so a docente reaching it gets a 403. */
  readonly isForbidden = computed(() => this.errorStatus() === 403);

  /** No projection exists yet for this course. */
  readonly isNotFound = computed(() => this.errorStatus() === 404);

  /** Label of the calibration status, in the language of the app. */
  readonly statusLabel = computed(() => {
    this.i18n.lang();
    const status = this.calibration()?.status;
    return status ? this.i18n.t(STATUS_LABELS[status]) : '';
  });

  /** Badge look of the calibration status, from the shared status families. */
  readonly statusView = computed(() => {
    const status = this.calibration()?.status;
    return statusView(status ? STATUS_FAMILIES[status] : 'idle');
  });

  /** Label of the projected course lifecycle status, in the language of the app. */
  readonly courseStatusLabel = computed(() => {
    this.i18n.lang();
    const status = this.calibration()?.courseStatus;
    return status ? this.i18n.t(COURSE_STATUS_LABELS[status]) : '';
  });

  /** Retries the query after a network or API failure. */
  onRetry(): void {
    this.calibrationResource.reload();
  }
}
