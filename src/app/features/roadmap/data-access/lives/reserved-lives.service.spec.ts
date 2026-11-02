import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { MyAttemptsService } from '../../../challenges/data-access/my-attempts.service';
import type { MyAttempt } from '../../../challenges/data-access/my-attempts.models';
import { ReservedLivesService } from './reserved-lives.service';

function attempt(
  challengeId: string,
  title: string,
  status: string,
  courseId = 'course-1',
): MyAttempt {
  return {
    challengeId,
    courseId,
    title,
    type: 'PRACTICAL',
    detail: { status, attemptId: `att-${challengeId}` } as MyAttempt['detail'],
  };
}

function setup(options: { attempts?: MyAttempt[]; attemptsFail?: boolean } = {}): {
  service: ReservedLivesService;
  attempts: { listAll: ReturnType<typeof vi.fn> };
} {
  const attempts = {
    listAll: vi.fn(() =>
      options.attemptsFail ? throwError(() => new Error('motor down')) : of(options.attempts ?? []),
    ),
  };
  TestBed.configureTestingModule({
    providers: [ReservedLivesService, { provide: MyAttemptsService, useValue: attempts }],
  });
  return { service: TestBed.inject(ReservedLivesService), attempts };
}

describe('ReservedLivesService', () => {
  it('names the open attempt of this course that holds the life', async () => {
    const { service, attempts } = setup({
      attempts: [
        attempt('cha-1', 'Prueba facil', 'STARTED'),
        attempt('cha-2', 'Otro curso', 'STARTED', 'course-2'),
        attempt('cha-3', 'Ya corregido', 'COMPLETED'),
      ],
    });

    await service.load('course-1', 1, 0);

    expect(service.reserved()).toBe(1);
    expect(service.free()).toBe(0);
    expect(service.holders()).toEqual([{ challengeId: 'cha-1', title: 'Prueba facil' }]);
    expect(attempts.listAll).toHaveBeenCalledTimes(1);
  });

  it('reports the lives that are still free to play', async () => {
    const { service } = setup();

    await service.load('course-1', 1, 2);

    expect(service.reserved()).toBe(1);
    expect(service.free()).toBe(2);
  });

  it('does not ask for the attempts when nothing is reserved', async () => {
    const { service, attempts } = setup();

    await service.load('course-1', 0, 3);

    expect(service.reserved()).toBe(0);
    expect(service.free()).toBe(3);
    expect(service.holders()).toEqual([]);
    expect(attempts.listAll).not.toHaveBeenCalled();
  });

  it('keeps the count when the attempts cannot be named', async () => {
    const { service } = setup({ attemptsFail: true });

    await service.load('course-1', 2, 0);

    expect(service.reserved()).toBe(2);
    expect(service.holders()).toEqual([]);
  });

  it('names an attempt whose title the list does not know', async () => {
    const { service } = setup({ attempts: [attempt('cha-1', '', 'STARTED')] });

    await service.load('course-1', 1, 0);

    expect(service.holders()).toEqual([{ challengeId: 'cha-1', title: '' }]);
  });

  it('does not read the attempts again for the same reservation', async () => {
    const { service, attempts } = setup({
      attempts: [attempt('cha-1', 'Prueba facil', 'STARTED')],
    });
    await service.load('course-1', 1, 0);

    await service.load('course-1', 1, 0);

    expect(attempts.listAll).toHaveBeenCalledTimes(1);
  });

  it('forgets the course on reset', async () => {
    const { service } = setup({ attempts: [attempt('cha-1', 'X', 'STARTED')] });
    await service.load('course-1', 1, 0);

    service.reset();

    expect(service.reserved()).toBe(0);
    expect(service.free()).toBe(0);
    expect(service.holders()).toEqual([]);
  });
});
