import { describe, expect, it } from 'vitest';

import { ReportRow } from '../../../data-access/reports.models';
import { filterAndSortCourses, mapReportRowToAcademicCourse } from './academic-summary.models';

describe('academic-summary.models', () => {
  describe('mapReportRowToAcademicCourse', () => {
    it('maps valid report row and values accurately', () => {
      const row: ReportRow = {
        dimensions: { COURSE: 'course-123' },
        values: {
          ACTIVE_STUDENTS: 25,
          APPROVAL_RATE: 88,
          FAILURE_RATE: 12,
          PROMOTION_RATE: 70,
          DROPOUT_RATE: 5,
          LATE_SUBMISSIONS: 3,
        },
      };

      const result = mapReportRowToAcademicCourse(row, 'Laboratorio IV');

      expect(result).toEqual({
        courseId: 'course-123',
        courseName: 'Laboratorio IV',
        activeStudents: 25,
        approvalRate: 88,
        failureRate: 12,
        promotionRate: 70,
        dropoutRate: 5,
        lateSubmissions: 3,
      });
    });

    it('falls back to courseId when friendly name is not supplied', () => {
      const row: ReportRow = {
        dimensions: { COURSE: 'course-999' },
        values: {},
      };

      const result = mapReportRowToAcademicCourse(row);

      expect(result.courseName).toBe('course-999');
      expect(result.activeStudents).toBeNull();
      expect(result.approvalRate).toBeNull();
    });
  });

  describe('filterAndSortCourses', () => {
    const sample = [
      {
        courseId: 'c-1',
        courseName: 'Programación III',
        activeStudents: 30,
        approvalRate: 90,
        failureRate: 10,
        promotionRate: 75,
        dropoutRate: 2,
        lateSubmissions: 1,
      },
      {
        courseId: 'c-2',
        courseName: 'Metodología de Sistemas',
        activeStudents: 45,
        approvalRate: 70,
        failureRate: 30,
        promotionRate: 50,
        dropoutRate: 8,
        lateSubmissions: 5,
      },
    ];

    it('filters courses by name', () => {
      const filtered = filterAndSortCourses(sample, 'Metodología', 'courseName', 'asc');
      expect(filtered.length).toBe(1);
      expect(filtered[0].courseId).toBe('c-2');
    });

    it('filters courses by numeric metric', () => {
      const filtered = filterAndSortCourses(sample, '90', 'courseName', 'asc');
      expect(filtered.length).toBe(1);
      expect(filtered[0].courseId).toBe('c-1');
    });

    it('sorts ascending and descending by numeric values', () => {
      const sortedAsc = filterAndSortCourses(sample, '', 'activeStudents', 'asc');
      expect(sortedAsc[0].courseId).toBe('c-1');
      expect(sortedAsc[1].courseId).toBe('c-2');

      const sortedDesc = filterAndSortCourses(sample, '', 'activeStudents', 'desc');
      expect(sortedDesc[0].courseId).toBe('c-2');
      expect(sortedDesc[1].courseId).toBe('c-1');
    });

    it('sorts alphabetically by courseName', () => {
      const sorted = filterAndSortCourses(sample, '', 'courseName', 'asc');
      expect(sorted[0].courseName).toBe('Metodología de Sistemas');
      expect(sorted[1].courseName).toBe('Programación III');
    });
  });
});
