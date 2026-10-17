import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { AttendanceSettingsStore } from '../../../data-access/attendance/attendance-settings.store';
import {
  AttendanceAlertLevel,
  AttendanceClass,
  AttendanceClassDetail,
  AttendanceLive,
  AttendanceNetworkZone,
  AttendanceStatus,
} from '../../../data-access/attendance/attendance.models';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';
import { AttendanceQrPageComponent } from './attendance-qr-page.component';

const statuses: AttendanceStatus[] = [
  {
    id: 'present',
    code: 'PRESENT',
    name: 'Presente',
    letter: 'P',
    color: 'GREEN',
    value: 1,
    systemDefined: true,
    active: true,
    sortOrder: 0,
  },
  {
    id: 'absent',
    code: 'ABSENT',
    name: 'Ausente',
    letter: 'A',
    color: 'RED',
    value: 0,
    systemDefined: true,
    active: true,
    sortOrder: 1,
  },
];

function detail(status: 'OPEN' | 'CLOSED'): AttendanceClassDetail {
  return {
    id: 'class-1',
    courseCohortId: 'cohort-1',
    classDate: '2026-10-15',
    method: 'QR',
    status,
    students: [
      { studentId: 's1', fullName: 'Ana Lopez' },
      { studentId: 's2', fullName: 'Bruno Diaz' },
    ],
  };
}

function live(overrides: Partial<AttendanceLive> = {}): AttendanceLive {
  return {
    present: 1,
    total: 2,
    classStatus: 'OPEN',
    records: [{ studentId: 's1', statusId: 'present' }],
    alerts: [
      {
        id: 'alert-1',
        type: 'EXTERNAL_NETWORK',
        level: 'LOW',
        networkZone: 'EXTERNAL',
        studentId: 's1',
        createdDatetime: '2026-10-15T12:00:00Z',
      },
    ],
    hiddenAlertsCount: 2,
    ...overrides,
  };
}

