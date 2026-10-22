import { HttpResourceRef } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { HttpGenericService } from '../../../core/http';

import { SectionRestrictionConfiguration } from './course-section.models';
import { SectionRestrictionsService } from './section-restrictions.service';

class HttpGenericServiceStub {
  readonly resourceRef = {} as HttpResourceRef<unknown>;
  readonly resource = vi.fn<(requestFactory: () => string | undefined) => HttpResourceRef<unknown>>(
    () => this.resourceRef,
  );
  readonly put = vi.fn((_endpoint: string, _body: string, _options: unknown): Observable<unknown> =>
    of({}),
  );
  readonly get = vi.fn((_endpoint: string): Observable<unknown> => of({}));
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

  it('builds the section list query from the cohort id signal', () => {
    service.listSections(() => 'cohort-1');
    const requestFactory = http.resource.mock.calls[0][0];

    expect(requestFactory()).toBe('/course/course-cohorts/cohort-1/sections?page=0&size=50');
  });

  it('builds the restriction query from the section id signal', () => {
    service.restrictions(() => 'section-1');
    const requestFactory = http.resource.mock.calls[0][0];

    expect(requestFactory()).toBe('/course/course-sections/section-1/restrictions');
  });

  it('retrieves restrictions by section id for read-only summaries', () => {
    service.getRestrictions('section-1').subscribe();

    expect(http.get).toHaveBeenCalledWith('/course/course-sections/section-1/restrictions');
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

    expect(http.put.mock.calls[0]).toEqual([
      '/course/course-sections/section-1/restrictions',
      configuration,
    ]);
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

    expect(http.put.mock.calls[0]).toEqual([
      '/course/course-sections/section-1/restrictions',
      configuration,
    ]);
  });
});
