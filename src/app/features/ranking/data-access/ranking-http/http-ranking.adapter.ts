import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { API } from '../../../../core/config/api.config';
import { HttpGenericService } from '../../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { ApiResponse } from '../../../../core/models/api-response.model';
import type { PublicProfile } from '../../../../core/models/auth.model';
import type { CohortParticipant as GroupParticipant } from '../../../courses/data-access/cohort-groups.models';
import type { CohortParticipantPageResponse } from '../../../courses/data-access/cohort-participant.models';
import type { EnrollmentPageResponse } from '../../../courses/data-access/enrollment.models';
import { AvatarService } from '../../../roadmap/data-access/avatar/avatar.service';
import { RankingDataPort } from '../ranking-data.port';
import { RankingView } from '../ranking.models';
import { BackendRankingView } from './backend-ranking.dto';
import { SelfProfile, StudentIdentity, toRankingView } from './ranking-mapper';

/**
 * Name, last name and file number of a participant. Courses may send the names on the participant
 * or nested in `user`, and as `firstName` or `firstNames` (see `cohortParticipantName`).
 */
function identityOf(p: GroupParticipant & { studentNumber?: string | null }): StudentIdentity {
  const name = p.firstName ?? p.firstNames ?? p.user?.firstName ?? p.user?.firstNames;
  const lastName = p.lastName ?? p.lastNames ?? p.user?.lastName ?? p.user?.lastNames;
  const full = p.fullName ?? p.user?.fullName;
  return {
    name: name ?? (lastName ? '' : (full ?? p.email ?? p.user?.email ?? '')),
    lastName: lastName ?? '',
    fileNumber: p.studentNumber ?? '',
  };
}

/**
 * Identity of each staff row: Courses first (enrolment data), then the Users profile for what is
 * missing (file number, names) and for the photo, which only Users has.
 */
function merge(
  people: ReadonlyMap<string, StudentIdentity>,
  profiles: ReadonlyMap<string, PublicProfile>,
  fileNumbers: ReadonlyMap<string, string>,
): ReadonlyMap<string, StudentIdentity> {
  const ids = new Set([...people.keys(), ...profiles.keys(), ...fileNumbers.keys()]);
  const all = new Map<string, StudentIdentity>();
  for (const id of ids) {
    const known = people.get(id);
    const profile = profiles.get(id);
    all.set(id, {
      name: firstFilled(known?.name, profile?.firstNames),
      lastName: firstFilled(known?.lastName, profile?.lastNames),
      // The enrolment keeps the file number by the same student id the ranking uses.
      fileNumber: firstFilled(fileNumbers.get(id), known?.fileNumber, profile?.legajo),
      photoUrl: profile?.avatarUrl ?? null,
    });
  }
  return all;
}

/** First non-empty text: an empty string from one service still falls back to the other. */
function firstFilled(...values: (string | null | undefined)[]): string {
  return values.find(value => !!value?.trim()) ?? '';
}

/** API prefix under `environment.apiUrl`: the gateway routes `/api/roadmap/**` to tpi-roadmap. */
const ROADMAP_API_PREFIX = '/roadmap';

/** Page size Courses accepts for the participants list (same as `cohort-groups.service.ts`). */
const PARTICIPANTS_PAGE_SIZE = 100;

/**
 * HTTP implementation of {@link RankingDataPort} against `tpi-roadmap` (HU-24, T-24.4). The
 * server decides the view by the session role and enforces anonymity (RF-RNK-03): this adapter
 * never trims rows, it only maps them (`ranking-mapper.ts`). Errors are left untouched for the
 * caller, which explains each one in its error state, so the global error toast is skipped.
 */
@Injectable()
export class HttpRankingAdapter extends RankingDataPort {
  private readonly http = inject(HttpGenericService);
  private readonly auth = inject(AuthService);
  private readonly avatars = inject(AvatarService);

