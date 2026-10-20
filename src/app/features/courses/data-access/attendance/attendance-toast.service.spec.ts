import { TestBed } from '@angular/core/testing';

import { ToastService } from '@2026-p4-fe/ui';

import { AttendanceToastService } from './attendance-toast.service';

describe('AttendanceToastService', () => {
  let service: AttendanceToastService;
  let toasts: ToastService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(AttendanceToastService);
    toasts = TestBed.inject(ToastService);
  });

  it('shows the message of a save as a toast', () => {
    service.saved('Asistencia guardada.');

    expect(toasts.toasts().map(toast => toast.message)).toEqual(['Asistencia guardada.']);
  });

  it('replaces the previous toast instead of stacking them', () => {
    service.saved('Primero');
    service.saved('Segundo');
    service.saved('Tercero');

    expect(toasts.toasts().map(toast => toast.message)).toEqual(['Tercero']);
  });

  it('shows a new one when the previous one was already dismissed', () => {
    service.saved('Primero');
    toasts.clear();

    service.saved('Segundo');

    expect(toasts.toasts().map(toast => toast.message)).toEqual(['Segundo']);
  });
});
