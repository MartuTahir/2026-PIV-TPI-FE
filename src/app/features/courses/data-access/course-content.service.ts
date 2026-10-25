import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Observable, catchError, forkJoin, from, map, of, switchMap, throwError } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { ContentRelinkService } from '../../roadmap/data-access/content-relink/content-relink.service';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';

import {
  CourseContent,
  CourseContentCreated,
  CourseContentDownload,
  CourseContentDraft,
  CreateCourseContentRequest,
  mimeTypeFor,
} from './course-content.models';

/**
 * Data-access service for the academic content of a cohort (tpi-course).
 *
 * Wraps the endpoints:
 * - GET    /course/course-cohorts/{courseCohortId}/contents[?course_section_id=|?include_sections=true]
 * - GET    /course/course-sections/{courseSectionId}/contents
 * - POST   /course/course-cohorts/{courseCohortId}/contents
 * - POST   /course/course-contents/{courseContentId}/confirm
 * - GET    /course/course-contents/{courseContentId}/download-url
 * - DELETE /course/course-contents/{courseContentId}
 *
 * The models are camelCase; the global case converter interceptor translates them
 * to and from the snake_case names of the contract. Query parameters are not
 * translated, so they are written in snake_case here. A file never goes through
 * the backend: it is uploaded straight to the object storage with a signed URL,
 * in three steps (ask for the URL, PUT the bytes, confirm).
 */
@Injectable({ providedIn: 'root' })
export class CourseContentService {
  private readonly httpService = inject(HttpGenericService);
  private readonly relinkService = inject(ContentRelinkService, { optional: true });

  /**
   * Declarative query resource listing the available content of a cohort. With a
   * section it lists that section's content; without it, the cohort's own; with
   * `includeSections` it lists everything at once (the cohort's own first, then
   * each section the user can open). Paused while no cohort id is available.
   *
   * @param courseCohortId Signal returning the cohort identifier (or undefined).
   * @param courseSectionId Signal returning the section identifier, or undefined for the cohort's own.
   * @param includeSections Signal returning true to list the cohort and all its sections.
   */
  listContents(
    courseCohortId: () => string | undefined,
    courseSectionId: () => string | undefined = () => undefined,
    includeSections: () => boolean = () => false,
  ): HttpResourceRef<CourseContent[] | undefined> {
    return this.httpService.resource<CourseContent[]>(() => {
      const cohortId = courseCohortId();
      if (!cohortId) {
        return undefined;
      }
      const sectionId = courseSectionId();
      let query = '';
      if (sectionId) {
        query = `?course_section_id=${encodeURIComponent(sectionId)}`;
      } else if (includeSections()) {
        query = '?include_sections=true';
      }
      return `/course/course-cohorts/${cohortId}/contents${query}`;
    });
  }

  /**
   * Declarative query resource listing the available content of one section. Paused
   * while the cohort or section identifier is unavailable.
   *
   * @param courseSectionId Signal returning the section identifier (or undefined).
   */
  listSectionContents(
    courseCohortId: () => string | undefined,
    courseSectionId: () => string | undefined,
  ): HttpResourceRef<CourseContent[] | undefined> {
    return this.httpService.resource<CourseContent[]>(() => {
      const cohortId = courseCohortId();
      const sectionId = courseSectionId();
      if (!cohortId || !sectionId) {
        return undefined;
      }
      return `/course/course-cohorts/${cohortId}/contents?course_section_id=${encodeURIComponent(sectionId)}`;
    });
  }

  /**
   * Query resource listing the contents of several sections at once, keyed by section id: one
   * read per section, all in parallel. It feeds summaries, so a failure shows no toast. Paused
   * while the cohort is unknown; without sections it holds an empty record.
   *
   * @param courseCohortId Signal returning the cohort identifier (or undefined).
   * @param courseSectionIds Signal returning the identifiers of the sections to read.
   */
  listContentsBySection(
    courseCohortId: () => string | undefined,
    courseSectionIds: () => readonly string[],
  ): ResourceRef<Record<string, CourseContent[]> | undefined> {
    return rxResource({
      params: () => ({ cohortId: courseCohortId(), sectionIds: courseSectionIds() }),
      stream: ({ params }) => {
        if (!params.cohortId) {
          return of(undefined);
        }
        if (params.sectionIds.length === 0) {
          return of({});
        }
        const context = new HttpContext().set(SKIP_ERROR_TOAST, true);
        const reads = params.sectionIds.map(sectionId =>
          this.httpService
            .get<CourseContent[]>(
              `/course/course-cohorts/${params.cohortId}/contents?course_section_id=${encodeURIComponent(sectionId)}`,
              { context },
            )
            .pipe(map(contents => [sectionId, contents ?? []] as const)),
        );
        return forkJoin(reads).pipe(map(entries => Object.fromEntries(entries)));
      },
    });
  }

  /**
   * Registers content. A link or an external video is available at once; a file is
   * registered as pending and the answer carries where to upload it.
   *
   * @param courseCohortId Identifier of the cohort.
   * @param payload What to publish.
   */
  create(
    courseCohortId: string,
    payload: CreateCourseContentRequest,
  ): Observable<CourseContentCreated> {
    return this.httpService.post<CourseContentCreated, CreateCourseContentRequest>(
      `/course/course-cohorts/${courseCohortId}/contents`,
      payload,
    );
  }

