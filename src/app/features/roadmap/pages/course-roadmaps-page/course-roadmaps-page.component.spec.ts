import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterOutlet } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import type { CourseRoadmap } from '../../data-access/course-roadmaps/course-roadmaps.models';
import { CourseRoadmapsPageComponent } from './course-roadmaps-page.component';

@Component({
  selector: 'app-course-shell-stub',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
class CourseShellStub {}

const LIST_URL = '/api/roadmap/courses/c-1/roadmaps';
const SETTINGS_URL = '/api/roadmap/courses/c-1/settings';

const PRIMARY: CourseRoadmap = {
  roadmapId: 'r-1',
  courseId: 'c-1',
  name: 'Roadmap principal',
  isPrimary: true,
  progressScope: 'COURSE',
  archived: false,
  createdAt: '2026-10-01T00:00:00Z',
};
const PRACTICE: CourseRoadmap = {
  ...PRIMARY,
  roadmapId: 'r-2',
  name: 'Práctico',
  isPrimary: false,
  progressScope: 'ROADMAP',
  createdAt: '2026-10-02T00:00:00Z',
};

function envelope<T>(data: T): { data: T; success: boolean; timestamp: string } {
  return { data, success: true, timestamp: '2026-10-16T00:00:00Z' };
}

function problem(code: string): { type: string; title: string } {
  return { type: `https://tpi.utn.frc/errors/${code}`, title: code };
}

describe('CourseRoadmapsPageComponent (T-57.3)', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    localStorage.clear();
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideSpanishI18n(),
        { provide: ToastService, useValue: toast },
        provideRouter([
          {
            path: 'teacher/course/:id',
            component: CourseShellStub,
            children: [{ path: 'roadmaps', component: CourseRoadmapsPageComponent }],
          },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  const page = (): HTMLElement => harness.routeNativeElement ?? document.createElement('div');
  const component = (): CourseRoadmapsPageComponent =>
    harness.fixture.debugElement.query(
      debug => debug.componentInstance instanceof CourseRoadmapsPageComponent,
    ).componentInstance as CourseRoadmapsPageComponent;

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function open(roadmaps: CourseRoadmap[] | 'error', allowed = true): Promise<void> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/teacher/course/c-1/roadmaps');
    harness.detectChanges();
    const list = http.expectOne(LIST_URL);
    if (roadmaps === 'error') {
      list.flush(problem('internal'), { status: 500, statusText: 'Server Error' });
    } else {
      list.flush(envelope(roadmaps));
    }
    http
      .expectOne(SETTINGS_URL)
      .flush(envelope({ courseId: 'c-1', multipleRoadmapsAllowed: allowed }));
    await settle();
  }

  /** Native button (or button-styled link) whose accessible name or text matches. */
  function control(name: string): HTMLElement | undefined {
    return Array.from(page().querySelectorAll<HTMLElement>('button, a')).find(
      el => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim() === name,
    );
  }

  function click(name: string): void {
    const el = control(name);
    if (!el) throw new Error(`no control named "${name}"`);
    el.click();
    harness.detectChanges();
  }

  /** Submits a form the way Enter or its submit button does. */
  function submit(selector: string): void {
    const form = page().querySelector(selector);
    if (!form) throw new Error(`no form ${selector}`);
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    harness.detectChanges();
  }

  /** Answers the list read a change asks for (a pending read keeps `whenStable` waiting). */
  async function expectReload(roadmaps: CourseRoadmap[]): Promise<void> {
    harness.detectChanges();
    http.expectOne(LIST_URL).flush(envelope(roadmaps));
    await settle();
  }

  it('lists the roadmaps with the primary badge, the XP mode and only the actions that apply', async () => {
    await open([PRIMARY, PRACTICE]);
    const text = page().textContent ?? '';

    expect(text).toContain('Roadmap principal');
    expect(text).toContain('Práctico');
    expect(page().querySelector('generic-badge')?.textContent).toContain('Principal');
    expect(text).toContain('Suma al curso');
    expect(text).toContain('XP propio');
    expect(control('Hacer principal Práctico')).toBeDefined();
    expect(control('Archivar Práctico')).toBeDefined();
    // The primary roadmap is neither made primary nor archived.
    expect(control('Hacer principal Roadmap principal')).toBeUndefined();
    expect(control('Archivar Roadmap principal')).toBeUndefined();
    expect(control('Editar Roadmap principal')).toBeDefined();
  });

  it('links each roadmap to its map with ?roadmap=<id>', async () => {
    await open([PRIMARY, PRACTICE]);

    const link = control('Abrir mapa de Práctico');
    expect(link?.getAttribute('href')).toBe('/roadmap/teacher/course/c-1/map?roadmap=r-2');
  });

  it('shows the empty state, which offers to create the first roadmap', async () => {
    await open([], false);

    expect(page().querySelector('generic-empty-state')?.textContent).toContain(
      'Este curso todavía no tiene roadmaps',
    );
    expect(control('Crear el primer roadmap')).toBeDefined();
  });

  it('shows the error state with a retry that reads the list again', async () => {
    await open('error');

    expect(page().textContent).toContain('No se pudieron cargar los roadmaps');
    click('Reintentar');
    await expectReload([PRIMARY]);

    expect(page().textContent).toContain('Roadmap principal');
  });

  it('is read-only when the course is archived: a callout, the map and no changes', async () => {
    await open([
      { ...PRIMARY, archived: true },
      { ...PRACTICE, archived: true },
    ]);

    expect(page().querySelector('generic-callout')?.textContent).toContain(
      'Curso archivado: solo lectura',
    );
    expect(control('Abrir mapa de Práctico')).toBeDefined();
    expect(control('Editar Práctico')).toBeUndefined();
    expect(control('Hacer principal Práctico')).toBeUndefined();
    expect(control('Archivar Práctico')).toBeUndefined();
    expect(control('Nuevo roadmap')).toBeUndefined();
    expect(page().querySelector<HTMLInputElement>('input[role="switch"]')?.disabled).toBe(true);
  });

  it('turns the setting with PUT /settings and keeps the answer', async () => {
    await open([PRIMARY], false);

    page().querySelector<HTMLInputElement>('input[role="switch"]')?.click();
    harness.detectChanges();
    const request = http.expectOne(SETTINGS_URL);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ multipleRoadmapsAllowed: true });
    request.flush(envelope({ courseId: 'c-1', multipleRoadmapsAllowed: true }));
    await settle();

    expect(component().allowMultiple()).toBe(true);
    expect(toast.success).toHaveBeenCalled();
    expect(control('Nuevo roadmap')).toBeDefined();
  });

  it('puts the switch back when the change fails', async () => {
    await open([PRIMARY], false);

    page().querySelector<HTMLInputElement>('input[role="switch"]')?.click();
    harness.detectChanges();
    http
      .expectOne(SETTINGS_URL)
      .flush(problem('course.archived'), { status: 409, statusText: 'Conflict' });
    await expectReload([PRIMARY]);

    expect(component().allowMultiple()).toBe(false);
    expect(component().readOnly()).toBe(true);
    expect(toast.error).toHaveBeenCalledWith(
      'El curso está archivado: sus roadmaps son de solo lectura.',
    );
  });

  it('asks to turn the setting on instead of offering a second roadmap', async () => {
    await open([PRIMARY], false);

    expect(control('Nuevo roadmap')).toBeUndefined();
    expect(page().textContent).toContain('activá «Permitir varios roadmaps»');
  });

  it('creates a roadmap with POST and reads the list again', async () => {
    await open([PRIMARY]);

    click('Nuevo roadmap');
    component().createName.set('  Práctico  ');
    submit('form.create-panel');
    const request = http.expectOne(LIST_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ name: 'Práctico' });
    request.flush(envelope(PRACTICE));
    await expectReload([PRIMARY, PRACTICE]);

    expect(page().textContent).toContain('Práctico');
    expect(toast.success).toHaveBeenCalledWith('Se creó «Práctico».');
  });

  it('checks the name before calling the backend', async () => {
    await open([PRIMARY]);

    click('Nuevo roadmap');
    submit('form.create-panel');

    expect(page().textContent).toContain('Escribí un nombre para el roadmap.');
  });

  it('shows a taken name at the field', async () => {
    await open([PRIMARY]);

    click('Nuevo roadmap');
    component().createName.set('Roadmap principal');
    submit('form.create-panel');
    http
      .expectOne(LIST_URL)
      .flush(problem('roadmap.name-taken'), { status: 409, statusText: 'Conflict' });
    await settle();

    expect(component().createError()).toBe(
      'Ya hay un roadmap con ese nombre en el curso. Elegí otro.',
    );
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('reads the setting again when the backend refuses a second roadmap', async () => {
    await open([PRIMARY]);

    click('Nuevo roadmap');
    component().createName.set('Práctico');
    submit('form.create-panel');
    http
      .expectOne(LIST_URL)
      .flush(problem('roadmap.multiple-not-allowed'), { status: 409, statusText: 'Conflict' });
    harness.detectChanges();
    http
      .expectOne(SETTINGS_URL)
      .flush(envelope({ courseId: 'c-1', multipleRoadmapsAllowed: false }));
    await expectReload([PRIMARY]);

    expect(toast.error).toHaveBeenCalledWith(
      'Este curso no admite varios roadmaps. Activá «Permitir varios roadmaps» y probá de nuevo.',
    );
  });

  it('makes a roadmap primary with PATCH is_primary and reads the list again', async () => {
    await open([PRIMARY, PRACTICE]);

    click('Hacer principal Práctico');
    const request = http.expectOne('/api/roadmap/roadmaps/r-2');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ isPrimary: true });
    request.flush(envelope({ ...PRACTICE, isPrimary: true }));
    await expectReload([
      { ...PRACTICE, isPrimary: true },
      { ...PRIMARY, isPrimary: false },
    ]);

    expect(control('Hacer principal Roadmap principal')).toBeDefined();
  });

  it('renames and changes the XP mode in one PATCH, sending only what changed', async () => {
    await open([PRIMARY, PRACTICE]);

    click('Editar Práctico');
    component().editName.set('Práctico 2');
    component().editScope.set('COURSE');
    harness.detectChanges();
    submit('form.edit-form');
    const request = http.expectOne('/api/roadmap/roadmaps/r-2');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ name: 'Práctico 2', progressScope: 'COURSE' });
    request.flush(envelope({ ...PRACTICE, name: 'Práctico 2', progressScope: 'COURSE' }));
    await expectReload([PRIMARY, { ...PRACTICE, name: 'Práctico 2', progressScope: 'COURSE' }]);

    expect(component().editOpen()).toBe(false);
  });

  it('explains in the edit drawer that the XP mode applies from now on', async () => {
    await open([PRIMARY, PRACTICE]);

    click('Editar Práctico');

    expect(page().textContent).toContain('El cambio rige desde ahora');
  });

  it('archives after a confirmation that keeps the progress and has no undo', async () => {
    await open([PRIMARY, PRACTICE]);

    click('Archivar Práctico');
    const modalText = page().querySelector('generic-modal')?.textContent ?? '';
    expect(modalText).toContain('se conservan');
    expect(modalText).toContain('No se puede deshacer.');
    click('Archivar');
    const request = http.expectOne('/api/roadmap/roadmaps/r-2/archive');
    expect(request.request.method).toBe('POST');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await expectReload([PRIMARY]);

    expect(page().textContent).not.toContain('Práctico');
  });

  it('cancels the archive without calling the backend', async () => {
    await open([PRIMARY, PRACTICE]);

    click('Archivar Práctico');
    click('Cancelar');

    expect(component().archiveOpen()).toBe(false);
  });

  it('becomes read-only when a change answers course.archived', async () => {
    await open([PRIMARY, PRACTICE]);

    click('Hacer principal Práctico');
    http
      .expectOne('/api/roadmap/roadmaps/r-2')
      .flush(problem('course.archived'), { status: 409, statusText: 'Conflict' });
    await expectReload([PRIMARY, PRACTICE]);

    expect(page().textContent).toContain('Curso archivado: solo lectura');
    expect(control('Hacer principal Práctico')).toBeUndefined();
  });

  it('switches to cards with the same actions and remembers the choice', async () => {
    await open([PRIMARY, PRACTICE]);

    component().viewMode.set('cards');
    await settle();

    expect(page().querySelectorAll('.cards > li').length).toBe(2);
    expect(control('Archivar Práctico')).toBeDefined();
    expect(localStorage.getItem('tpi.view.roadmap.course-roadmaps')).toBe('cards');
  });
});
