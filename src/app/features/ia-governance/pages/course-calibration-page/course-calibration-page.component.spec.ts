import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { textOf } from '../../../../testing/dom.testing';
import { CourseCalibration } from '../../data-access/ia-governance.models';
import { IaGovernanceService } from '../../data-access/ia-governance.service';
import { CourseCalibrationPageComponent } from './course-calibration-page.component';

const CALIBRATION: CourseCalibration = {
  courseId: 'course-1',
  status: 'NO_CALIBRADA',
  lastDeviationScore: 12.5,
  approvedAt: null,
  approvedByDocenteId: null,
  courseStatus: 'DRAFT',
  startsAt: '2026-03-15T09:00:00Z',
  titularDocenteId: 'docente-1',
  updatedAt: '2026-03-08T05:30:00Z',
};

class IaGovernanceServiceStub {
  readonly valueSignal = signal<CourseCalibration | undefined>(CALIBRATION);
  readonly isLoadingSignal = signal(false);
  readonly errorSignal = signal<unknown>(undefined);

  reloadCalled = false;

  /**
   * Kept unevaluated on purpose: the real `httpResource` reads the request
   * function lazily, so calling it here would hit `courseId` before the router
   * binds the route parameter.
   */
  private courseIdFn: () => string | null = () => null;

  /** Course the page asked for, read after the input has been bound. */
  requestedCourseId(): string | null {
    return this.courseIdFn();
  }

  calibrationResource(
    courseId: () => string | null,
  ): HttpResourceRef<CourseCalibration | undefined> {
    this.courseIdFn = courseId;

    return {
      value: this.valueSignal,
      isLoading: this.isLoadingSignal,
      error: this.errorSignal,
      status: signal('resolved'),
      reload: () => {
        this.reloadCalled = true;
        return true;
      },
      destroy: () => void 0,
      set: () => void 0,
      update: () => void 0,
    } as unknown as HttpResourceRef<CourseCalibration | undefined>;
  }
}

function httpError(status: number): HttpErrorResponse {
  return new HttpErrorResponse({ status, url: '/api/notifications/admin/courses/course-1' });
}

describe('CourseCalibrationPageComponent', () => {
  let fixture: ComponentFixture<CourseCalibrationPageComponent>;
  let serviceStub: IaGovernanceServiceStub;

  beforeEach(async () => {
    serviceStub = new IaGovernanceServiceStub();

    await TestBed.configureTestingModule({
      imports: [CourseCalibrationPageComponent],
      providers: [provideRouter([]), { provide: IaGovernanceService, useValue: serviceStub }],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseCalibrationPageComponent);
    fixture.componentRef.setInput('courseId', 'course-1');
    fixture.detectChanges();
  });

  it('reads the calibration of the course named by the route', () => {
    expect(serviceStub.requestedCourseId()).toBe('course-1');
  });

  it('renders the calibration status and the projected lifecycle status', () => {
    expect(fixture.componentInstance.statusLabel()).toBe('Sin calibrar');
    expect(fixture.componentInstance.statusTone()).toBe('red');
    expect(textOf(fixture)).toContain('En preparación');
  });

  it('shows an approved calibration in green', () => {
    serviceStub.valueSignal.set({ ...CALIBRATION, status: 'APROBADA' });
    fixture.detectChanges();

    expect(fixture.componentInstance.statusTone()).toBe('green');
    expect(fixture.componentInstance.statusLabel()).toBe('Aprobada');
  });

  it('explains the 403 a docente gets instead of showing a generic failure', () => {
    serviceStub.errorSignal.set(httpError(403));
    serviceStub.valueSignal.set(undefined);
    fixture.detectChanges();

    expect(fixture.componentInstance.isForbidden()).toBe(true);
    expect(textOf(fixture)).toContain('reservada a los administradores');
  });

  it('treats a course with no projection as empty, not as an error', () => {
    serviceStub.errorSignal.set(httpError(404));
    serviceStub.valueSignal.set(undefined);
    fixture.detectChanges();

    expect(fixture.componentInstance.isNotFound()).toBe(true);
    expect(fixture.componentInstance.isForbidden()).toBe(false);
    expect(textOf(fixture)).toContain('Sin datos de calibración');
  });

  it('offers a retry on any other failure', () => {
    serviceStub.errorSignal.set(httpError(500));
    serviceStub.valueSignal.set(undefined);
    fixture.detectChanges();

    expect(fixture.componentInstance.isForbidden()).toBe(false);
    expect(fixture.componentInstance.isNotFound()).toBe(false);

    fixture.componentInstance.onRetry();

    expect(serviceStub.reloadCalled).toBe(true);
  });
});
