import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import {
  COURSE_ID_VISIBLE,
  CourseLookupService,
  courseCohortEndpoint,
  shortCourseId,
} from './course-lookup.service';

const COURSE_ID = '0776184b-80eb-4727-b626-ad50de2c057b';
const OTHER_ID = 'b6c0e3b7-b776-41a0-9ea9-d12681b0cfe9';

/** The cohort endpoint as it goes out: the HTTP service puts the `/api` base in front. */
const wireUrl = (id: string): string => `/api${courseCohortEndpoint(id)}`;

describe('CourseLookupService', () => {
  let service: CourseLookupService;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        CourseLookupService,
      ],
    });
    service = TestBed.inject(CourseLookupService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('asks T02 (Cursos) for one cohort per id, as an optional lookup without a toast', () => {
    service.request([COURSE_ID]);

    const request = controller.expectOne(wireUrl(COURSE_ID));
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ course_base_name: 'Programación IV' });
  });

  it('shows the course name once T02 answers, read from snake_case', () => {
    service.request([COURSE_ID]);
    controller.expectOne(wireUrl(COURSE_ID)).flush({
      course_base_name: 'Programación IV',
    });

    expect(service.label(COURSE_ID)).toBe('Programación IV');
    expect(service.names().get(COURSE_ID)).toBe('Programación IV');
  });

  it('falls back to the display name of the settings when the course base name is empty', () => {
    service.request([COURSE_ID]);
    controller.expectOne(wireUrl(COURSE_ID)).flush({
      course_base_name: '  ',
      settings: { displayName: ' Algoritmos ' },
    });

    expect(service.label(COURSE_ID)).toBe('Algoritmos');
  });

  it('shows the short id while the name is pending and when T02 answers without a name', () => {
    service.request([COURSE_ID]);
    expect(service.label(COURSE_ID)).toBe('0776184b…');

    controller.expectOne(wireUrl(COURSE_ID)).flush({ course_base_name: null });
    expect(service.label(COURSE_ID)).toBe('0776184b…');
  });

  it('keeps the short id for a course T02 refuses (403) while the others keep their names', () => {
    service.request([COURSE_ID, OTHER_ID]);
    controller
      .expectOne(wireUrl(COURSE_ID))
      .flush({ title: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    controller.expectOne(wireUrl(OTHER_ID)).flush({ course_base_name: 'Redes' });

    expect(service.label(COURSE_ID)).toBe('0776184b…');
    expect(service.label(OTHER_ID)).toBe('Redes');
  });

  it('prefers the display name of the cohort over the course base name, as the other screens do', () => {
    service.request([COURSE_ID]);
    controller.expectOne(wireUrl(COURSE_ID)).flush({
      course_base_name: 'Programación IV',
      settings: { displayName: 'Programación IV - 2W2' },
    });

    expect(service.label(COURSE_ID)).toBe('Programación IV - 2W2');
  });

  it('asks for an id once while it is pending or resolved, even when the call is repeated', () => {
    service.request([COURSE_ID, COURSE_ID]);
    controller.expectOne(wireUrl(COURSE_ID)).flush({ course_base_name: 'Redes' });

    service.request([COURSE_ID]);
    controller.expectNone(wireUrl(COURSE_ID));
  });

  for (const status of [400, 403, 404]) {
    it(`does not ask again for a course T02 answered with ${status}`, () => {
      service.request([COURSE_ID]);
      controller.expectOne(wireUrl(COURSE_ID)).flush(null, { status, statusText: 'Final answer' });

      service.request([COURSE_ID]);
      controller.expectNone(wireUrl(COURSE_ID));
    });
  }

  for (const status of [500, 503, 408, 429, 0]) {
    it(`asks again after a transient failure (${status}), so the name can arrive`, () => {
      service.request([COURSE_ID]);
      controller.expectOne(wireUrl(COURSE_ID)).flush(null, { status, statusText: 'Transient' });
      expect(service.label(COURSE_ID)).toBe('0776184b…');

      service.request([COURSE_ID]);
      controller.expectOne(wireUrl(COURSE_ID)).flush({ course_base_name: 'Redes' });
      expect(service.label(COURSE_ID)).toBe('Redes');
    });
  }

  it('asks again after a timeout, treating it as a retryable error', () => {
    vi.useFakeTimers();
    try {
      service.request([COURSE_ID]);
      const req = controller.expectOne(wireUrl(COURSE_ID));

      vi.advanceTimersByTime(5000);
      expect(req.cancelled).toBe(true);
      expect(service.label(COURSE_ID)).toBe('0776184b…');

      service.request([COURSE_ID]);
      controller.expectOne(wireUrl(COURSE_ID)).flush({ course_base_name: 'Redes' });
      expect(service.label(COURSE_ID)).toBe('Redes');
    } finally {
      vi.useRealTimers();
    }
  });

  it('handles the ALL sentinel: labels as Todos los cursos and skips requesting it', () => {
    expect(service.label('ALL')).toBe('Todos los cursos');
    expect(service.label(' all ')).toBe('Todos los cursos');

    service.request(['ALL', ' all ']);
    controller.expectNone(wireUrl('ALL'));
    controller.expectNone(wireUrl('all'));
  });

  it('skips blank ids, spaces included', () => {
    service.request(['', '   ']);

    controller.expectNone(wireUrl(''));
    controller.expectNone(wireUrl('   '));
    expect(service.label('')).toBe('');
    expect(service.label('   ')).toBe('');
  });

  it('trims whitespace around ids when requesting and labeling', () => {
    service.request([`  ${COURSE_ID}  `]);
    controller.expectOne(wireUrl(COURSE_ID)).flush({ course_base_name: 'Programación IV' });

    expect(service.label(`  ${COURSE_ID}  `)).toBe('Programación IV');
    expect(service.label(COURSE_ID)).toBe('Programación IV');
  });
});

describe('shortCourseId', () => {
  it('keeps the start of a long id and marks the cut', () => {
    expect(shortCourseId(COURSE_ID)).toBe(`${COURSE_ID.slice(0, COURSE_ID_VISIBLE)}…`);
  });

  it('returns a short id as it is', () => {
    expect(shortCourseId('abc')).toBe('abc');
  });
});
