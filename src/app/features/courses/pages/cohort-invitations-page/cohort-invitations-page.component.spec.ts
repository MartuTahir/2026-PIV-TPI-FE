import { By } from '@angular/platform-browser';
import { HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal, WritableSignal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { BLOB_SAVER } from '../../data-access/blob-saver';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  InvitationRosterPageResponse,
  InvitationStatus,
  InvitationSummary,
  ResendInvitationsResponse,
  SendInvitationsResponse,
} from '../../data-access/cohort-invitations.models';
import { CoursesService } from '../../data-access/courses.service';
import { CohortInvitationsPageComponent } from './cohort-invitations-page.component';

class CoursesServiceStub {
  readonly rosterValue: WritableSignal<InvitationRosterPageResponse | undefined> =
    signal(undefined);
  readonly rosterLoading = signal(false);
  readonly rosterError = signal<unknown>(undefined);
  readonly summaryValue: WritableSignal<InvitationSummary | undefined> = signal(undefined);
  readonly summaryLoading = signal(false);
  readonly summaryError = signal<unknown>(undefined);

  reloadCalls = 0;
  sendCalls = 0;
  sendResult: Observable<SendInvitationsResponse> = of({ invited: 3 });
  resendCalls: string[][] = [];
  resendResult: Observable<ResendInvitationsResponse> = of({ resent: 1, rejected: [] });
  exportCalls = 0;
  exportResult: Observable<Blob> = of(new Blob(['csv']));

  requestFns: {
    cohortId?: () => string | null | undefined;
    search?: () => string;
    page?: () => number;
    size?: () => number;
    status?: () => InvitationStatus | 'ALL' | null | undefined;
  } = {};

  getCohortInvitationRosterResource(
    cohortId: () => string | null | undefined,
    search: () => string,
    page: () => number,
    size: () => number,
    status: () => InvitationStatus | 'ALL' | null | undefined,
  ): HttpResourceRef<InvitationRosterPageResponse | undefined> {
    this.requestFns = { cohortId, search, page, size, status };
    return {
      value: this.rosterValue,
      isLoading: this.rosterLoading,
      error: this.rosterError,
      reload: () => {
        this.reloadCalls += 1;
        return true;
      },
    } as unknown as HttpResourceRef<InvitationRosterPageResponse | undefined>;
  }

  getInvitationSummaryResource(): HttpResourceRef<InvitationSummary | undefined> {
    return {
      value: this.summaryValue,
      isLoading: this.summaryLoading,
      error: this.summaryError,
      reload: () => true,
    } as unknown as HttpResourceRef<InvitationSummary | undefined>;
  }

  sendPendingInvitations(): Observable<SendInvitationsResponse> {
    this.sendCalls += 1;
    return this.sendResult;
  }

  resendInvitations(_cohortId: string, ids: string[]): Observable<ResendInvitationsResponse> {
    this.resendCalls.push(ids);
    return this.resendResult;
  }

  exportInvitationReportCsv(): Observable<Blob> {
    this.exportCalls += 1;
    return this.exportResult;
  }
}

function summary(): InvitationSummary {
  return {
    total: 3,
    counts: { SENT: 1, FAILED: 1, REGISTERED: 1 },
    expiredCount: 1,
    registrationAlertDays: 7,
    unfinishedAfterAlertDays: 2,
  };
}

function roster(): InvitationRosterPageResponse {
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60_000).toISOString();
  return {
    content: [
      {
        id: 'entry-1',
        studentNumber: '11999',
        firstName: 'Ana',
        lastName: 'Pérez',
        institutionalEmail: 'ana@frc.utn.edu.ar',
        invitationStatus: 'SENT',
        invitationKind: 'NEW',
        lastSentAt: fiveMinutesAgo,
        sendAttempts: 1,
      },
      {
        id: 'entry-2',
        studentNumber: '11998',
        institutionalEmail: 'bruno@frc.utn.edu.ar',
        invitationStatus: 'FAILED',
        invitationKind: 'EXISTING',
        lastSentAt: new Date(Date.now() - 86_400_000).toISOString(),
        bounceReason: 'Buzón inexistente',
        sendAttempts: 2,
      },
      {
        id: 'entry-3',
        institutionalEmail: 'carla@frc.utn.edu.ar',
        invitationStatus: 'REGISTERED',
        invitationKind: 'RESUME',
        registeredAt: new Date().toISOString(),
      },
    ],
    page: 0,
    size: 20,
    totalElements: 3,
    totalPages: 1,
  };
}

