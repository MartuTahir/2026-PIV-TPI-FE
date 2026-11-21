import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { SpringPagedModel } from '../../../../core/pagination';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { CasinoRoom } from '../../data-access/casino.models';
import { CasinoService } from '../../data-access/casino.service';
import {
  CasinoCoursePickerPageComponent,
  MAX_PICKER_SUMMARY_COURSES,
} from './casino-course-picker-page.component';

function roomsPage(
  rooms: Partial<CasinoRoom>[],
  total = rooms.length,
): SpringPagedModel<CasinoRoom> {
  return {
    content: rooms as CasinoRoom[],
    page: { size: 50, number: 0, totalElements: total, totalPages: 1 },
  };
}

describe('CasinoCoursePickerPageComponent', () => {
  const value = signal<{ content: unknown[] } | undefined>(undefined);
  const error = signal<unknown>(undefined);
  const reload = vi.fn((): boolean => true);

  function mount(
    listRooms: (
      courseId: string,
      staff: boolean,
    ) => Observable<SpringPagedModel<CasinoRoom>> = () => of(roomsPage([])),
    staff = false,
  ): HTMLElement {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: PermissionsService, useValue: { can: (): boolean => staff } },
        { provide: CasinoService, useValue: { listRooms } },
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

  it('lists the courses with room counts, open-now badges and proper singular/plural', () => {
    error.set(undefined);
    value.set({
      content: [
        { id: 'COURSE_1', courseBaseName: 'Programación IV', casinoEnabled: true },
        {
          id: 'COURSE_2',
          courseBaseName: 'Laboratorio',
          settings: { displayName: 'Lab 2026' },
          casinoEnabled: true,
        },
        { id: 'COURSE_3', courseBaseName: 'Algoritmos', casinoEnabled: true },
      ],
    });
    const listRooms = vi.fn((courseId: string) => {
      if (courseId === 'COURSE_1') {
        return of(
          roomsPage([
            { roomId: 1, game: 'ROULETTE', name: 'R1', openNow: true },
            { roomId: 2, game: 'BLACKJACK', name: 'B1', openNow: true },
            { roomId: 3, game: 'TRUCO', name: 'T1', openNow: false },
          ]),
        );
      }
      if (courseId === 'COURSE_2') {
        return of(roomsPage([{ roomId: 4, game: 'ROULETTE', name: 'R2', openNow: true }]));
      }
      return of(roomsPage([]));
    });

    const host = mount(listRooms);

    expect(host.querySelector('generic-page-header')?.textContent).toContain('Sala de Juegos');
    const links = Array.from(host.querySelectorAll('ul a'));
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/game-rooms/COURSE_1',
      '/game-rooms/COURSE_2',
      '/game-rooms/COURSE_3',
    ]);
    expect(links[0].getAttribute('aria-label')).toBe('Ver las salas de Programación IV');

    const cards = Array.from(host.querySelectorAll('ul li'));
    expect(cards[0].textContent).toContain('3 salas');
    expect(cards[0].textContent).toContain('2 abiertas ahora');
    expect(cards[1].textContent).toContain('1 sala');
    expect(cards[1].textContent).toContain('1 abierta ahora');
    expect(cards[2].textContent).toContain('Sin salas publicadas');
  });

  it('caps per-course room count requests at MAX_PICKER_SUMMARY_COURSES', () => {
    error.set(undefined);
    const totalCourses = MAX_PICKER_SUMMARY_COURSES + 3;
    value.set({
      content: Array.from({ length: totalCourses }, (_, index) => ({
        id: `C_${index}`,
        courseBaseName: `Curso ${index}`,
        casinoEnabled: true,
      })),
    });
    const listRooms = vi.fn(() =>
      of(roomsPage([{ roomId: 1, game: 'ROULETTE', name: 'R', openNow: false }])),
    );

    const host = mount(listRooms);

    expect(listRooms).toHaveBeenCalledTimes(MAX_PICKER_SUMMARY_COURSES);
    const cards = Array.from(host.querySelectorAll('ul li'));
    expect(cards).toHaveLength(totalCourses);
    expect(cards[0].textContent).toContain('1 sala');
    expect(cards[0].textContent).toContain('Ninguna abierta ahora');
    // Courses past the cap still render and link normally without requesting counts.
    expect(cards[MAX_PICKER_SUMMARY_COURSES].textContent).toContain(
      `Curso ${MAX_PICKER_SUMMARY_COURSES}`,
    );
    expect(cards[MAX_PICKER_SUMMARY_COURSES].querySelector('.course-stats')).toBeNull();
    expect(cards[MAX_PICKER_SUMMARY_COURSES].textContent).not.toContain('Ninguna abierta');
  });

  it('counts open rooms over every room, and leaves the open badge out when one read cannot bring them all', () => {
    error.set(undefined);
    value.set({
      content: [
        { id: 'ALL', courseBaseName: 'Todas', casinoEnabled: true },
        { id: 'MANY', courseBaseName: 'Muchas', casinoEnabled: true },
      ],
    });
    const listRooms = vi.fn((courseId: string) =>
      courseId === 'ALL'
        ? of(roomsPage([{ roomId: 1, game: 'ROULETTE', name: 'R', openNow: true }]))
        : of(roomsPage([{ roomId: 2, game: 'ROULETTE', name: 'R', openNow: true }], 150)),
    );

    const host = mount(listRooms);

    expect(listRooms).toHaveBeenCalledWith('ALL', false, 100);
    const cards = Array.from(host.querySelectorAll('ul li'));
    expect(cards[0].textContent).toContain('1 abierta ahora');
    expect(cards[1].textContent).toContain('150 salas');
    expect(cards[1].querySelector('generic-badge')).toBeNull();
  });

  it('keeps the card usable when its room count request fails', () => {
    error.set(undefined);
    value.set({
      content: [
        { id: 'OK', courseBaseName: 'Curso ok', casinoEnabled: true },
        { id: 'FAIL', courseBaseName: 'Curso error', casinoEnabled: true },
      ],
    });
    const host = mount((courseId: string) =>
      courseId === 'OK'
        ? of(roomsPage([{ roomId: 1, game: 'ROULETTE', name: 'R', openNow: true }]))
        : throwError(() => new HttpErrorResponse({ status: 500 })),
    );

    const cards = Array.from(host.querySelectorAll('ul li'));
    expect(cards[0].textContent).toContain('1 sala');
    expect(cards[1].textContent).toContain('Curso error');
    expect(cards[1].querySelector('a')?.getAttribute('href')).toBe('/game-rooms/FAIL');
  });

  it('lists only the courses with the game room enabled', () => {
    error.set(undefined);
    value.set({
      content: [
        { id: 'a', courseBaseName: 'Con sala', casinoEnabled: true },
        { id: 'b', courseBaseName: 'Sin sala', casinoEnabled: false },
        { id: 'c', courseBaseName: 'Sin dato' },
      ],
    });
    const host = mount();

    const links = Array.from(host.querySelectorAll('ul a'));
    expect(links.map(link => link.getAttribute('href'))).toEqual(['/game-rooms/a']);
  });

  it('explains that no course has the game room enabled', () => {
    error.set(undefined);
    value.set({ content: [{ id: 'b', courseBaseName: 'Sin sala', casinoEnabled: false }] });
    const host = mount();

    expect(host.textContent).toContain('Ningún curso tiene la Sala de Juegos habilitada');
    expect(host.textContent).toContain(
      'El equipo docente puede habilitarla en la configuración del curso.',
    );
    expect(host.textContent).not.toContain('No tenés cursos activos');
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
