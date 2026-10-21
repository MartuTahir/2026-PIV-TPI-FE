import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';

import { describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http';

import { StudentAttemptService } from './student-attempt.service';

describe('StudentAttemptService', () => {
  const get = vi.fn();

  const service = (): StudentAttemptService => {
    get.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: { get } }],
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
      );
    });

    it('gives null when the engine does not list the attempt', async () => {
      const attempts = service();
      get.mockReturnValue(of({ content: [attempt('other', 'Otro')] }));

      await expect(firstValueFrom(attempts.challengeTitle('a-1'))).resolves.toBeNull();
    });
  });
});
