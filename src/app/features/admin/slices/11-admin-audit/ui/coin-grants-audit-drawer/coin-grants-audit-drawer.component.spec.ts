import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import type { CoinGrantEntryDto } from '../../data-access/coin-grants-audit.models';
import { CoinGrantsAuditDrawerComponent } from './coin-grants-audit-drawer.component';

const entry = (overrides: Partial<CoinGrantEntryDto> = {}): CoinGrantEntryDto => ({
  ledgerEntryId: 'e1',
  grantId: 'g1',
  courseId: 'c1',
  studentId: 's1',
  operation: 'CREDIT',
  amount: 50,
  concept: 'CLASS_PARTICIPATION',
  conceptLabel: 'Participación en clase',
  reason: null,
  requestedBy: 'p1',
  requestedByRole: 'PROFESSOR',
  createdDatetime: '2026-11-07T14:00:00Z',
  voided: false,
  voidedDatetime: null,
  voidedBy: null,
  ...overrides,
});

/** The drawer through its protected API. */
interface DrawerApi {
  reason(): string;
  context(): { label: string; value: unknown }[];
}

describe('CoinGrantsAuditDrawerComponent', () => {
  let fixture: ComponentFixture<CoinGrantsAuditDrawerComponent>;
  const api = (): DrawerApi => fixture.componentInstance as unknown as DrawerApi;
  const body = (): string => document.body.textContent ?? '';

  async function render(value: CoinGrantEntryDto): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [CoinGrantsAuditDrawerComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(CoinGrantsAuditDrawerComponent);
    fixture.componentRef.setInput('entry', value);
    fixture.componentRef.setInput(
      'names',
      new Map([
        ['s1', 'Pérez, Ana'],
        ['p1', 'Docente, Luis'],
        ['a1', 'Admin, Eva'],
      ]),
    );
    fixture.componentRef.setInput('courseName', 'Programación IV');
    await fixture.whenStable();
  }

  afterEach(() => fixture?.destroy());

  it('reads the concept as the reason, and the written text with "Otro motivo"', async () => {
    await render(entry());
    expect(api().reason()).toBe('Participación en clase');
    fixture.componentRef.setInput(
      'entry',
      entry({ concept: 'OTHER', conceptLabel: 'Otro motivo', reason: '  Premio especial ' }),
    );
    expect(api().reason()).toBe('Premio especial');
  });

  it('names who made it, with their role, the student and the course', async () => {
    await render(entry());
    const values = api()
      .context()
      .map(item => item.value);
    expect(values).toContain('Docente, Luis (admin.backoffice.audit.coinGrants.roles.PROFESSOR)');
    expect(values).toContain('Pérez, Ana');
    expect(values).toContain('Programación IV');
    expect(values).toContain('+50');
  });

  it('offers "Anular" turned off, and says why', async () => {
    await render(entry());
    const button = [...document.body.querySelectorAll('generic-button')].find(element =>
      element.textContent?.includes('admin.backoffice.audit.coinGrants.detail.void'),
    );
    expect(button?.querySelector('button')?.disabled).toBe(true);
    expect(body()).toContain('admin.backoffice.audit.coinGrants.detail.voidUnavailable');
  });

  it('marks a voided entry and says when and who, without the button', async () => {
    await render(entry({ voided: true, voidedDatetime: '2026-11-08T10:00:00Z', voidedBy: 'a1' }));
    expect(body()).toContain('admin.backoffice.audit.coinGrants.status.voided');
    expect(body()).toContain('admin.backoffice.audit.coinGrants.detail.voidedOn');
    expect(body()).not.toContain('admin.backoffice.audit.coinGrants.detail.voidUnavailable');
  });
});
