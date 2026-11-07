import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { provideSpanishI18n } from '../../i18n/i18n-testing';
import { PermissionsService } from '../../services/permissions.service';
import { QuickSearchComponent } from './quick-search.component';

@Component({ template: '' })
class BlankPage {}

const COHORTS_URL = '/api/course/course-cohorts/me?page=0&size=100&status=ACTIVE';
const cohort = (id: string, courseBaseName: string, professorRole?: string): object => ({
  id,
  courseBaseName,
  professorRole,
  status: 'ACTIVE',
  startDate: '2026-03-01',
  endDate: '2026-11-30',
});

describe('QuickSearchComponent', () => {
  let fixture: ComponentFixture<QuickSearchComponent>;
  let granted: readonly string[];

  async function render(url = '/o/tup/dashboard'): Promise<HttpTestingController> {
    localStorage.removeItem('quick-search-recent:');
    granted = ['readCourseAttendance'];
    TestBed.configureTestingModule({
      imports: [QuickSearchComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', component: BlankPage }]),
        provideSpanishI18n(),
        {
          provide: PermissionsService,
          useValue: { can: (capability: string): boolean => granted.includes(capability) },
        },
      ],
    });
    await TestBed.inject(Router).navigateByUrl(url);
    fixture = TestBed.createComponent(QuickSearchComponent);
    fixture.componentRef.setInput('routePrefix', '/o/tup');
    fixture.componentRef.setInput('destinations', [
      { path: '/dashboard', labelKey: 'navbar.items.dashboard', icon: 'home' },
    ]);
    fixture.detectChanges();
    TestBed.tick();
    return TestBed.inject(HttpTestingController);
  }

  function openWithShortcut(): void {
    const event = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true });
    document.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    (fixture.nativeElement as HTMLElement)
      .querySelector('form')
      ?.dispatchEvent(new FocusEvent('focusin'));
    fixture.detectChanges();
    TestBed.tick();
  }

  async function flush(http: HttpTestingController, cohorts: object[]): Promise<void> {
    http.expectOne(COHORTS_URL).flush({ content: cohorts });
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const entries = (): string[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a.entry')).map(
      link => link.getAttribute('href') ?? '',
    );

  function type(text: string): void {
    const field = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'form[role="search"] input',
    );
    field!.value = text;
    field!.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    TestBed.tick();
  }

  it('asks for the courses only when the panel opens, and Ctrl K opens it', async () => {
    const http = await render();
    http.expectNone(COHORTS_URL);

    openWithShortcut();

    http.expectOne(COHORTS_URL);
    expect(document.activeElement).toBe(
      (fixture.nativeElement as HTMLElement).querySelector('form[role="search"] input'),
    );
  });

  it('lists the course on screen first, with the tabs of the role of each course', async () => {
    const http = await render('/o/tup/courses/b/ranking');
    openWithShortcut();
    await flush(http, [cohort('a', 'Base de Datos'), cohort('b', 'Programación', 'PROFESSOR')]);

    expect(entries().slice(0, 2)).toEqual(['/o/tup/courses/b', '/o/tup/courses/b/dashboard']);

    type('mercado');

    expect(entries()).toEqual(['/o/tup/courses/b/market', '/o/tup/courses/a/market']);
  });

  it('leaves out the tabs the course bar would hide from a read-only professor', async () => {
    const http = await render();
    openWithShortcut();
    await flush(http, [cohort('a', 'Programación', 'PROFESSOR_READ_ONLY')]);

    for (const tab of ['resumen', 'integridad', 'mercado']) {
      type(tab);
      expect(entries()).toEqual([]);
    }
    type('asistencias');
    expect(entries()).toEqual(['/o/tup/courses/a/attendance']);
  });

  it('offers the teacher panel tab only with the capability of the course staff', async () => {
    let http = await render();
    granted = ['viewTeacherPanel'];
    openWithShortcut();
    await flush(http, [cohort('a', 'Programación', 'PROFESSOR')]);

    type('panel docente');
    expect(entries()).toEqual([]);

    TestBed.resetTestingModule();
    http = await render();
    granted = ['viewCourseTeacherPanel'];
    openWithShortcut();
    await flush(http, [cohort('a', 'Programación', 'GESTOR')]);

    type('panel docente');
    expect(entries()).toEqual(['/o/tup/courses/a/teacher-panel']);
  });

  it('keeps the sections of the session when the courses fail to load', async () => {
    const http = await render();
    openWithShortcut();
    http.expectOne(COHORTS_URL).flush('', { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(entries()).toEqual(['/o/tup/dashboard']);
  });

  it('finds a course by its configured name', async () => {
    const http = await render();
    openWithShortcut();
    await flush(http, [
      { ...cohort('a', 'Programming'), settings: { displayName: 'Evening group' } },
    ]);

    type('evening');

    expect(entries()[0]).toBe('/o/tup/courses/a');
    expect((fixture.nativeElement as HTMLElement).querySelector('a.entry')?.textContent).toContain(
      'Evening group',
    );
  });

  it('ignores accents and case', async () => {
    const http = await render();
    openWithShortcut();
    await flush(http, [cohort('b', 'Programación')]);

    type('PROGRAMACION');

    expect(entries()[0]).toBe('/o/tup/courses/b');
  });

  it('remembers the pick as recent and closes', async () => {
    const http = await render();
    openWithShortcut();
    await flush(http, [cohort('b', 'Programación')]);

    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('a.entry')?.click();
    await fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/o/tup/courses/b');
    expect(localStorage.getItem('quick-search-recent:')).toContain('/o/tup/courses/b');
  });
});
