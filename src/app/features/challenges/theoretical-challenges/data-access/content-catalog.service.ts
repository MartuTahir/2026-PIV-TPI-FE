import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { inlineErrors } from '../../data-access/challenge-error-message';
import { HttpGenericService } from '../../../../core/http';

import {
  ComposeContentRequest,
  ComposeQuestionRequest,
  ComposedContent,
  EditContentRequest,
  EditableContent,
  LevelKind,
  NavigationMode,
  PresentationMode,
} from './content-catalog.models';

/**
 * API path of the "Mis cuestionarios" resource, shared by the listing and the
 * composition endpoints.
 */
export const CONTENTS_PATH = '/theoretical-challenge/contents';

/**
 * Builds the endpoint of the quiz a challenge currently has, read to edit it.
 * @param challengeId the engine challenge
 * @returns the by-challenge endpoint
 */
export const contentByChallengeEndpoint = (challengeId: string): string =>
  `${CONTENTS_PATH}/by-challenge/${challengeId}`;

/**
 * The professor's own composed contents: composing one, and reading or replacing the quiz of a
 * challenge to edit it. These are imperative calls, so they stay Observables. The "Mis desafíos
 * teóricos" listing reads the engine's challenges, not these contents.
 */
@Injectable({ providedIn: 'root' })
export class ContentCatalogService {
  private readonly httpService = inject(HttpGenericService);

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
}
