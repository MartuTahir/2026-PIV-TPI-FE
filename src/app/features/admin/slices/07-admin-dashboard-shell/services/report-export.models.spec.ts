import { describe, expect, it } from 'vitest';

import {
  isTerminalExportStatus,
  REPORT_EXPORT_FORMATS,
  ReportExportJob,
  reportExportFileName,
  reportExportLabel,
  requiresCourse,
} from './report-export.models';

function job(overrides: Partial<ReportExportJob>): ReportExportJob {
  return {
    jobId: 'job-1',
    status: 'COMPLETED',
    exportType: 'COHORT_SUMMARY',
    format: 'CSV',
    courseId: 'CURS-2W2',
    downloadUrl: null,
    expiresAt: null,
    createdAt: null,
    completedAt: null,
    errorMessage: null,
    ...overrides,
  };
}

describe('report-export.models', () => {
  it('requires a course for the cohort and teacher panel reports only', () => {
    expect(requiresCourse('COHORT_SUMMARY')).toBe(true);
    expect(requiresCourse('TEACHER_PANEL')).toBe(true);
    expect(requiresCourse('DYNAMIC_METRICS')).toBe(false);
  });

  it('labels every report in Spanish', () => {
    expect(reportExportLabel('COHORT_SUMMARY')).toBe('Resumen de cohorte');
    expect(reportExportLabel('TEACHER_PANEL')).toBe('Panel docente');
    expect(reportExportLabel('DYNAMIC_METRICS')).toBe('Métricas dinámicas');
  });

  it('treats COMPLETED, FAILED and EXPIRED as terminal', () => {
    expect(isTerminalExportStatus('COMPLETED')).toBe(true);
    expect(isTerminalExportStatus('FAILED')).toBe(true);
    expect(isTerminalExportStatus('EXPIRED')).toBe(true);
    expect(isTerminalExportStatus('PENDING')).toBe(false);
    expect(isTerminalExportStatus('PROCESSING')).toBe(false);
  });

  it('names the file after the report and the course, without accents', () => {
    expect(reportExportFileName(job({}))).toBe('resumen-de-cohorte-CURS-2W2.csv');
    expect(reportExportFileName(job({ exportType: 'DYNAMIC_METRICS', courseId: null }))).toBe(
      'metricas-dinamicas-plataforma.csv',
    );
  });

  it('takes the file extension from the format (#299)', () => {
    expect(reportExportFileName(job({ format: 'PDF' }))).toBe('resumen-de-cohorte-CURS-2W2.pdf');
  });

  it('offers CSV as the only available format until the backend generates PDF (#299)', () => {
    expect(
      REPORT_EXPORT_FORMATS.filter(option => option.available).map(option => option.format),
    ).toEqual(['CSV']);
    expect(REPORT_EXPORT_FORMATS.map(option => option.format)).toEqual(['CSV', 'PDF']);
  });
});
