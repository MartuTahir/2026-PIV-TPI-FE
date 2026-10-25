import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, switchMap } from 'rxjs';

import { inlineErrors } from '../../data-access/challenge-error-message';
import { Challenge, ChallengeVersion } from '../../types/challenge-response';
import { HttpGenericService } from '../../../../core/http';

import {
  ComposeContentRequest,
  ComposeQuestionRequest,
  ComposedContent,
  ContentPage,
  EditContentRequest,
  EditableContent,
  LevelKind,
  NavigationMode,
  PresentationMode,
  TeacherContent,
} from './content-catalog.models';
import { teacherViewEndpoint } from './teacher-content-view.service';

/**
 * API path of the "Mis cuestionarios" resource, shared by the listing and the
 * composition endpoints.
 */
export const CONTENTS_PATH = '/theoretical-challenge/contents';

/** Engine challenges endpoint used to synchronize composed material and status. */
const ENGINE_CHALLENGES_PATH = '/engine-challenge/challenges';

/**
 * Builds the endpoint of the quiz a challenge currently has, read to edit it.
 * @param challengeId the engine challenge
 * @returns the by-challenge endpoint
 */
export const contentByChallengeEndpoint = (challengeId: string): string =>
  `${CONTENTS_PATH}/by-challenge/${challengeId}`;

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
   * @param presentationMode how the student sees it (HU74)
   * @param navigation whether the student can go back to answered questions (HU74)
   * @param levelKind the shape of the arcade level (HU74)
   * @param shuffleQuestions whether each attempt draws its own question order (HU100)
   * @param courseCohortId HU51: the course cohort of the authoring context, if any
   * @returns the created content
   */
  compose(
    challengeId: string,
    items: readonly ComposeQuestionRequest[],
    presentationMode: PresentationMode = 'CLASSIC',
    navigation: NavigationMode = 'FREE',
    levelKind: LevelKind = 'WALKWAY',
    shuffleQuestions = false,
    courseCohortId?: string,
  ): Observable<ComposedContent> {
    const request: ComposeContentRequest = {
      challengeId,
      items: [...items],
      presentationMode,
      navigation,
      levelKind,
      shuffleQuestions,
      // HU51: the course the challenge is published in; the backend validates it with Cursos.
      ...(courseCohortId ? { courseCohortId } : {}),
    };
    // The composer shows every composition failure on the page (HU51 adds the course ones).
    return this.httpService.post<ComposedContent, ComposeContentRequest>(CONTENTS_PATH, request, {
      context: inlineErrors(),
    });
  }

  /**
   * Reads the quiz a challenge has, as it was saved, to open it in the composer.
   * It answers how many attempts the quiz has, and 404 when the challenge has no quiz yet. The
   * composer shows both on the page, so no global notice.
   * @param challengeId the engine challenge
   * @returns the quiz with its questions and its open and submitted attempts
   */
  loadForEdit(challengeId: string): Observable<EditableContent> {
    return this.httpService.get<EditableContent>(contentByChallengeEndpoint(challengeId), {
      context: inlineErrors(),
    });
  }

  /**
   * Saves a new version of the quiz of a challenge (it recomposes: the new content has another id). The
   * attempts opened afterwards get it; the open and submitted ones keep their version, so the old
   * content is only retired when it had none. The edits of its saved questions travel here too, so the
   * backend applies them with the new version or not at all.
   * @param contentId the content being edited, the one `loadForEdit` returned
   * @param request the whole quiz, with the same rules as composing it, and the saved questions that changed
   * @returns the new content
   */
  update(contentId: string, request: EditContentRequest): Observable<ComposedContent> {
    return this.httpService.put<ComposedContent, EditContentRequest>(
      `${CONTENTS_PATH}/${contentId}`,
      request,
      { context: inlineErrors() },
    );
  }

  /**
   * Links the composed content to its engine challenge and transitions a draft challenge to
   * `PUBLISHED` so the catalog and "Mis desafíos teóricos" reflect the confirmed questionnaire.
   * Failures are absorbed so composition never fails after the questions are already saved.
   *
   * @param challengeId the engine challenge UUID
   * @param contentId the composed content UUID returned by Teóricos
   */
  syncChallenge(challengeId: string, contentId: string): Observable<void> {
    if (!challengeId || !contentId) return of(undefined);
    return this.httpService
      .patch<Challenge>(
        `${ENGINE_CHALLENGES_PATH}/${challengeId}/material`,
        { contentReference: contentId },
        { context: inlineErrors() },
      )
      .pipe(
        catchError(() => of(null)),
        switchMap(updated => {
          if (updated && updated.status !== 'DRAFT') {
            return of(undefined);
          }
          return this.httpService
            .patch<Challenge>(
              `${ENGINE_CHALLENGES_PATH}/${challengeId}/estado`,
              { status: 'PUBLISHED' },
              { context: inlineErrors() },
            )
            .pipe(
              map(() => undefined),
              catchError(() => of(undefined)),
            );
        }),
      );
  }

  /**
   * Resolves the current composed content of an engine challenge so the composer can hydrate
   * previously saved questions when re-opening `/challenges/theoretical/authoring/:challengeId`.
   *
   * @param challengeId the engine challenge UUID
   * @returns the teacher view of the composed content, or `null` when the challenge has none yet
   */
  loadChallengeContent(challengeId: string): Observable<TeacherContent | null> {
    if (!challengeId) return of(null);
    return this.httpService
      .get<ChallengeVersion[]>(`${ENGINE_CHALLENGES_PATH}/${challengeId}/versiones`, {
        context: inlineErrors(),
      })
      .pipe(
        catchError(() => of([] as ChallengeVersion[])),
        switchMap(versions => {
          const ref = versions[0]?.contentReference?.trim();
          if (!ref) return of(null);
          return this.fetchTeacherView(ref).pipe(
            switchMap(view => {
              if (view) return of(view);
              // Legacy fallback: before material sync, Motor stored `challengeId` as `contentReference`.
              if (ref !== challengeId) return of(null);
              return this.httpService
                .get<ContentPage>(contentsEndpoint(0, DEFAULT_PAGE_SIZE), {
                  context: inlineErrors(),
                })
                .pipe(
                  catchError(() => of(null)),
                  switchMap(page => {
                    const latestId = page?.items?.[0]?.contentId?.trim();
                    return latestId ? this.fetchTeacherView(latestId) : of(null);
                  }),
                );
            }),
          );
        }),
      );
  }

  private fetchTeacherView(contentId: string): Observable<TeacherContent | null> {
    return this.httpService
      .get<TeacherContent>(teacherViewEndpoint(contentId), { context: inlineErrors() })
      .pipe(catchError(() => of(null)));
  }
}
