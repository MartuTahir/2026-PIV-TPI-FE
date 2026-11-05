import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { HttpErrorResponse } from '@angular/common/http';

import { HttpGenericService, SKIP_ERROR_TOAST } from '../../../../../core/http';
import { httpStatusOf } from '../../../../../core/models/problem-details.model';

import {
  VpcrReviewContentStudentResponse,
  VpcrReviewSubmissionRequest,
  VpcrReviewSubmissionResponse,
} from './vpcr.models';
import { VpcrStudentService } from './vpcr-student.service';

describe('VpcrStudentService', () => {
  const getMock = vi.fn<[string, unknown], unknown>();
  const postMock = vi.fn<[string, unknown, unknown], unknown>();
  const putMock = vi.fn<[string, unknown, unknown], unknown>();
  const deleteMock = vi.fn<[string, unknown], unknown>();
  const resourceMock = vi.fn<[string, unknown], unknown>();

  let service: VpcrStudentService;

  const attemptId = 'attempt-1';

  const contentResponse: VpcrReviewContentStudentResponse = {
    contentVersionId: 'v-1',
    title: 'Desafío de revisión',
    statement: 'Revisá el siguiente código',
    language: 'JAVA',
    contentLanguage: 'es',
    pullRequest: {
      number: 1,
      title: 'Fix bug',
      description: 'Fix null pointer',
      author: 'prof-1',
      state: 'OPEN',
      headBranch: 'fix/bug',
      baseBranch: 'main',
    },
    conventions: ['Usar nombres descriptivos'],
    severityScale: ['BLOCKER', 'MAJOR', 'MINOR', 'SUGGESTION'],
    limits: {
      maxComments: 10,
      maxBodyChars: 1000,
      maxSuggestedFixChars: 500,
      maxSummaryChars: 500,
    },
    diff: {
      files: [],
    },
  };

  const submissionResponse: VpcrReviewSubmissionResponse = {
    id: 'sub-1',
    submissionId: 'sub-1',
    attemptId,
    summary: 'Todo bien',
    decision: 'APPROVE',
    submittedAt: '2026-01-01T10:00:00Z',
    status: 'SUBMITTED',
    comments: [],
  };

  const submissionRequest: VpcrReviewSubmissionRequest = {
    summary: 'Todo bien',
    decision: 'APPROVE',
    comments: [],
  };

  beforeEach(() => {
    getMock.mockClear();
    postMock.mockClear();
    putMock.mockClear();
    deleteMock.mockClear();
    resourceMock.mockClear();

    TestBed.configureTestingModule({
      providers: [
        { 
          provide: HttpGenericService, 
          useValue: { 
            get: getMock, 
            post: postMock, 
            put: putMock, 
            delete: deleteMock, 
            resource: resourceMock 
          } 
        },
        VpcrStudentService,
      ],
    });

    service = TestBed.inject(VpcrStudentService);
  });

  describe('getReviewChallenge', () => {
    it('should call GET with attempt id and skip error toast', async () => {
      getMock.mockReturnValue(of(contentResponse));

      const result = service.getReviewChallenge(attemptId);

      expect(getMock).toHaveBeenCalledWith(
        `/practical-challenge/attempts/${attemptId}/review-challenge`,
        expect.objectContaining({
          context: expect.objectContaining({
            get: expect.any(Object) as unknown as (arg: unknown) => boolean,
          }),

        }),
      );
      await expect(firstValueFrom(result)).resolves.toEqual(contentResponse);
    });

    it('should skip error toast context', () => {
      getMock.mockReturnValue(of(contentResponse));

      service.getReviewChallenge(attemptId);

      const context = (getMock.mock.calls[0]?.[1] as unknown as { context?: { get: (key: unknown) => boolean } })?.context;
      expect(context?.get(SKIP_ERROR_TOAST)).toBe(true);


    });

    it('should return undefined on 404', async () => {
      const error = new HttpErrorResponse({ status: 404 });
      getMock.mockReturnValue(throwError(() => error));

      const result = service.getReviewChallenge(attemptId);

      await expect(firstValueFrom(result)).rejects.toThrow('VPCR content not found for this attempt');
    });

    it('should throw generic error for other statuses', async () => {
      const error = new HttpErrorResponse({ status: 500 });
      getMock.mockReturnValue(throwError(() => error));

      const result = service.getReviewChallenge(attemptId);

      await expect(firstValueFrom(result)).rejects.toThrow(
        `Failed to load VPCR content: ${httpStatusOf(error)}`,
      );
    });
  });

  describe('getSubmission', () => {
    it('should call GET with attempt id and skip error toast', async () => {
      getMock.mockReturnValue(of(submissionResponse));

      const result = service.getSubmission(attemptId);

      expect(getMock).toHaveBeenCalledWith(
        `/practical-challenge/attempts/${attemptId}/review-submission`,
        expect.objectContaining({
          context: expect.objectContaining({
            get: expect.any(Object) as unknown as (arg: unknown) => boolean,
          }),

        }),
      );
      await expect(firstValueFrom(result)).resolves.toEqual(submissionResponse);
    });

    it('should skip error toast context', () => {
      getMock.mockReturnValue(of(submissionResponse));

      service.getSubmission(attemptId);

      const context = (getMock.mock.calls[0]?.[1] as unknown as { context?: { get: (key: unknown) => boolean } })?.context;
      expect(context?.get(SKIP_ERROR_TOAST)).toBe(true);


    });

    it('should return undefined on 404', async () => {
      const error = new HttpErrorResponse({ status: 404 });
      getMock.mockReturnValue(throwError(() => error));

      const result = service.getSubmission(attemptId);

      await expect(firstValueFrom(result)).rejects.toThrow('No submission found for this attempt');
    });

    it('should throw generic error for other statuses', async () => {
      const error = new HttpErrorResponse({ status: 500 });
      getMock.mockReturnValue(throwError(() => error));

      const result = service.getSubmission(attemptId);

      await expect(firstValueFrom(result)).rejects.toThrow(
        `Failed to load VPCR submission: ${httpStatusOf(error)}`,
      );
    });
  });

  describe('submitReview', () => {
    it('should call POST with submission endpoint, body, and idempotency key header', async () => {
      postMock.mockReturnValue(of(submissionResponse));

      const result = service.submitReview(attemptId, submissionRequest, 'key-1');

      expect(postMock).toHaveBeenCalledWith(
        `/practical-challenge/attempts/${attemptId}/review-submission`,
        submissionRequest,
        expect.objectContaining({
          context: expect.objectContaining({
            get: expect.any(Object) as unknown as (arg: unknown) => boolean,
          }),

          headers: { 'Idempotency-Key': 'key-1' },
        }),
      );
      await expect(firstValueFrom(result)).resolves.toEqual(submissionResponse);
    });

    it('should not set Idempotency-Key header when not provided', async () => {
      postMock.mockReturnValue(of(submissionResponse));

      const result = service.submitReview(attemptId, submissionRequest);

      const options = (postMock.mock.calls[0]?.[2] as unknown) as { headers?: Record<string, string> };
      expect(options?.headers).toBeUndefined();
      await expect(firstValueFrom(result)).resolves.toEqual(submissionResponse);
    });

    it('should skip error toast context', () => {
      postMock.mockReturnValue(of(submissionResponse));

      service.submitReview(attemptId, submissionRequest);

      const context = (postMock.mock.calls[0]?.[2] as unknown as { context?: { get: (key: unknown) => boolean } })?.context;
      expect(context?.get(SKIP_ERROR_TOAST)).toBe(true);
    });

    it('should map 409 to conflict message', async () => {
      const error = new HttpErrorResponse({ status: 409 });
      postMock.mockReturnValue(throwError(() => error));

      const result = service.submitReview(attemptId, submissionRequest);

      await expect(firstValueFrom(result)).rejects.toThrow(
        'A different review was already submitted for this attempt',
      );
    });

    it('should map 400 to invalid data message', async () => {
      const error = new HttpErrorResponse({ status: 400 });
      postMock.mockReturnValue(throwError(() => error));

      const result = service.submitReview(attemptId, submissionRequest);

      await expect(firstValueFrom(result)).rejects.toThrow('Invalid review submission data');
    });

    it('should throw generic message for other errors', async () => {
      const error = new HttpErrorResponse({ status: 500 });
      postMock.mockReturnValue(throwError(() => error));

      const result = service.submitReview(attemptId, submissionRequest);

      await expect(firstValueFrom(result)).rejects.toThrow('Failed to submit VPCR review');
    });
  });
});
