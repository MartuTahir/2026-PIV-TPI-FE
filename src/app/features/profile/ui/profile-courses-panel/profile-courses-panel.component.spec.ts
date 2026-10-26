import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { StudentEnrollment } from '../../data-access/profile.service';
import { ProfileCoursesPanelComponent } from './profile-courses-panel.component';

const ENROLLMENT: StudentEnrollment = {
  enrollmentId: 'e-1',
  cohortId: 'cohort-7',
  courseBaseName: 'Programación IV',
  cohortStatus: 'ACTIVE',
  startDate: '2026-03-02',
  endDate: '2026-07-31',
};

describe('ProfileCoursesPanelComponent', () => {
  let fixture: ComponentFixture<ProfileCoursesPanelComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProfileCoursesPanelComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(ProfileCoursesPanelComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  function render(inputs: { enrollments?: StudentEnrollment[] | null; loading?: boolean }): void {
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  it('shows a spinner while the enrollments load', () => {
    render({ loading: true });

    expect(host.querySelector('generic-spinner')).not.toBeNull();
    expect(host.querySelector('generic-table')).toBeNull();
  });

  it('lists each enrollment with its dates formatted day first', () => {
    render({ enrollments: [ENROLLMENT] });

    const text = host.textContent ?? '';
    expect(text).toContain('Programación IV');
    expect(text).toContain('02/03/2026 – 31/07/2026');
  });

  it('shows the empty message when there are no enrollments', () => {
    render({ enrollments: [] });

    expect(host.textContent).toContain('Todavía no estás inscripto en ningún curso activo.');
    expect(host.textContent).not.toContain('Programación IV');
  });

  it('says the courses could not be read and asks for them again from the retry button', () => {
    let retries = 0;
    fixture.componentInstance.retry.subscribe(() => (retries += 1));
    render({ enrollments: null });

    const callout = host.querySelector('generic-callout');
    expect(callout?.textContent).toContain('No pudimos traer tus cursos');
    // The kit's danger callout is its own live region, so the failure is announced.
    expect(callout?.querySelector('[role="alert"]')).not.toBeNull();
    expect(host.querySelector('generic-table')).toBeNull();

    Array.from(callout?.querySelectorAll('button') ?? [])
      .find(button => button.textContent?.trim() === 'Reintentar')
      ?.click();

    expect(retries).toBe(1);
  });

  it('shows no error while the first answer has not arrived', () => {
    render({ enrollments: undefined });

    expect(host.querySelector('generic-callout')).toBeNull();
  });

  it('emits the cohort id when the enter action is used', () => {
    const entered: string[] = [];
    fixture.componentInstance.enter.subscribe(id => entered.push(id));
    render({ enrollments: [ENROLLMENT] });

    const action = Array.from(host.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Entrar'),
    );
    action?.click();

    expect(entered).toEqual(['cohort-7']);
  });
});
