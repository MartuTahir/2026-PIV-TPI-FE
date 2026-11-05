import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { HttpErrorResponse } from '@angular/common/http';

import { HttpGenericService, SKIP_ERROR_TOAST } from '../../../../../core/http';
import { httpStatusOf } from '../../../../../core/models/problem-details.model';

import {
  VpcrReviewChallengeAuthoringResponse,
  VpcrReviewChallengePreviewResponse,
  VpcrReviewChallengeRequest,
} from './vpcr.models';
import { VpcrAuthoringService } from './vpcr-authoring.service';

describe('VpcrAuthoringService', () => {
  const getMock = vi.fn<[string, unknown], unknown>();
  const putMock = vi.fn<[string, unknown, unknown], unknown>();
  const postMock = vi.fn<[string, unknown, unknown], unknown>();
  const deleteMock = vi.fn<[string, unknown], unknown>();
  const resourceMock = vi.fn<[string, unknown], unknown>();

  let service: VpcrAuthoringService;

  const challengeId = 'challenge-1';

  const request: VpcrReviewChallengeRequest = {
    title: 'Título del desafío',
    statement: 'Enunciado del desafío',
    pullRequest: {
      number: 1,
      title: 'PR title',
      description: 'PR description',
      author: 'prof-1',
      state: 'OPEN',
      headBranch: 'feature/abc',
      baseBranch: 'main',
    },
    conventions: ['Usar nombres claros'],
    language: 'JAVA',
    contentLanguage: 'es',
    evaluationConfigRef: null,
    lockVersion: null,
    files: [
      {
        path: 'src/Main.java',
        originalContent: 'original',
        modifiedContent: 'modified',
      },
    ],
    expectedFindings: null,
  };

  const authoringResponse: VpcrReviewChallengeAuthoringResponse = {
    title: 'Título del desafío',
    statement: 'Enunciado del desafío',
    language: 'JAVA',
    contentLanguage: 'es',
    pullRequest: {
      number: 1,
      title: 'PR title',
      description: 'PR description',
      author: 'prof-1',
      state: 'OPEN',
      headBranch: 'feature/abc',
      baseBranch: 'main',
    },
    conventions: ['Usar nombres claros'],
    files: request.files,
    evaluationConfigRef: null,
    contentVersionId: 'v-1',
    versionNumber: 1,
    lockVersion: 0,
    status: 'READY',
    contentHash: 'hash',
    problems: [],
    warnings: [],
    expectedFindings: [],
  };

  const previewResponse: VpcrReviewChallengePreviewResponse = {
    files: [],
    warnings: [],
  };

  beforeEach(() => {
    getMock.mockClear();
    putMock.mockClear();
    postMock.mockClear();
    deleteMock.mockClear();
    resourceMock.mockClear();

    TestBed.configureTestingModule({
      providers: [
        { 
          provide: HttpGenericService, 
          useValue: { 
            get: getMock, 
            put: putMock, 
            post: postMock, 
            delete: deleteMock, 
            resource: resourceMock 
          } 
        },
        VpcrAuthoringService,
      ],
    });

    service = TestBed.inject(VpcrAuthoringService);
  });

  describe('getAuthoring', () => {
    it('should call GET with version param when version is provided', async () => {
      getMock.mockReturnValue(of(authoringResponse));

      const result = service.getAuthoring(challengeId, 2);

      expect(getMock).toHaveBeenCalledWith(
        `/practical-challenge/challenges/${challengeId}/review-content`,
        {
          context: expect.objectContaining({
            get: expect.any(Object) as unknown as (arg: unknown) => boolean,
          }),

          params: { version: 2 },
        },
      );
      await expect(firstValueFrom(result)).resolves.toEqual(authoringResponse);
    });

    it('should call GET without version param when version is undefined', async () => {
      getMock.mockReturnValue(of(authoringResponse));

      const result = service.getAuthoring(challengeId);

      expect(getMock).toHaveBeenCalledWith(
        `/practical-challenge/challenges/${challengeId}/review-content`,
        expect.objectContaining({
          context: expect.objectContaining({
            get: expect.any(Object) as unknown as (arg: unknown) => boolean,
          }),

        }),
      );
      await expect(firstValueFrom(result)).resolves.toEqual(authoringResponse);
    });

    it('should skip error toast context', () => {
      getMock.mockReturnValue(of(authoringResponse));

      service.getAuthoring(challengeId);

      const context = (getMock.mock.calls[0]?.[1] as unknown as { context?: { get: (key: unknown) => boolean } })?.context;
      expect(context?.get(SKIP_ERROR_TOAST)).toBe(true);
    });

    it('should propagate HTTP errors', async () => {
      const error = new HttpErrorResponse({ status: 404, statusText: 'Not Found' });
      getMock.mockReturnValue(throwError(() => error));

      const result = service.getAuthoring(challengeId);

      await expect(firstValueFrom(result)).rejects.toEqual(error);
    });
  });

  describe('saveDraft', () => {
    it('should call PUT with challenge content endpoint and request body', async () => {
      putMock.mockReturnValue(of(authoringResponse));

      const result = service.saveDraft(challengeId, request);

      expect(putMock).toHaveBeenCalledWith(
        `/practical-challenge/challenges/${challengeId}/review-content`,
        request,
        expect.objectContaining({
          context: expect.objectContaining({
            get: expect.any(Object) as unknown as (arg: unknown) => boolean,
          }),

        }),
      );
      await expect(firstValueFrom(result)).resolves.toEqual(authoringResponse);
    });

    it('should skip error toast context', () => {
      putMock.mockReturnValue(of(authoringResponse));

      service.saveDraft(challengeId, request);

      const context = (putMock.mock.calls[0]?.[2] as unknown as { context?: { get: (key: unknown) => boolean } })?.context;
      expect(context?.get(SKIP_ERROR_TOAST)).toBe(true);
    });

    it('should wrap error detail in thrown error message', async () => {
      const error = new HttpErrorResponse({
        status: 400,
        error: { type: 'about:blank', detail: 'Invalid content', status: 400 },
      });
      putMock.mockReturnValue(throwError(() => error));

      const result = service.saveDraft(challengeId, request);

      await expect(firstValueFrom(result)).rejects.toThrow('Invalid content');
    });

    it('should throw generic message when error has no detail', async () => {
      const error = new HttpErrorResponse({ status: 500 });
      putMock.mockReturnValue(throwError(() => error));

      const result = service.saveDraft(challengeId, request);

      await expect(firstValueFrom(result)).rejects.toThrow(
        `Failed to save VPCR draft: ${httpStatusOf(error)}`,
      );
    });
  });

  describe('preview', () => {
    it('should call POST with preview endpoint and request body', async () => {
      postMock.mockReturnValue(of(previewResponse));

      const result = service.preview(challengeId, request);

      expect(postMock).toHaveBeenCalledWith(
        `/practical-challenge/challenges/${challengeId}/review-content/preview`,
        request,
        expect.objectContaining({
          context: expect.objectContaining({
            get: expect.any(Object) as unknown as (arg: unknown) => boolean,
          }),

        }),
      );
      await expect(firstValueFrom(result)).resolves.toEqual(previewResponse);
    });

    it('should skip error toast context', () => {
      postMock.mockReturnValue(of(previewResponse));

      service.preview(challengeId, request);

      const context = (postMock.mock.calls[0]?.[2] as unknown as { context?: { get: (key: unknown) => boolean } })?.context;
      expect(context?.get(SKIP_ERROR_TOAST)).toBe(true);


    });

    it('should propagate HTTP errors', async () => {
      const error = new HttpErrorResponse({ status: 422, statusText: 'Unprocessable Entity' });
      postMock.mockReturnValue(throwError(() => error));

      const result = service.preview(challengeId, request);

      await expect(firstValueFrom(result)).rejects.toThrow('Failed to generate VPCR preview: 422');
    });
  });

  describe('markReady', () => {
    it('should call POST with ready endpoint and null body', async () => {
      postMock.mockReturnValue(of(authoringResponse));

      const result = service.markReady(challengeId);

      expect(postMock).toHaveBeenCalledWith(
        `/practical-challenge/challenges/${challengeId}/review-content/ready`,
        null,
        expect.objectContaining({
          context: expect.objectContaining({
            get: expect.any(Object) as unknown as (arg: unknown) => boolean,
          }),

        }),
      );
      await expect(firstValueFrom(result)).resolves.toEqual(authoringResponse);
    });

    it('should skip error toast context', () => {
      postMock.mockReturnValue(of(authoringResponse));

      service.markReady(challengeId);

      const context = (postMock.mock.calls[0]?.[2] as unknown as { context?: { get: (key: unknown) => boolean } })?.context;
      expect(context?.get(SKIP_ERROR_TOAST)).toBe(true);


    });

    it('should propagate HTTP errors', async () => {
      const error = new HttpErrorResponse({ status: 409, statusText: 'Conflict' });
      postMock.mockReturnValue(throwError(() => error));

      const result = service.markReady(challengeId);

      await expect(firstValueFrom(result)).rejects.toThrow('Failed to publish VPCR content: 409');
    });
  });
});
