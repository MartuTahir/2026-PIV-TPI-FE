import { inject, Injectable } from '@angular/core';
import { catchError, combineLatest, delay, map, Observable, of } from 'rxjs';
import { RoadmapRoleService } from '../../roadmap/data-access/session/roadmap-role.service';
import { AvatarService } from '../../roadmap/data-access/avatar/avatar.service';
import { RankingDataPort } from './ranking-data.port';
import { RoadmapDataPort } from '../../roadmap/data-access/roadmap/roadmap-data.port';
import { Progress } from '../../roadmap/data-access/roadmap/roadmap.models';
import { RankingOrder, RankingRow, RankingAnonRow, RankingView } from './ranking.models';
import { cohortMock, CURRENT_STUDENT_ID } from './mocks/ranking.seed';
import { COURSE_SEED_ID } from '../../roadmap/data-access/mocks/seed';
import { sortCohort, percentileOf, zoneOf } from '../domain/ranking.rules';

/**
 * Implementation of {@link RankingDataPort} for Phases 0-2. Acts as the server: builds the
 * fixture cohort and TRIMS it according to the session role (06-contrato-api.md §3) —
 * it never returns the fully identified table to an ALUMNO.
 *
 * Phase 3: replaced by `HttpRankingAdapter` (one line in `app.config.ts`) and the
 * role filtering is done by the BFF with the token's identity.
 */
@Injectable()
export class InMemoryRankingAdapter extends RankingDataPort {
  private readonly roles = inject(RoadmapRoleService);
  private readonly avatarService = inject(AvatarService);
  // The rest of the cohort (`ranking.seed.ts`) is a deliberately fixed fixture
  // (it must not "dance" between loads), but my own row does have to reflect the
  // XP I actually earn — it is overridden here with the live `Progress` from the
  // `RoadmapDataPort` (the same data that feeds the HUD and the map).
  private readonly roadmapPort = inject(RoadmapDataPort);

  private currentOrder: RankingOrder = 'XP';

  /** Updates the ordering criterion for the in-memory cohort (T-45.11). */
  override updateRankingOrder(_roadmapId: string, order: RankingOrder): Observable<void> {
    this.currentOrder = order;
    return of(undefined);
  }

  /** Lives of the fixture row of that student; null when the student is not in the cohort. */
  getCurrentLives(_courseCohortId: string, studentId: string): Observable<number | null> {
    return of(cohortMock().find(row => row.studentId === studentId)?.lives ?? null);
  }

  /** The fixture course keeps the PAR-12 default of 3 lives. */
  getMaxLives(
    _courseCohortId: string,
    _studentId: string,
    _isOwn: boolean,
  ): Observable<number | null> {
    return of(3);
  }

  getRanking(_courseCohortId: string, _groupId?: string | null): Observable<RankingView> {
    return combineLatest({
      progress: this.roadmapPort.getProgress(CURRENT_STUDENT_ID, COURSE_SEED_ID),
      // HU-38: the level comes from the backend; if it is not available the fixture's one stays.
      level: this.roadmapPort.getMyLevel(COURSE_SEED_ID).pipe(catchError(() => of(null))),
    }).pipe(
      delay(300), // simulates the BFF's network latency
      map(({ progress, level }) => {
        const cohort = this.cohortWithMyXpReal(progress, level?.level);
        return this.roles.role() === 'STUDENT' ? this.studentView(cohort) : this.staffView(cohort);
      }),
    );
  }

  /**
   * Overrides XP and level of my row with the real Progress (avatar included: the own row
   * shows the "My character" one, not the deterministic mock) and re-sorts the cohort,
   * because my real XP may move me relative to the fixture.
   */
  private cohortWithMyXpReal(studentProgress: Progress, myLevel?: number): RankingRow[] {
    const base = cohortMock().map(f =>
      f.studentId === CURRENT_STUDENT_ID
        ? {
            ...f,
            avatar: this.avatarService.avatar(),
            xpTotal: studentProgress.xpTotal,
            nodeLevel: myLevel ?? f.nodeLevel,
          }
        : f,
    );
    const total = base.length;
    return sortCohort(base, this.currentOrder).map(row => ({
      ...row,
      percentile: percentileOf(row.position, total),
      zone: zoneOf(row.position, total),
    }));
  }

  /** RF-RNK-03: own row identified; everything else anonymized. */
  private studentView(cohort: RankingRow[]): RankingView {
    const total = cohort.length;
    const isMe = (f: RankingRow): boolean => f.studentId === CURRENT_STUDENT_ID;
    const me = cohort.find(isMe) ?? null;

    // The full list is shown anonymized EXCEPT the own row, which is
    // identified and highlighted inside the same list (not as a separate block).
    const list: (RankingRow | RankingAnonRow)[] = cohort.map(f => (isMe(f) ? f : anonymize(f)));
    const anon = cohort.map(anonymize);

    const cutoffs = this.cutoffs(cohort)
      ? {
          // Like the backend: the last row inside P90 and the first inside P10.
          p90: anon.filter(f => f.zone === 'p90').at(-1) ?? anon[0],
          p10: anon.find(f => f.zone === 'p10') ?? anon[anon.length - 1],
        }
      : null;

    return {
      role: 'STUDENT',
      me,
      top3: anon.slice(0, 3),
      bottom3: anon.slice(-3),
      cutoffs,
      list,
      totalEnrolled: total,
      availableGroups: [],
      rankingOrder: this.currentOrder,
      roadmapId: 'mock-roadmap-id',
    };
  }

  /** RF-RNK-10: zero anonymity, to audit before archiving the course. */
  private staffView(cohort: RankingRow[]): RankingView {
    const p90 = cohort.find(f => f.zone === 'p90')?.position;
    const p10 = cohort.find(f => f.zone === 'p10')?.position;
    return {
      role: 'TEACHER',
      rows: cohort,
      cutoffs: this.cutoffs(cohort) && p90 && p10 ? { p90, p10 } : null,
      totalEnrolled: cohort.length,
      availableGroups: [],
      rankingOrder: this.currentOrder,
      roadmapId: 'mock-roadmap-id',
    };
  }

  /** RF-RNK-09: percentiles active only with >= 10 enrolled. */
  private cutoffs(cohort: RankingRow[]): boolean {
    return cohort.some(f => f.zone !== 'none');
  }
}

/** Removes identity and adds a stable pseudonym by position. */
function anonymize(row: RankingRow): RankingAnonRow {
  const { studentId: _id, name: _n, lastName: _a, fileNumber: _l, ...rest } = row;
  return { ...rest, pseudonym: `Estudiante #${String(row.position).padStart(2, '0')}` };
}
