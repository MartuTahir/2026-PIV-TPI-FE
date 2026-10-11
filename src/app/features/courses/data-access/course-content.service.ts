import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable, catchError, from, map, of, switchMap, throwError } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';

import {
  CourseContent,
  CourseContentDownloadUrl,
  PublishExternalContentRequest,
  PublishExternalContentResponse,
  StartFileUploadRequest,
  StartFileUploadResponse,
  mimeTypeFor,
  validateContentFile,
} from './course-content.models';

const WIRE_CASE_OPTIONS = { context: new HttpContext().set(SKIP_CASE_CONVERSION, true) };

/** Data access for files, links and external videos assigned to course sections. */
@Injectable({ providedIn: 'root' })
export class CourseContentService {
  private readonly httpService = inject(HttpGenericService);

  /** Lists the content assigned to one course section. */
  listSectionContents(
    courseCohortId: () => string | undefined,
    courseSectionId: () => string | undefined,
  ): HttpResourceRef<CourseContent[] | undefined> {
    return this.httpService.resource<CourseContent[]>(() => {
      const cohortId = courseCohortId();
      const sectionId = courseSectionId();
      if (!cohortId || !sectionId) return undefined;
      return {
        url: `/course/course-cohorts/${cohortId}/contents`,
        params: { course_section_id: sectionId },
        ...WIRE_CASE_OPTIONS,
      };
    });
  }

  /** Lists cohort content, optionally including resources assigned to its visible sections. */
  listContents(
    courseCohortId: () => string | undefined,
    includeSections: () => boolean = () => false,
  ): HttpResourceRef<CourseContent[] | undefined> {
    return this.httpService.resource<CourseContent[]>(() => {
      const cohortId = courseCohortId();
      if (!cohortId) return undefined;
      return {
        url: `/course/course-cohorts/${cohortId}/contents`,
        params: includeSections() ? { include_sections: true } : undefined,
        ...WIRE_CASE_OPTIONS,
      };
    });
  }

  /** Requests a fresh signed URL for opening a ready file in the browser. */
  getDownloadUrl(courseContentId: string): Observable<CourseContentDownloadUrl> {
    return this.httpService.get<CourseContentDownloadUrl>(
      `/course/course-contents/${courseContentId}/download-url`,
      {
        params: { disposition: 'inline' },
        ...WIRE_CASE_OPTIONS,
      },
    );
  }

  /** Publishes an external link or video in its target section. */
  publishExternal(
    courseCohortId: string,
    request: PublishExternalContentRequest,
  ): Observable<CourseContent> {
    return this.httpService
      .post<PublishExternalContentResponse, PublishExternalContentRequest>(
        `/course/course-cohorts/${courseCohortId}/contents`,
        request,
        WIRE_CASE_OPTIONS,
      )
      .pipe(map(response => response.content));
  }

  /**
   * Creates a pending file resource, puts its bytes directly in storage, then confirms it.
   * The signed URL is deliberately used with native fetch, without cookies or interceptors.
   */
  publishFile(
    courseCohortId: string,
    courseSectionId: string,
    file: File,
  ): Observable<CourseContent> {
    const validationError = validateContentFile(file);
    const contentType = mimeTypeFor(file.name);
    if (validationError || !contentType) {
      return throwError(() => new Error(validationError ?? 'El archivo no es válido.'));
    }

    const request: StartFileUploadRequest = {
      type: 'FILE',
      title: file.name,
      file_name: file.name,
      content_type: contentType,
      size: file.size,
      course_section_id: courseSectionId,
    };
    return this.httpService
      .post<StartFileUploadResponse, StartFileUploadRequest>(
        `/course/course-cohorts/${courseCohortId}/contents`,
        request,
        WIRE_CASE_OPTIONS,
      )
      .pipe(
        switchMap(start =>
          from(
            fetch(start.upload.upload_url, {
              method: 'PUT',
              headers: { 'Content-Type': start.upload.content_type },
              body: file,
            }),
          ).pipe(
            switchMap(response => {
              if (!response.ok) {
                return throwError(
                  () => new Error(`No se pudo subir el archivo (HTTP ${response.status}).`),
                );
              }
              return this.httpService.post<CourseContent>(
                `/course/course-contents/${start.content.id}/confirm`,
                {},
                WIRE_CASE_OPTIONS,
              );
            }),
            catchError((error: unknown) =>
              this.deleteContent(start.content.id).pipe(
                catchError(() => of(undefined)),
                switchMap(() =>
                  throwError(() =>
                    error instanceof Error ? error : new Error('No se pudo subir el archivo.'),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
  }

  /** Deletes a published or pending resource. */
  deleteContent(courseContentId: string): Observable<void> {
    return this.httpService.delete<void>(
      `/course/course-contents/${courseContentId}`,
      WIRE_CASE_OPTIONS,
    );
  }
}
