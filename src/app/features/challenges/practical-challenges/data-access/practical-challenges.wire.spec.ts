import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';

import { ChallengeAuthoringService } from './challenge-authoring.service';
import { ChallengeType, EvaluationStatus } from './practical-challenges.models';
import { PracticalChallengesService } from './practical-challenges.service';

/**
 * Wire contract of the practical-challenge API: HTTP bodies travel snake_case
 * while this code keeps camelCase (org convention `snake-case-wire-angular`).
 * These specs register the REAL case-converter interceptor, so they fail if the
 * interceptor is removed from the TestBed: they prove the conversion, not a
 * camelCase mock.
 */
describe('practical-challenge wire contract (snake_case)', () => {
  let http: HttpTestingController;
  let service: PracticalChallengesService;
  let authoring: ChallengeAuthoringService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(PracticalChallengesService);
    authoring = TestBed.inject(ChallengeAuthoringService);
    service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });
  });

  afterEach(() => http.verify());

  it('sends the tutor message in snake_case and reads the answer as camelCase', async () => {
    const pending = firstValueFrom(service.sendTutorMessage('How do I start?', 'class A {}'));

    const request = http.expectOne('/api/practical-challenge/attempts/intento-1/tutor/messages');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      content: 'How do I start?',
      current_code: 'class A {}',
    });

    request.flush({
      message: 'Start here',
      conversation_id: 'conv-1',
      created_at: '2026-01-01T00:00:00Z',
    });
    const answer = await pending;
    expect(answer).toEqual({
      message: 'Start here',
      conversationId: 'conv-1',
      createdAt: '2026-01-01T00:00:00Z',
    });
  });

  it('reads the tutor session response as camelCase', async () => {
    const pending = firstValueFrom(service.getTutorSession());

    const request = http.expectOne('/api/practical-challenge/attempts/intento-1/tutor/session');
    expect(request.request.method).toBe('GET');
    request.flush({ attempt_id: 'intento-1', session_id: 'session-xyz' });

    const answer = await pending;
    expect(answer).toEqual({ attemptId: 'intento-1', sessionId: 'session-xyz' });
  });

  it('reads the manual-save answer as camelCase', async () => {
    const pending = firstValueFrom(service.sync([{ path: 'a.java', content: 'x' }]));

    const request = http.expectOne('/api/practical-challenge/attempts/intento-1/workspace/sync');
    expect(request.request.body).toEqual({ files: [{ path: 'a.java', content: 'x' }] });
    request.flush({
      commit_sha: 'sha-1',
      branch: 'attempt/intento-1',
      timestamp: '2026-01-01T00:00:00Z',
    });

    const answer = await pending;
    expect(answer).toEqual({
      commitSha: 'sha-1',
      branch: 'attempt/intento-1',
      timestamp: '2026-01-01T00:00:00Z',
    });
  });

  it('reads the submit answer as camelCase', async () => {
    const pending = firstValueFrom(service.submit([{ path: 'a.java', content: 'x' }]));

    const request = http.expectOne('/api/practical-challenge/attempts/intento-1/submit');
    request.flush({
      attempt_id: 'intento-1',
      status: 'PARTIAL_PENDING',
      commit_sha: 'sha-1',
      branch: 'attempt/intento-1',
      submission_datetime: '2026-01-01T00:00:00Z',
    });

    const answer = await pending;
    expect(answer).toEqual({
      attemptId: 'intento-1',
      status: EvaluationStatus.PartialPending,
      commitSha: 'sha-1',
      branch: 'attempt/intento-1',
      submissionDatetime: '2026-01-01T00:00:00Z',
    });
  });

  it('sends the authoring bodies in snake_case', async () => {
    const imported = firstValueFrom(
      authoring.ensureFromMotor('challenge-1', 'course-1', ChallengeType.BugHunting, 'cohort-1'),
    );
    const importRequest = http.expectOne('/api/practical-challenge/challenges');
    expect(importRequest.request.body).toEqual({
      challenge_id: 'challenge-1',
      course_id: 'course-1',
      type: 'BUG_HUNTING',
      course_cohort_id: 'cohort-1',
    });
    importRequest.flush({ id: 'challenge-1' });
    expect((await imported).id).toBe('challenge-1');

    authoring.select('challenge-1');
    const synced = firstValueFrom(
      authoring.syncTemplate([{ path: 'a.java', content: 'x' }], ['old.java']),
    );
    const syncRequest = http.expectOne(
      '/api/practical-challenge/challenges/challenge-1/template/sync',
    );
    expect(syncRequest.request.body).toEqual({
      files: [{ path: 'a.java', content: 'x' }],
      deleted_paths: ['old.java'],
      expected_refs: [
        { ref: 'refs/heads/main', sha: null },
        { ref: 'refs/heads/tests', sha: null },
      ],
    });
    syncRequest.flush({
      commit_sha: 'sha-2',
      branch: 'main',
      timestamp: '2026-01-01T00:00:00Z',
    });
    expect(await synced).toEqual({
      commitSha: 'sha-2',
      branch: 'main',
      timestamp: '2026-01-01T00:00:00Z',
    });
  });
});
