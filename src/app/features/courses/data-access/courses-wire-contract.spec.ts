import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { CoursesService } from './courses.service';
import { SectionRestrictionsService } from './section-restrictions.service';
import { SectionsService } from './sections.service';

/**
 * Pins the courses wire contract with the real caseConverterInterceptor:
 * every request body leaves as snake_case and every response is read as camelCase.
 */
describe('courses wire contract (snake_case)', () => {
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('sends the Course Base creation body as snake_case', () => {
    TestBed.inject(CoursesService)
      .createCourseBase({ institutionId: 'inst-1', name: 'Programación IV' })
      .subscribe();

    const req = controller.expectOne('/api/course/course-base');
    expect(req.request.body).toEqual({ institution_id: 'inst-1', name: 'Programación IV' });
    req.flush({});
  });

  it('sends the Course Cohort creation body as snake_case', () => {
    TestBed.inject(CoursesService)
      .createCourseCohort({
        courseBaseId: 'course-1',
        startDate: '2026-04-01',
        endDate: '2026-07-31',
        professorId: 'prof-1',
      })
      .subscribe();

    const req = controller.expectOne('/api/course/course-cohorts');
    expect(req.request.body).toEqual({
      course_base_id: 'course-1',
      start_date: '2026-04-01',
      end_date: '2026-07-31',
      professor_id: 'prof-1',
    });
    req.flush({});
  });

  it('sends the cohort clone body as snake_case', () => {
    TestBed.inject(CoursesService)
      .cloneCourseCohort('origin-1', {
        startDate: '2026-08-01',
        endDate: '2026-12-01',
        name: 'Comisión Clonada',
        inheritSections: true,
      })
      .subscribe();

    const req = controller.expectOne('/api/course/course-cohorts/origin-1/clone');
    expect(req.request.body).toEqual({
      start_date: '2026-08-01',
      end_date: '2026-12-01',
      name: 'Comisión Clonada',
      inherit_sections: true,
    });
    req.flush({});
  });

  it('sends the professor invitation body as snake_case', () => {
    TestBed.inject(CoursesService)
      .inviteProfessor('cohort-1', { professorId: 'prof-001', rol: 'PROFESSOR_READ_ONLY' })
      .subscribe();

    const req = controller.expectOne('/api/course/course-cohorts/cohort-1/professors');
    expect(req.request.body).toEqual({ professor_id: 'prof-001', rol: 'PROFESSOR_READ_ONLY' });
    req.flush({});
  });

  it('sends the cohort configuration PATCH body as snake_case', () => {
    TestBed.inject(CoursesService)
      .updateCohortConfiguration('cohort-1', {
        endDate: '2026-08-15',
        settings: { displayName: 'Comisión 1' },
      })
      .subscribe();

    const req = controller.expectOne('/api/course/course-cohorts/cohort-1');
    expect(req.request.body).toEqual({
      end_date: '2026-08-15',
      settings: { display_name: 'Comisión 1' },
    });
    req.flush({});
  });

  it('sends the section creation body as snake_case', () => {
    TestBed.inject(SectionsService)
      .createSection('cohort-1', { title: 'Nueva', isVisible: false })
      .subscribe();

    const req = controller.expectOne('/api/course/course-cohorts/cohort-1/sections');
    expect(req.request.body).toEqual({ title: 'Nueva', is_visible: false });
    req.flush({});
  });

  it('sends the section reorder body as snake_case', () => {
    TestBed.inject(SectionsService).reorderSections('cohort-1', ['a', 'b']).subscribe();

    const req = controller.expectOne('/api/course/course-cohorts/cohort-1/sections/order');
    expect(req.request.body).toEqual({ ordered_section_ids: ['a', 'b'] });
    req.flush({ content: [] });
  });

  it('sends the section restrictions body as snake_case', () => {
    TestBed.inject(SectionRestrictionsService)
      .replaceRestrictions('section-1', {
        operator: 'ALL',
        onUnmet: 'LOCKED',
        conditions: [{ type: 'SECTION_COMPLETED', requiredSectionId: 'sec-2' }],
      })
      .subscribe();

    const req = controller.expectOne('/api/course/course-sections/section-1/restrictions');
    expect(req.request.body).toEqual({
      operator: 'ALL',
      on_unmet: 'LOCKED',
      conditions: [{ type: 'SECTION_COMPLETED', required_section_id: 'sec-2' }],
    });
    req.flush({});
  });

  it('reads a snake_case response as camelCase', () => {
    let result: { institutionId?: string } | undefined;
    TestBed.inject(CoursesService)
      .createCourseBase({ institutionId: 'inst-1', name: 'x' })
      .subscribe(r => (result = r as { institutionId?: string }));

    controller.expectOne('/api/course/course-base').flush({ institution_id: 'inst-1' });
    expect(result?.institutionId).toBe('inst-1');
  });

  it('sends the invitation resend body as snake_case', () => {
    TestBed.inject(CoursesService)
      .resendInvitations('cohort-1', ['entry-1', 'entry-2'])
      .subscribe();

    const req = controller.expectOne('/api/course/course-cohorts/cohort-1/invitations/resend');
    expect(req.request.body).toEqual({ roster_entry_ids: ['entry-1', 'entry-2'] });
    req.flush({ resent: 2, rejected: [] });
  });

  it('sends the bulk invitation body as snake_case', () => {
    TestBed.inject(CoursesService).sendPendingInvitations('cohort-1').subscribe();

    const req = controller.expectOne('/api/course/course-cohorts/cohort-1/invitations/send');
    expect(req.request.body).toEqual({});
    req.flush({ invited: 3 });
  });
});
