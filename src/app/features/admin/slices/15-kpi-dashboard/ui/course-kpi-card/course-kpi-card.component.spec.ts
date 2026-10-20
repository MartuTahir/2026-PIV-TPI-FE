import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CsatKpi } from '../../data-access/csat-kpi.models';
import { CourseKpiCardComponent } from './course-kpi-card.component';

const COURSE_ID = 'CURS-2W2';

const VISIBLE_KPI: CsatKpi = {
  courseId: COURSE_ID,
  distribution: { '1': 1, '2': 2, '3': 3, '4': 4, '5': 5 },
  responses: 120,
  abstentions: 15,
  satisfiedPct: 81.2,
  detractorPct: 6.4,
  insufficientSample: false,
  availableAfterCourseClose: false,
};

const HIDDEN_KPI: CsatKpi = {
  ...VISIBLE_KPI,
  distribution: {},
  responses: 3,
  abstentions: null,
  satisfiedPct: null,
  detractorPct: null,
  insufficientSample: true,
};

describe('CourseKpiCardComponent', () => {
  let fixture: ComponentFixture<CourseKpiCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CourseKpiCardComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseKpiCardComponent);
    fixture.componentRef.setInput('kpi', VISIBLE_KPI);
    fixture.componentRef.setInput('courseName', 'Programación I');
    fixture.detectChanges();
  });

  it('is built on a single GenericCard', () => {
    expect(host().querySelectorAll('generic-card').length).toBe(1);
    expect(host().querySelector('generic-card .kpi-list')).not.toBeNull();
  });

  it('titles the card with the course name and never with its id', () => {
    expect(title()).toBe('Programación I');
    expect(host().textContent).not.toContain(COURSE_ID);
  });

  it('keeps the id off the screen while the course name is not known yet', () => {
    fixture.componentRef.setInput('courseName', '');
    fixture.detectChanges();

    expect(title()).toBe('Curso sin nombre');
    expect(host().textContent).not.toContain(COURSE_ID);
  });

  it('lists the four KPIs as label, value and hint text', () => {
    expect(
      items().map(item => [text(item, 'dt'), text(item, '.kpi-value'), text(item, '.kpi-hint')]),
    ).toEqual([
      ['Satisfacción (4-5)', '81.2 %', 'Sobre respuestas emitidas'],
      ['Detractores (1-2)', '6.4 %', 'Sobre respuestas emitidas'],
      ['Respuestas', '120', 'Sin abstención'],
      ['Abstenciones', '15', 'Se informan aparte'],
    ]);
    expect(host().querySelector('.kpi-notice')).toBeNull();
  });

  it('gives every KPI the same structure', () => {
    expect(items().length).toBe(4);
    for (const item of items()) {
      expect(item.querySelectorAll('dt').length).toBe(1);
      expect(item.querySelectorAll('dd.kpi-value').length).toBe(1);
      expect(item.querySelectorAll('dd.kpi-hint').length).toBe(1);
    }
  });

  it('shows a dash for every value the backend hides', () => {
    fixture.componentRef.setInput('kpi', HIDDEN_KPI);
    fixture.detectChanges();

    expect(items().map(item => text(item, '.kpi-value'))).toEqual(['–', '–', '3', '–']);
  });

  it('states in text that the sample is insufficient', () => {
    fixture.componentRef.setInput('kpi', HIDDEN_KPI);
    fixture.detectChanges();

    expect(text(host(), '.kpi-notice')).toContain('Muestra insuficiente');
  });

  it('states in text that the values wait for the course to close', () => {
    fixture.componentRef.setInput('kpi', {
      ...HIDDEN_KPI,
      insufficientSample: false,
      availableAfterCourseClose: true,
    });
    fixture.detectChanges();

    expect(text(host(), '.kpi-notice')).toContain('Disponible al cierre del curso');
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function items(): HTMLElement[] {
    return Array.from(host().querySelectorAll<HTMLElement>('.kpi-item'));
  }

  function title(): string {
    return text(host(), 'generic-title');
  }

  function text(root: HTMLElement, selector: string): string {
    return root.querySelector(selector)?.textContent?.trim() ?? '';
  }
});
