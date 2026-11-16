import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { NotebookInfo, NotebookLabel, NotebookSource, NotebookSources } from './notebook.models';

/** The page tells every failure itself, so no call raises the global toast. */
const QUIET = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

const notebookPath = (cohortId: string): string =>
  `/llm/courses/${encodeURIComponent(cohortId)}/agent/notebook`;

const sourcePath = (cohortId: string, sourceId: string): string =>
  `${notebookPath(cohortId)}/sources/${encodeURIComponent(sourceId)}`;

/** What a student can change about an own source. */
export interface NotebookSourceChanges {
  readonly name?: string;
  /** Ids of the labels the source ends up with. */
  readonly labelIds?: readonly string[];
}

/** The notebook of a student in a course (llm-service): sources, own uploads and labels. */
@Injectable({ providedIn: 'root' })
export class NotebookService {
  private readonly http = inject(HttpGenericService);

  /** Limits, questions left and availability; idle while there is no cohort. */
  info(cohortId: () => string | undefined): HttpResourceRef<NotebookInfo | undefined> {
    return this.http.resource<NotebookInfo>(() => {
      const id = cohortId();
      return id ? { url: notebookPath(id), context: QUIET() } : undefined;
    });
  }

  /** Course and own sources with their labels; idle while there is no cohort. */
  sources(cohortId: () => string | undefined): HttpResourceRef<NotebookSources | undefined> {
    return this.http.resource<NotebookSources>(() => {
      const id = cohortId();
      return id ? { url: `${notebookPath(id)}/sources`, context: QUIET() } : undefined;
    });
  }

  /** Adds a file as an own source. The same key on a retry returns the same source. */
  addFile(cohortId: string, file: File, idempotencyKey: string): Observable<NotebookSource> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http.post<NotebookSource, FormData>(
      `${notebookPath(cohortId)}/sources/files`,
      body,
      {
        context: QUIET(),
        headers: { 'Idempotency-Key': idempotencyKey },
      },
    );
  }

  /** Adds a web page or a YouTube video as an own source. */
  addLink(cohortId: string, url: string, idempotencyKey: string): Observable<NotebookSource> {
    return this.http.post<NotebookSource, { url: string }>(
      `${notebookPath(cohortId)}/sources/links`,
      { url: url.trim() },
      { context: QUIET(), headers: { 'Idempotency-Key': idempotencyKey } },
    );
  }

  /** Renames an own source and/or sets its labels. */
  change(
    cohortId: string,
    sourceId: string,
    changes: NotebookSourceChanges,
  ): Observable<NotebookSource> {
    return this.http.patch<NotebookSource, NotebookSourceChanges>(
      sourcePath(cohortId, sourceId),
      changes,
      { context: QUIET() },
    );
  }

  /** Tries again an own source that failed for a reason that can pass. */
  retry(cohortId: string, sourceId: string): Observable<NotebookSource> {
    return this.http.post<NotebookSource, Record<string, never>>(
      `${sourcePath(cohortId, sourceId)}/retry`,
      {},
      { context: QUIET() },
    );
  }

  /** Deletes an own source with everything read from it. */
  remove(cohortId: string, sourceId: string): Observable<void> {
    return this.http.delete<void>(sourcePath(cohortId, sourceId), { context: QUIET() });
  }

  /** Creates a label. */
  createLabel(cohortId: string, name: string, color: string | null): Observable<NotebookLabel> {
    return this.http.post<NotebookLabel, { name: string; color: string | null }>(
      `${notebookPath(cohortId)}/labels`,
      { name: name.trim(), color },
      { context: QUIET() },
    );
  }

  /** Deletes a label; the sources that had it keep existing without it. */
  removeLabel(cohortId: string, labelId: string): Observable<void> {
    return this.http.delete<void>(
      `${notebookPath(cohortId)}/labels/${encodeURIComponent(labelId)}`,
      {
        context: QUIET(),
      },
    );
  }
}
