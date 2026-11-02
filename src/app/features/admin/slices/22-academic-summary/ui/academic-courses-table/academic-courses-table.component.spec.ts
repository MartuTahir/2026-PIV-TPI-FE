import { ComponentRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { AcademicCourseRow } from '../../data-access/academic-summary.models';
import { AcademicCoursesTableComponent } from './academic-courses-table.component';

describe('AcademicCoursesTableComponent', () => {
  let fixture: ComponentFixture<AcademicCoursesTableComponent>;
  let component: AcademicCoursesTableComponent;
  let componentRef: ComponentRef<AcademicCoursesTableComponent>;

  const mockCourses: AcademicCourseRow[] = [
    {
      courseId: 'c-1',
      courseName: 'Programación III',
      activeStudents: 40,
      approvalRate: 85,
      failureRate: 15,
      promotionRate: 70,
      dropoutRate: 5,
      lateSubmissions: 4,
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AcademicCoursesTableComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(AcademicCoursesTableComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
    componentRef.setInput('courses', mockCourses);
    fixture.detectChanges();
  });

  it('renders table columns and rows', () => {
    const host = fixture.nativeElement as HTMLElement;
    const table = host.querySelector('generic-table');
    expect(table).toBeTruthy();

    const title = host.querySelector('.course-title');
    expect(title?.textContent?.trim()).toBe('Programación III');
  });

  it('emits sortChange when onSort is invoked', () => {
    const spy = vi.fn();
    component.sortChange.subscribe(spy);

    const internal = component as unknown as {
      onSort: (evt: { key: string; direction: 'asc' | 'desc' }) => void;
    };
    internal.onSort({ key: 'approvalRate', direction: 'desc' });
    expect(spy).toHaveBeenCalledWith({ key: 'approvalRate', direction: 'desc' });
  });

  it('emits viewDetail when detail action is selected', () => {
    const spy = vi.fn();
    component.viewDetail.subscribe(spy);

    const internal = component as unknown as {
      onAction: (course: AcademicCourseRow, actionId: string) => void;
    };
    internal.onAction(mockCourses[0], 'detail');
    expect(spy).toHaveBeenCalledWith(mockCourses[0]);
  });
});
