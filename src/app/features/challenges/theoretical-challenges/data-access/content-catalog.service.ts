import { Injectable, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';

import {
  ComposeContentRequest,
  ComposeQuestionRequest,
  ComposedContent,
  ContentPage,
  LevelKind,
  NavigationMode,
  PresentationMode,
} from './content-catalog.models';
import { DEFAULT_GRADE_SCALE, GradeScale } from './grade-scale';

/**
 * API path of the "Mis cuestionarios" resource, shared by the listing and the
 * composition endpoints.
 */
export const CONTENTS_PATH = '/theoretical-challenge/contents';

/** Page size used while there is no pager control in "Mis cuestionarios". */
const DEFAULT_PAGE_SIZE = 20;

/**
 * Builds the endpoint that lists the professor's own contents.
 * @param page the page to fetch, from 0
 * @param size how many contents per page
 * @returns the paginated listing endpoint
 */
export const contentsEndpoint = (page: number, size: number): string =>
  `${CONTENTS_PATH}?page=${page}&size=${size}`;

/**
 * Access to "Mis cuestionarios": the professor's own composed contents.
 *
 * The listing is a declarative `httpResource`, reactive to the page signal.
 * Composing a content is an imperative mutation, so it stays an Observable.
 */
@Injectable({ providedIn: 'root' })
export class ContentCatalogService {
  private readonly httpService = inject(HttpGenericService);
  private readonly pageIndex = signal(0);

  /** The current page of the professor's own contents. */
  readonly page = this.httpService.resource<ContentPage>(() =>
    contentsEndpoint(this.pageIndex(), DEFAULT_PAGE_SIZE),
  );

  /** Refetches the current page, e.g. right after composing a new content. */
  reload(): void {
    this.page.reload();
  }

  /**
   * Composes a new content from the professor's own bank (HU60 CA2/CA3).
   * @param challengeId the engine challenge this content belongs to (HU64)
   * @param items the questions, already in their final order and with their points on 100
   * @param gradeScale the scale the professor loaded the points in (HU71)
   * @param presentationMode how the student sees it (HU74)
   * @param navigation whether the student can go back to answered questions (HU74)
   * @param levelKind the shape of the arcade level (HU74)
   * @returns the created content
   */
  compose(
    challengeId: string,
    items: readonly ComposeQuestionRequest[],
    gradeScale: GradeScale = DEFAULT_GRADE_SCALE,
    presentationMode: PresentationMode = 'CLASSIC',
    navigation: NavigationMode = 'FREE',
    levelKind: LevelKind = 'WALKWAY',
  ): Observable<ComposedContent> {
    const request: ComposeContentRequest = {
      challengeId,
      items: [...items],
      gradeScale,
      presentationMode,
      navigation,
      levelKind,
    };
    return this.httpService.post<ComposedContent, ComposeContentRequest>(CONTENTS_PATH, request);
  }
}
