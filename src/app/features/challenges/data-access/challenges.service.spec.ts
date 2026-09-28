import { HttpResourceRef } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { Challenge, CreateChallengeRequest } from '../types/challenge-response';
import { ChallengesService } from './challenges.service';

const mockChallenge: Challenge = {
  id: 'chal-001',
  authorId: 'author-001',
  type: 'PRACTICAL',
  status: 'DRAFT',
  incomplete: false,
  currentVersion: 1,
  title: 'Test Challenge',
  description: 'A test challenge description',
  difficulty: 'MEDIUM',
  mandatory: true,
  retries: 2,
  approvalThreshold: 70,
  createdAt: '2026-09-27T12:00:00Z',
};

class HttpGenericServiceStub {
  patchEndpoint = '';
  patchBody: unknown;
  patchOptions: RequestOptions | undefined;

  postEndpoint = '';
  postBody: unknown;
  postOptions: RequestOptions | undefined;

  getEndpoint = '';
  getOptions: RequestOptions | undefined;

  resource<T>(_urlOrRequestFn: () => unknown): HttpResourceRef<T | undefined> {
    return {} as HttpResourceRef<T | undefined>;
  }

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.getEndpoint = endpoint;
    this.getOptions = options;
    return of(mockChallenge as unknown as T);
  }

  post<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.postEndpoint = endpoint;
    this.postBody = body;
    this.postOptions = options;
    return of(mockChallenge as unknown as T);
  }

  patch<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.patchEndpoint = endpoint;
    this.patchBody = body;
    this.patchOptions = options;
    return of({ ...mockChallenge, status: 'ARCHIVED' } as unknown as T);
  }

  delete<T>(_endpoint: string, _options?: RequestOptions): Observable<T> {
    return of(undefined as unknown as T);
  }
}

describe('ChallengesService', () => {
  let service: ChallengesService;
  let httpStub: HttpGenericServiceStub;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();

    TestBed.configureTestingModule({
      providers: [ChallengesService, { provide: HttpGenericService, useValue: httpStub }],
    });

    service = TestBed.inject(ChallengesService);
  });

  it('updates challenge status to ARCHIVED via PATCH /engine-challenge/challenges/{id}/estado', () => {
    let result: Challenge | undefined;

    service.updateChallengeStatus('chal-001', 'ARCHIVED').subscribe(res => {
      result = res;
    });

    expect(httpStub.patchEndpoint).toBe('/engine-challenge/challenges/chal-001/estado');
    expect(httpStub.patchBody).toEqual({ status: 'ARCHIVED' });
    expect(result?.status).toBe('ARCHIVED');
  });

  it('opens a student attempt through Motor', () => {
    const payload = { courseId: 'course-1', nodeId: 'node-1', attemptType: 'NORMAL' as const };

    service.startAttempt('challenge-1', payload).subscribe();

    expect(httpStub.postEndpoint).toBe('/engine-challenge/challenges/challenge-1/intentos');
    expect(httpStub.postBody).toEqual(payload);
    expect(httpStub.postOptions?.context).toBeDefined();
  });

  it('creates challenge via POST /engine-challenge/challenges', () => {
    const payload: CreateChallengeRequest = {
      title: 'New',
      description: 'Desc',
      type: 'PRACTICAL',
      difficulty: 'MEDIUM',
      mandatory: true,
      retries: 2,
      approvalThreshold: 70,
    };

    service.createChallenge(payload).subscribe();

    expect(httpStub.postEndpoint).toBe('/engine-challenge/challenges');
    expect(httpStub.postBody).toEqual(payload);
  });

  it('retrieves challenge versions via GET /engine-challenge/challenges/{id}/versiones', () => {
    service.getChallengeVersions('chal-001').subscribe();

    expect(httpStub.getEndpoint).toBe('/engine-challenge/challenges/chal-001/versiones');
  });
});
