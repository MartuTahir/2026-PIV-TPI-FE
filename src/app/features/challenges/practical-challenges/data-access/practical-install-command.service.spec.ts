import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Observable, firstValueFrom, of, throwError } from 'rxjs';

import { HttpGenericService, RequestOptions, SKIP_ERROR_TOAST } from '../../../../core/http';
import {
  PracticalInstallCommandService,
  practicalInstallCommandEndpoint,
} from './practical-install-command.service';

describe('PracticalInstallCommandService', () => {
  let response$: Observable<string>;
  let request: { path: string; options?: RequestOptions } | undefined;
  const httpStub = {
    getText: (path: string, options?: RequestOptions): Observable<string> => {
      request = { path, options };
      return response$;
    },
  };

  beforeEach(() => {
    response$ = of('  curl -fsSL https://example.test/install | sh\n');
    request = undefined;
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  it('reads and trims the public installer command without surfacing a global toast', async () => {
    const service = TestBed.inject(PracticalInstallCommandService);

    await expect(firstValueFrom(service.read())).resolves.toBe(
      'curl -fsSL https://example.test/install | sh',
    );
    expect(practicalInstallCommandEndpoint()).toBe(
      '/practical-challenge/public/assessment/launch/install-command',
    );
    expect(request?.path).toBe(practicalInstallCommandEndpoint());
    expect(request?.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('returns null when the command has not been published or the endpoint fails', async () => {
    const service = TestBed.inject(PracticalInstallCommandService);
    response$ = of('');
    await expect(firstValueFrom(service.read())).resolves.toBeNull();
    response$ = throwError(() => new Error('offline'));
    await expect(firstValueFrom(service.read())).resolves.toBeNull();
  });
});
