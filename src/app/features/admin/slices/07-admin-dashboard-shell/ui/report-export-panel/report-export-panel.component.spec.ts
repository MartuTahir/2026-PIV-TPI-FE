import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { ReportExportJob, ReportExportRequest } from '../../services/report-export.models';
import { ReportExportPanelComponent } from './report-export-panel.component';

function job(overrides: Partial<ReportExportJob> = {}): ReportExportJob {
  return {
    jobId: 'job-1',
    status: 'COMPLETED',
    exportType: 'COHORT_SUMMARY',
    format: 'CSV',
    courseId: 'CURS-2W2',
    downloadUrl: null,
    expiresAt: '2026-10-05T15:30:00',
    createdAt: null,
    completedAt: null,
    errorMessage: null,
    ...overrides,
  };
}

describe('ReportExportPanelComponent', () => {
  let fixture: ComponentFixture<ReportExportPanelComponent>;
  let component: ReportExportPanelComponent;
  let requested: ReturnType<typeof vi.fn<(request: ReportExportRequest) => void>>;
  let downloaded: ReturnType<typeof vi.fn<(job: ReportExportJob) => void>>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReportExportPanelComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: AdminCourseCatalogService,
          useValue: {
            entries: signal([
              {
                id: 'CURS-2W2',
                name: 'Programación IV',
                status: 'ACTIVE',
                startDate: '2026-03-02',
                endDate: '2026-07-10',
              },
            ]),
            ensureLoaded: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReportExportPanelComponent);
    component = fixture.componentInstance;
    requested = vi.fn<(request: ReportExportRequest) => void>();
    downloaded = vi.fn<(job: ReportExportJob) => void>();
    component.exportRequested.subscribe(request => requested(request));
    component.downloadRequested.subscribe(job => downloaded(job));
    fixture.detectChanges();
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function select(): HTMLSelectElement {
    return host().querySelector('select')!;
  }

  function courseInput(): HTMLInputElement {
    return host().querySelector('app-course-picker input')!;
  }

  function button(label: string): HTMLButtonElement | undefined {
    return Array.from(host().querySelectorAll<HTMLButtonElement>('generic-button button')).find(b =>
      (b.textContent ?? '').includes(label),
    );
  }

  function chooseReport(value: string): void {
    select().value = value;
    select().dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  /** Opens the list of courses and picks one by the name it shows. */
  function pickCourse(name: string): void {
    courseInput().click();
    fixture.detectChanges();
    Array.from(host().querySelectorAll<HTMLElement>('[role="option"]'))
      .find(option => option.textContent?.trim() === name)!
      .click();
    fixture.detectChanges();
  }

  function submitForm(): void {
    host().querySelector('form')?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('offers the three reports in Spanish', () => {
    const labels = Array.from(select().options).map(option => option.textContent?.trim());

    expect(labels).toEqual(['Resumen de curso', 'Panel docente', 'Métricas dinámicas']);
  });

  it('picks the course from the list of courses, never typing an identifier', () => {
    expect(host().querySelector('app-course-picker')).not.toBeNull();
    expect(host().textContent).not.toContain('CURS-2W2');
  });

  it('requests a per-course report with the picked course', () => {
    chooseReport('TEACHER_PANEL');
    pickCourse('Programación IV');

    submitForm();

    expect(requested).toHaveBeenCalledWith({
      exportType: 'TEACHER_PANEL',
      format: 'CSV',
      courseId: 'CURS-2W2',
    });
  });

  it('does not request a per-course report without a course and says why', () => {
    submitForm();

    expect(requested).not.toHaveBeenCalled();
    expect(host().textContent).toContain('El curso es obligatorio para este reporte.');
    expect(courseInput().getAttribute('aria-invalid')).toBe('true');
  });

  it('clears the course error as soon as the admin picks a course', () => {
    submitForm();
    pickCourse('Programación IV');

    expect(host().textContent).not.toContain('El curso es obligatorio');
  });

  it('marks the course as required for a per-course report', () => {
    expect(courseInput().getAttribute('aria-required')).toBe('true');
    expect(courseInput().value).toBe('');
  });

  it('requests the dynamic metrics of the whole platform without a course', () => {
    chooseReport('DYNAMIC_METRICS');

    expect(courseInput().value).toBe('Toda la plataforma');
    expect(courseInput().getAttribute('aria-required')).toBeNull();
    submitForm();

    expect(requested).toHaveBeenCalledWith({ exportType: 'DYNAMIC_METRICS', format: 'CSV' });
  });

  it('disables the button and ignores the form while a request is being sent', () => {
    fixture.componentRef.setInput('submitting', true);
    fixture.detectChanges();
    pickCourse('Programación IV');

    submitForm();

    expect(button('Generando...')?.disabled).toBe(true);
    expect(requested).not.toHaveBeenCalled();
  });

  it('lists each job with its report, course and status', () => {
    fixture.componentRef.setInput('jobs', [
      job({ jobId: 'a', status: 'PENDING' }),
      job({ jobId: 'b', status: 'PROCESSING', exportType: 'TEACHER_PANEL' }),
      job({ jobId: 'c', status: 'FAILED', errorMessage: 'No hay datos del curso' }),
      job({ jobId: 'd', status: 'EXPIRED', exportType: 'DYNAMIC_METRICS', courseId: null }),
    ]);
    fixture.detectChanges();

    const text = host().textContent ?? '';
    expect(host().querySelectorAll('li.job').length).toBe(4);
    expect(text).toContain('Pendiente');
    expect(text).toContain('Procesando');
    expect(text).toContain('Falló');
    expect(text).toContain('No hay datos del curso');
    expect(text).toContain('Vencido');
    expect(text).toContain('Métricas dinámicas · Toda la plataforma');
    expect(button('Descargar')).toBeUndefined();
  });

  it('names the course of each job, never shows its identifier', () => {
    fixture.componentRef.setInput('courseNames', new Map([['CURS-2W2', 'Programación IV']]));
    fixture.componentRef.setInput('jobs', [
      job({ jobId: 'a' }),
      job({ jobId: 'b', courseId: 'X' }),
    ]);
    fixture.detectChanges();

    const text = host().querySelector('ul.jobs')?.textContent ?? '';
    expect(text).toContain('Resumen de curso · Programación IV');
    expect(text).toContain('Resumen de curso · Curso sin nombre');
    expect(text).not.toContain('CURS-2W2');
  });

  it('offers the download of a completed job with its expiry', () => {
    fixture.componentRef.setInput('jobs', [job()]);
    fixture.detectChanges();

    expect(host().textContent).toContain('Listo');
    expect(host().textContent).toContain('Disponible hasta el 05/10 15:30');
    button('Descargar')?.click();

    expect(downloaded).toHaveBeenCalledWith(job());
  });

  it('blocks the downloads while one is running', () => {
    fixture.componentRef.setInput('jobs', [job(), job({ jobId: 'job-2' })]);
    fixture.componentRef.setInput('downloadingJobId', 'job-1');
    fixture.detectChanges();

    expect(host().textContent).toContain('Descargando...');
    component.download(job({ jobId: 'job-2' }));

    expect(downloaded).not.toHaveBeenCalled();
  });

  it('shows the error it receives', () => {
    fixture.componentRef.setInput('error', 'No tenés acceso a los reportes de ese curso.');
    fixture.detectChanges();

    expect(host().textContent).toContain('No tenés acceso a los reportes de ese curso.');
  });

  describe('format, spinner and ready notice (#299)', () => {
    function readyNotice(): HTMLElement | null {
      return host().querySelector('.ready-notice');
    }

    it('offers only CSV, the format the server generates, and does not ask to pick one', () => {
      expect(host().querySelector('input[name="export-format"]')).toBeNull();
      expect(host().textContent).not.toContain('PDF');
      expect(button('Generar CSV')).toBeDefined();
    });

    it('shows a spinner inside the button while the request is being sent', () => {
      fixture.componentRef.setInput('submitting', true);
      fixture.detectChanges();

      const submit = button('Generando...');
      expect(submit?.disabled).toBe(true);
      expect(submit?.querySelector('generic-spinner')).not.toBeNull();
    });

    it('shows no spinner while nothing is being sent', () => {
      expect(button('Generar CSV')?.querySelector('generic-spinner')).toBeNull();
    });

    it('announces a ready export with its report, course, format and expiry', () => {
      fixture.componentRef.setInput('courseNames', new Map([['CURS-2W2', 'Programación IV']]));
      fixture.componentRef.setInput('readyJob', job());
      fixture.detectChanges();

      const notice = readyNotice();
      expect(notice?.getAttribute('role')).toBe('status');
      expect(notice?.textContent).toContain('Tu archivo está listo');
      expect(notice?.textContent).toContain('Resumen de curso · Programación IV (CSV)');
      expect(notice?.textContent).not.toContain('CURS-2W2');
      expect(notice?.textContent).toContain('disponible hasta el 05/10 15:30');
    });

    it('downloads the ready export from the link of the notice', () => {
      fixture.componentRef.setInput('readyJob', job());
      fixture.detectChanges();

      button('Descargar ahora')?.click();

      expect(downloaded).toHaveBeenCalledWith(job());
    });

    it('lets the admin close the notice', () => {
      let dismissed = 0;
      component.readyDismissed.subscribe(() => dismissed++);
      fixture.componentRef.setInput('readyJob', job());
      fixture.detectChanges();

      button('Cerrar aviso')?.click();

      expect(dismissed).toBe(1);
    });

    it('shows no notice while no export is ready', () => {
      expect(readyNotice()).toBeNull();
    });
  });
});
