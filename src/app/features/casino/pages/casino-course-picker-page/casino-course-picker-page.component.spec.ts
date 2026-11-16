import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { CasinoCoursePickerPageComponent } from './casino-course-picker-page.component';

describe('CasinoCoursePickerPageComponent', () => {
  const value = signal<{ content: unknown[] } | undefined>(undefined);
  const error = signal<unknown>(undefined);
  const reload = vi.fn((): boolean => true);

  function mount(): HTMLElement {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: CoursesService,
          useValue: {
            getMyActiveCohortsResource: (): unknown => ({
              value,
              error,
              isLoading: signal(false),
              reload,
            }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(CasinoCoursePickerPageComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists the courses of the person, each leading to its rooms', () => {
    error.set(undefined);
    value.set({
      content: [
        { id: 'COURSE_1', courseBaseName: 'Programación IV' },
        { id: 'COURSE_2', courseBaseName: 'Laboratorio', settings: { displayName: 'Lab 2026' } },
      ],
    });
    const host = mount();

    expect(host.querySelector('generic-page-header')?.textContent).toContain('Sala de Juegos');
    const links = Array.from(host.querySelectorAll('ul a'));
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/game-rooms/COURSE_1',
      '/game-rooms/COURSE_2',
    ]);
    expect(links[0].getAttribute('aria-label')).toBe('Ver las salas de Programación IV');
  });

  it('shows placeholders while the courses load', () => {
    error.set(undefined);
    value.set(undefined);

    expect(mount().querySelector('[role="status"]')?.getAttribute('aria-label')).toBe(
      'Cargando tus cursos',
    );
  });

  it('says so when the person has no active course', () => {
    error.set(undefined);
    value.set({ content: [] });

    expect(mount().textContent).toContain('No tenés cursos activos');
  });

  it('offers a retry when the courses cannot be loaded', () => {
    value.set(undefined);
    error.set(new HttpErrorResponse({ status: 0 }));
    const host = mount();

    expect(host.textContent).toContain('No pudimos cargar la Sala de Juegos');
    host.querySelector('button')?.click();
    expect(reload).toHaveBeenCalled();
  });
});
