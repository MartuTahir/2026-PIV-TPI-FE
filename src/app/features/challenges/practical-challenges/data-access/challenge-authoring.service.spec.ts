import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http';

import { PracticalChallengeCreateRequest } from './challenge-authoring.models';
import {
  ChallengeAuthoringService,
  ChallengeAuthoringWriteError,
  challengeListEndpoint,
  contentStatusEndpoint,
  templateFilesEndpoint,
  templateSyncEndpoint,
} from './challenge-authoring.service';
import { ChallengeType, Difficulty, ProgrammingLanguage } from './practical-challenges.models';

describe('ChallengeAuthoringService', () => {
  interface HttpResourceStub {
    hasValue: () => boolean;
    value: () => undefined;
    isLoading: () => boolean;
    error: () => undefined;
    reload: () => void;
  }

  const resourceCallbacks: (() => string | undefined)[] = [];

  const httpStub = {
    resource: (urlOrRequestFn: () => string | undefined): HttpResourceStub => {
      resourceCallbacks.push(urlOrRequestFn);
      return {
        hasValue: (): boolean => false,
        value: (): undefined => undefined,
        isLoading: (): boolean => false,
        error: (): undefined => undefined,
        reload: (): void => undefined,
      };
    },
  };

  beforeEach(() => {
    resourceCallbacks.length = 0;
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  it('builds the authoring endpoints', () => {
    expect(challengeListEndpoint()).toBe('/v1/practical-challenges/challenges');
    expect(templateFilesEndpoint('challenge-1')).toBe(
      '/v1/practical-challenges/challenges/challenge-1/template/files',
    );
    expect(templateSyncEndpoint('challenge-1')).toBe(
      '/v1/practical-challenges/challenges/challenge-1/template/sync',
    );
    expect(templateSyncEndpoint('challenge-1', 'Fix the starter')).toBe(
      '/v1/practical-challenges/challenges/challenge-1/template/sync?message=Fix%20the%20starter',
    );
    expect(contentStatusEndpoint('challenge-1')).toBe(
      '/v1/practical-challenges/challenges/challenge-1/content/status',
    );
  });

  it('keeps the challenge-scoped resources disabled until a challenge is selected', () => {
    const service = TestBed.inject(ChallengeAuthoringService);

    // The challenge listing is always enabled; the challenge-scoped reads are not.
    expect(resourceCallbacks[0]()).toBe('/v1/practical-challenges/challenges');
    expect(resourceCallbacks[1]()).toBeUndefined();
    expect(resourceCallbacks[2]()).toBeUndefined();
    expect(resourceCallbacks[3]()).toBeUndefined();

    service.select('challenge-1');

    expect(resourceCallbacks[1]()).toBe('/v1/practical-challenges/challenges/challenge-1');
    expect(resourceCallbacks[2]()).toBe(
      '/v1/practical-challenges/challenges/challenge-1/template/files',
    );
    expect(resourceCallbacks[3]()).toBe(
      '/v1/practical-challenges/challenges/challenge-1/content/status',
    );
  });

  describe('mutations', () => {
    let fetchSpy: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('posts the create request to the challenge collection endpoint', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);
      fetchSpy.mockResolvedValue({
        ok: true,
        json: (): Promise<unknown> => Promise.resolve({ id: 'challenge-1' }),
      });
      const request: PracticalChallengeCreateRequest = {
        challengeId: 'challenge-1',
        title: 'Add two numbers',
        statement: 'Read two numbers and print their sum.',
        difficulty: Difficulty.Basic,
        type: ChallengeType.AlgorithmsWithAutomaticTests,
        language: ProgrammingLanguage.Java,
        courseId: 'course-1',
      };

      const created = await firstValueFrom(service.create(request));

      expect(created.id).toBe('challenge-1');
      const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api/v1/practical-challenges/challenges');
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body as string)).toEqual(request);
    });

    it('patches the statement of the selected challenge', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);
      service.select('challenge-1');
      fetchSpy.mockResolvedValue({
        ok: true,
        json: (): Promise<unknown> => Promise.resolve({ id: 'challenge-1', statement: 'Edited' }),
      });

      await firstValueFrom(service.updateStatement('Edited'));

      const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api/v1/practical-challenges/challenges/challenge-1');
      expect(init.method).toBe('PATCH');
      expect(JSON.parse(init.body as string)).toEqual({ statement: 'Edited' });
    });

    it('posts the files and the deleted paths to the template sync endpoint', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);
      service.select('challenge-1');
      fetchSpy.mockResolvedValue({
        ok: true,
        json: (): Promise<unknown> =>
          Promise.resolve({ commitSha: 'sha-1', branch: 'main', timestamp: 't' }),
      });

      await firstValueFrom(
        service.syncTemplate(
          [{ path: 'template/starter/Main.java', content: 'x' }],
          ['template/tests/private/case-2.json'],
        ),
      );

      const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api/v1/practical-challenges/challenges/challenge-1/template/sync');
      expect(JSON.parse(init.body as string)).toEqual({
        files: [{ path: 'template/starter/Main.java', content: 'x' }],
        deletedPaths: ['template/tests/private/case-2.json'],
      });
    });

    it('rejects the challenge-scoped writes when no challenge has been selected', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);

      const updateError = await firstValueFrom(service.updateStatement('x')).catch(
        (caught: unknown) => caught,
      );
      const syncError = await firstValueFrom(service.syncTemplate([])).catch(
        (caught: unknown) => caught,
      );

      expect((updateError as Error).message).toContain('No challenge selected');
      expect((syncError as Error).message).toContain('No challenge selected');
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('throws a ChallengeAuthoringWriteError carrying the status on a non-2xx response', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);
      service.select('challenge-1');
      fetchSpy.mockResolvedValue({ ok: false, status: 400 });

      const error = await firstValueFrom(service.updateStatement('x')).catch(
        (caught: unknown) => caught,
      );

      expect(error).toBeInstanceOf(ChallengeAuthoringWriteError);
      expect((error as ChallengeAuthoringWriteError).status).toBe(400);
    });
  });
});
