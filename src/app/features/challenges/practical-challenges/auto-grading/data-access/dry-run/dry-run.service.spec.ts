import { HttpContext } from '@angular/common/http';
import { Injector } from '@angular/core';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { of } from 'rxjs';

import { HttpGenericService } from '../../../../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../../../../core/interceptors/case-converter.interceptor';

import { SANDBOX_API_PATH } from '../auto-grading.models';

import { DryRunRequest } from './dry-run.models';
import { DryRunService } from './dry-run.service';

const REQUEST: DryRunRequest = {
  gradingConfig: 'schemaVersion: 1\n',
  source: { repo: 'org/solution', sha: 'a'.repeat(40) },
  tests: { repo: 'org/tests', sha: 'b'.repeat(40), path: 'tests' },
};

describe('DryRunService', () => {
  const http = { post: vi.fn(), get: vi.fn() };
  let service: DryRunService;

  beforeEach(() => {
    http.post.mockReset().mockReturnValue(of({}));
    http.get.mockReset().mockReturnValue(of({}));
    service = Injector.create({
      providers: [DryRunService, { provide: HttpGenericService, useValue: http }],
    }).get(DryRunService);
  });

  function contextOf(options: unknown): HttpContext | undefined {
    return (options as { context?: HttpContext } | undefined)?.context;
  }

  it('startPostsTheCamelCaseBodyToTheDryRunEndpoint', () => {
    service.start(REQUEST).subscribe();

    expect(http.post).toHaveBeenCalledTimes(1);
    expect(http.post).toHaveBeenCalledWith(
      `${SANDBOX_API_PATH}/executions/dry-run`,
      REQUEST,
      expect.anything(),
    );
  });

  it('statusGetsTheUrlEncodedDryRunId', () => {
    service.status('a/b c').subscribe();

    expect(http.get).toHaveBeenCalledTimes(1);
    expect(http.get.mock.calls[0][0]).toBe(`${SANDBOX_API_PATH}/executions/dry-run/a%2Fb%20c`);
  });

  it('neverSkipsTheCaseConversion', () => {
    service.start(REQUEST).subscribe();
    service.status('run-1').subscribe();

    for (const options of [http.post.mock.calls[0][2], http.get.mock.calls[0][1]]) {
      expect(contextOf(options)?.get(SKIP_CASE_CONVERSION) ?? false).toBe(false);
    }
  });
});
