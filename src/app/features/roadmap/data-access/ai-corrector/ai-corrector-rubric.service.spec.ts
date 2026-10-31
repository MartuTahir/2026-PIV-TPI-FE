import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  AiCorrectorRubricService,
  type CorrectorRubricStatus,
} from './ai-corrector-rubric.service';

const CHALLENGE_ID = '11111111-1111-1111-1111-111111111111';
const RUBRIC_URL = `/api/practical-challenge/challenges/${CHALLENGE_ID}/llm-grading-rubric`;

describe('AiCorrectorRubricService', () => {
  let service: AiCorrectorRubricService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AiCorrectorRubricService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Resolves the status the service reports, after the request is answered. */
  function read(status: number, body: object | null): Promise<CorrectorRubricStatus | undefined> {
    const result = new Promise<CorrectorRubricStatus>((resolve, reject) =>
      service.hasRubric(CHALLENGE_ID).subscribe({ next: resolve, error: reject }),
    );
    http.expectOne(RUBRIC_URL).flush(body, { status, statusText: String(status) });
    return result;
  }

  it('is ready when the challenge already has criteria', async () => {
    await expect(read(200, { criteria: [{ criterionId: 'naming', weight: 100 }] })).resolves.toBe(
      'ready',
    );
  });

  it('is missing when the challenge has no rubric yet', async () => {
    await expect(read(204, null)).resolves.toBe('missing');
    await expect(read(200, { criteria: [] })).resolves.toBe('missing');
    await expect(read(404, { code: 'PRACTICAL_RUBRIC_NOT_FOUND' })).resolves.toBe('missing');
  });

  it('reports a read that could not answer as failed, so the editor can retry', async () => {
    await expect(read(500, { detail: 'boom' })).resolves.toBe('failed');
    await expect(read(403, { detail: 'forbidden' })).resolves.toBe('failed');
  });
});
