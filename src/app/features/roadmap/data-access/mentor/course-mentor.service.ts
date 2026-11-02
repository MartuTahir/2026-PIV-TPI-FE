import { Injectable, inject } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { LoggerService } from '../../../../core/logger/logger.service';
import { firstValueFrom, map, type Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http/http-generic.service';
import type { ApiResponse } from '../../../../core/models/api-response.model';
import { ApiError } from '../../../../core/models/problem-details.model';
import { cleanMentorName, type MentorLook, sanitizeMentorLook } from '../../domain/npc/mentor-look';

/** The course's guide character (HU-69, T-69.2). Null fields keep the defaults. */
export interface CourseMentor {
  /** Name the teacher chose, or null for Hernán. */
  name: string | null;
  /** Look the teacher chose, or null for Hernán's (each biome only adds its accessory). */
  look: MentorLook | null;
}

/** A course that never changed its guide: Hernán as he comes. */
export const DEFAULT_COURSE_MENTOR: CourseMentor = { name: null, look: null };

/** Backend body of `GET/PUT /roadmap/courses/{courseId}/mentor`. */
interface BackendCourseMentor {
  name: string | null;
  look: Record<string, unknown> | null;
}

/**
 * Reads and saves the course's guide character (`tpi-roadmap`, T-69.2). The look travels as an
 * opaque object, like the student's avatar; it is sanitized on the way in so an unknown value
 * never dresses the guide outside the teacher look.
 */
@Injectable({ providedIn: 'root' })
export class CourseMentorService {
  /** Optional like the avatar's: without HTTP (unit tests) the course keeps Hernán. */
  private readonly logger = inject(LoggerService);
  private readonly http = inject(HttpGenericService, { optional: true });

  /**
   * The course's guide. Never fails: if the backend does not answer, the world keeps Hernán.
   * @param courseCohortId course-cohort
   * @returns name and look, with null where the default goes
   */
  async mentorOf(courseCohortId: string): Promise<CourseMentor> {
    if (!this.http || !courseCohortId) return DEFAULT_COURSE_MENTOR;
    try {
      return await firstValueFrom(this.fetch(courseCohortId, { quiet: true }));
    } catch (error: unknown) {
      const status =
        error instanceof ApiError
          ? error.problem.status
          : typeof error === 'object' && error !== null && 'status' in error
            ? error.status
            : undefined;
      this.logger.error('Course mentor unavailable; using the default guide', { status });
      return DEFAULT_COURSE_MENTOR;
    }
  }

  /**
   * The course's guide, as an observable for the teacher's editor (errors reach the caller).
   * @param courseCohortId course-cohort
   * @param options `quiet` skips the global toast, for a reader that handles the failure itself
   *   (the world falls back to its default guide, the editor's Guide tab shows a callout)
   * @returns name and look
   */
  fetch(courseCohortId: string, options: { quiet?: boolean } = {}): Observable<CourseMentor> {
    return this.requireHttp()
      .get<ApiResponse<BackendCourseMentor>>(
        mentorUrl(courseCohortId),
        options.quiet ? { context: new HttpContext().set(SKIP_ERROR_TOAST, true) } : undefined,
      )
      .pipe(map(response => fromBackend(response.data)));
  }

  /**
   * Saves the guide (full replace). Blank name and null look go back to the defaults.
   * Only the course's owner professor, ADMIN or GESTOR can; anyone else gets a 403. Quiet: the
   * guide editor shows why a save failed under its form, so the global toast would repeat it.
   * @param courseCohortId course-cohort
   * @param mentor name and look
   * @returns what the backend saved
   */
  save(courseCohortId: string, mentor: CourseMentor): Observable<CourseMentor> {
    const body: BackendCourseMentor = {
      name: cleanMentorName(mentor.name),
      look: mentor.look ? { ...mentor.look } : null,
    };
    return this.requireHttp()
      .put<ApiResponse<BackendCourseMentor>, BackendCourseMentor>(mentorUrl(courseCohortId), body, {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(map(response => fromBackend(response.data)));
  }

  private requireHttp(): HttpGenericService {
    if (!this.http) throw new Error('CourseMentorService needs HttpGenericService');
    return this.http;
  }
}

function mentorUrl(courseCohortId: string): string {
  return `/roadmap/courses/${courseCohortId}/mentor`;
}

function fromBackend(data: BackendCourseMentor | null | undefined): CourseMentor {
  return {
    name: cleanMentorName(data?.name),
    look: sanitizeMentorLook(data?.look),
  };
}
