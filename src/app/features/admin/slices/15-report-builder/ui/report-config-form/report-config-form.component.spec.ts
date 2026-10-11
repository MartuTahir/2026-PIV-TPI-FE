import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ReportConfig, ReportMetricInfo } from '../../../../data-access/reports.models';
import {
  TEMPLATE_NAME_REQUIRED_MESSAGE,
  TemplateSaveRequest,
} from '../../data-access/report-builder.models';
import { REPORT_CONFIG_ERROR_MESSAGES } from '../../data-access/report-config.validation';
import {
  COURSE_REQUIRED_MESSAGE,
  FUTURE_DATE_MESSAGE,
  ReportConfigFormComponent,
  sanitizeMetricNote,
} from './report-config-form.component';

const CATALOG: ReportMetricInfo[] = [
  { metric: 'ACTIVE_STUDENTS', sourceTeam: 'T03', availability: 'AVAILABLE', note: null },
  { metric: 'APPROVAL_RATE', sourceTeam: 'T03', availability: 'AVAILABLE', note: null },
  { metric: 'RISK_DISTRIBUTION', sourceTeam: 'T12', availability: 'AVAILABLE', note: null },
];

describe('ReportConfigFormComponent', () => {
  let fixture: ComponentFixture<ReportConfigFormComponent>;
  let component: ReportConfigFormComponent;
  let emitted: ReportConfig[];
  let saveRequests: TemplateSaveRequest[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReportConfigFormComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(ReportConfigFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('metrics', CATALOG);
    emitted = [];
    component.configSubmitted.subscribe(config => emitted.push(config));
    saveRequests = [];
    component.templateSaveRequested.subscribe(request => saveRequests.push(request));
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

  it('render_tabs_showOnlyTheActiveSectionChoices', () => {
    // GIVEN
    const count = (): number => {
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement).querySelectorAll(
        '.choice-grid generic-checkbox',
      ).length;
    };

    // WHEN / THEN: one per catalog metric, then 4 dimensions, then 3 risk levels, never all at once
    expect(count()).toBe(CATALOG.length);
    expect(renderedText()).toContain('Tasa de aprobación');
    component.selectTab({ id: 'groupBy' });
    expect(count()).toBe(4);
    expect(renderedText()).not.toContain('Docente');
    component.selectTab({ id: 'risk' });
    expect(count()).toBe(3);
  });

  it('selectTab_unknownId_keepsTheActiveTab', () => {
    // GIVEN / WHEN
    component.selectTab({ id: 'teacher' });

    // THEN
    expect(component.activeTab()).toBe('metrics');
  });

  it('tabs_choices_showHowMuchIsSelectedInEachSection', () => {
    // GIVEN
    component.toggleMetric('APPROVAL_RATE', true);
    component.toggleDimension('WEEK', true);

    // WHEN
    const labels = component.tabs().map(tab => tab.label);

    // THEN
    expect(labels).toEqual(['Métricas · 1', 'Agrupar por · 1', 'Riesgo · todos']);
  });

  it('summary_nothingChosen_describesTheDefaults', () => {
    // GIVEN / WHEN / THEN
    expect(component.summary()).toBe(
      '0 métricas · sin agrupar · todos los niveles de riesgo · toda la plataforma',
    );
  });

  it('submit_withoutMetricsFromAnotherTab_jumpsToTheMetricsTab', () => {
    // GIVEN
    component.selectTab({ id: 'risk' });

    // WHEN
    component.submit();

    // THEN
    expect(component.activeTab()).toBe('metrics');
    expect(emitted).toEqual([]);
  });

  it('openSaveDialog_invalidDefinition_keepsItClosed', () => {
    // GIVEN: nothing chosen yet

    // WHEN
    component.openSaveDialog();

    // THEN
    expect(component.saveDialogOpen()).toBe(false);
    expect(component.visibleErrors().length).toBeGreaterThan(0);
  });

  it('saveAsTemplate_valid_closesTheDialog', () => {
    // GIVEN
    fillValidDefinition();
    component.openSaveDialog();
    component.templateName.set('Mi plantilla');

    // WHEN
    component.saveAsTemplate();

    // THEN
    expect(saveRequests.length).toBe(1);
    expect(component.saveDialogOpen()).toBe(false);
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

  const PRESET: ReportConfig = {
    courseId: 'CURS-2W2',
    metrics: ['ACTIVE_STUDENTS'],
    groupBy: ['COURSE'],
    riskLevels: ['YELLOW'],
    from: '2026-08-01',
    to: '2026-08-31',
  };

  it('preset_template_refillsEveryField', () => {
    // GIVEN / WHEN
    fixture.componentRef.setInput('preset', PRESET);

    // THEN
    expect(component.config()).toEqual(PRESET);
  });

  it('preset_newTemplateAfterEdits_replacesTheEditsAndHidesOldErrors', () => {
    // GIVEN: the user failed a run and edited the course
    component.submit();
    component.courseId.set('EDITED');

    // WHEN
    fixture.componentRef.setInput('preset', { ...PRESET });

    // THEN
    expect(component.courseId()).toBe('CURS-2W2');
    expect(component.visibleErrors()).toEqual([]);
  });

  it('preset_editingAField_doesNotChangeTheTemplate', () => {
    // GIVEN
    fixture.componentRef.setInput('preset', PRESET);

    // WHEN
    component.toggleMetric('APPROVAL_RATE', true);

    // THEN: the form copies the lists instead of mutating the template
    expect(PRESET.metrics).toEqual(['ACTIVE_STUDENTS']);
  });

  it('preset_thenEdit_submitEmitsTheEditedConfig', () => {
    // GIVEN: a template loaded into the form
    fixture.componentRef.setInput('preset', PRESET);

    // WHEN: the user edits it before running
    component.toggleMetric('APPROVAL_RATE', true);
    component.toggleDimension('WEEK', true);
    component.toggleRiskLevel('YELLOW', false);
    component.to.set('2026-08-15');
    component.submit();

    // THEN: the run carries the edits, not the template as it was saved
    expect(emitted).toEqual([
      {
        courseId: 'CURS-2W2',
        metrics: ['ACTIVE_STUDENTS', 'APPROVAL_RATE'],
        groupBy: ['COURSE', 'WEEK'],
        riskLevels: [],
        from: '2026-08-01',
        to: '2026-08-15',
      },
    ]);
  });

  it('submit_riskDistributionWithoutRiskLevel_showsTheErrorAndEmitsNothing', () => {
    // GIVEN
    fillValidDefinition();
    component.toggleMetric('RISK_DISTRIBUTION', true);

    // WHEN
    component.submit();
    fixture.detectChanges();

    // THEN: the message is announced, the form shows the group it is about and ties them
    expect(component.activeTab()).toBe('groupBy');
    const element = fixture.nativeElement as HTMLElement;
    expect(emitted).toEqual([]);
    expect(component.visibleErrors()).toEqual([REPORT_CONFIG_ERROR_MESSAGES.RISK_LEVEL_REQUIRED]);
    expect(element.querySelector('#report-config-errors')?.getAttribute('role')).toBe('alert');
    expect(element.querySelector('#report-config-errors')?.textContent).toContain(
      REPORT_CONFIG_ERROR_MESSAGES.RISK_LEVEL_REQUIRED,
    );
    expect(element.querySelector('#report-group-by')?.getAttribute('aria-describedby')).toBe(
      'report-config-errors',
    );
  });

  it('submit_riskDistributionGroupedByRiskLevel_emits', () => {
    // GIVEN
    fillValidDefinition();
    component.toggleMetric('RISK_DISTRIBUTION', true);
    component.toggleDimension('RISK_LEVEL', true);
    component.selectTab({ id: 'groupBy' });

    // WHEN
    component.submit();
    fixture.detectChanges();

    // THEN
    expect(emitted.length).toBe(1);
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('#report-group-by')
        ?.hasAttribute('aria-describedby'),
    ).toBe(false);
  });

  it('submit_periodOf181Days_showsPeriodTooLongAndEmitsNothing', () => {
    // GIVEN
    fillValidDefinition();
    component.from.set('2026-01-01');
    component.to.set('2026-06-30');

    // WHEN
    component.submit();
    fixture.detectChanges();

    // THEN
    const to = (fixture.nativeElement as HTMLElement).querySelectorAll('input[type="date"]')[1];
    expect(emitted).toEqual([]);
    expect(renderedText()).toContain(REPORT_CONFIG_ERROR_MESSAGES.PERIOD_TOO_LONG);
    expect(to?.getAttribute('aria-invalid')).toBe('true');
  });

  it('submit_periodOf180Days_emits', () => {
    // GIVEN
    fillValidDefinition();
    component.from.set('2026-01-01');
    component.to.set('2026-06-29');

    // WHEN
    component.submit();
    fixture.detectChanges();

    // THEN
    const to = (fixture.nativeElement as HTMLElement).querySelectorAll('input[type="date"]')[1];
    expect(emitted.length).toBe(1);
    expect(to?.hasAttribute('aria-invalid')).toBe(false);
  });

  it('saveAsTemplate_withoutName_asksForItAndEmitsNothing', () => {
    // GIVEN
    fillValidDefinition();

    // WHEN
    component.saveAsTemplate();

    // THEN
    expect(saveRequests).toEqual([]);
    expect(component.templateNameError()).toBe(TEMPLATE_NAME_REQUIRED_MESSAGE);
  });

  it('saveAsTemplate_invalidDefinition_emitsNothing', () => {
    // GIVEN: a name but no metrics nor period
    component.templateName.set('Mi plantilla');

    // WHEN
    component.saveAsTemplate();

    // THEN
    expect(saveRequests).toEqual([]);
    expect(component.visibleErrors().length).toBeGreaterThan(0);
  });

  it('saveAsTemplate_validDefinitionAndName_emitsAndClearsTheName', () => {
    // GIVEN
    fillValidDefinition();
    component.templateName.set('  Aprobación semanal  ');
    component.templateFavorite.set(true);

    // WHEN
    component.saveAsTemplate();

    // THEN
    expect(saveRequests).toEqual([
      { name: 'Aprobación semanal', favorite: true, config: component.config() },
    ]);
    expect(component.templateName()).toBe('');
    expect(component.templateFavorite()).toBe(false);
    expect(component.templateNameError()).toBe('');
  });

  it('saveAsTemplate_whileSaving_emitsNothing', () => {
    // GIVEN
    fixture.componentRef.setInput('saving', true);
    fillValidDefinition();
    component.templateName.set('Mi plantilla');

    // WHEN
    component.saveAsTemplate();

    // THEN
    expect(saveRequests).toEqual([]);
  });

  it('render_scopeFields_haveAnAssociatedLabel', () => {
    // GIVEN / WHEN
    const controls = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement | HTMLSelectElement>(
        '.scope input, .scope select',
      ),
    );

    // THEN: WCAG 1.3.1 / 4.1.2, every field is named by its label
    expect(
      // The kit select wraps its control in the label (the visible name is its first element);
      // the kit input points to a sibling label with `for`.
      controls.map(control =>
        [...(control.labels ?? [])].map(label =>
          (label.firstElementChild ?? label).textContent?.trim(),
        ),
      ),
    ).toEqual([['Plantilla guardada'], ['Curso'], ['Desde'], ['Hasta']]);
  });

  it('typing_inTheDateField_updatesThePeriod', () => {
    // GIVEN
    const element = fixture.nativeElement as HTMLElement;
    const from = element.querySelector<HTMLInputElement>('input[type="date"]');

    // WHEN
    if (from) {
      from.value = '2026-09-01';
      from.dispatchEvent(new Event('input'));
    }

    // THEN
    expect(component.from()).toBe('2026-09-01');
  });

  it('typing_aFutureDate_showsTheFieldErrorAndMarksItInvalid', () => {
    // GIVEN a valid definition and a future day typed into the start field
    fillValidDefinition();
    const element = fixture.nativeElement as HTMLElement;
    const from = element.querySelector<HTMLInputElement>('#report-from');

    // WHEN
    if (from) {
      from.value = '2999-01-01';
      from.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();

    // THEN
    expect(component.fromError()).toBe(FUTURE_DATE_MESSAGE);
    expect(element.querySelector('#report-from')?.getAttribute('aria-invalid')).toBe('true');
    expect(renderedText()).toContain(FUTURE_DATE_MESSAGE);
  });

  it('saveAsTemplate_withoutName_marksTheFieldInvalidAndDescribesIt', () => {
    // GIVEN: the name field only exists inside the open dialog
    fillValidDefinition();
    component.openSaveDialog();
    fixture.detectChanges();

    // WHEN
    component.saveAsTemplate();
    fixture.detectChanges();

    // THEN
    const name = (fixture.nativeElement as HTMLElement).querySelector(
      '.save-form generic-input input',
    );
    expect(name?.getAttribute('aria-invalid')).toBe('true');
    expect(renderedText()).toContain(TEMPLATE_NAME_REQUIRED_MESSAGE);
  });

  describe('metric catalog', () => {
    const AWAITING: ReportMetricInfo = {
      metric: 'CSAT_SATISFIED_PCT',
      sourceTeam: 'T02',
      availability: 'AWAITING_CONTRACT',
      note: null,
    };

    function metricCheckbox(label: string): HTMLElement {
      const box = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-checkbox'),
      ).find(candidate => (candidate.textContent ?? '').includes(label));
      if (!box) {
        throw new Error(`No metric checkbox "${label}"`);
      }
      return box;
    }

    it('shows the label of every metric of the catalog', () => {
      expect(metricCheckbox('Alumnos activos')).toBeTruthy();
      expect(metricCheckbox('Tasa de aprobación')).toBeTruthy();
    });

    it('disables a metric that is not available yet and says why', () => {
      fixture.componentRef.setInput('metrics', [...CATALOG, AWAITING]);
      fixture.detectChanges();

      const box = metricCheckbox('CSAT: % satisfechos');
      expect(box.querySelector<HTMLInputElement>('input')?.disabled).toBe(true);
      // The reason heads the group once, not under every metric
      expect(renderedText()).toContain('No disponibles todavía');
      expect(renderedText()).toContain('Próximamente disponible (integración en curso).');
      expect(box.textContent).not.toContain('Próximamente disponible');
    });

    it('prefers the note of the backend as the reason and sanitizes internal team codes', () => {
      fixture.componentRef.setInput('metrics', [
        {
          ...AWAITING,
          availability: 'NOT_PROVIDED',
          note: 'T02 no publica encuestas para este período.',
        },
      ]);
      fixture.detectChanges();

      // The backend note is the tooltip of its metric; the group keeps the plain reason
      const box = metricCheckbox('CSAT: % satisfechos');
      const tooltip = box.closest('generic-checkbox')?.getAttribute('title') ?? '';
      expect(tooltip).toContain('La fuente de datos no publica encuestas para este período.');
      expect(tooltip).not.toMatch(/\bT02\b/);
      expect(renderedText()).toContain('Dato no suministrado por la fuente actual.');
    });

    it('renders unavailable metric as checked when preset includes it and allows unchecking', () => {
      fixture.componentRef.setInput('metrics', [...CATALOG, AWAITING]);
      fixture.componentRef.setInput('preset', {
        metrics: ['CSAT_SATISFIED_PCT'],
        groupBy: [],
        riskLevels: [],
      });
      fixture.detectChanges();

      const box = metricCheckbox('CSAT: % satisfechos');
      const input = box.querySelector<HTMLInputElement>('input');
      expect(input?.disabled).toBe(false);
      expect(input?.checked).toBe(true);
    });

    it('allows unchecking an unavailable metric if it was loaded from a preset', () => {
      fixture.componentRef.setInput('metrics', [...CATALOG, AWAITING]);
      fixture.componentRef.setInput('preset', {
        metrics: ['CSAT_SATISFIED_PCT', 'APPROVAL_RATE'],
        groupBy: [],
        riskLevels: [],
      });
      fixture.detectChanges();

      const box = metricCheckbox('CSAT: % satisfechos');
      const input = box.querySelector<HTMLInputElement>('input');
      expect(input?.disabled).toBe(false);
      expect(input?.checked).toBe(true);

      component.toggleMetric('CSAT_SATISFIED_PCT', false);
      fixture.detectChanges();

      expect(component.selectedMetrics()).not.toContain('CSAT_SATISFIED_PCT');
      expect(component.selectedMetrics()).toContain('APPROVAL_RATE');
      expect(input?.disabled).toBe(true);
      expect(input?.checked).toBe(false);
    });

    it('falls back to default unavailable message when note is empty or whitespace only', () => {
      fixture.componentRef.setInput('metrics', [
        {
          ...AWAITING,
          availability: 'AWAITING_CONTRACT',
          note: '   ',
        },
      ]);
      fixture.detectChanges();

      const box = metricCheckbox('CSAT: % satisfechos');
      expect(box.closest('generic-checkbox')?.getAttribute('title')).toBe(
        'Próximamente disponible (integración en curso).',
      );
    });

    it('never selects a metric that is not available', () => {
      fixture.componentRef.setInput('metrics', [...CATALOG, AWAITING]);
      fixture.detectChanges();

      component.toggleMetric('CSAT_SATISFIED_PCT', true);

      expect(component.selectedMetrics()).not.toContain('CSAT_SATISFIED_PCT');
    });

    it('shows the code of a metric this screen has no label for', () => {
      fixture.componentRef.setInput('metrics', [
        { metric: 'NEW_METRIC', sourceTeam: 'T12', availability: 'AVAILABLE', note: null },
      ]);
      fixture.detectChanges();

      expect(metricCheckbox('NEW_METRIC')).toBeTruthy();
    });
  });

  describe('sanitizeMetricNote', () => {
    it('returns empty string when input is empty or whitespace', () => {
      expect(sanitizeMetricNote('')).toBe('');
      expect(sanitizeMetricNote('   ')).toBe('');
    });

    it('replaces team codes at start of sentence with capitalized phrasing', () => {
      expect(sanitizeMetricNote('T02 no publica encuestas.')).toBe(
        'La fuente de datos no publica encuestas.',
      );
      expect(sanitizeMetricNote('T2 no publica encuestas.')).toBe(
        'La fuente de datos no publica encuestas.',
      );
      expect(sanitizeMetricNote('Tema 02 no publica encuestas.')).toBe(
        'La fuente de datos no publica encuestas.',
      );
    });

    it('replaces team codes mid-sentence with lowercase phrasing', () => {
      expect(sanitizeMetricNote('Esperando contrato con T02 para este período.')).toBe(
        'Esperando contrato con la fuente de datos para este período.',
      );
      expect(sanitizeMetricNote('Integración de T11 pendiente.')).toBe(
        'Integración de la fuente de datos pendiente.',
      );
    });
  });
});
