import { TestBed } from '@angular/core/testing';
import { HttpHeaders } from '@angular/common/http';

import { firstValueFrom, Observable, of } from 'rxjs';
import { describe, it, beforeEach } from 'vitest';

import { HttpGenericService, RequestOptions } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { ReviewChallengeAuthoringService } from './review-challenge-authoring.service';
import { VpcrAnchorPreviewRequest } from './review-challenge.models';

describe('ReviewChallengeAuthoringService', () => {
  interface CapturedRequest {
    path: string;
    body?: unknown;
    options?: RequestOptions;
  }

  const resourceUrls: string[] = [];
  let lastPost: CapturedRequest | undefined;

  const httpStub = {
    resource: (
      urlOrRequestFn: () => string | undefined,
    ): {
      hasValue: () => boolean;
      value: () => unknown;
      isLoading: () => boolean;
      error: () => undefined;
      reload: () => void;
      headers: () => HttpHeaders | undefined;
    } => {
      resourceUrls.push(urlOrRequestFn());
      return {
        hasValue: (): boolean => false,
        value: (): unknown => undefined,
        isLoading: (): boolean => false,
        error: (): undefined => undefined,
        reload: (): void => undefined,
        headers: (): HttpHeaders | undefined => undefined,
      };
    },
    get: (path: string, options?: RequestOptions): Observable<unknown> => {
      lastGet = { path, options };
      return of(undefined);
    },
    post: (path: string, body: unknown, options?: RequestOptions): Observable<unknown> => {
      lastPost = { path, body, options };
      return of(undefined);
    },
  };

  beforeEach(() => {
    resourceUrls.length = 0;
    lastGet = undefined;
    lastPost = undefined;
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  it('contentStatus builds the review-content status URL', () => {
    const service = TestBed.inject(ReviewChallengeAuthoringService);
    service.contentStatus('challenge-1');

    expect(resourceUrls[0]).toBe(
      '/practical-challenge/challenges/challenge-1/review-content/status',
    );
  });

  it('anchorPreview builds the anchors/preview URL and sends the body', async () => {
    const service = TestBed.inject(ReviewChallengeAuthoringService);
    const request: VpcrAnchorPreviewRequest = {
      content: {
        title: 'Review',
        statement: 'Find the bug',
        language: 'JAVA',
        contentLanguage: 'en',
        pullRequest: null,
        conventions: [],
        evaluationConfigRef: null,
        lockVersion: null,
        files: [
          {
            path: 'src/Main.java',
            originalContent: 'old',
            modifiedContent: 'new',
          },
        ],
        expectedFindings: null,
      },
      anchor: {
        file_path: 'src/Main.java',
        side: 'NEW',
        start_line: 1,
        end_line: 2,
      },
    };

    const response = await firstValueFrom(service.anchorPreview('challenge-1', request));

    expect(lastPost).toBeDefined();
    expect(lastPost?.path).toBe(
      '/practical-challenge/challenges/challenge-1/review-content/anchors/preview',
    );
    expect(lastPost?.body).toBe(request);
    expect(lastPost?.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(response).toBeDefined();
  });

  it('anchorPreview skips the global error toast', () => {
    const service = TestBed.inject(ReviewChallengeAuthoringService);
    const request: VpcrAnchorPreviewRequest = {
      content: {
        title: 'Review',
        statement: 'Find the bug',
        language: 'JAVA',
        contentLanguage: 'en',
        pullRequest: null,
        conventions: [],
        evaluationConfigRef: null,
        lockVersion: null,
        files: [],
        expectedFindings: null,
      },
      anchor: {
        file_path: 'src/Main.java',
        side: 'NEW',
        start_line: 1,
        end_line: 1,
      },
    };

    service.anchorPreview('challenge-1', request).subscribe();

    expect(lastPost?.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });
});
