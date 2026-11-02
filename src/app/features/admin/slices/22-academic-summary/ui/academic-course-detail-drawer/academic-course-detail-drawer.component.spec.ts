import { ComponentRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { provideFakeI18n, spanishSubset } from '../../../../../../core/i18n/i18n-testing';
import { AcademicCourseRow } from '../../data-access/academic-summary.models';
import { AcademicCourseDetailDrawerComponent } from './academic-course-detail-drawer.component';

describe('AcademicCourseDetailDrawerComponent', () => {
  let fixture: ComponentFixture<AcademicCourseDetailDrawerComponent>;
  let component: AcademicCourseDetailDrawerComponent;
  let componentRef: ComponentRef<AcademicCourseDetailDrawerComponent>;
  let routerMock: { url: string; navigateByUrl: ReturnType<typeof vi.fn> };

  const mockCourse: AcademicCourseRow = {
    courseId: 'cohort-100',
    courseName: 'Metodología Ágil',
    activeStudents: 50,
    approvalRate: 95,
    failureRate: 5,
    promotionRate: 80,
    dropoutRate: 2,
    lateSubmissions: 1,
  };

  beforeEach(async () => {
    routerMock = {
      url: '/o/tup/admin/reports/academic-summary',
      navigateByUrl: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [AcademicCourseDetailDrawerComponent],
      providers: [
        provideFakeI18n(spanishSubset('admin')),
        { provide: Router, useValue: routerMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AcademicCourseDetailDrawerComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
    componentRef.setInput('course', mockCourse);
    componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  it('renders drawer with course indicators in data list', () => {
    const host = fixture.nativeElement as HTMLElement;
    const dataList = host.querySelector('generic-data-list');
    expect(dataList).toBeTruthy();

    const internal = component as unknown as {
      detailItems: () => { label: string; value: unknown }[];
      goToCohort: () => void;
    };
    const items = internal.detailItems();
    expect(items.find(i => i.label.toLowerCase().includes('curso'))?.value).toBe(
      'Metodología Ágil',
    );
  });

  it('navigates to cohort route and closes drawer when clicking goToCohort', () => {
    const internal = component as unknown as { goToCohort: () => void };
    internal.goToCohort();
    expect(component.open()).toBe(false);
    expect(routerMock.navigateByUrl).toHaveBeenCalledWith('/o/tup/courses/cohort-100');
  });
});