  override getRanking(courseCohortId: string): Observable<RankingView> {
    return this.http
      .get<ApiResponse<BackendRankingView>>(
        `${ROADMAP_API_PREFIX}/courses/${courseCohortId}/ranking`,
        { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
      )
      .pipe(
        switchMap((response: ApiResponse<BackendRankingView>) => {
          const view = response.data;
          if (view.role !== 'STAFF') return of(toRankingView(view, this.self()));
          const ids = view.rows.map(row => row.studentId).filter((id): id is string => !!id);
          return forkJoin([
            this.students(courseCohortId),
            this.profiles(ids),
            this.fileNumbers(courseCohortId),
          ]).pipe(
            map(([people, profiles, fileNumbers]) =>
              toRankingView(view, this.self(), merge(people, profiles, fileNumbers)),
            ),
          );
        }),
      );
  }

  /**
   * Name and file number of each student of the cohort, by user id, from Courses
   * (`GET /course/course-cohorts/{id}/participants?role=STUDENT`). The ranking endpoint only
   * brings ids; staff may see who each row is (RF-RNK-03). If Courses fails the table still
   * shows, with the short id in place of the name.
   */
  private students(courseCohortId: string): Observable<ReadonlyMap<string, StudentIdentity>> {
    return this.studentsPage(courseCohortId, 0).pipe(
      // Every page of the cohort, so no row of a big course is left without its name.
      switchMap(first => {
        const pages = Math.max(first.totalPages ?? 1, 1);
        const rest = Array.from({ length: pages - 1 }, (_, i) =>
          this.studentsPage(courseCohortId, i + 1),
        );
        return rest.length ? forkJoin(rest).pipe(map(more => [first, ...more])) : of([first]);
      }),
      map(pages => {
        const people = new Map<string, StudentIdentity>();
        for (const p of pages.flatMap(page => page?.content ?? [])) {
          if (p.userId) people.set(p.userId, identityOf(p));
        }
        return people;
      }),
      catchError(() => of(new Map<string, StudentIdentity>())),
    );
  }

  /**
   * File number of each enrolled student, by student id, from the cohort enrolments of Courses
   * (`GET /course/course-cohorts/{id}/enrollments`): the legajo declared when enrolling, keyed by
   * the same `studentId` the ranking sends. Every page is read; on failure the map is empty.
   */
  private fileNumbers(courseCohortId: string): Observable<ReadonlyMap<string, string>> {
    const page = (n: number): Observable<EnrollmentPageResponse> =>
      this.http.get<EnrollmentPageResponse>(
        `/course/course-cohorts/${encodeURIComponent(courseCohortId)}/enrollments?page=${n}&size=${PARTICIPANTS_PAGE_SIZE}`,
      );
    return page(0).pipe(
      switchMap(first => {
        const rest = Array.from({ length: Math.max(first.totalPages ?? 1, 1) - 1 }, (_, i) =>
          page(i + 1),
        );
        return rest.length ? forkJoin(rest).pipe(map(more => [first, ...more])) : of([first]);
      }),
      map(pages => {
        const byId = new Map<string, string>();
        for (const e of pages.flatMap(p => p?.content ?? [])) {
          if (e.studentId && e.studentNumber?.trim()) byId.set(e.studentId, e.studentNumber.trim());
        }
        return byId;
      }),
      catchError(() => of(new Map<string, string>())),
    );
  }

  private studentsPage(
    courseCohortId: string,
    page: number,
  ): Observable<{
    content?: (GroupParticipant & { studentNumber?: string | null })[];
    totalPages?: number;
  }> {
    const params = new URLSearchParams({
      role: 'STUDENT',
      page: String(page),
      size: String(PARTICIPANTS_PAGE_SIZE),
    });
    return this.http.get<CohortParticipantPageResponse & { content: GroupParticipant[] }>(
      `/course/course-cohorts/${encodeURIComponent(courseCohortId)}/participants?${params.toString()}`,
    );
  }

  /**
   * Public profile of each student (`GET /api/users/profile/{id}`, the same one the profile page
   * reads): photo, and the file number and names when Courses did not bring them. A profile that
   * fails is skipped, so one missing user never hides the table.
   */
  private profiles(ids: string[]): Observable<ReadonlyMap<string, PublicProfile>> {
    if (ids.length === 0) return of(new Map<string, PublicProfile>());
    return forkJoin(
      ids.map(id => this.http.get<PublicProfile>(API.profile(id)).pipe(catchError(() => of(null)))),
    ).pipe(
      map(list => {
        const byId = new Map<string, PublicProfile>();
        list.forEach((profile, i) => {
          if (profile) byId.set(ids[i], profile);
        });
        return byId;
      }),
    );
  }

  /**
   * Current lives from the student's progress (`GET /courses/{id}/students/{id}/progress`, the
   * same source as the world HUD). The backend lets ADMIN and the course professor read any
   * student and a student only their own (`ProgressController.CAN_VIEW`).
   */
  override getCurrentLives(courseCohortId: string, studentId: string): Observable<number | null> {
    return this.http
      .get<ApiResponse<{ currentLives?: number | null }>>(
        `${ROADMAP_API_PREFIX}/courses/${courseCohortId}/students/${studentId}/progress`,
      )
      .pipe(map(response => response.data?.currentLives ?? null));
  }

  /** The own row shows the session's name and the "My character" avatar. */
  private self(): SelfProfile {
    const user = this.auth.currentUser();
    return {
      id: user?.id ?? null,
      name: user?.firstName ?? '',
      lastName: user?.lastName ?? '',
      fileNumber: user?.legajo ?? '',
      avatar: this.avatars.avatar(),
      photoUrl: user?.avatarUrl ?? null,
    };
  }
}
