import { ComponentRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { AcademicCourseRow } from '../../data-access/academic-summary.models';
import { AcademicCourseCardComponent } from './academic-course-card.component';

describe('AcademicCourseCardComponent', () => {
  let fixture: ComponentFixture<AcademicCourseCardComponent>;
  let component: AcademicCourseCardComponent;
  let componentRef: ComponentRef<AcademicCourseCardComponent>;

  const mockCourse: AcademicCourseRow = {
    courseId: 'c-uuid-1',
    courseName: 'Laboratorio de Computación IV',
    activeStudents: 32,
    approvalRate: 85,
    failureRate: 15,
    promotionRate: 60,
    dropoutRate: 3,
    lateSubmissions: 2,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AcademicCourseCardComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(AcademicCourseCardComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
    componentRef.setInput('course', mockCourse);
    fixture.detectChanges();
  });

  it('renders course name and metrics', () => {
    const host = fixture.nativeElement as HTMLElement;
    const title = host.querySelector('.course-title');
    expect(title?.textContent?.trim()).toBe('Laboratorio de Computación IV');

    const values = host.querySelectorAll('.metric-value');
    expect(values[0]?.textContent?.trim()).toBe('32');
    expect(values[1]?.textContent?.trim()).toBe('85%');
  });

  it('emits viewDetail when detail action is triggered', () => {
    const spy = vi.fn();
    component.viewDetail.subscribe(spy);

    const internal = component as unknown as { onAction: (actionId: string) => void };
    internal.onAction('detail');
    expect(spy).toHaveBeenCalledWith(mockCourse);
  });
});
