import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoggerService } from '../logger/logger.service';
import { BOOT_SESSION_CHECK, SILENT_AUTH_CHECK } from './auth.interceptor';
import { ApiError } from '../models/problem-details.model';
import { loggingInterceptor } from './logging.interceptor';

describe('loggingInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let logger: {
    debug: ReturnType<typeof vi.fn>;
    info: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    logger = { debug: vi.fn(), info: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([loggingInterceptor])),
        provideHttpClientTesting(),
        { provide: LoggerService, useValue: logger },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  const silent = (): HttpContext => new HttpContext().set(SILENT_AUTH_CHECK, true);
  const boot = (): HttpContext =>
    new HttpContext().set(SILENT_AUTH_CHECK, true).set(BOOT_SESSION_CHECK, true);

  it('logs a successful request as info', () => {
    http.get('/api/users/me').subscribe();
    httpMock.expectOne('/api/users/me').flush({});

    expect(logger.info).toHaveBeenCalledOnce();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('logs a failed request as error', () => {
    http.get('/api/users/me').subscribe({ error: () => undefined });
    httpMock.expectOne('/api/users/me').flush({}, { status: 500, statusText: 'Server Error' });

    expect(logger.error).toHaveBeenCalledOnce();
    expect(logger.debug).not.toHaveBeenCalled();
  });

  it('logs a 401 as error when the request is not a silent session check', () => {
    http.get('/api/users/me').subscribe({ error: () => undefined });
    httpMock.expectOne('/api/users/me').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(logger.error).toHaveBeenCalledOnce();
    expect(logger.debug).not.toHaveBeenCalled();
  });

  it('logs a 401 of a silent background refresh as error: a session was lost', () => {
    http.get('/api/auth/refresh', { context: silent() }).subscribe({ error: () => undefined });
    httpMock.expectOne('/api/auth/refresh').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(logger.error).toHaveBeenCalledOnce();
    expect(logger.debug).not.toHaveBeenCalled();
  });

  it('logs the expected 401 of the boot session check as debug, not error', () => {
    http.get('/api/users/me', { context: boot() }).subscribe({ error: () => undefined });
    httpMock.expectOne('/api/users/me').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(logger.debug).toHaveBeenCalledOnce();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('still logs a non-401 failure of the boot session check as error', () => {
    http.get('/api/users/me', { context: boot() }).subscribe({ error: () => undefined });
    httpMock.expectOne('/api/users/me').flush({}, { status: 503, statusText: 'Unavailable' });

    expect(logger.error).toHaveBeenCalledOnce();
    expect(logger.debug).not.toHaveBeenCalled();
  });
});

describe('loggingInterceptor with the ApiError that authInterceptor throws', () => {
  it('logs the expected 401 of the boot session check as debug', () => {
    const logger = { debug: vi.fn(), info: vi.fn(), error: vi.fn() };
    const apiError = new ApiError(
      {
        type: 'https://tpi.utn.frc/errors/not-authenticated',
        title: 'Not authenticated',
        status: 401,
        detail: 'The token is invalid or absent.',
        instance: '/api/users/me',
        requestId: 'req-1',
      },
      'not-authenticated',
    );
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([
            loggingInterceptor,
            (): Observable<never> => throwError(() => apiError),
          ]),
        ),
        provideHttpClientTesting(),
        { provide: LoggerService, useValue: logger },
      ],
    });

    TestBed.inject(HttpClient)
      .get('/api/users/me', {
        context: new HttpContext().set(BOOT_SESSION_CHECK, true),
      })
      .subscribe({ error: () => undefined });

    expect(logger.debug).toHaveBeenCalledOnce();
    expect(logger.error).not.toHaveBeenCalled();
  });
});
