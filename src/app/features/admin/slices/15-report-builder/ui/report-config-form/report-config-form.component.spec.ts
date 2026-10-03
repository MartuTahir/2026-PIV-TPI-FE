import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ReportConfig, ReportMetric } from '../../../../data-access/reports.models';
import { REPORT_CONFIG_ERROR_MESSAGES } from '../../data-access/report-config.validation';
import { COURSE_REQUIRED_MESSAGE, ReportConfigFormComponent } from './report-config-form.component';

const CATALOG: ReportMetric[] = ['ACTIVE_STUDENTS', 'APPROVAL_RATE'];

describe('ReportConfigFormComponent', () => {
  let fixture: ComponentFixture<ReportConfigFormComponent>;
  let component: ReportConfigFormComponent;
  let emitted: ReportConfig[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReportConfigFormComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(ReportConfigFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('metrics', CATALOG);
    emitted = [];
    component.configSubmitted.subscribe(config => emitted.push(config));
    fixture.detectChanges();
  });

  function fillValidDefinition(): void {
    component.toggleMetric('APPROVAL_RATE', true);
    component.from.set('2026-09-01');
    component.to.set('2026-09-30');
  }

  function renderedText(): string {
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('render_withCatalog_offersOneCheckboxPerMetricDimensionAndRiskLevel', () => {
    // GIVEN / WHEN
    const checkboxes = (fixture.nativeElement as HTMLElement).querySelectorAll('generic-checkbox');

    // THEN: 2 catalog metrics + 4 dimensions + 3 risk levels
    expect(checkboxes.length).toBe(9);
    expect(renderedText()).toContain('Tasa de aprobación');
    expect(renderedText()).not.toContain('Docente');
  });

  it('render_beforeTheFirstAttempt_showsNoErrors', () => {
    // GIVEN / WHEN: nothing selected yet

    // THEN
    expect(component.visibleErrors()).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')).toBeNull();
  });

  it('submit_emptyDefinition_showsEveryErrorAndEmitsNothing', () => {
    // GIVEN / WHEN
    component.submit();

    // THEN
    expect(emitted).toEqual([]);
    expect(component.visibleErrors()).toEqual([
      REPORT_CONFIG_ERROR_MESSAGES.NO_METRICS,
      REPORT_CONFIG_ERROR_MESSAGES.PERIOD_MISSING,
    ]);
    expect(renderedText()).toContain(REPORT_CONFIG_ERROR_MESSAGES.NO_METRICS);
  });

  it('submit_validDefinitionWithoutCourse_emitsThePlatformScope', () => {
    // GIVEN: an ADMIN may leave the course empty
    fillValidDefinition();
    component.toggleDimension('WEEK', true);
    component.toggleRiskLevel('RED', true);

    // WHEN
    component.submit();

    // THEN
    expect(emitted).toEqual([
      {
        courseId: null,
        metrics: ['APPROVAL_RATE'],
        groupBy: ['WEEK'],
        riskLevels: ['RED'],
        from: '2026-09-01',
        to: '2026-09-30',
      },
    ]);
  });

  it('submit_courseWithSpaces_emitsItTrimmed', () => {
    // GIVEN
    fillValidDefinition();
    component.courseId.set('  CURS-2W2  ');

    // WHEN
    component.submit();

    // THEN
    expect(emitted[0].courseId).toBe('CURS-2W2');
  });

  it('submit_courseRequiredAndEmpty_asksForTheCourse', () => {
    // GIVEN: a non-ADMIN never reads the whole platform
    fixture.componentRef.setInput('requiresCourse', true);
    fillValidDefinition();

    // WHEN
    component.submit();

    // THEN
    expect(emitted).toEqual([]);
    expect(component.visibleErrors()).toEqual([COURSE_REQUIRED_MESSAGE]);
  });

  it('submit_courseRequiredAndPresent_emits', () => {
    // GIVEN
    fixture.componentRef.setInput('requiresCourse', true);
    fillValidDefinition();
    component.courseId.set('CURS-2W2');

    // WHEN
    component.submit();

    // THEN
    expect(emitted.length).toBe(1);
  });

  it('submit_whileRunning_emitsNothing', () => {
    // GIVEN
    fixture.componentRef.setInput('running', true);
    fillValidDefinition();

    // WHEN
    component.submit();

    // THEN
    expect(emitted).toEqual([]);
  });

  it('toggleMetric_checkedTwice_keepsASingleEntry', () => {
    // GIVEN / WHEN
    component.toggleMetric('APPROVAL_RATE', true);
    component.toggleMetric('APPROVAL_RATE', true);

    // THEN
    expect(component.selectedMetrics()).toEqual(['APPROVAL_RATE']);
  });

  it('toggleMetric_unchecked_removesIt', () => {
    // GIVEN
    component.toggleMetric('APPROVAL_RATE', true);

    // WHEN
    component.toggleMetric('APPROVAL_RATE', false);

    // THEN
    expect(component.selectedMetrics()).toEqual([]);
  });
});
