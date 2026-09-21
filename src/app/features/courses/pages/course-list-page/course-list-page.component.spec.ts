import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import {
  CourseBaseResponse,
  CreateCourseBaseRequest,
  InstitutionResponse,
} from '../../data-access/course-base.models';
import { CoursesService } from '../../data-access/courses.service';
import { CourseListPageComponent } from './course-list-page.component';

class CoursesServiceStub {
  institutionResponse: Observable<InstitutionResponse> = of({
    id: 'institution-1',
    name: 'Universidad Tecnológica Nacional',
  });
  createResponse: Observable<CourseBaseResponse> = of({
    id: 'course-1',
    institutionId: 'institution-1',
    name: 'Programación IV',
    createdAt: '2026-09-21T00:00:00Z',
  });

  getInstitutionByName(_name: string): Observable<InstitutionResponse> {
    return this.institutionResponse;
  }

  createCourseBase(_payload: CreateCourseBaseRequest): Observable<CourseBaseResponse> {
    return this.createResponse;
  }
}

describe('CourseListPageComponent', () => {
  let component: CourseListPageComponent;
  let fixture: ComponentFixture<CourseListPageComponent>;
  let coursesService: CoursesServiceStub;

  beforeEach(async () => {
    coursesService = new CoursesServiceStub();
    await TestBed.configureTestingModule({
      imports: [CourseListPageComponent],
      providers: [{ provide: CoursesService, useValue: coursesService }],
    }).compileComponents();
    fixture = TestBed.createComponent(CourseListPageComponent);
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  it('loads the fixed institution before opening the modal', () => {
    component.openCreateModal();

    expect(component.institutionId()).toBe('institution-1');
    expect(component.isCreateModalOpen()).toBe(true);
    expect(component.isLoadingInstitution()).toBe(false);
  });

  it('shows the backend error when institution lookup fails', () => {
    coursesService.institutionResponse = throwError(
      () => new HttpErrorResponse({ error: { message: 'No autorizada' }, status: 401 }),
    );

    component.openCreateModal();

    expect(component.institutionLookupError()).toBe('No autorizada');
    expect(component.isCreateModalOpen()).toBe(false);
  });

  it('closes the modal and shows success after creating a Course Base', () => {
    component.institutionId.set('institution-1');
    component.isCreateModalOpen.set(true);

    component.createCourseBase({ institutionId: 'institution-1', name: 'Programación IV' });

    expect(component.createdCourseName()).toBe('Programación IV');
    expect(component.isCreateModalOpen()).toBe(false);
    expect(component.isSubmitting()).toBe(false);
  });
});
