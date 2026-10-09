import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { ActiveSession } from '../../data-access/active-sessions.models';
import { ActiveSessionsService } from '../../data-access/active-sessions.service';
import { ActiveSessionsPageComponent } from './active-sessions-page.component';

const sessions: ActiveSession[] = [
  {
    id: 'sid-current',
    device: 'Windows',
    browser: 'Chrome',
    ipAddress: '192.0.2.10',
    country: 'AR',
    city: 'Rosario',
    startedAt: '2026-10-06T12:00:00Z',
    lastUsedAt: '2026-10-06T12:30:00Z',
    current: true,
  },
  {
    id: 'sid-phone',
    device: 'Android',
    browser: 'Chrome',
    ipAddress: '192.0.2.20',
    country: 'AR',
    city: 'Córdoba',
    startedAt: '2026-10-06T11:00:00Z',
    lastUsedAt: '2026-10-06T12:15:00Z',
    current: false,
  },
];

describe('ActiveSessionsPageComponent', () => {
  let fixture: ComponentFixture<ActiveSessionsPageComponent>;
  let host: HTMLElement;
  let closeSession: ReturnType<typeof vi.fn>;
  let closeOtherSessions: ReturnType<typeof vi.fn>;
  let reload: ReturnType<typeof vi.fn>;
  let isLoading: ReturnType<typeof signal<boolean>>;

  beforeEach(() => {
    closeSession = vi.fn((): Observable<void> => of(undefined));
    closeOtherSessions = vi.fn((): Observable<void> => of(undefined));
    reload = vi.fn();
    isLoading = signal(false);

    TestBed.configureTestingModule({
      imports: [ActiveSessionsPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: ActiveSessionsService,
          useValue: {
            activeSessionsResource: (): object => ({
              value: signal(sessions),
              isLoading,
              hasValue: (): boolean => true,
              error: signal(null),
              reload,
            }),
            closeSession,
            closeOtherSessions,
          },
        },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn() },
        },
      ],
    });

    fixture = TestBed.createComponent(ActiveSessionsPageComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  it('identifies the current session and gives remote sessions accessible close labels', () => {
    expect(host.textContent).toContain('Sesión actual');
    expect(
      Array.from(host.querySelectorAll('button')).some(button =>
        button.textContent?.includes('Cerrar Android · Chrome'),
      ),
    ).toBe(true);
    expect(
      Array.from(host.querySelectorAll('button')).some(button =>
        button.textContent?.includes('Cerrar Windows · Chrome'),
      ),
    ).toBe(false);
  });

  it('keeps the current sessions visible while reloading', () => {
    isLoading.set(true);
    fixture.detectChanges();

    expect(host.textContent).toContain('Android · Chrome');
    expect(host.querySelector('.loading')).toBeNull();
  });

  it('shows no data for epoch dates', () => {
    const component = fixture.componentInstance as unknown as {
      formatDateTime(value: string): string;
    };

    expect(component.formatDateTime('1970-01-01T00:00:00Z')).toBe('Sin datos');
  });

  it('confirms and closes one remote session', () => {
    const closeButton = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      button => button.textContent?.includes('Cerrar Android · Chrome'),
    );
    closeButton?.click();
    fixture.detectChanges();

    const dialog = host.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Android · Chrome');
    Array.from(dialog?.querySelectorAll('button') ?? [])
      .find(button => button.textContent?.trim() === 'Confirmar')
      ?.click();
    fixture.detectChanges();

    expect(closeSession).toHaveBeenCalledWith('sid-phone');
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
