import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import {
  FakeHttpResource,
  fakeHttpResource,
} from '../../../09-llm-providers/data-access/fake-resource.testing';
import { FallbackUsageEntry, FallbackUsageQuery } from '../../data-access/function-models.models';
import { FunctionModelsService } from '../../data-access/function-models.service';
import { FallbackUsageReportComponent } from './fallback-usage-report.component';

const entry = (overrides: Partial<FallbackUsageEntry> = {}): FallbackUsageEntry => ({
  function: 'TUTOR',
  courseId: 'course-1',
  period: '2026-11',
  callsFallback: 12,
  spentUsd: 3.5,
  capUsd: 10,
  ...overrides,
});

describe('FallbackUsageReportComponent', () => {
  let resource: FakeHttpResource<readonly FallbackUsageEntry[]>;
  let fallbackUsageResource: ReturnType<typeof vi.fn>;
  let queryFn: () => FallbackUsageQuery;
  let whenFn: () => boolean;

  function setup(allowed: boolean): ComponentFixture<FallbackUsageReportComponent> {
    resource = fakeHttpResource<readonly FallbackUsageEntry[]>([]);
    fallbackUsageResource = vi.fn((query: () => FallbackUsageQuery, when: () => boolean) => {
      queryFn = query;
      whenFn = when;
      return resource;
    });
    TestBed.configureTestingModule({
      imports: [FallbackUsageReportComponent],
      providers: [
        provideSpanishI18n(),
        { provide: PermissionsService, useValue: { can: (): boolean => allowed } },
        { provide: FunctionModelsService, useValue: { fallbackUsageResource } },
      ],
    });
    const fixture = TestBed.createComponent(FallbackUsageReportComponent);
    fixture.detectChanges();
    return fixture;
  }

  const text = (fixture: ComponentFixture<FallbackUsageReportComponent>): string =>
    (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('showsNothingAndDoesNotFetchWithoutManageAiModels', () => {
    const fixture = setup(false);

    expect(text(fixture).trim()).toBe('');
    expect(whenFn()).toBe(false);
  });

  it('buildsTheQueryOnlyWithTheFiltersThatAreSet', () => {
    const fixture = setup(true);
    const cmp = fixture.componentInstance as unknown as {
      selectedFunction: { set(v: string): void };
      from: { set(v: string): void };
      to: { set(v: string): void };
    };

    expect(whenFn()).toBe(true);
    expect(queryFn()).toEqual({});

    cmp.selectedFunction.set('TUTOR');
    cmp.from.set('2026-11-01');
    expect(queryFn()).toEqual({ function: 'TUTOR', from: '2026-11-01' });

    cmp.to.set('2026-11-10');
    expect(queryFn()).toEqual({ function: 'TUTOR', from: '2026-11-01', to: '2026-11-10' });
  });

  it('listsFunctionCoursePeriodCallsSpentAndCap', () => {
    const fixture = setup(true);
    resource.value.set([
      entry(),
      entry({ function: 'AGENT', courseId: 'course-2', period: 'COURSE', capUsd: null }),
    ]);
    fixture.detectChanges();

    const content = text(fixture);
    expect(content).toContain('course-1');
    expect(content).toContain('2026-11');
    expect(content).toContain('course-2');
    expect(content).toContain('COURSE');
    expect(content).toContain('12');
    expect(content).toContain('3,50');
    expect(content).toContain('10,00');
  });

  it('showsTheEmptyState', () => {
    const fixture = setup(true);

    expect(text(fixture)).toContain('No hubo uso de respaldo en el rango elegido.');
  });

  it('showsTheNeutralErrorAndNoRows', () => {
    const fixture = setup(true);
    resource.error.set(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();

    expect(text(fixture)).toContain('No se pudo cargar el informe de uso del respaldo.');
    expect((fixture.nativeElement as HTMLElement).querySelector('table')).toBeNull();
  });

  it('showsALoadingStateOnTheFirstRead', () => {
    const fixture = setup(true);
    resource.isLoading.set(true);
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[aria-busy="true"]'),
    ).not.toBeNull();
  });
});