describe('CohortInvitationsPageComponent', () => {
  let service: CoursesServiceStub;
  let savedBlobs: { blob: Blob; filename: string }[];

  interface SetupResult {
    fixture: ComponentFixture<CohortInvitationsPageComponent>;
    host: HTMLElement;
    component: CohortInvitationsPageComponent;
  }

  function setup(canWrite = true, courseBaseName?: string): SetupResult {
    service = new CoursesServiceStub();
    savedBlobs = [];
    TestBed.configureTestingModule({
      imports: [CohortInvitationsPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: CoursesService, useValue: service },
        {
          provide: CohortContextFacade,
          useValue: {
            cohort: signal(courseBaseName ? { id: 'cohort-1', courseBaseName } : null),
            canWrite: signal(canWrite),
          },
        },
        {
          provide: BLOB_SAVER,
          useValue: (blob: Blob, filename: string): number => savedBlobs.push({ blob, filename }),
        },
      ],
    });

    const fixture = TestBed.createComponent(CohortInvitationsPageComponent);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();

    return {
      fixture,
      host: fixture.nativeElement as HTMLElement,
      component: fixture.componentInstance,
    };
  }

  function buttonByText(host: HTMLElement, text: string): HTMLButtonElement | undefined {
    return Array.from(host.querySelectorAll('button')).find(button =>
      button.textContent?.includes(text),
    );
  }

  it('renders the summary counters and the status of every row', () => {
    const { fixture, host } = setup();
    service.summaryValue.set(summary());
    service.rosterValue.set(roster());
    fixture.detectChanges();

    expect(host.textContent).toContain('Enviada');
    expect(host.textContent).toContain('No entregada');
    expect(host.textContent).toContain('Registrada');
    expect(host.textContent).toContain('Ana Pérez');
    expect(host.textContent).toContain('2 sin completar después de 7 días');
    expect(host.textContent).toContain('3 personas en el padrón');
  });

  it('shows "sin confirmación de envío" for a queue older than 15 minutes', () => {
    const { fixture, host } = setup();
    service.rosterValue.set({
      content: [
        {
          id: 'entry-queued',
          institutionalEmail: 'ana@frc.utn.edu.ar',
          invitationStatus: 'QUEUED',
          invitedAt: new Date(Date.now() - 20 * 60_000).toISOString(),
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    fixture.detectChanges();

    expect(host.textContent).toContain('Sin confirmación de envío');
  });

  it('ages the "sent ago" labels while the page stays open', () => {
    vi.useFakeTimers();
    try {
      const { fixture, host } = setup();
      service.rosterValue.set({
        content: [
          {
            id: 'entry-queued',
            institutionalEmail: 'ana@frc.utn.edu.ar',
            invitationStatus: 'QUEUED',
            invitedAt: new Date(Date.now() - 10 * 60_000).toISOString(),
          },
        ],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
      });
      fixture.detectChanges();
      expect(host.textContent).not.toContain('Sin confirmación de envío');

      vi.advanceTimersByTime(8 * 60_000);
      fixture.detectChanges();

      expect(host.textContent).toContain('Sin confirmación de envío');
    } finally {
      vi.useRealTimers();
    }
  });

  it('waits for typing to pause before querying the roster', () => {
    vi.useFakeTimers();
    try {
      const { fixture } = setup();
      const page = fixture.componentInstance;

      page.onSearchChange('an');
      page.onSearchChange('ana');
      fixture.detectChanges();
      expect(service.requestFns.search?.()).toBe('');

      vi.advanceTimersByTime(300);
      fixture.detectChanges();
      expect(service.requestFns.search?.()).toBe('ana');
    } finally {
      vi.useRealTimers();
    }
  });

  it('feeds the status filter into the roster resource and resets the page', () => {
    const { fixture, component } = setup();

    component.onStatusChange('FAILED');
    fixture.detectChanges();

    expect(service.requestFns.status?.()).toBe('FAILED');
    expect(service.requestFns.page?.()).toBe(0);
  });

  it('resends the link of one resendable entry', () => {
    const { fixture, host } = setup();
    service.rosterValue.set(roster());
    fixture.detectChanges();

    const resendButtons = Array.from(host.querySelectorAll('button')).filter(button =>
      button.textContent?.includes('Reenviar'),
    );
    expect(resendButtons.length).toBe(2);
    resendButtons[0].click();
    fixture.detectChanges();

    expect(service.resendCalls).toEqual([['entry-1']]);
    expect(host.textContent).toContain('Se generó y envió un link nuevo');
    expect(service.reloadCalls).toBeGreaterThan(0);
  });

  it('hides the resend action for entries the backend would reject', () => {
    const { fixture, host } = setup();
    service.rosterValue.set({
      content: [
        {
          id: 'entry-registered',
          institutionalEmail: 'carla@frc.utn.edu.ar',
          invitationStatus: 'REGISTERED',
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    fixture.detectChanges();

    expect(buttonByText(host, 'Reenviar')).toBeUndefined();
  });

  it('confirms the bulk send and reports how many invitations were requested', () => {
    const { fixture, host } = setup();

    buttonByText(host, 'Enviar a no invitados')?.click();
    fixture.detectChanges();
    expect(host.querySelector('[role="dialog"]')).not.toBeNull();

    buttonByText(host, 'Confirmar envío')?.click();
    fixture.detectChanges();

    expect(service.sendCalls).toBe(1);
    expect(host.textContent).toContain('Se pidieron 3 invitaciones');
  });

  it('exports the not-delivered CSV through the blob saver, named by course and day', () => {
    const { fixture, host } = setup(true, 'Programación IV');

    buttonByText(host, 'Exportar no entregadas')?.click();
    fixture.detectChanges();

    expect(service.exportCalls).toBe(1);
    expect(savedBlobs.length).toBe(1);
    expect(savedBlobs[0].filename).toMatch(
      /^invitaciones-no-entregadas-programacion-iv-\d{4}-\d{2}-\d{2}\.csv$/,
    );
    expect(savedBlobs[0].filename).not.toContain('cohort-1');
  });

  it('names the export by day alone when the course name is not known', () => {
    const { fixture, host } = setup();

    buttonByText(host, 'Exportar no entregadas')?.click();
    fixture.detectChanges();

    expect(savedBlobs[0].filename).toMatch(/^invitaciones-no-entregadas-\d{4}-\d{2}-\d{2}\.csv$/);
  });

  it('hides the write actions for a read-only professor', () => {
    const { fixture, host } = setup(false);
    service.rosterValue.set(roster());
    fixture.detectChanges();

    expect(buttonByText(host, 'Enviar a no invitados')).toBeUndefined();
    expect(buttonByText(host, 'Reenviar')).toBeUndefined();
    expect(buttonByText(host, 'Exportar no entregadas')).toBeDefined();
  });

  it('shows the failure and a retry action when the roster fails', () => {
    const { fixture, host } = setup();
    const problem: ProblemDetails = {
      type: 'https://tpi.utn.edu.ar/errors/route-not-found',
      title: 'route-not-found',
      status: 404,
      detail: 'El curso no existe',
      instance: '',
      requestId: 'req-1',
    };
    service.rosterError.set(new ApiError(problem, 'route-not-found'));
    fixture.detectChanges();

    expect(host.textContent).toContain('No encontramos lo que buscabas.');
    buttonByText(host, 'Reintentar')?.click();
    expect(service.reloadCalls).toBeGreaterThan(0);
  });

  it('reports a failed bulk send without crashing', () => {
    const { fixture, host } = setup();
    service.sendResult = throwError(() => new Error('boom'));

    buttonByText(host, 'Enviar a no invitados')?.click();
    fixture.detectChanges();
    buttonByText(host, 'Confirmar envío')?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('No pudimos enviar las invitaciones');
  });

  it('reports a resend rejected by the backend', () => {
    const { fixture, host } = setup();
    service.rosterValue.set(roster());
    service.resendResult = of({
      resent: 0,
      rejected: [{ rosterEntryId: 'entry-1', reason: 'La fila no admite reenvío' }],
    });
    fixture.detectChanges();

    const resendButton = Array.from(host.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Reenviar'),
    );
    resendButton?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('La fila no admite reenvío');
  });

  it('keeps the page size and cohort id wiring of the resource', () => {
    setup();

    expect(service.requestFns.cohortId?.()).toBe('cohort-1');
    expect(service.requestFns.size?.()).toBe(20);
    expect(service.requestFns.status?.()).toBe('ALL');
  });

  it('keeps the export available while the CSV is being built', () => {
    const { host } = setup();
    expect(vi.isMockFunction(service.exportInvitationReportCsv)).toBe(false);
    expect(buttonByText(host, 'Exportar no entregadas')?.disabled).toBe(false);
  });

  it('renders generic-pagination when totalPages > 1 and updates page on change', () => {
    const { fixture, host, component } = setup();
    service.rosterValue.set({
      ...roster(),
      totalPages: 3,
      totalElements: 50,
    });
    fixture.detectChanges();

    const pagination = host.querySelector('generic-pagination');
    expect(pagination).not.toBeNull();

    const paginationDebug = fixture.debugElement.query(By.css('generic-pagination'));
    expect(paginationDebug).not.toBeNull();

    paginationDebug.triggerEventHandler('pageChange', 1);
    fixture.detectChanges();

    expect(component.page()).toBe(1);
    expect(service.requestFns.page?.()).toBe(1);
  });

  it('renders generic-search-field with showLabel and custom clearLabel', () => {
    const { fixture } = setup();
    service.rosterValue.set(roster());
    fixture.detectChanges();

    const searchFieldDebug = fixture.debugElement.query(By.css('generic-search-field'));
    expect(searchFieldDebug).not.toBeNull();

    const searchFieldInstance = searchFieldDebug.componentInstance as {
      showLabel(): boolean;
      clearLabel(): string;
      label(): string;
    };
    expect(searchFieldInstance.showLabel()).toBe(true);
    expect(searchFieldInstance.clearLabel()).toBe('Limpiar búsqueda');
    expect(searchFieldInstance.label()).toBe('Buscar');
  });
});
