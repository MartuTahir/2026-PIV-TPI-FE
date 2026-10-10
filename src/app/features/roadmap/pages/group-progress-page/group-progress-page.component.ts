import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericProgress,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { cohortParticipantName } from '../../../courses/data-access/cohort-groups.models';
import { CohortGroupsService } from '../../../courses/data-access/cohort-groups.service';
import { GroupProgressDataPort } from '../../data-access/group-progress/group-progress-data.port';
import type { GroupProgress } from '../../data-access/group-progress/group-progress.models';

/** Characters of the student id shown when Courses does not bring the name. */
const SHORT_ID_LENGTH = 8;

/** One row of the table, ready to render. */
interface ProgressLine {
  studentId: string;
  /** Name from Courses; null when the roster does not bring this student. */
  name: string | null;
  shortId: string;
  xp: number;
  completed: number;
  total: number;
}

/**
 * Progress of a group for the teacher (HU-45, T-45.3). The teacher picks one of the groups of the
 * cohort and sees how far each of its students got. The ranking is always the one of the whole
 * cohort: this selector only filters the progress.
 *
 * Groups and names come from Courses; the progress comes from Roadmap, which already resolves
 * which units each student sees in the group.
 */
@Component({
  selector: 'app-group-progress-page',
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericProgress,
    GenericSelect,
    GenericSpinner,
    RouterLink,
    TPipe,
  ],
  template: `
    <section class="group-progress" aria-labelledby="group-progress-title">
      <header class="page-head">
        <h1 id="group-progress-title">{{ 'groupProgress.title' | t }}</h1>
        <p>{{ 'groupProgress.lead' | t }}</p>
      </header>

      @if (groups.isLoading()) {
        <generic-spinner [label]="'groupProgress.loadingGroups' | t" />
      } @else if (groups.error()) {
        <generic-empty-state
          [title]="'groupProgress.groupsErrorTitle' | t"
          [description]="'groupProgress.retryHint' | t"
        >
          <generic-button action variant="secondary" size="sm" (click)="groups.reload()">
            {{ 'groupProgress.retry' | t }}
          </generic-button>
        </generic-empty-state>
      } @else if (groupOptions().length === 0) {
        <generic-empty-state
          [title]="'groupProgress.noGroupsTitle' | t"
          [description]="'groupProgress.noGroupsDescription' | t"
        />
      } @else {
        <div class="picker">
          <generic-select
            [label]="'groupProgress.groupLabel' | t"
            [placeholder]="'groupProgress.groupPlaceholder' | t"
            [options]="groupOptions()"
            [value]="groupId()"
            (valueChange)="groupId.set($event)"
          />
        </div>

        @if (!groupId()) {
          <p class="hint">{{ 'groupProgress.pickGroup' | t }}</p>
        } @else if (loading()) {
          <generic-spinner [label]="'groupProgress.loadingProgress' | t" />
        } @else if (progress() === null) {
          <generic-empty-state
            [title]="'groupProgress.progressErrorTitle' | t"
            [description]="'groupProgress.retryHint' | t"
          >
            <generic-button action variant="secondary" size="sm" (click)="retry()">
              {{ 'groupProgress.retry' | t }}
            </generic-button>
          </generic-empty-state>
        } @else if (lines().length === 0) {
          <generic-empty-state
            [title]="'groupProgress.emptyTitle' | t"
            [description]="'groupProgress.emptyDescription' | t"
          />
        } @else {
          <p class="summary" aria-live="polite">
            {{ 'groupProgress.summary' | t: { count: lines().length, group: groupName() } }}
          </p>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">{{ 'groupProgress.columns.student' | t }}</th>
                  <th scope="col" class="num">{{ 'groupProgress.columns.xp' | t }}</th>
                  <th scope="col">{{ 'groupProgress.columns.progress' | t }}</th>
                </tr>
              </thead>
              <tbody>
                @for (line of lines(); track line.studentId) {
                  <tr>
                    <th scope="row">
                      @if (line.name; as name) {
                        {{ name }}
                      } @else {
                        {{ 'groupProgress.unknownStudent' | t: { id: line.shortId } }}
                      }
                    </th>
                    <td class="num">{{ line.xp }}</td>
                    <td>
                      @if (line.total > 0) {
                        <!-- The kit bar shows its label, so the count is not repeated next to it. -->
                        <generic-progress
                          size="sm"
                          [value]="line.completed"
                          [max]="line.total"
                          [label]="
                            'groupProgress.nodes'
                              | t: { completed: line.completed, total: line.total }
                          "
                        />
                      } @else {
                        <span class="nodes">{{ 'groupProgress.noNodes' | t }}</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }

        <generic-callout tone="info" [title]="'groupProgress.rankingNoteTitle' | t">
          <p class="note">{{ 'groupProgress.rankingNote' | t }}</p>
          <a class="note-link" [routerLink]="['/ranking', courseId]">
            {{ 'groupProgress.rankingLink' | t }}
          </a>
        </generic-callout>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
      color: var(--tpi-text);
    }
    .group-progress {
      display: grid;
      gap: 1.25rem;
      max-width: 64rem;
      margin: 0 auto;
    }
    .page-head p {
      margin-top: 0.25rem;
      color: var(--tpi-text-secondary);
    }
    .picker {
      max-width: 20rem;
    }
    .hint,
    .summary {
      color: var(--tpi-text-secondary);
    }
    .table-wrap {
      overflow-x: auto;
      border: 1px solid var(--tpi-border);
      border-radius: 0.5rem;
      background: var(--tpi-surface);
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 0.625rem 0.75rem;
      text-align: left;
      border-bottom: 1px solid var(--tpi-border);
    }
    thead th {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary);
    }
    tbody th {
      font-weight: 600;
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .nodes {
      font-size: 0.8125rem;
      font-variant-numeric: tabular-nums;
      color: var(--tpi-text-secondary);
      white-space: nowrap;
    }
    .note {
      margin: 0 0 0.5rem;
    }
    .note-link {
      color: var(--tpi-primary);
      text-decoration: underline;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GroupProgressPageComponent {
  private readonly data = inject(GroupProgressDataPort);
  private readonly courses = inject(CohortGroupsService);

  /** Cohort of the route (`/roadmap/teacher/progress/:id`). */
  protected readonly courseId = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  /** Group chosen in the selector; empty until the teacher picks one. */
  protected readonly groupId = signal('');

  /** Bumped by `retry()` to ask for the progress again. */
  private readonly reloadCount = signal(0);

  /** Groups of the cohort, from Courses. */
  protected readonly groups = this.courses.listGroups(() => this.courseId || undefined);

  /** Roster of the cohort, only to show names: Roadmap answers with student ids. */
  private readonly roster = this.courses.listStudents(
    () => this.courseId || undefined,
    () => 0,
    () => '',
  );

  protected readonly groupOptions = computed<GenericSelectOption[]>(() =>
    (this.groups.hasValue() ? (this.groups.value() ?? []) : []).map(group => ({
      value: group.id,
      label: group.name,
    })),
  );

  protected readonly groupName = computed(
    () => this.groupOptions().find(option => option.value === this.groupId())?.label ?? '',
  );

  /**
   * `undefined` while loading, `null` when the fetch failed. Asks again when the group changes
   * or the teacher retries; without a group there is nothing to ask.
   */
  protected readonly progress = toSignal<GroupProgress | null | undefined>(
    combineLatest([toObservable(this.groupId), toObservable(this.reloadCount)]).pipe(
      switchMap(([groupId]) =>
        groupId
          ? this.data.getGroupProgress(this.courseId, groupId).pipe(
              map((progress): GroupProgress | null => progress),
              catchError(() => of(null)),
              startWith(undefined),
            )
          : of(undefined),
      ),
    ),
  );

  protected readonly loading = computed(() => this.progress() === undefined);

  private readonly namesByStudent = computed(() => {
    const names = new Map<string, string>();
    const participants = this.roster.hasValue() ? (this.roster.value()?.content ?? []) : [];
    for (const participant of participants) {
      if (participant.userId) names.set(participant.userId, cohortParticipantName(participant));
    }
    return names;
  });

  protected readonly lines = computed<ProgressLine[]>(() => {
    const names = this.namesByStudent();
    return (this.progress()?.students ?? []).map(student => ({
      studentId: student.studentId,
      name: names.get(student.studentId) ?? null,
      shortId: student.studentId.slice(0, SHORT_ID_LENGTH),
      xp: student.xpTotal,
      completed: student.completedNodes,
      total: student.totalNodes,
    }));
  });

  protected retry(): void {
    this.reloadCount.update(count => count + 1);
  }
}
