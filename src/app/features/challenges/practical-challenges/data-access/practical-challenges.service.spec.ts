import { TestBed } from '@angular/core/testing';

import { firstValueFrom, of } from 'rxjs';
import { vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http';

import {
  attemptEndpoint,
  attemptResultEndpoint,
  challengeEndpoint,
  engineEvaluationEndpoint,
  ORIGINAL_FILES_REF,
  PracticalChallengesService,
  tutorMessagesEndpoint,
  tutorSessionEndpoint,
  workspaceFilesEndpoint,
  workspaceSubmitEndpoint,
  workspaceSyncEndpoint,
  workspaceVersionsEndpoint,
  WorkspaceWriteError,
} from './practical-challenges.service';

describe('PracticalChallengesService', () => {
  interface HttpResourceStub {
    hasValue: () => boolean;
    value: () => unknown;
    isLoading: () => boolean;
    error: () => undefined;
    reload: () => void;
  }

  const resourceCallbacks: (() => string | undefined)[] = [];
  const resourceStubs: HttpResourceStub[] = [];
  let getResult: unknown;
  let lastGetUrl: string | undefined;

  const httpStub = {
    resource: (urlOrRequestFn: () => string | undefined): HttpResourceStub => {
      resourceCallbacks.push(urlOrRequestFn);
      const stub: HttpResourceStub = {
        hasValue: (): boolean => false,
        value: (): undefined => undefined,
        isLoading: (): boolean => false,
        error: (): undefined => undefined,
        reload: (): void => undefined,
      };
      resourceStubs.push(stub);
      return stub;
    },
    get: (endpoint: string): unknown => {
      lastGetUrl = endpoint;
      return of(getResult);
    },
    post: (): unknown => undefined,
    put: (): unknown => undefined,
  };

  beforeEach(() => {
    resourceCallbacks.length = 0;
    resourceStubs.length = 0;
    getResult = undefined;
    lastGetUrl = undefined;
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  it('builds the attempt, challenge and workspace files endpoints', () => {
    expect(attemptEndpoint('intento-1')).toBe('/practical-challenge/attempts/intento-1');
    expect(challengeEndpoint('desafio-1')).toBe('/practical-challenge/challenges/desafio-1');
    expect(workspaceFilesEndpoint('intento-1')).toBe(
      '/practical-challenge/attempts/intento-1/workspace/files',
    );
    expect(workspaceVersionsEndpoint('intento-1')).toBe(
      '/practical-challenge/attempts/intento-1/workspace/versions',
    );
    expect(workspaceVersionsEndpoint('intento-1', 10)).toBe(
      '/practical-challenge/attempts/intento-1/workspace/versions?limit=10',
    );
    expect(tutorSessionEndpoint('intento-1')).toBe(
      '/practical-challenge/attempts/intento-1/tutor/session',
    );
    expect(attemptResultEndpoint('intento-1')).toBe(
      '/practical-challenge/attempts/intento-1/correction',
    );
    expect(engineEvaluationEndpoint()).toBe('/practical-challenge/engine/evaluate');
  });

  it('disables all resources until identifiers are selected', () => {
    const service = TestBed.inject(PracticalChallengesService);

    expect(resourceCallbacks[0]()).toBeUndefined();
    expect(resourceCallbacks[1]()).toBeUndefined();
    expect(resourceCallbacks[2]()).toBeUndefined();
    expect(resourceCallbacks[3]()).toBeUndefined();

    service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });

    expect(resourceCallbacks[0]()).toBe('/practical-challenge/attempts/intento-1');
    expect(resourceCallbacks[1]()).toBe('/practical-challenge/challenges/desafio-1');
  });

  describe('result polling', () => {
    it('keeps the evaluation result disabled until polling starts', () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });

      expect(resourceCallbacks[3]()).toBeUndefined();
    });

    it('enables the result endpoint for the selected attempt when polling starts', () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });

      service.startResultPolling();

      expect(resourceCallbacks[3]()).toBe('/practical-challenge/attempts/intento-1/correction');
    });

    it('does not enable polling until an attempt has been selected', () => {
      const service = TestBed.inject(PracticalChallengesService);

      service.startResultPolling();

      expect(resourceCallbacks[3]()).toBeUndefined();
    });

    it('disables the result endpoint when polling stops', () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      service.startResultPolling();

      service.stopResultPolling();

      expect(resourceCallbacks[3]()).toBeUndefined();
    });

    it('reloads the result only while polling is active', () => {
      const service = TestBed.inject(PracticalChallengesService);
      const reloadSpy = vi.fn();
      resourceStubs[3].reload = reloadSpy;

      service.reloadResult();
      expect(reloadSpy).not.toHaveBeenCalled();

      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      service.startResultPolling();
      service.reloadResult();

      expect(reloadSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('keeps the workspace files disabled until the attempt context is loaded', () => {
    const service = TestBed.inject(PracticalChallengesService);
    service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });

    expect(resourceCallbacks[2]()).toBeUndefined();
  });

  it('enables the workspace files once the attempt context has a value', () => {
    const service = TestBed.inject(PracticalChallengesService);
    service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });

    resourceStubs[0].hasValue = (): boolean => true;

    expect(resourceCallbacks[2]()).toBe('/practical-challenge/attempts/intento-1/workspace/files');
  });

  it('exposes the attempt resource whose value is the loaded context', () => {
    const service = TestBed.inject(PracticalChallengesService);

    expect(service.attempt).toBeDefined();
    expect(service.challenge).toBeDefined();
    expect(service.files).toBeDefined();
  });

  describe('original files', () => {
    it('reads the original files from the default branch of the student repository', () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      const files = [{ path: 'src/Main.java', content: 'class Main {}' }];
      getResult = files;

      let result: unknown;
      service.originalFiles().subscribe(value => (result = value));

      expect(lastGetUrl).toBe(
        `/practical-challenge/attempts/intento-1/workspace/files?ref=${ORIGINAL_FILES_REF}`,
      );
      expect(result).toEqual(files);
    });

    it('rejects originalFiles when no attempt has been selected', async () => {
      const service = TestBed.inject(PracticalChallengesService);

      const error = await firstValueFrom(service.originalFiles()).catch(
        (caught: unknown) => caught,
      );

      expect((error as Error).message).toContain('No attempt selected');
    });
  });

  describe('workspace versions', () => {
    it('retrieves version metadata for the selected attempt with an optional limit', () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      const versions = [
        {
          commitSha: 'sha-2',
          message: 'Save workspace',
          author: 'student-1',
          committedAt: '2026-01-02T00:00:00Z',
        },
      ];
      getResult = versions;

      let result: unknown;
      service.getVersions(10).subscribe(value => (result = value));

      expect(lastGetUrl).toBe(
        '/practical-challenge/attempts/intento-1/workspace/versions?limit=10',
      );
      expect(result).toEqual(versions);
    });

    it('retrieves the default page and preserves an empty history', () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      getResult = [];

      let result: unknown;
      service.getVersions().subscribe(value => (result = value));

      expect(lastGetUrl).toBe('/practical-challenge/attempts/intento-1/workspace/versions');
      expect(result).toEqual([]);
    });

    it('models optional commit metadata as nullable', () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      const versions = [
        {
          commitSha: 'sha-1',
          message: null,
          author: null,
          committedAt: null,
        },
      ];
      getResult = versions;

      let result: unknown;
      service.getVersions().subscribe(value => (result = value));

      expect(result).toEqual(versions);
    });

    it('rejects getVersions when no attempt has been selected', async () => {
      const service = TestBed.inject(PracticalChallengesService);

      const error = await firstValueFrom(service.getVersions()).catch((caught: unknown) => caught);

      expect((error as Error).message).toContain('No attempt selected');
      expect(lastGetUrl).toBeUndefined();
    });
  });

  describe('sync and submit', () => {
    let fetchSpy: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('builds the sync and submit endpoints', () => {
      expect(workspaceSyncEndpoint('intento-1')).toBe(
        '/practical-challenge/attempts/intento-1/workspace/sync',
      );
      expect(workspaceSubmitEndpoint('intento-1')).toBe(
        '/practical-challenge/attempts/intento-1/submit',
      );
      expect(tutorMessagesEndpoint('intento-1')).toBe(
        '/practical-challenge/attempts/intento-1/tutor/messages',
      );
    });

    it('rejects sync and submit when no attempt has been selected', async () => {
      const service = TestBed.inject(PracticalChallengesService);

      const syncError = await firstValueFrom(service.sync([])).catch((caught: unknown) => caught);
      const submitError = await firstValueFrom(service.submit([])).catch(
        (caught: unknown) => caught,
      );

      expect((syncError as Error).message).toContain('No attempt selected');
      expect((submitError as Error).message).toContain('No attempt selected');
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('posts the files to the sync endpoint and resolves the commit', async () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      fetchSpy.mockResolvedValue({
        ok: true,
        text: (): Promise<string> =>
          Promise.resolve(
            JSON.stringify({
              commitSha: 'sha-1',
              branch: 'intento-1',
              timestamp: '2026-01-01T00:00:00Z',
            }),
          ),
      });

      const result = await firstValueFrom(service.sync([{ path: 'a.java', content: 'x' }]));

      expect(result.commitSha).toBe('sha-1');
      const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api/practical-challenge/attempts/intento-1/workspace/sync');
      expect(init.method).toBe('POST');
      expect(init.credentials).toBe('include');
      expect(JSON.parse(init.body as string)).toEqual({
        files: [{ path: 'a.java', content: 'x' }],
      });
    });

    it('posts to the submit endpoint and resolves the evaluation status', async () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      fetchSpy.mockResolvedValue({
        ok: true,
        text: (): Promise<string> =>
          Promise.resolve(
            JSON.stringify({
              attemptId: 'intento-1',
              status: 'COMPLETED',
              commitSha: 'sha-2',
              branch: 'intento-1',
              submissionDatetime: '2026-01-01T00:00:00Z',
            }),
          ),
      });

      const result = await firstValueFrom(service.submit([]));

      expect(result.commitSha).toBe('sha-2');
      expect(result.status).toBe('COMPLETED');
      expect(result.submissionDatetime).toBe('2026-01-01T00:00:00Z');
      const [url] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api/practical-challenge/attempts/intento-1/submit');
    });

    it('posts the delivered snapshot to the engine evaluation endpoint', async () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      resourceStubs[1].value = (): unknown => ({ id: 'desafio-1', language: 'JAVA' });
      fetchSpy.mockResolvedValue({
        ok: true,
        text: (): Promise<string> =>
          Promise.resolve(JSON.stringify({ status: 'COMPLETED', verdict: 'PASSED' })),
      });

      await firstValueFrom(service.evaluate([{ path: 'a.java', content: 'x' }]));

      const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api/practical-challenge/engine/evaluate');
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body as string)).toEqual({
        submissionId: 'intento-1',
        challengeId: 'desafio-1',
        language: 'JAVA',
        files: [{ path: 'a.java', content: 'x' }],
      });
    });

    it('rejects evaluate when no attempt has been selected', async () => {
      const service = TestBed.inject(PracticalChallengesService);

      const error = await firstValueFrom(service.evaluate([])).catch((caught: unknown) => caught);

      expect((error as Error).message).toContain('No attempt selected');
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('posts a tutor question and current code to the selected attempt', async () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      fetchSpy.mockResolvedValue({
        ok: true,
        text: (): Promise<string> =>
          Promise.resolve(
            JSON.stringify({
              messageId: 'message-1',
              sessionId: 'session-1',
              role: 'TUTOR',
              content: 'Consider the empty input.',
              createdAt: '2026-01-01T00:00:00Z',
            }),
          ),
      });

      const result = await firstValueFrom(
        service.sendTutorMessage('¿Qué caso límite debería revisar?', 'class Main {}'),
      );

      expect(result.messageId).toBe('message-1');
      const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api/practical-challenge/attempts/intento-1/tutor/messages');
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body as string)).toEqual({
        content: '¿Qué caso límite debería revisar?',
        currentCode: 'class Main {}',
      });
    });

    it('rejects a tutor question when no attempt has been selected', async () => {
      const service = TestBed.inject(PracticalChallengesService);

      const error = await firstValueFrom(service.sendTutorMessage('Help')).catch(
        (caught: unknown) => caught,
      );

      expect((error as Error).message).toContain('No attempt selected');
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('initializes the tutor session for the selected attempt', async () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      fetchSpy.mockResolvedValue({
        ok: true,
        text: (): Promise<string> =>
          Promise.resolve(JSON.stringify({ attemptId: 'intento-1', sessionId: 'session-xyz' })),
      });

      const result = await firstValueFrom(service.initTutorSession());

      expect(result).toEqual({ attemptId: 'intento-1', sessionId: 'session-xyz' });
      const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api/practical-challenge/attempts/intento-1/tutor/session');
      expect(init.method).toBe('POST');
    });

    it('retrieves the tutor session for the selected attempt', async () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      fetchSpy.mockResolvedValue({
        ok: true,
        json: (): Promise<unknown> =>
          Promise.resolve({ attemptId: 'intento-1', sessionId: 'session-xyz' }),
      });

      const result = await firstValueFrom(service.getTutorSession());

      expect(result).toEqual({ attemptId: 'intento-1', sessionId: 'session-xyz' });
      const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api/practical-challenge/attempts/intento-1/tutor/session');
      expect(init.method).toBe('GET');
    });

    it('ensures the tutor session by calling initTutorSession', async () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      fetchSpy.mockResolvedValue({
        ok: true,
        text: (): Promise<string> =>
          Promise.resolve(JSON.stringify({ attemptId: 'intento-1', sessionId: 'session-xyz' })),
      });

      const result = await firstValueFrom(service.ensureTutorSession());

      expect(result).toEqual({ attemptId: 'intento-1', sessionId: 'session-xyz' });
      const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api/practical-challenge/attempts/intento-1/tutor/session');
      expect(init.method).toBe('POST');
    });

    it('rejects tutor session actions when no attempt is selected', async () => {
      const service = TestBed.inject(PracticalChallengesService);

      const initError = await firstValueFrom(service.initTutorSession()).catch(
        (caught: unknown) => caught,
      );
      const getError = await firstValueFrom(service.getTutorSession()).catch(
        (caught: unknown) => caught,
      );

      expect((initError as Error).message).toContain('No attempt selected');
      expect((getError as Error).message).toContain('No attempt selected');
    });

    it('throws a WorkspaceWriteError carrying the status on a non-2xx response', async () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      fetchSpy.mockResolvedValue({
        ok: false,
        status: 429,
        headers: {
          get: (name: string): string | null => {
            if (name.toLowerCase() === 'content-type') {
              return 'application/problem+json';
            }
            return name.toLowerCase() === 'retry-after' ? '60' : null;
          },
        },
        text: (): Promise<string> =>
          Promise.resolve(
            JSON.stringify({
              type: 'https://example.test/problems/provider-rate-limited',
              title: 'Límite de uso alcanzado',
              detail: 'Esperá antes de volver a guardar.',
              status: 429,
            }),
          ),
      });

      const error = await firstValueFrom(service.sync([])).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(WorkspaceWriteError);
      expect((error as WorkspaceWriteError).status).toBe(429);
      expect((error as WorkspaceWriteError).type).toBe(
        'https://example.test/problems/provider-rate-limited',
      );
      expect((error as WorkspaceWriteError).title).toBe('Límite de uso alcanzado');
      expect((error as WorkspaceWriteError).detail).toBe('Esperá antes de volver a guardar.');
      expect((error as WorkspaceWriteError).retryAfter).toBe('60');
    });

    it('preserves conflict details from a problem response', async () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      fetchSpy.mockResolvedValue({
        ok: false,
        status: 409,
        headers: { get: (): string => 'application/problem+json' },
        text: (): Promise<string> =>
          Promise.resolve(
            JSON.stringify({
              type: 'https://example.test/problems/write-conflict',
              title: 'Conflicto de escritura',
              detail: 'Hay otro guardado en curso.',
            }),
          ),
      });

      const error = await firstValueFrom(service.sync([])).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(WorkspaceWriteError);
      expect((error as WorkspaceWriteError).status).toBe(409);
      expect((error as WorkspaceWriteError).title).toBe('Conflicto de escritura');
      expect((error as WorkspaceWriteError).detail).toBe('Hay otro guardado en curso.');
    });

    it('preserves the status for an empty error response body', async () => {
      const service = TestBed.inject(PracticalChallengesService);
      service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
      fetchSpy.mockResolvedValue({
        ok: false,
        status: 409,
        headers: { get: (): null => null },
        text: (): Promise<string> => Promise.resolve(''),
      });

      const error = await firstValueFrom(service.sync([])).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(WorkspaceWriteError);
      expect((error as WorkspaceWriteError).status).toBe(409);
      expect((error as Error).message).not.toContain('SyntaxError');
    });
  });
});
