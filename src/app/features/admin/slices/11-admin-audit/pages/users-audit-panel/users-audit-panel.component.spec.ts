import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { API } from '../../../../../../core/config/api.config';
import { provideSystemSettingsTesting } from '../../../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import { UserLookup, UserLookupService } from '../../../../data-access/user-lookup.service';
import { UsersAuditPanelComponent } from './users-audit-panel.component';

const ADMIN = '0b6f6a1e-6d1c-4c52-9a52-6f2f7f4d1c11';
const STUDENT = '22222222-2222-4222-8222-222222222222';

const ROLE_CHANGE_WIRE = {
  entity_type: 'USER',
  entity_id: STUDENT,
  version: 7,
  changed_at: '2026-10-27T15:00:00Z',
  actor_user: ADMIN,
  actor_service: null,
  snapshot: { first_names: 'Beto', last_names: 'Gómez', role: 'PROFESSOR' },
  current: false,
  changed_fields: ['role'],
};

describe('UsersAuditPanelComponent', () => {
  let fixture: ComponentFixture<UsersAuditPanelComponent>;
  let http: HttpTestingController;
  let lookup: {
    users: ReturnType<typeof signal<ReadonlyMap<string, UserLookup>>>;
    request: ReturnType<typeof vi.fn>;
  };

  /** Answers the open request for the users history and returns its parameters. */
  async function answer(
    body: Record<string, unknown> = { items: [ROLE_CHANGE_WIRE], total: 1 },
  ): Promise<URLSearchParams> {
    TestBed.tick();
    const request = http.expectOne(
      candidate => candidate.url === API.usersAdminAudit && !candidate.params.has('entity_id'),
    );
    request.flush(body);
    await TestBed.inject(ApplicationRef).whenStable();
    fixture.detectChanges();
    return new URLSearchParams(request.request.params.toString());
  }

  beforeEach(() => {
    lookup = { users: signal(new Map()), request: vi.fn() };
    TestBed.configureTestingModule({
      imports: [UsersAuditPanelComponent],
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideSpanishI18n(),
        provideSystemSettingsTesting(),
        {
          provide: UserLookupService,
          useValue: {
            ...lookup,
            unknown: signal(new Set()),
            failed: signal(new Set()),
            pending: signal(false),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UsersAuditPanelComponent);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('firstLoad_asksTheFirstPageOfTheLast7DaysOfEveryKind', async () => {
    // GIVEN / WHEN
    const params = await answer();

    // THEN
    expect(params.get('page')).toBe('0');
    expect(params.get('size')).toBe('10');
    expect(params.has('entity')).toBe(false);
    // From the start of the day a week ago up to the present: no upper bound
    const days = (Date.now() - Date.parse(params.get('from') ?? '')) / 86_400_000;
    expect(params.has('to')).toBe(false);
    expect(days).toBeGreaterThan(7);
    expect(days).toBeLessThan(8);
  });

  it('firstLoad_asksTheActorsByNameAndShowsTheRecord', async () => {
    // GIVEN / WHEN
    await answer();

    // THEN
    expect(lookup.request).toHaveBeenLastCalledWith([ADMIN]);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Beto Gómez');
    expect(text).toContain('Actualización de rol');
  });

  it('severalModulesChosen_asksOnlyThoseKindsFromTheFirstPage', async () => {
    // GIVEN
    await answer();
    fixture.componentInstance.goToPage(2);
    await answer();

    // WHEN
    fixture.componentInstance.setKinds(['USER', 'STAFF_INVITATION']);
    const params = await answer({ items: [], total: 0 });

    // THEN users-service filters the whole log by any of them
    expect(params.get('entity')).toBe('USER,STAFF_INVITATION');
    expect(params.get('page')).toBe('0');
  });

  it('modules_areOfferedInAMultiSelect', async () => {
    // GIVEN / WHEN
    await answer();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-multi-select-dropdown')).not.toBeNull();
    expect(fixture.componentInstance.kindOptions().map(option => option.label)).toContain(
      'Invitaciones de personal',
    );
  });

  it('dateRange_asksFromTheFirstDayToTheEndOfTheLastOne', async () => {
    // GIVEN
    await answer();

    // WHEN
    fixture.componentInstance.setPeriod('custom');
    fixture.componentInstance.customFrom.set('2026-10-20');
    fixture.componentInstance.customTo.set('2026-10-27');
    const params = await answer({ items: [], total: 0 });

    // THEN `to` is exclusive in users-service: the whole last day is included
    expect(params.get('from')).toBe(new Date('2026-10-20T00:00').toISOString());
    expect(params.get('to')).toBe(new Date('2026-10-28T00:00').toISOString());
    const dates = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-input input[type="date"]'),
    );
    expect(dates).toHaveLength(2);
  });

  it('invertedDateRange_asksNothingAndSaysWhy', async () => {
    // GIVEN
    await answer();

    // WHEN
    fixture.componentInstance.setPeriod('custom');
    fixture.componentInstance.customFrom.set('2026-10-27');
    fixture.componentInstance.customTo.set('2026-10-20');
    fixture.detectChanges();
    TestBed.tick();

    // THEN
    http.expectNone(candidate => candidate.url === API.usersAdminAudit);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'La fecha "desde" debe ser anterior a la fecha "hasta".',
    );
  });

  it('detailOpened_readsThePreviousStateOfThatRecord', async () => {
    // GIVEN
    await answer();

    // WHEN
    fixture.componentInstance.showDetail(`USER:${STUDENT}:7`);
    fixture.detectChanges();
    TestBed.tick();
    const previous = http.expectOne(candidate => candidate.params.get('entity_id') === STUDENT);
    previous.flush({
      items: [
        {
          ...ROLE_CHANGE_WIRE,
          version: 6,
          snapshot: { ...ROLE_CHANGE_WIRE.snapshot, role: 'STUDENT' },
        },
      ],
      total: 7,
    });
    await TestBed.inject(ApplicationRef).whenStable();
    fixture.detectChanges();

    // THEN the drawer compares the role against the state right before
    expect(previous.request.params.get('to')).toBe('2026-10-27T15:00:00Z');
    expect(fixture.componentInstance.previousStatus()).toBe('loaded');
    const drawer = document.body.querySelector('app-users-audit-drawer')?.textContent ?? '';
    expect(drawer).toContain('Alumno');
    expect(drawer).toContain('Profesor');
  });
});
