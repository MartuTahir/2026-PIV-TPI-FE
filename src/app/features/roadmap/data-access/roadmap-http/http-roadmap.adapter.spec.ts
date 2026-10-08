import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Observable, of, throwError } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../core/http/http-generic.service';
import { ApiResponse } from '../../../../core/models/api-response.model';
import {
  BackendNodeDetail,
  BackendRoadmapResponse,
  BackendSectionResponse,
  BackendStudentLevel,
  BackendStudentProgress,
} from './backend-roadmap.dto';
import { HttpRoadmapAdapter, RoadmapApiError } from './http-roadmap.adapter';
import type { NodeDetail, Progress, StudentLevel } from '../roadmap/roadmap.models';

const ROADMAP: BackendRoadmapResponse = {
  id: 'r-1',
  courseId: 'c-1',
  archived: false,
  sections: [
    {
      id: 's-1',
      name: 'Unit',
      sortOrder: 1,
      nodes: [
        { id: 'n-1', type: 'CONTENT', name: 'Intro', sortOrder: 1, mandatory: false },
        {
          id: 'n-2',
          type: 'EXAM',
          name: 'Final',
          sortOrder: 2,
          mandatory: true,
          prerequisiteMode: 'OR',
          prerequisiteNodeIds: ['n-1'],
        },
      ],
    },
  ],
};

function envelope(): ApiResponse<BackendRoadmapResponse> {
  return { data: ROADMAP, success: true, timestamp: '2026-09-24T00:00:00Z' };
}

/** Wraps a single entity the way the backend's ApiEnvelopeAdvice does for every controller. */
function wrap<T>(data: T): ApiResponse<T> {
  return { data, success: true, timestamp: '2026-09-24T00:00:00Z' };
}

const PROGRESS: BackendStudentProgress = {
  studentId: 'stu-1',
  courseId: 'c-1',
  xpTotal: 120,
  currentLives: 2,
  nodes: [
    { nodeId: 'n-1', status: 'completed' },
    { nodeId: 'n-2', status: 'enabled' },
    { nodeId: 'n-3', status: 'locked', blockReason: 'prerequisite_pending' },
    { nodeId: 'n-4', status: 'locked', blockReason: 'something_new' },
  ],
};

const UNLOCKED_DETAIL: BackendNodeDetail = {
  id: 'n-1',
  status: 'UNLOCKED',
  title: 'Intro',
  type: 'CONTENT',
  mandatory: true,
  readByMe: false,
};

const LEVEL: BackendStudentLevel = {
  level: 1,
  totalXp: 450,
  currentLevelXp: 0,
  nextLevelXp: 500,
  xpToNextLevel: 50,
  maxLevel: false,
};

class HttpGenericServiceStub {
  levelHandler: (() => Observable<unknown>) | undefined;
  lastEndpoint = '';
  lastBody: unknown;
  lastOptions: RequestOptions | undefined;
  patchHandler: ((endpoint: string, body: unknown) => Observable<never>) | undefined;
  nodeDetail: BackendNodeDetail = UNLOCKED_DETAIL;

  get<T>(endpoint: string): Observable<T> {
    this.lastEndpoint = endpoint;
    if (endpoint.endsWith('/progress')) {
      return of(wrap(PROGRESS) as T);
    }
    if (endpoint.endsWith('/students/me/level')) {
      return (this.levelHandler?.() ?? of(wrap(LEVEL))) as Observable<T>;
    }
    if (endpoint.includes('/nodes/')) {
      return of(wrap(this.nodeDetail) as T);
    }
    return of(envelope() as T);
  }

  post<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.lastEndpoint = endpoint;
    this.lastBody = body;
    this.lastOptions = options;
    // POST /sections returns the created section itself, not the whole roadmap.
    const parsed = body as { name: string; sortOrder: number };
    const created: BackendSectionResponse = {
      id: 's-2',
      name: parsed.name,
      sortOrder: parsed.sortOrder,
      nodes: [],
    };
    return of(wrap(created) as T);
  }

  put<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.lastEndpoint = endpoint;
    this.lastBody = body;
    this.lastOptions = options;
    // PUT /sections/{id} and PUT /nodes/{id} return the updated entity itself.
    return of(wrap(ROADMAP.sections[0]) as T);
  }

  patch<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.lastEndpoint = endpoint;
    this.lastBody = body;
    this.lastOptions = options;
    if (this.patchHandler) {
      return this.patchHandler(endpoint, body);
    }
    return of(wrap({ mode: 'OR', prerequisiteNodeIds: ['n-1'] }) as T);
  }

  delete<T>(endpoint: string): Observable<T> {
    this.lastEndpoint = endpoint;
    return of(undefined as T);
  }
}

