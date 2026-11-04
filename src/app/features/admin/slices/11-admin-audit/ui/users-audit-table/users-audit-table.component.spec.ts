import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { UserAuditEntry } from '../../data-access/users-audit.models';
import { UsersAuditTableComponent } from './users-audit-table.component';

const ADMIN = '0b6f6a1e-6d1c-4c52-9a52-6f2f7f4d1c11';
const STUDENT = '22222222-2222-4222-8222-222222222222';

const ROLE_CHANGE: UserAuditEntry = {
  rowId: `USER:${STUDENT}:7`,
  entityType: 'USER',
  entityId: STUDENT,
  version: 7,
  changedAt: '2026-10-27T15:00:00Z',
  actorUser: ADMIN,
  actorService: null,
  snapshot: { first_names: 'Beto', last_names: 'Gómez', role: 'PROFESSOR' },
  current: false,
  changedFields: ['role'],
};

describe('UsersAuditTableComponent', () => {
  let fixture: ComponentFixture<UsersAuditTableComponent>;

  const render = (entries: UserAuditEntry[], names = new Map<string, string>()): HTMLElement => {
    fixture.componentRef.setInput('entries', entries);
    fixture.componentRef.setInput('names', names);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n(), provideSystemSettingsTesting()],
    });
    fixture = TestBed.createComponent(UsersAuditTableComponent);
  });

  it('roleChange_readsWhoDidWhatToWhomWithoutAnyId', () => {
    // GIVEN / WHEN
    const element = render([ROLE_CHANGE], new Map([[ADMIN, 'Ana Pérez']]));

    // THEN
    const row = fixture.componentInstance.rows()[0];
    expect(row).toEqual(
      expect.objectContaining({
        rowId: ROLE_CHANGE.rowId,
        changedAt: ROLE_CHANGE.changedAt,
        changedAtLabel: '27/10/2026 12:00',
        actor: 'Ana Pérez',
        action: 'Actualización de rol',
        kind: 'Cuentas',
        subject: 'Beto Gómez',
      }),
    );
    expect(element.textContent).not.toContain(ADMIN);
    expect(element.textContent).not.toContain(STUDENT);
  });

  it('serviceActor_isNamedByItsServiceAndMissingActorSaysSo', () => {
    // GIVEN
    const byService = { ...ROLE_CHANGE, actorUser: null, actorService: 'accounting-service' };
    const byNobody = { ...ROLE_CHANGE, rowId: 'other', actorUser: null };

    // WHEN
    render([byService, byNobody]);

    // THEN
    const rows = fixture.componentInstance.rows();
    const service = rows[0];
    const nobody = rows[1];
    expect(service['actor']).toBe('Servicio: accounting-service');
    expect(nobody['actor']).toBe('Responsable no identificado');
  });

  it('settingsRow_isNamedByItsArea', () => {
    // GIVEN the single settings row has no name of its own
    const settings: UserAuditEntry = {
      ...ROLE_CHANGE,
      entityType: 'PLATFORM_SETTINGS',
      snapshot: { git_link_required: true },
      changedFields: ['git_link_required'],
    };

    // WHEN
    render([settings]);

    // THEN
    const row = fixture.componentInstance.rows()[0];
    expect(row['subject']).toBe('Ajustes de la plataforma');
  });

  it('detailButton_emitsTheRowOfItsEntryWithAnAccessibleName', () => {
    // GIVEN
    const requested: string[] = [];
    fixture.componentInstance.detailRequested.subscribe((id: string) => requested.push(id));
    const element = render([ROLE_CHANGE]);

    // WHEN
    const button = element.querySelector<HTMLButtonElement>('button.view-detail');
    button?.click();

    // THEN
    expect(button?.getAttribute('aria-label')).toBe('Ver detalles de Beto Gómez');
    expect(requested).toEqual([ROLE_CHANGE.rowId]);
  });

  it('noColumn_isSortable_sinceTheTableHoldsOnlyOneServerPage', () => {
    // GIVEN / WHEN
    const element = render([ROLE_CHANGE]);

    // THEN
    const sortable = fixture.componentInstance
      .columns()
      .map(column => [column.key, !!column.sortable]);
    expect(sortable).toEqual([
      ['changedAt', false],
      ['actor', false],
      ['action', false],
      ['kind', false],
      ['subject', false],
      ['actions', false],
    ]);
    expect(element.querySelectorAll('thead th button').length).toBe(0);
    expect(element.querySelectorAll('thead th[aria-sort]').length).toBe(0);
  });

  it('cardsView_showsOneCardPerEntryWithItsDetailButton', () => {
    // GIVEN
    const requested: string[] = [];
    fixture.componentInstance.detailRequested.subscribe((id: string) => requested.push(id));
    fixture.componentRef.setInput('view', 'cards');

    // WHEN
    const element = render([ROLE_CHANGE, { ...ROLE_CHANGE, rowId: 'other' }]);

    // THEN
    expect(element.querySelectorAll('li.audit-card')).toHaveLength(2);
    expect(element.querySelector('generic-table')).toBeNull();
    element.querySelector<HTMLButtonElement>('li.audit-card button')?.click();
    expect(requested).toEqual([ROLE_CHANGE.rowId]);
  });

  it('actionsColumn_isPinnedToTheEndSoTheDetailStaysInReachOnNarrowScreens', () => {
    // GIVEN / WHEN
    render([ROLE_CHANGE]);

    // THEN
    expect(fixture.componentInstance.columns().at(-1)).toEqual({
      key: 'actions',
      header: 'Acciones',
      align: 'right',
      sticky: 'end',
      width: '8rem',
    });
  });

  it('statusChangeAndCreation_sayTheResultingStateWhenItIsRecorded', () => {
    // GIVEN an invitation revoked and another one sent
    const revoked: UserAuditEntry = {
      ...ROLE_CHANGE,
      rowId: 'revoked',
      entityType: 'STAFF_INVITATION',
      snapshot: { email: 'a@utn.edu.ar', state: 'REVOKED' },
      changedFields: ['state', 'revoked_at'],
    };
    const sent: UserAuditEntry = {
      ...revoked,
      rowId: 'sent',
      snapshot: { email: 'b@utn.edu.ar', state: 'ISSUED' },
      changedFields: null,
    };

    // WHEN
    render([revoked, sent]);

    // THEN
    const rows = fixture.componentInstance.rows();
    expect(rows[0]['action']).toBe('Actualización de estado: Revocada');
    expect(rows[1]['action']).toBe('Creación: Enviada');
    expect(rows[0]['kind']).toBe('Invitaciones de personal');
  });

  it('noEntries_saysThereIsNoActivity', () => {
    // GIVEN / WHEN
    const element = render([]);

    // THEN
    expect(element.textContent).toContain('Sin movimientos');
  });
});
