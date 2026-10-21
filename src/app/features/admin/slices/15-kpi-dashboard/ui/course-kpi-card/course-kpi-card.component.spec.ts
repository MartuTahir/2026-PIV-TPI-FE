import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideEnglishI18n, provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { CsatKpi } from '../../data-access/csat-kpi.models';
import { CourseCsvDownloadRequest } from '../course-csv-button/course-csv-button.component';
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
      providers: [provideSpanishI18n()],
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

  describe('CSV download (HU22 / S3-25)', () => {
    const csvButton = (): HTMLElement | null =>
      host().querySelector<HTMLElement>('app-course-csv-button');
    const nativeButton = (): HTMLButtonElement | null =>
      csvButton()?.querySelector<HTMLButtonElement>('button') ?? null;

    it('offers the CSV of its course', () => {
      expect(csvButton()).not.toBeNull();
      expect(csvButton()?.textContent).toContain('Descargar CSV');
    });

    it('asks for the CSV of its own course for the period on screen', () => {
      // GIVEN the page passes the period on screen
      const requests: CourseCsvDownloadRequest[] = [];
      fixture.componentInstance.download.subscribe(request => requests.push(request));
      fixture.componentRef.setInput('from', '2026-09-21');
      fixture.componentRef.setInput('to', '2026-10-20');
      fixture.detectChanges();

      // WHEN the user presses the button
      nativeButton()?.click();

      // THEN the request names this course and that period
      expect(requests).toEqual([{ courseId: COURSE_ID, from: '2026-09-21', to: '2026-10-20' }]);
    });

    it('blocks the download while the period is invalid', () => {
      fixture.componentRef.setInput('periodInvalid', true);
      fixture.detectChanges();

      expect(csvButton()).not.toBeNull();
      expect(nativeButton()?.disabled).toBe(true);
    });

    it('says in text that the download is in progress', () => {
      fixture.componentRef.setInput('downloading', true);
      fixture.detectChanges();

      expect(csvButton()?.textContent).toContain('Descargando...');
      expect(nativeButton()?.disabled).toBe(true);
    });
  });

  describe('in English', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        imports: [CourseKpiCardComponent],
        providers: [provideEnglishI18n()],
      }).compileComponents();

      fixture = TestBed.createComponent(CourseKpiCardComponent);
      fixture.componentRef.setInput('kpi', HIDDEN_KPI);
      fixture.detectChanges();
    });

    it('translates the title fallback, the KPIs, the notice and the CSV button', () => {
      expect(title()).toBe('Unnamed course');
      expect(items().map(item => [text(item, 'dt'), text(item, '.kpi-hint')])).toEqual([
        ['Satisfaction (4-5)', 'Of the answers given'],
        ['Detractors (1-2)', 'Of the answers given'],
        ['Responses', 'Without abstentions'],
        ['Abstentions', 'Reported separately'],
      ]);
      expect(text(host(), '.kpi-notice')).toBe('Insufficient sample: percentages are not shown.');
      expect(host().querySelector('app-course-csv-button')?.textContent).toContain('Download CSV');
    });

    it('translates the notice of a course whose values wait for the close', () => {
      fixture.componentRef.setInput('kpi', {
        ...HIDDEN_KPI,
        insufficientSample: false,
        availableAfterCourseClose: true,
      });
      fixture.detectChanges();

      expect(text(host(), '.kpi-notice')).toBe(
        'Available when the course closes: percentages are enabled once the course closes.',
      );
    });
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
