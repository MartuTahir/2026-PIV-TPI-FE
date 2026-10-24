import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericToastData, ToastService as UiToastService } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../i18n/i18n-testing';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;
  let mockUiToasts: WritableSignal<GenericToastData[]>;
  let uiToastSpy: {
    show: ReturnType<typeof vi.fn>;
    dismiss: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
    toasts: WritableSignal<GenericToastData[]>;
  };

  beforeEach(() => {
    mockUiToasts = signal<GenericToastData[]>([]);
    let nextId = 1;
    uiToastSpy = {
      // Mirrors the kit: the toast stays visible until it is dismissed or cleared.
      show: vi.fn((message: string, options?: { tone?: GenericToastData['tone'] }) => {
        const id = `toast-${nextId++}`;
        mockUiToasts.update(list => [
          ...list,
          {
            id,
            message,
            tone: options?.tone ?? 'neutral',
            duration: 4000,
          },
        ]);
        return id;
      }),
      dismiss: vi.fn((id: string) => mockUiToasts.update(list => list.filter(t => t.id !== id))),
      clear: vi.fn(() => mockUiToasts.set([])),
      toasts: mockUiToasts,
    };

    TestBed.configureTestingModule({
      providers: [
        ToastService,
        { provide: UiToastService, useValue: uiToastSpy },
        provideSpanishI18n(),
      ],
    });

    service = TestBed.inject(ToastService);
  });

  it('delegates info calls with cyan tone and default 6000ms duration', () => {
    const id = service.info('Notice', 'System updated');

    expect(uiToastSpy.show).toHaveBeenCalledWith('Notice: System updated', {
      tone: 'info',
      duration: 6000,
    });
    expect(id).toBe('toast-1');
  });

  it('delegates success calls with green tone and default 6000ms duration', () => {
    service.success('Success', 'Profile saved');

    expect(uiToastSpy.show).toHaveBeenCalledWith('Success: Profile saved', {
      tone: 'success',
      duration: 6000,
    });
  });

  it('delegates warning calls with gold tone and default 6000ms duration', () => {
    service.warning('Warning', 'Low disk space');

    expect(uiToastSpy.show).toHaveBeenCalledWith('Warning: Low disk space', {
      tone: 'warning',
      duration: 6000,
    });
  });

  it('delegates error calls with red tone and 8000ms duration', () => {
    service.error('Error', 'Server unreachable');

    expect(uiToastSpy.show).toHaveBeenCalledWith('Error: Server unreachable', {
      tone: 'danger',
      duration: 8000,
    });
  });

  it('formats message as title only when detail is omitted', () => {
    service.success('Done');

    expect(uiToastSpy.show).toHaveBeenCalledWith('Done', {
      tone: 'success',
      duration: 6000,
    });
  });

  it('formats message as detail only when title is empty', () => {
    service.error('', 'Unexpected failure');

    expect(uiToastSpy.show).toHaveBeenCalledWith('Unexpected failure', {
      tone: 'danger',
      duration: 8000,
    });
  });

  it('uses a localized fallback when both title and detail are blank', () => {
    service.error('  ', ' \n ');

    expect(uiToastSpy.show).toHaveBeenCalledWith(
      'Ocurrió un error inesperado. Volvé a intentarlo en unos segundos.',
      {
        tone: 'danger',
        duration: 8000,
      },
    );
  });

  it('delegates dismiss converting numeric id to string', () => {
    service.dismiss(42);

    expect(uiToastSpy.dismiss).toHaveBeenCalledWith('42');
  });

  it('delegates dismiss with string id', () => {
    service.dismiss('toast-99');

    expect(uiToastSpy.dismiss).toHaveBeenCalledWith('toast-99');
  });

  it('delegates clear to uiToast.clear()', () => {
    service.clear();

    expect(uiToastSpy.clear).toHaveBeenCalledTimes(1);
  });

  it('exposes the underlying toasts signal as readonly', () => {
    expect(service.toasts()).toEqual([]);
    mockUiToasts.set([
      {
        id: 'toast-1',
        message: 'Hello',
        tone: 'info',
        duration: 4000,
      },
    ]);
    expect(service.toasts()).toEqual(mockUiToasts());
  });

  it('shows the same message once while it is on screen (K-04)', () => {
    const first = service.success('Orden guardado');
    const second = service.success('Orden guardado');

    expect(second).toBe(first);
    expect(uiToastSpy.show).toHaveBeenCalledTimes(1);
    expect(service.toasts().map(toast => toast.message)).toEqual(['Orden guardado']);
  });

  it('keeps at most two toasts, dropping the oldest (K-04)', () => {
    service.info('Primero');
    service.info('Segundo');
    service.info('Tercero');

    expect(uiToastSpy.dismiss).toHaveBeenCalledWith('toast-1');
    expect(service.toasts().map(toast => toast.message)).toEqual(['Segundo', 'Tercero']);
  });

  it('shows the message again after it was dismissed', () => {
    const first = service.success('Orden guardado');
    service.dismiss(first);
    const second = service.success('Orden guardado');

    expect(second).not.toBe(first);
    expect(service.toasts()).toHaveLength(1);
  });
});