  /**
   * Step 2 of a file: PUT the bytes straight to the object storage.
   *
   * Native `fetch` on purpose: the target is another origin and must carry no
   * cookies, interceptors or Authorization header (the storage rejects a request
   * with two signatures). The Content-Type must be the one signed in step 1.
   *
   * @param uploadUrl Signed URL returned by {@link create}.
   * @param file The file to upload.
   * @param contentType The exact Content-Type returned by {@link create}.
   */
  uploadBytes(uploadUrl: string, file: File, contentType: string): Observable<void> {
    return from(
      fetch(uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': contentType },
        credentials: 'omit',
      }),
    ).pipe(
      map(response => {
        if (!response.ok) {
          throw new Error(`File upload failed with status ${response.status}`);
        }
      }),
    );
  }

  /**
   * Step 3 of a file: tell the backend the object is uploaded, so it verifies it.
   *
   * @param courseContentId Identifier of the pending file.
   */
  confirm(courseContentId: string): Observable<CourseContent> {
    return this.httpService.post<CourseContent, null>(
      `/course/course-contents/${courseContentId}/confirm`,
      null,
    );
  }

  /**
   * Publishes what the form collected: a file in three steps, or a link or an
   * external video in one. If the upload of a file fails, the pending record is
   * deleted on a best-effort basis so it does not wait for the server cleanup.
   *
   * @param courseCohortId Identifier of the cohort.
   * @param draft What the form collected.
   * @param courseSectionId Section to publish in; omitted for the cohort itself.
   */
  publish(
    courseCohortId: string,
    draft: CourseContentDraft,
    courseSectionId?: string,
  ): Observable<CourseContent> {
    if (draft.type === 'FILE') {
      return this.publishFile(courseCohortId, draft, courseSectionId);
    }
    return this.create(courseCohortId, {
      type: draft.type,
      title: draft.title,
      externalUrl: draft.url,
      ...(courseSectionId ? { courseSectionId: courseSectionId } : {}),
    }).pipe(map(created => created.content));
  }

  /**
   * Publishes a replacement file, moves every reading node that used the previous content to it,
   * and removes the previous file. If relinking fails, the new file is discarded and the original
   * content remains linked.
   */
  replaceFile(
    courseCohortId: string,
    courseSectionId: string,
    previousContentId: string,
    draft: CourseContentDraft,
  ): Observable<CourseContent> {
    if (!this.relinkService) return this.publish(courseCohortId, draft, courseSectionId);
    return this.publish(courseCohortId, draft, courseSectionId).pipe(
      switchMap(replacement =>
        this.relinkService.nodesLinking(courseCohortId, previousContentId).pipe(
          switchMap(nodes =>
            this.relinkService.link(nodes, replacement.id).pipe(
              switchMap(() =>
                this.deleteContent(previousContentId).pipe(
                  map(() => replacement),
                  // The new content is already linked; keep it if cleanup of the old object fails.
                  catchError(() => of(replacement)),
                ),
              ),
              catchError((error: unknown) =>
                this.relinkService.link(nodes, previousContentId).pipe(
                  catchError(() => of([])),
                  switchMap(() => this.deleteContent(replacement.id)),
                  catchError(() => of(undefined)),
                  switchMap(() => throwError(() => error)),
                ),
              ),
            ),
          ),
          catchError((error: unknown) =>
            this.deleteContent(replacement.id).pipe(
              catchError(() => of(undefined)),
              switchMap(() => throwError(() => error)),
            ),
          ),
        ),
      ),
    );
  }

  /**
   * Asks for a short-lived URL to read a file. Never store it: ask again each time.
   *
   * @param courseContentId Identifier of the file.
   * @param inline True to show it in the page, false to download it.
   */
  getDownloadUrl(courseContentId: string, inline: boolean): Observable<CourseContentDownload> {
    const disposition = inline ? 'inline' : 'attachment';
    return this.httpService.get<CourseContentDownload>(
      `/course/course-contents/${courseContentId}/download-url?disposition=${disposition}`,
    );
  }

  /**
   * Deletes content. For a file the backend deletes the object first, so with the
   * storage down the call fails and the content is kept.
   *
   * @param courseContentId Identifier of the content.
   */
  deleteContent(courseContentId: string): Observable<void> {
    return this.httpService.delete<void>(`/course/course-contents/${courseContentId}`);
  }

  private publishFile(
    courseCohortId: string,
    draft: CourseContentDraft,
    courseSectionId?: string,
  ): Observable<CourseContent> {
    const file = draft.file;
    const contentType = file ? mimeTypeFor(file.name) : null;
    if (!file || !contentType) {
      return throwError(() => new Error('A file with an accepted type is required.'));
    }
    return this.create(courseCohortId, {
      type: 'FILE',
      title: draft.title,
      fileName: file.name,
      contentType: contentType,
      size: file.size,
      ...(courseSectionId ? { courseSectionId: courseSectionId } : {}),
    }).pipe(
      switchMap(created => {
        const upload = created.upload;
        if (!upload) {
          return throwError(() => new Error('The backend did not return an upload URL.'));
        }
        return this.uploadBytes(upload.uploadUrl, file, upload.contentType).pipe(
          catchError((error: unknown) => this.discardAndFail(created.content.id, error)),
          switchMap(() => this.confirm(created.content.id)),
        );
      }),
    );
  }

  // Best effort: the original error is what the caller needs, not the cleanup's. The
  // cleanup always emits once (its own failure becomes a value) so the error is rethrown.
  private discardAndFail(courseContentId: string, error: unknown): Observable<never> {
    return this.deleteContent(courseContentId).pipe(
      catchError(() => of(undefined)),
      switchMap(() => throwError(() => error)),
    );
  }
}
