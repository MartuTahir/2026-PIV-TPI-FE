import { HttpContext } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { EMPTY, Observable, expand, reduce } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSkeleton,
  GenericTimeChart,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';
import { workProfileOptions } from '../../data-access/evidence-work-profile-options';
import {
  WORK_PROFILE_TYPES,
  cumulativeCode,
  externalInsertions,
  focusAbsences,
  formatDuration,
  totalAbsenceMs,
  type ExternalInsertion,
  type FocusAbsence,
} from '../../data-access/evidence-work-profile';
import { EVIDENCE_MAX_LIMIT, evidenceTimelineEndpoint } from '../../evidence-panel.service';
import { TimelineItem, TimelinePage } from '../../evidence-panel.models';
import { formatEvidenceTimestamp } from '../../evidence-timestamps';

/** Pages read at most: a guard against a cursor that never ends, far above a real session. */
const MAX_PAGES = 40;

/**
 * How the code of the attempt grew and when the student was away: a running line count with the pastes and
 * the blocks inserted at once marked on it, and the absences from the app with their duration and total.
 * It reads only the five event types it needs. It describes the timing; it never says that being away or
 * pasting was wrong.
 */
@Component({
  selector: 'app-evidence-work-profile',
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSkeleton,
    GenericTimeChart,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="work__head">
      <h3>{{ 'evidencePanel.integrity.work.title' | t }}</h3>
    </header>
    <p class="work__note" role="note">{{ 'evidencePanel.integrity.work.note' | t }}</p>
    @if (failed()) {
      <generic-empty-state
        [title]="'evidencePanel.integrity.loadError.title' | t"
        [description]="'evidencePanel.integrity.loadError.description' | t"
      >
        <generic-button action variant="secondary" (click)="load()">
          {{ 'evidencePanel.retry' | t }}
        </generic-button>
      </generic-empty-state>
    } @else if (loading()) {
      <generic-skeleton variant="text" [lines]="4" />
    } @else if (points().length === 0 && absences().length === 0) {
      <generic-empty-state
        [title]="'evidencePanel.integrity.work.empty.title' | t"
        [description]="'evidencePanel.integrity.work.empty.description' | t"
      />
    } @else {
      @if (points().length > 0) {
        <generic-time-chart
          caption=""
          [description]="'evidencePanel.integrity.work.chartDescription' | t"
          [options]="options()"
        />
        <p class="work__legend">{{ 'evidencePanel.integrity.work.legend' | t }}</p>
      }
      <p class="work__summary" role="status">
        {{ 'evidencePanel.integrity.work.summary' | t: summaryParams() }}
      </p>
      @if (absences().length > 0) {
        <h4>{{ 'evidencePanel.integrity.work.absencesTitle' | t }}</h4>
        <ul class="work__list">
          @for (absence of absences(); track absence.fromMs) {
            <li>{{ absenceText(absence) }}</li>
          }
        </ul>
      }
      @if (insertions().length > 0) {
        <h4>{{ 'evidencePanel.integrity.work.insertionsTitle' | t }}</h4>
        <ul class="work__list">
          @for (mark of insertions(); track mark.atMs + mark.type) {
            <li>{{ insertionText(mark) }}</li>
          }
        </ul>
      }
      @if (truncated()) {
        <generic-callout tone="warning">
          {{ 'evidencePanel.integrity.work.truncated' | t }}
        </generic-callout>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
      min-width: 0;
    }
    .work__head h3,
    h4 {
      margin: 0;
    }
    .work__note,
    .work__legend {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .work__summary {
      margin: 0;
      font-weight: 600;
    }
    .work__list {
      display: grid;
      gap: var(--space-1);
      margin: 0;
      padding-left: var(--space-5);
    }
  `,
})
export class EvidenceWorkProfileComponent {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  /** The attempt whose work is profiled. */
  readonly attemptId = input.required<string>();

  private readonly items = signal<readonly TimelineItem[]>([]);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly truncated = signal(false);

  readonly points = computed(() => cumulativeCode(this.items()));
  readonly insertions = computed(() => externalInsertions(this.items()));
  readonly absences = computed(() => focusAbsences(this.items()));
  readonly options = computed(() => {
    this.i18n.lang();
    return workProfileOptions(this.points(), this.insertions(), this.absences(), {
      lines: this.i18n.t('evidencePanel.integrity.work.lines'),
      paste: this.i18n.t('evidencePanel.integrity.work.paste'),
      insertion: this.i18n.t('evidencePanel.integrity.work.insertion'),
      absence: this.i18n.t('evidencePanel.integrity.work.absence'),
    });
  });
  readonly summaryParams = computed(() => ({
    away: this.durationText(totalAbsenceMs(this.absences())),
    absences: this.absences().length,
    insertions: this.insertions().length,
  }));

  constructor() {
    effect(() => {
      this.attemptId();
      untracked(() => this.load());
    });
  }

  /** Reads every page of the five event types, following the cursor up to the guard. */
  load(): void {
    const attemptId = this.attemptId();
    let pages = 0;
    this.loading.set(true);
    this.failed.set(false);
    this.truncated.set(false);
    const read = (cursor?: string): Observable<TimelinePage> =>
      this.http.get<TimelinePage>(evidenceTimelineEndpoint(attemptId), {
        params: {
          type: [...WORK_PROFILE_TYPES].sort().join(','),
          limit: EVIDENCE_MAX_LIMIT,
          ...(cursor ? { cursor } : {}),
        },
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      });
    read()
      .pipe(
        expand(page => {
          pages += 1;
          if (!page.nextCursor) return EMPTY;
          if (pages >= MAX_PAGES) {
            this.truncated.set(true);
            return EMPTY;
          }
          return read(page.nextCursor);
        }),
        reduce((all: TimelineItem[], page) => all.concat(page.items), []),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: all => {
          this.items.set(all);
          this.loading.set(false);
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  durationText(durationMs: number): string {
    const { minutes, seconds } = formatDuration(durationMs);
    return this.i18n.t('evidencePanel.integrity.work.duration', { minutes, seconds });
  }

  absenceText(absence: FocusAbsence): string {
    return this.i18n.t(
      absence.toMs === null
        ? 'evidencePanel.integrity.work.absenceOpen'
        : 'evidencePanel.integrity.work.absenceLine',
      {
        time: formatEvidenceTimestamp(new Date(absence.fromMs).toISOString(), this.i18n.locale()),
        duration: this.durationText(absence.durationMs),
      },
    );
  }

  insertionText(mark: ExternalInsertion): string {
    return this.i18n.t(
      mark.type === 'EDITOR_PASTE'
        ? 'evidencePanel.integrity.work.pasteLine'
        : 'evidencePanel.integrity.work.insertionLine',
      {
        time: formatEvidenceTimestamp(new Date(mark.atMs).toISOString(), this.i18n.locale()),
        file: mark.file ?? this.i18n.t('evidencePanel.integrity.work.unknownFile'),
      },
    );
  }
}
