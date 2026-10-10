import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable, catchError, from, map, of, switchMap, throwError } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';

import {
  CourseContent,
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
    courseSectionId: () => string | undefined,
  ): HttpResourceRef<CourseContent[] | undefined> {
    return this.httpService.resource<CourseContent[]>(() => {
      const id = courseSectionId();
      return id
        ? { url: `/course/course-sections/${id}/contents`, ...WIRE_CASE_OPTIONS }
        : undefined;
    });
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
