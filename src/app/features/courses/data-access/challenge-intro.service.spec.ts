import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { ChallengeIntroService } from './challenge-intro.service';

describe('ChallengeIntroService', () => {
  let http: HttpTestingController;
  let service: ChallengeIntroService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(ChallengeIntroService);
  });

  afterEach(() => http.verify());

  const read = (course: string | undefined, challenge: string | undefined) =>
    runInInjectionContext(TestBed.inject(Injector), () =>
      service.intro(
        () => course,
        () => challenge,
      ),
    );

  const flush = (): void => TestBed.inject(ApplicationRef).tick();

  it('reads the introduction of the challenge in its course', () => {
    read('course-1', 'challenge-1');
    flush();

    const request = http.expectOne(req => req.url.endsWith('/intro'));
    expect(request.request.method).toBe('GET');
    expect(request.request.url).toContain(
      '/engine-challenge/courses/course-1/challenges/challenge-1/intro',
    );
    request.flush({});
  });

  it('asks silently, because the page shows its own error', () => {
    read('course-1', 'challenge-1');
    flush();

    const request = http.expectOne(req => req.url.endsWith('/intro'));
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({});
  });

  it('encodes the ids it puts in the path', () => {
    read('course 1', 'a/b');
    flush();

    const request = http.expectOne(req => req.url.endsWith('/intro'));
    expect(request.request.url).toContain('/courses/course%201/challenges/a%2Fb/intro');
    request.flush({});
  });

  it('stays idle while the course is unknown', () => {
    read(undefined, 'challenge-1');
    flush();

    http.expectNone(req => req.url.endsWith('/intro'));
  });

  it('stays idle while the challenge is unknown', () => {
    read('course-1', undefined);
    flush();

    http.expectNone(req => req.url.endsWith('/intro'));
  });

  it('reads again when the challenge changes', () => {
    const challenge = signal('challenge-1');
    runInInjectionContext(TestBed.inject(Injector), () =>
      service.intro(() => 'course-1', challenge),
    );
    flush();
    http.expectOne(req => req.url.includes('challenge-1')).flush({});

    challenge.set('challenge-2');
    flush();

    http.expectOne(req => req.url.includes('challenge-2')).flush({});
  });
});