describe('AttendanceQrPageComponent', () => {
  let fixture: ComponentFixture<AttendanceQrPageComponent>;

  const liveCall =
    vi.fn<
      (
        classId: string,
        level?: AttendanceAlertLevel,
        network?: AttendanceNetworkZone,
      ) => Observable<AttendanceLive>
    >();
  const resolveAlert = vi.fn<(...args: unknown[]) => Observable<void>>(() => of(undefined));
  const closeClass = vi.fn<(id: string) => Observable<AttendanceClass>>();
  const qrToken = vi.fn(() => of({ token: 'abcd', expiresInSeconds: 4 }));
  const saveRecords = vi.fn((classId: string, records: unknown[]) => {
    void classId;
    void records;
    return of(detail('OPEN'));
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function button(label: string): HTMLElement {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button button'),
    ).find(element => element.textContent?.includes(label))!;
  }

  function create(status: 'OPEN' | 'CLOSED' = 'OPEN'): void {
    TestBed.configureTestingModule({
      imports: [AttendanceQrPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: AttendanceSettingsStore,
          useValue: {
            settings: signal(undefined),
            statuses: signal(statuses),
            activeStatuses: signal(statuses),
          },
        },
        {
          provide: AttendanceService,
          useValue: {
            classDetail: () => ({
              value: signal(detail(status)),
              isLoading: signal(false),
              error: signal(undefined),
              reload: vi.fn(),
            }),
            live: liveCall,
            resolveAlert,
            closeClass,
            reopenClass: vi.fn(),
            saveRecords,
            qrToken,
          },
        },
      ],
    });
    TestBed.inject(CohortContextFacade).setMembership({
      courseCohortId: 'cohort-1',
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });
    fixture = TestBed.createComponent(AttendanceQrPageComponent);
    fixture.componentRef.setInput('classId', 'class-1');
    fixture.detectChanges();
  }

  /** Moves the fake clock and lets the pending promises settle. */
  async function advance(milliseconds: number): Promise<void> {
    await vi.advanceTimersByTimeAsync(milliseconds);
    fixture.detectChanges();
  }

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  beforeEach(() => {
    vi.useFakeTimers();
    liveCall.mockReset().mockReturnValue(of(live()));
    resolveAlert.mockClear();
    saveRecords.mockClear();
    closeClass.mockReset();
  });

  it('polls the live state every 3 seconds while the class is open', async () => {
    create();
    await advance(0);
    expect(liveCall).toHaveBeenCalledTimes(1);

    await advance(3000);
    await advance(3000);

    expect(liveCall).toHaveBeenCalledTimes(3);
  });

  it('reads a class that is closed once instead of polling it', async () => {
    liveCall.mockReturnValue(of(live({ classStatus: 'CLOSED' })));
    create('CLOSED');

    await advance(10_000);

    expect(liveCall).toHaveBeenCalledTimes(1);
  });

  it('stops polling once the server reports the class closed', async () => {
    liveCall.mockReturnValue(of(live({ classStatus: 'CLOSED' })));
    create();
    await advance(0);
    fixture.detectChanges();

    await advance(10_000);

    // The poll that learned the class is closed, plus the one read that replaces polling.
    expect(liveCall).toHaveBeenCalledTimes(2);
    expect(text()).toContain('Cerrada');
  });

  it('shows the counters, the alert with its student and the hidden alerts note', async () => {
    create();
    await advance(0);
    fixture.detectChanges();

    expect(text()).toContain('Presentes');
    expect(text()).toContain('Red externa');
    expect(text()).toContain('Ana Lopez');
    expect(text()).toContain('Hay 2 alertas ocultas por tu configuración. Se siguen registrando.');
    expect(text()).toContain('En vivo');
  });

  it('asks for the filtered alerts when a filter is chosen', async () => {
    create();
    await advance(0);

    (
      fixture.componentInstance as unknown as { levelFilter: WritableSignal<string> }
    ).levelFilter.set('HIGH');
    fixture.detectChanges();
    await advance(0);

    expect(liveCall.mock.lastCall).toEqual(['class-1', 'HIGH', undefined]);
  });

  it('reviews an alert and takes it off the list', async () => {
    create();
    await advance(0);
    fixture.detectChanges();

    button('Confirmar presente').click();
    fixture.detectChanges();

    expect(resolveAlert).toHaveBeenCalledWith('class-1', 'alert-1', 'CONFIRM_PRESENT', undefined);
    expect(text()).not.toContain('Red externa');
  });

  it('shows the students as a table with their status icon and their alerts', async () => {
    create();
    await advance(0);
    fixture.detectChanges();
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('section.roster tbody tr');

    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Ana Lopez');
    expect(rows[0].querySelector('app-attendance-status-chip')?.textContent).toContain('P');
    expect(rows[0].textContent).toContain('Red externa');
    expect(rows[1].textContent).toContain('Sin marcar');
  });

  it('saves the status chosen with the keys in the table', async () => {
    create();
    await advance(0);
    fixture.detectChanges();
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
      'section.roster .status-btn',
    );

    buttons[1].click();
    fixture.detectChanges();
    buttons[1].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();

    expect(saveRecords).toHaveBeenCalledWith('class-1', [{ studentId: 's2', statusId: 'absent' }]);
  });

  it('tells the students to use the wifi of the university on the projector view', async () => {
    create();
    await advance(0);
    (fixture.componentInstance as unknown as { activeTab: WritableSignal<string> }).activeTab.set(
      'projector',
    );
    fixture.detectChanges();

    expect(text()).toContain('usá el wifi de la facultad');
  });

  it('does not show names or alerts on the projector view', async () => {
    create();
    await advance(0);
    (fixture.componentInstance as unknown as { activeTab: WritableSignal<string> }).activeTab.set(
      'projector',
    );
    fixture.detectChanges();

    expect(text()).not.toContain('Ana Lopez');
    expect(text()).not.toContain('Red externa');
    expect(text()).toContain('presentes');
  });
});
