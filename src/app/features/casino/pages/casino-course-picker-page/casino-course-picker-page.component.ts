import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { catchError, distinctUntilChanged, forkJoin, map, of, startWith, switchMap } from 'rxjs';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCard,
  GenericEmptyState,
  GenericPageHeader,
  GenericSkeleton,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { SpringPagedModel } from '../../../../core/pagination';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { isRoomOpenNow, plainNumber } from '../../data-access/casino-room-display';
import { CasinoRoom } from '../../data-access/casino.models';
import { CasinoService } from '../../data-access/casino.service';
import { CasinoLoadErrorComponent } from '../../ui/casino-load-error/casino-load-error.component';

/**
 * Maximum courses for which the picker fetches room counts individually. Prevents N+1 storms
 * until a batched casino summary endpoint exists in `tpi-market`.
 */
export const MAX_PICKER_SUMMARY_COURSES = 8;

export interface CourseRoomSummary {
  readonly total: number;
  readonly open: number;
}

function summarizeCourseRooms(page: SpringPagedModel<CasinoRoom>): CourseRoomSummary {
  const rooms = page.content ?? [];
  const total = page.page?.totalElements ?? rooms.length;
  const open = rooms.filter(room => isRoomOpenNow(room)).length;
  return { total, open };
}

/**
 * Entry of the Game Room for every role: the active courses of the person (the same
 * `course-cohorts/me` the market picker reads) that have the game room enabled, enriched with
 * capped per-course room and open-now counts.
 */
@Component({
  selector: 'app-casino-course-picker-page',
  imports: [
    CasinoLoadErrorComponent,
    GenericBadge,
    GenericButtonStyle,
    GenericCard,
    GenericEmptyState,
    GenericPageHeader,
    GenericSkeleton,
    GenericText,
    GenericTitle,
    RouterLink,
    TPipe,
  ],
  template: `
    <section class="casino-page">
      <generic-page-header [title]="'casino.title' | t" [subtitle]="'casino.picker.subtitle' | t" />

      @if (courses(); as list) {
        @if (list.length === 0 && hasCohorts()) {
          <generic-empty-state
            [title]="'casino.picker.noneEnabledTitle' | t"
            [description]="'casino.picker.noneEnabledDescription' | t"
          />
        } @else if (list.length === 0) {
          <generic-empty-state
            [title]="'casino.picker.emptyTitle' | t"
            [description]="'casino.picker.emptyDescription' | t"
          >
            <a genericButton action variant="primary" size="sm" routerLink="/courses">
              {{ 'casino.picker.toCourses' | t }}
            </a>
          </generic-empty-state>
        } @else {
          <ul class="grid" [attr.aria-label]="'casino.picker.region' | t">
            @for (course of list; track course.id; let idx = $index) {
              <li>
                <generic-card [fill]="true" [stack]="true">
                  <div class="course">
                    <generic-title [level]="2">{{ course.name }}</generic-title>

                    @if (idx < maxSummaryCourses) {
                      @if (summaries(); as map) {
                        @if (map[course.id]; as summary) {
                          @if (summary.total === 0) {
                            <generic-text [muted]="true">
                              {{
                                (staff()
                                  ? 'casino.picker.roomsNone'
                                  : 'casino.picker.roomsNonePublished'
                                ) | t
                              }}
                            </generic-text>
                          } @else {
                            <div class="course-stats">
                              <span class="course-room-count tpi-num">
                                {{ roomCountLabel(summary.total) }}
                              </span>
                              <generic-badge
                                size="sm"
                                [tone]="summary.open > 0 ? 'success' : 'neutral'"
                              >
                                {{ openCountLabel(summary.open) }}
                              </generic-badge>
                            </div>
                          }
                        }
                      } @else {
                        <generic-skeleton variant="text" [lines]="1" aria-hidden="true" />
                      }
                    }

                    <a
                      genericButton
                      variant="primary"
                      size="sm"
                      [routerLink]="['/game-rooms', course.id]"
                      [attr.aria-label]="'casino.picker.enterAria' | t: { name: course.name }"
                    >
                      {{ 'casino.picker.enter' | t }}
                    </a>
                  </div>
                </generic-card>
              </li>
            }
          </ul>
        }
      } @else if (error(); as failure) {
        <app-casino-load-error [error]="failure" (retry)="reload()" />
      } @else {
        <div class="grid" role="status" [attr.aria-label]="'casino.picker.loading' | t">
          @for (placeholder of [0, 1, 2]; track placeholder) {
            <generic-skeleton variant="card" aria-hidden="true" />
          }
        </div>
      }
    </section>
  `,
  styleUrl: '../casino-pages.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoCoursePickerPageComponent {
  private readonly casino = inject(CasinoService);
  private readonly permissions = inject(PermissionsService);
  private readonly i18n = inject(I18nPort);

  protected readonly maxSummaryCourses = MAX_PICKER_SUMMARY_COURSES;
  protected readonly staff = computed(() => this.permissions.can('manageCourseCatalog'));

  // shortcut: the first 100 active courses, with no pager; page it if someone ever has more.
  private readonly cohorts = inject(CoursesService).getMyActiveCohortsResource(() => true);

  /** Whether the person has any active course, with or without the game room. */
  protected readonly hasCohorts = computed(() => (this.cohorts.value()?.content.length ?? 0) > 0);

  /** Courses with the game room enabled; `undefined` until the courses arrive. */
  protected readonly courses = computed(() =>
    this.cohorts
      .value()
      ?.content.filter(cohort => cohort.casinoEnabled === true)
      .map(cohort => ({ id: cohort.id, name: cohortDisplayName(cohort) })),
  );
  protected readonly error = computed(() => this.cohorts.error());

  private readonly summaryQuery = computed(() => {
    const list = this.courses();
    if (!list || list.length === 0) return null;
    const ids = list.slice(0, MAX_PICKER_SUMMARY_COURSES).map(course => course.id);
    return { staff: this.staff(), ids, key: `${this.staff()}:${ids.join(',')}` };
  });

  /**
   * Progressive per-course room counts for up to {@link MAX_PICKER_SUMMARY_COURSES} courses.
   * `undefined` while loading; a failed course maps to `null` so the card still navigates cleanly.
   */
  protected readonly summaries = toSignal<Record<string, CourseRoomSummary | null> | undefined>(
    toObservable(this.summaryQuery).pipe(
      distinctUntilChanged((prev, curr) => prev?.key === curr?.key),
      switchMap(query => {
        if (!query) return of({});
        const requests = Object.fromEntries(
          query.ids.map(id => [
            id,
            // error-toast-exempt: progressive room counts on the picker; a failure leaves the card without counts
            this.casino.listRooms(id, query.staff).pipe(
              map(page => summarizeCourseRooms(page)),
              catchError(() => of(null)),
            ),
          ]),
        );
        return forkJoin(requests).pipe(startWith(undefined));
      }),
    ),
    { initialValue: undefined },
  );

  protected roomCountLabel(total: number): string {
    this.i18n.lang();
    return this.i18n.t(
      total === 1 ? 'casino.picker.roomCountOne' : 'casino.picker.roomCountOther',
      {
        n: plainNumber(this.i18n, total),
      },
    );
  }

  protected openCountLabel(open: number): string {
    this.i18n.lang();
    if (open === 0) return this.i18n.t('casino.picker.openCountNone');
    return this.i18n.t(open === 1 ? 'casino.picker.openCountOne' : 'casino.picker.openCountOther', {
      n: plainNumber(this.i18n, open),
    });
  }

  protected reload(): void {
    this.cohorts.reload();
  }
}
