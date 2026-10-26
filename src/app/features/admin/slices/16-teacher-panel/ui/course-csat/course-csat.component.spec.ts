import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { RegionalFormatService, formatAmount } from '../../../../../../core/format';

import { provideFakeI18n, spanishSubset } from '../../../../../../core/i18n/i18n-testing';
import { CsatKpi, CsatKpiStatus } from '../../../15-kpi-dashboard/data-access/csat-kpi.models';
import { TeacherCourseCsatComponent } from './course-csat.component';

describe('TeacherCourseCsatComponent', () => {
  let fixture: ComponentFixture<TeacherCourseCsatComponent>;
  const kpi: CsatKpi = {
    courseId: 'COURSE-A',
    status: 'AVAILABLE',
    distribution: {},
    responses: 20,
    abstentions: 2,
    satisfiedPct: 85,
    detractorPct: 10,
    insufficientSample: false,
    availableAfterCourseClose: false,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeacherCourseCsatComponent],
      providers: [
        provideFakeI18n(spanishSubset('admin.kpiDashboard')),
        {
          provide: RegionalFormatService,
          useValue: {
            number: (value: number, digits: string): string => formatAmount(value, 'es-AR', digits),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(TeacherCourseCsatComponent);
  });

  it('render_available_showsCourseSurveyValues', () => {
    fixture.componentRef.setInput('kpi', kpi);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('85,0 %');
    expect(text).toContain('10,0 %');
    expect(text).toContain('20');
  });

  it.each([
    ['INSUFFICIENT_SAMPLE', 'Muestra insuficiente'],
    ['AVAILABLE_AFTER_COURSE_CLOSE', 'Disponible al cierre'],
    ['NO_DATA', 'Sin datos'],
  ] as [CsatKpiStatus, string][])('render_%s_hidesAllSurveyValues', (status, message) => {
    // Deliberately retain values: the status must still prevent their disclosure.
    fixture.componentRef.setInput('kpi', { ...kpi, status });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain(message);
    expect(root.querySelector('generic-stat')).toBeNull();
    expect(root.textContent).not.toContain('85.0');
  });
});