describe('HttpRoadmapAdapter', () => {
  let adapter: HttpRoadmapAdapter;
  let httpService: HttpGenericServiceStub;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [HttpRoadmapAdapter, { provide: HttpGenericService, useValue: httpService }],
    });
    adapter = TestBed.inject(HttpRoadmapAdapter);
  });

  it('maps the backend roadmap to front sections and connections', () => {
    let roadmapId = '';
    let roadmapName = '';
    let connectionId = '';
    adapter.getRoadmap('c-1').subscribe(roadmap => {
      roadmapId = roadmap.courseCohortId;
      roadmapName = roadmap.name;
      connectionId = roadmap.connections[0]?.id ?? '';
    });

    expect(httpService.lastEndpoint).toBe('/roadmap/courses/c-1');
    expect(roadmapId).toBe('c-1');
    expect(roadmapName).toBe('c-1');
    expect(connectionId).toBe('n-1->n-2');
  });

  it('creates sections with the next sort order starting at 1 and a plain object body', () => {
    adapter
      .addSection('c-1', { name: 'Unit 2', xpThreshold: 100 })
      .subscribe(section => expect(section.order).toBe(2));

    expect(httpService.lastEndpoint).toBe('/roadmap/courses/c-1/sections');
    expect(httpService.lastBody).toEqual({ name: 'Unit 2', sortOrder: 2 });
  });

  it('builds the roadmap from the template through POST /init-mvp', () => {
    let done = false;
    adapter.initFromTemplate('c-1').subscribe(() => (done = true));

    expect(httpService.lastEndpoint).toBe('/roadmap/courses/c-1/init-mvp');
    expect(httpService.lastBody).toEqual({});
    expect(done).toBe(true);
  });

  it('saves rules through PATCH /rules with mode and ids', () => {
    adapter.updateRules('c-1', 'n-2', 'OR', ['n-1']).subscribe(rules => {
      expect(rules).toEqual({ nodeId: 'n-2', mode: 'OR', prerequisiteNodeIds: ['n-1'] });
    });

    expect(httpService.lastEndpoint).toBe('/roadmap/nodes/n-2/rules');
    expect(httpService.lastBody).toEqual({ mode: 'OR', prerequisiteNodeIds: ['n-1'] });
  });

  it('updates availability through PATCH /nodes/{id}/availability (T-41.3)', () => {
    httpService.patchHandler = (endpoint: string, body: unknown): Observable<never> => {
      void endpoint;
      const parsed = body as Record<string, unknown>;
      const updated = {
        id: 'n-2',
        type: 'EXAM',
        name: 'Final',
        sortOrder: 2,
        mandatory: true,
        available: parsed['available'],
      };
      return of(wrap(updated) as never) as unknown as Observable<never>;
    };

    let available: boolean | undefined;
    adapter.updateAvailability('c-1', 'n-2', false).subscribe(activity => {
      available = activity.available;
    });

    expect(httpService.lastEndpoint).toBe('/roadmap/nodes/n-2/availability');
    expect(httpService.lastBody).toEqual({ available: false });
    expect(available).toBe(false);
  });

  it('updates an activity through PATCH /nodes/{id} preserving RECOVERY (T-41.1)', () => {
    httpService.patchHandler = (endpoint: string, body: unknown): Observable<never> => {
      void endpoint;
      const parsed = body as Record<string, unknown>;
      const updated = {
        id: 'n-2',
        type: 'EXAM',
        name: (parsed['name'] as string) ?? 'Final',
        sortOrder: 2,
        mandatory: true,
        livesPolicy: (parsed['livesPolicy'] as string) ?? 'RECOVERY',
      };
      return of(wrap(updated) as never) as unknown as Observable<never>;
    };

    let activityId = '';
    let livesPolicy: string | undefined;
    adapter
      .updateActivity('c-1', 's-1', 'n-2', {
        name: 'Final v2',
        type: 'boss',
        isMandatory: true,
        allowedRetries: 0,
        livesPolicy: 'RECOVERY',
      })
      .subscribe(activity => {
        activityId = activity.id;
        livesPolicy = activity.livesPolicy;
      });

    const body = httpService.lastBody as Record<string, unknown>;
    expect(httpService.lastEndpoint).toBe('/roadmap/nodes/n-2');
    expect(body['livesPolicy']).toBe('RECOVERY');
    expect(body['lifeRecovery']).toBeUndefined();
    expect(activityId).toBe('n-2');
    expect(livesPolicy).toBe('RECOVERY');
  });

  it('moves an activity through PATCH with only sortOrder (T-41.1)', () => {
    adapter.moveActivity('c-1', 's-1', 'n-2', 'up').subscribe();

    expect(httpService.lastEndpoint).toBe('/roadmap/nodes/n-2');
    expect(httpService.lastBody).toEqual({ sortOrder: 1 });
  });

  it('rejects moving the first activity up without calling the backend', () => {
    let failure: RoadmapApiError | undefined;
    adapter.moveActivity('c-1', 's-1', 'n-1', 'up').subscribe({
      error: (error: RoadmapApiError) => (failure = error),
    });

    expect(failure).toBeInstanceOf(RoadmapApiError);
    // Only the roadmap read happens; no PATCH reaches the backend.
    expect(httpService.lastEndpoint).toBe('/roadmap/courses/c-1');
  });

  it('reads my level from the backend and maps it (HU-38)', () => {
    let level: StudentLevel | undefined;
    adapter.getMyLevel('c-1').subscribe(l => (level = l));

    expect(httpService.lastEndpoint).toBe('/roadmap/courses/c-1/students/me/level');
    expect(level).toEqual({
      level: 1,
      totalXp: 450,
      currentLevelXp: 0,
      nextLevelXp: 500,
      xpToNextLevel: 50,
      maxLevel: false,
    });
  });

  it('maps the omitted next-level fields of the max level to null (HU-38)', () => {
    httpService.levelHandler = (): Observable<unknown> =>
      of(wrap({ level: 10, totalXp: 12500, currentLevelXp: 12000, maxLevel: true }));

    let level: StudentLevel | undefined;
    adapter.getMyLevel('c-1').subscribe(l => (level = l));

    expect(level).toEqual({
      level: 10,
      totalXp: 12500,
      currentLevelXp: 12000,
      nextLevelXp: null,
      xpToNextLevel: null,
      maxLevel: true,
    });
  });

  it('maps the 403 of a not enrolled student to RoadmapApiError (HU-38)', () => {
    httpService.levelHandler = (): Observable<never> =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 403,
            error: {
              type: 'https://tpi.utn.frc/errors/student.not-enrolled',
              title: 'Forbidden',
              detail: 'Not enrolled',
              status: 403,
            },
          }),
      );

    let failure: RoadmapApiError | undefined;
    adapter.getMyLevel('c-1').subscribe({ error: (error: RoadmapApiError) => (failure = error) });

    expect(failure).toBeInstanceOf(RoadmapApiError);
    expect(failure?.status).toBe(403);
    expect(failure?.code).toBe('student.not-enrolled');
  });

  it('maps a 409 cycle rejection to RoadmapApiError reading the problem type', () => {
    httpService.patchHandler = (): Observable<never> =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: {
              type: 'https://tpi.utn.frc/errors/node.prerequisite-cycle',
              title: 'Prerequisite cycle',
              detail: 'Cycle detected',
              status: 409,
            },
          }),
      );

    let failure: RoadmapApiError | undefined;
    adapter.updateRules('c-1', 'n-1', 'AND', ['n-2']).subscribe({
      error: (error: RoadmapApiError) => (failure = error),
    });

    expect(failure).toBeInstanceOf(RoadmapApiError);
    expect(failure?.status).toBe(409);
    expect(failure?.code).toBe('node.prerequisite-cycle');
    expect(failure?.message).toContain('Cycle detected');
  });

  it('passes gateway types through untouched for the global handler', () => {
    httpService.patchHandler = (): Observable<never> =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 403,
            error: {
              type: 'https://tpi.utn.frc/errors/access-denied',
              title: 'Access denied',
              status: 403,
            },
          }),
      );

    let failure: RoadmapApiError | undefined;
    adapter.updateRules('c-1', 'n-1', 'AND', []).subscribe({
      error: (error: RoadmapApiError) => (failure = error),
    });

    expect(failure?.status).toBe(403);
    expect(failure?.code).toBe('access-denied');
  });

  it('removes connections by replacing the destination rules', () => {
    let completed = false;
    adapter.removeConnection('c-1', 'n-1->n-2').subscribe(() => {
      completed = true;
    });

    expect(httpService.lastEndpoint).toBe('/roadmap/nodes/n-2/rules');
    expect(httpService.lastBody).toEqual({ mode: 'OR', prerequisiteNodeIds: [] });
    expect(completed).toBe(true);
  });

  it('rejects malformed connection ids without calling the backend', () => {
    let failure: RoadmapApiError | undefined;
    adapter.removeConnection('c-1', 'no-separator').subscribe({
      error: (error: RoadmapApiError) => (failure = error),
    });

    expect(failure?.code).toBe('connection.invalid-id');
    expect(httpService.lastEndpoint).toBe('');
  });

  it('marks unowned endpoints with explicit 501 errors', () => {
    const codes: string[] = [];
    adapter.listCourses().subscribe({ error: (error: RoadmapApiError) => codes.push(error.code) });
    adapter
      .createCourse('Nuevo')
      .subscribe({ error: (error: RoadmapApiError) => codes.push(error.code) });
    adapter
      .removeCourse('c-1')
      .subscribe({ error: (error: RoadmapApiError) => codes.push(error.code) });
    adapter
      .registerProgress('stu-1', 'c-1', 100)
      .subscribe({ error: (error: RoadmapApiError) => codes.push(error.code) });
    adapter
      .getStudents('c-1')
      .subscribe({ error: (error: RoadmapApiError) => codes.push(error.code) });

    expect(codes).toEqual([
      'courses.not-owned-by-roadmap',
      'courses.not-owned-by-roadmap',
      'courses.not-owned-by-roadmap',
      'progress.not-owned-by-roadmap',
      'students.not-owned-by-roadmap',
    ]);
    expect(httpService.lastEndpoint).toBe('');
  });

  it('reads student progress from the courses/{id}/students/{id}/progress endpoint', () => {
    let progress: Progress | undefined;
    adapter.getProgress('stu-1', 'c-1').subscribe(p => (progress = p));

    expect(httpService.lastEndpoint).toBe('/roadmap/courses/c-1/students/stu-1/progress');
    expect(progress).toEqual({
      studentId: 'stu-1',
      courseCohortId: 'c-1',
      xpTotal: 120,
      currentLives: 2,
      nodes: [
        { nodeId: 'n-1', status: 'completed' },
        { nodeId: 'n-2', status: 'enabled' },
        { nodeId: 'n-3', status: 'locked', blockReason: 'prerequisite_pending' },
        { nodeId: 'n-4', status: 'locked', blockReason: 'unknown' },
      ],
    });
  });

  it('reads an unlocked node detail from courses/{id}/nodes/{id} with front names', () => {
    let detail: NodeDetail | undefined;
    adapter.getNodeDetail('c-1', 'n-1').subscribe(d => (detail = d));

    expect(httpService.lastEndpoint).toBe('/roadmap/courses/c-1/nodes/n-1');
    expect(detail).toEqual({
      id: 'n-1',
      status: 'unlocked',
      title: 'Intro',
      type: 'theory',
      isMandatory: true,
      readByMe: false,
    });
  });

  it('keeps only id and status for a locked node detail', () => {
    httpService.nodeDetail = { id: 'n-1', status: 'LOCKED' };
    let detail: NodeDetail | undefined;
    adapter.getNodeDetail('c-1', 'n-1').subscribe(d => (detail = d));

    expect(detail).toEqual({ id: 'n-1', status: 'locked' });
  });

  it('marks a node as read, then refetches progress (the endpoint only confirms the reading)', () => {
    let progress: Progress | undefined;
    adapter.markContentRead('stu-1', 'c-1', 'n-1').subscribe(p => (progress = p));

    expect(httpService.lastEndpoint).toBe('/roadmap/courses/c-1/students/stu-1/progress');
    expect(progress?.xpTotal).toBe(120);
  });
});
