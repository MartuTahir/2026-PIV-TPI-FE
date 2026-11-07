import { HttpContext } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService, SKIP_ERROR_TOAST } from '../../../../core/http';
import {
  PracticalEnvironmentService,
  practicalEnvironmentEndpoint,
} from './practical-environment.service';

describe('PracticalEnvironmentService', () => {
  type ResourceRequest = string | { url: string; context?: HttpContext } | undefined;
  const resourceCallbacks: (() => ResourceRequest)[] = [];
  const reload = vi.fn();
  const httpStub = {
    resource: (callback: () => ResourceRequest): { reload: typeof reload } => {
      resourceCallbacks.push(callback);
      return { reload };
    },
  };

  beforeEach(() => {
    resourceCallbacks.length = 0;
    reload.mockClear();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  it('reads the public environment quietly, where image_ref may be null', () => {
    TestBed.inject(PracticalEnvironmentService);

    expect(practicalEnvironmentEndpoint()).toBe(
      '/practical-challenge/public/assessment/environment',
    );
    const request = resourceCallbacks[0]?.();
    if (typeof request !== 'object' || request === undefined) {
      throw new Error('Expected a declarative environment request');
    }
    expect(request.url).toBe(practicalEnvironmentEndpoint());
    expect(request.context).toBeInstanceOf(HttpContext);
    expect(request.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('retries the environment resource on request', () => {
    const service = TestBed.inject(PracticalEnvironmentService);

    service.reload();

    expect(reload).toHaveBeenCalledOnce();
  });
});
