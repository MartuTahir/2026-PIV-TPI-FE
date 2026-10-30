import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { SKIP_ERROR_TOAST } from '../../core/interceptors/auth.interceptor';
import { AgentAvailabilityService } from './agent-availability.service';

describe('AgentAvailabilityService', () => {
  const URL = '/api/llm/courses/c-1/agent/availability';
  let http: HttpTestingController;
  let service: AgentAvailabilityService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(AgentAvailabilityService);
  });

  afterEach(() => http.verify());

  function availability(courseId: () => string | undefined): () => boolean {
    const available = TestBed.runInInjectionContext(() => service.availability(courseId));
    TestBed.tick();
    return available;
  }

  async function settle(): Promise<void> {
    await TestBed.inject(ApplicationRef).whenStable();
  }

  it('does not offer the agent while it reads, then follows the course', async () => {
    const available = availability(() => 'c-1');
    expect(available()).toBe(false);

    const request = http.expectOne(URL);
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ available: true });
    await settle();

    expect(available()).toBe(true);
  });

  it('does not offer the agent the teacher turned off', async () => {
    const available = availability(() => 'c-1');

    http.expectOne(URL).flush({ available: false });
    await settle();

    expect(available()).toBe(false);
  });

  for (const [status, statusText] of [
    [503, 'Unavailable'],
    [403, 'Forbidden'],
    [404, 'Not Found'],
  ] as const) {
    it(`does not offer the agent when the read fails with ${status}`, async () => {
      const available = availability(() => 'c-1');

      http.expectOne(URL).flush(null, { status, statusText });
      await settle();

      expect(available()).toBe(false);
    });
  }

  it('does not offer the agent when the answer has no availability', async () => {
    const available = availability(() => 'c-1');

    http.expectOne(URL).flush({});
    await settle();

    expect(available()).toBe(false);
  });

  it('reads nothing without a course and reads again when the course changes', async () => {
    const course = signal<string | undefined>(undefined);
    const available = availability(() => course());
    http.expectNone(() => true);
    expect(available()).toBe(false);

    course.set('c-1');
    TestBed.tick();
    http.expectOne(URL).flush({ available: true });
    await settle();

    expect(available()).toBe(true);
  });
});
