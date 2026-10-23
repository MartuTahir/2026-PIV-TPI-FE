import { Injectable, inject } from '@angular/core';
import { Observable, catchError, from, map, of, switchMap, throwError } from 'rxjs';

import { ContentRelinkService } from '../../roadmap/data-access/content-relink/content-relink.service';
import { CourseContent } from './course-content.models';
import { CourseContentService } from './course-content.service';
import {
  HTML_PAGE_MIME,
  htmlPageDocument,
  htmlPageFileName,
  htmlPageFragment,
  renderHtmlPage,
  sanitizeHtmlPage,
} from './html-page';

/** The part of `fetch` reading a page needs, so tests can pass a fake. */
export type HtmlPageFetch = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Publishes and reads the HTML pages of a section. A page is an `.html` FILE content: it goes
 * through the same three steps as any file (ask for the URL, PUT the bytes, confirm), already
 * sanitized and wrapped in a document that blocks scripts.
 */
@Injectable({ providedIn: 'root' })
export class CourseHtmlPageService {
  private readonly contents = inject(CourseContentService);
  private readonly relink = inject(ContentRelinkService);
  /** Overridable in tests; the storage is read without the app's cookies. */
  fetchFn: HtmlPageFetch = (url, init) => fetch(url, init);

  /**
   * Saves the page in the section. If the upload fails the pending record is deleted on a
   * best-effort basis, as with any file.
   */
  publish(
    courseCohortId: string,
    courseSectionId: string,
    title: string,
    fragment: string,
  ): Observable<CourseContent> {
    const document = htmlPageDocument(sanitizeHtmlPage(fragment).html, title);
    const file = new File([document], htmlPageFileName(title), { type: HTML_PAGE_MIME });
    return this.contents
      .create(courseCohortId, {
        type: 'FILE',
        title,
        courseSectionId,
        fileName: file.name,
        contentType: HTML_PAGE_MIME,
        size: file.size,
      })
      .pipe(
        switchMap(created => {
          const upload = created.upload;
          if (!upload) {
            return throwError(() => new Error('The backend did not return an upload URL.'));
          }
          const id = created.content.id;
          return this.contents.uploadBytes(upload.uploadUrl, file, upload.contentType).pipe(
            catchError((error: unknown) =>
              this.contents.deleteContent(id).pipe(
                catchError(() => of(undefined)),
                switchMap(() => throwError(() => error)),
              ),
            ),
            switchMap(() => this.contents.confirm(id)),
          );
        }),
      );
  }

  /**
   * Replaces a saved page with a new version in the same section, and moves every reading node
   * that showed the old one to the new one:
   * 1. the new version is uploaded (nothing else changes if that fails);
   * 2. the nodes are pointed at it (if that fails they go back to the old one and the new version
   *    is deleted, so the course stays as it was);
   * 3. the old version is deleted; if that fails the save still counts and it is reported.
   */
  replace(
    courseCohortId: string,
    courseSectionId: string,
    previousContentId: string,
    title: string,
    fragment: string,
  ): Observable<HtmlPageReplacement> {
    return this.publish(courseCohortId, courseSectionId, title, fragment).pipe(
      switchMap(content =>
        this.relink.nodesLinking(courseCohortId, previousContentId).pipe(
          switchMap(nodes =>
            this.relink.link(nodes, content.id).pipe(
              catchError((error: unknown) =>
                this.relink.link(nodes, previousContentId).pipe(
                  catchError(() => of([])),
                  switchMap(() => this.contents.deleteContent(content.id)),
                  catchError(() => of(undefined)),
                  switchMap(() => throwError(() => error)),
                ),
              ),
            ),
          ),
          switchMap(moved =>
            this.contents.deleteContent(previousContentId).pipe(
              map((): HtmlPageReplacement => ({
                content,
                relinkedNodes: moved.length,
                previousRemoved: true,
              })),
              catchError(() =>
                of<HtmlPageReplacement>({
                  content,
                  relinkedNodes: moved.length,
                  previousRemoved: false,
                }),
              ),
            ),
          ),
        ),
      ),
    );
  }

  /** The code of a saved page, as the editor works with it: the body, with its styles. */
  source(courseContentId: string): Observable<string> {
    return this.read(courseContentId).pipe(map(text => htmlPageFragment(text)));
  }

  /**
   * The page ready to show in a sandboxed frame, sanitized again on the way in.
   */
  render(courseContentId: string, title: string): Observable<string> {
    return this.read(courseContentId).pipe(map(text => renderHtmlPage(text, title)));
  }

  /**
   * Reads the stored file with an `attachment` URL, so that URL opened on its own downloads the
   * file instead of showing it.
   */
  private read(courseContentId: string): Observable<string> {
    return this.contents.getDownloadUrl(courseContentId, false).pipe(
      switchMap(download =>
        from(
          this.fetchFn(download.url, { credentials: 'omit' }).then(response => {
            if (!response.ok) {
              throw new Error(`The page could not be read (status ${response.status}).`);
            }
            return response.text();
          }),
        ),
      ),
    );
  }
}

/** Outcome of {@link CourseHtmlPageService.replace}. */
export interface HtmlPageReplacement {
  content: CourseContent;
  /** Reading nodes that now show the new version. */
  relinkedNodes: number;
  /** False when the old version could not be deleted and still sits in the section. */
  previousRemoved: boolean;
}
