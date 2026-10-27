import { HttpContext } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';

import { describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http';

import { StudentAttemptService } from './student-attempt.service';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';

describe('StudentAttemptService', () => {
  const get = vi.fn();
  const post = vi.fn();
  const put = vi.fn();

  const service = (): StudentAttemptService => {
    get.mockReset();
    post.mockReset();
    put.mockReset();
    post.mockReturnValue(of({ accepted: 1 }));
    put.mockReturnValue(of({ savedAt: '2026-10-24T10:00:00Z' }));
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: { get, post, put } }],
    });
    return TestBed.inject(StudentAttemptService);
  };

  const attempt = (attemptId: string, title: string): unknown => ({
    title,
    detail: { attemptId },
  });

  describe('challengeTitle (HU101)', () => {
    it("reads the challenge's title from the engine's list of the student's theoretical attempts", async () => {
      const attempts = service();
      get.mockReturnValue(
        of({ content: [attempt('other', 'Otro'), attempt('a-1', 'Herencia en Java')] }),
      );

      await expect(firstValueFrom(attempts.challengeTitle('a-1'))).resolves.toBe(
        'Herencia en Java',
      );
      expect(get).toHaveBeenCalledWith(
        '/engine-challenge/attempts/me?page=0&size=48&type=THEORETICAL',
        expect.anything(),
      );
      // Only the heading: a failure keeps the generic title and must not toast mid-exam.
      const [, options] = get.mock.calls[0] as [string, { context: HttpContext }];
      expect(options.context.get(SKIP_ERROR_TOAST)).toBe(true);
    });

    it('gives null when the engine does not list the attempt', async () => {
      const attempts = service();
      get.mockReturnValue(of({ content: [attempt('other', 'Otro')] }));

      await expect(firstValueFrom(attempts.challengeTitle('a-1'))).resolves.toBeNull();
    });
  });

  it('reads the attempt and its result without the global toast: the pages show the failure', () => {
    const attempts = service();
    get.mockReturnValue(of({}));
    attempts.view('a-1').subscribe();
    attempts.result('a-1').subscribe();

    const calls = get.mock.calls as [string, { context: HttpContext }][];
    expect(calls.map(([endpoint]) => endpoint)).toEqual([
      '/theoretical-challenge/attempts/a-1/student-view',
      '/theoretical-challenge/attempts/a-1/result',
    ]);
    for (const [, options] of calls) {
      expect(options.context.get(SKIP_ERROR_TOAST)).toBe(true);
    }
  });

  it('posts telemetry to the attempt telemetry endpoint', () => {
    const attempts = service();
    attempts.sendTelemetry('a-1', [{ seq: 0, type: 'WINDOW_BLUR' }]).subscribe();
    const [endpoint, body, options] = post.mock.calls[0] as [
      string,
      { events: unknown[] },
      { context: import('@angular/common/http').HttpContext },
    ];
    expect(endpoint).toBe('/theoretical-challenge/attempts/a-1/telemetry');
    expect(body).toEqual({ events: [{ seq: 0, type: 'WINDOW_BLUR' }] });
    expect(options.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('keeps the global toast quiet on a failed draft save: the page shows its own error', () => {
    const attempts = service();
    attempts.saveDraft('a-1', []).subscribe();
    const [endpoint, , options] = put.mock.calls[0] as [
      string,
      unknown,
      { context: import('@angular/common/http').HttpContext } | undefined,
    ];
    expect(endpoint).toBe('/theoretical-challenge/attempts/a-1/draft');
    expect(options?.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('keeps the global toast quiet on a failed submit: the page shows its own error', () => {
    const attempts = service();
    attempts.submit('a-1').subscribe();
    const [endpoint, , options] = post.mock.calls[0] as [
      string,
      unknown,
      { context: import('@angular/common/http').HttpContext } | undefined,
    ];
    expect(endpoint).toBe('/theoretical-challenge/attempts/a-1/submit');
    expect(options?.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });
});
