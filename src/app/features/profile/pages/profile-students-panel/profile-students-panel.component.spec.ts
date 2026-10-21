import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ProfileStudentsPanelComponent } from './profile-students-panel.component';

const COHORTS = {
  content: [
    { id: 'c1', courseBaseName: 'Programación IV', status: 'ACTIVE' },
    { id: 'c2', courseBaseName: 'Legislación', status: 'ACTIVE' },
  ],
  page: 0,
  size: 100,
  totalElements: 2,
  totalPages: 1,
};

const ROSTER = {
  content: [
    {
      studentNumber: '40510',
      firstName: 'Matías',
      lastName: 'Peralta',
      institutionalEmail: 'matias@frc.utn.edu.ar',
    },
  ],
  page: 0,
  size: 10,
  totalElements: 1,
  totalPages: 1,
};

describe('ProfileStudentsPanelComponent', () => {
  let fixture: ComponentFixture<ProfileStudentsPanelComponent>;
  let http: HttpTestingController;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  /** Runs the pending effects (which fire the resource requests) and renders the result. */
  async function settle(): Promise<void> {
    fixture.detectChanges();
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProfileStudentsPanelComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideFakeI18n({})],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProfileStudentsPanelComponent);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('lists the roster of the first course of the professor', async () => {
    await settle();
    http.expectOne(req => req.url.includes('/course/course-cohorts/me')).flush(COHORTS);
    await settle();

    const rosterRequest = http.expectOne(req =>
      req.url.includes('/course/course-cohorts/c1/students'),
    );
    rosterRequest.flush(ROSTER);
    await settle();

    expect(host().querySelectorAll('generic-select option')).toHaveLength(2);
    expect(host().textContent).toContain('Matías Peralta');
    expect(host().textContent).toContain('matias@frc.utn.edu.ar');
  });

  it('picks the page size in the pager and asks for that many students from the first page', async () => {
    await settle();
    http.expectOne(req => req.url.includes('/course/course-cohorts/me')).flush(COHORTS);
    await settle();
    http.expectOne(req => req.url.includes('/course/course-cohorts/c1/students')).flush(ROSTER);
    await settle();

    expect(host().querySelector('generic-dropdown')).toBeNull();
    const sizeSelect = host().querySelector<HTMLSelectElement>('generic-pagination select');
    expect(Array.from(sizeSelect?.options ?? []).map(option => option.value)).toEqual([
      '10',
      '25',
      '50',
    ]);

    sizeSelect!.value = '25';
    sizeSelect!.dispatchEvent(new Event('change'));
    await settle();

    const next = http.expectOne(req => req.url.includes('/course/course-cohorts/c1/students'));
    expect(next.request.urlWithParams).toContain('size=25');
    expect(next.request.urlWithParams).toContain('page=0');
    next.flush(ROSTER);
  });

  it('shows an empty state when the professor has no courses', async () => {
    await settle();
    http
      .expectOne(req => req.url.includes('/course/course-cohorts/me'))
      .flush({ ...COHORTS, content: [], totalElements: 0 });
    await settle();

    expect(host().querySelector('generic-empty-state')).not.toBeNull();
    expect(host().querySelector('generic-select')).toBeNull();
  });
});
