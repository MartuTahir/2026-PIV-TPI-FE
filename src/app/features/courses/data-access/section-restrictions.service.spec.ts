import { HttpContext, HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { HttpGenericService, SKIP_ERROR_TOAST } from '../../../core/http';

import { SectionRestrictionConfiguration } from './course-section.models';
import { SectionRestrictionsService } from './section-restrictions.service';

class HttpGenericServiceStub {
  readonly resourceRef = {} as HttpResourceRef<unknown>;
  readonly resource = vi.fn<
    (requestFactory: () => HttpResourceRequest | string | undefined) => HttpResourceRef<unknown>
  >(() => this.resourceRef);
  readonly put = vi.fn((_endpoint: string, _body: string, _options: unknown): Observable<unknown> =>
    of({}),
  );
  readonly get = vi.fn((_endpoint: string, _options?: unknown): Observable<unknown> => of({}));
}

/** Every request of the service lets its screen show the failure: none raises the global toast. */
function isQuiet(options: unknown): boolean {
  const context = (options as { context?: HttpContext } | undefined)?.context;
  return context?.get(SKIP_ERROR_TOAST) === true;
}

describe('SectionRestrictionsService', () => {
  let service: SectionRestrictionsService;
  let http: HttpGenericServiceStub;

  beforeEach(() => {
    http = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        SectionRestrictionsService,
        { provide: HttpGenericService, useValue: http },
      ],
    });
    service = TestBed.inject(SectionRestrictionsService);
  });

  it('reads every page of sections, quietly, so a condition may point at any of them', async () => {
    const page = (index: number, id: string): unknown => ({
      content: [{ id }],
      page: index,
      size: 50,
      totalElements: 2,
      totalPages: 2,
    });
    http.get.mockImplementation((endpoint: string) =>
      of(endpoint.includes('page=0') ? page(0, 'section-a') : page(1, 'section-b')),
    );

    const sections = TestBed.runInInjectionContext(() => service.listSections(() => 'cohort-1'));
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(sections.value()?.content.map(section => section.id)).toEqual([
      'section-a',
      'section-b',
    ]);
    expect(http.get.mock.calls.map(call => call[0])).toEqual([
      '/course/course-cohorts/cohort-1/sections?page=0&size=50',
      '/course/course-cohorts/cohort-1/sections?page=1&size=50',
    ]);
    expect(isQuiet(http.get.mock.calls[0][1])).toBe(true);
  });

  it('builds the restriction query from the section id signal', () => {
    service.restrictions(() => 'section-1');
    const requestFactory = http.resource.mock.calls[0][0];

    const request = requestFactory() as HttpResourceRequest;
    expect(request.url).toBe('/course/course-sections/section-1/restrictions');
    expect(isQuiet(request)).toBe(true);
  });

  it('retrieves restrictions by section id for read-only summaries', () => {
    service.getRestrictions('section-1').subscribe();

    expect(http.get.mock.calls[0][0]).toBe('/course/course-sections/section-1/restrictions');
    expect(isQuiet(http.get.mock.calls[0][1])).toBe(true);
  });

  it('unwraps the standard API response envelope when reading restrictions', () => {
    http.get.mockReturnValue(
      of({
        success: true,
        timestamp: '2026-10-14T00:00:00Z',
        data: {
          operator: 'ALL',
          onUnmet: 'LOCKED',
          conditions: [{ type: 'SECTION_COMPLETED', requiredSectionId: 'section-1' }],
        },
      }),
    );

    let result: SectionRestrictionConfiguration | undefined;
    service.getRestrictions('section-1').subscribe(configuration => (result = configuration));

    expect(result?.conditions[0]?.requiredSectionId).toBe('section-1');
  });

  it('sends the restriction configuration as an object for the interceptor to convert', () => {
    const configuration: SectionRestrictionConfiguration = {
      operator: 'ANY',
      onUnmet: 'HIDDEN',
      conditions: [{ type: 'GROUP', cohortGroupId: '11111111-1111-4111-8111-111111111111' }],
    };

    service.replaceRestrictions('section-1', configuration);

    expect(http.put.mock.calls[0].slice(0, 2)).toEqual([
      '/course/course-sections/section-1/restrictions',
      configuration,
    ]);
    expect(isQuiet(http.put.mock.calls[0][2])).toBe(true);
  });

  it('keeps requiredSectionId in the completed-section condition', () => {
    const configuration: SectionRestrictionConfiguration = {
      operator: 'ALL',
      onUnmet: 'LOCKED',
      conditions: [
        {
          type: 'SECTION_COMPLETED',
          requiredSectionId: '7aa28d82-c436-48e1-8181-c530ec214f89',
        },
      ],
    };

    service.replaceRestrictions('section-1', configuration);

    expect(http.put.mock.calls[0].slice(0, 2)).toEqual([
      '/course/course-sections/section-1/restrictions',
      configuration,
    ]);
  });
});
