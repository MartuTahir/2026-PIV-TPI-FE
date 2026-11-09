import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { toStaffMovements, type BackendStaffMovement } from '../../data-access/staff-economy';
import {
  StaffMovementsTableComponent,
  type StaffMovementRow,
} from './staff-movements-table.component';

const coins = (
  id: string,
  over: Partial<NonNullable<BackendStaffMovement['coins']>>,
  requestedByRole: string | null = null,
): BackendStaffMovement => ({
  resource: 'COINS',
  studentId: 's1',
  coins: {
    id,
    amount: 150,
    balanceAfter: 1180,
    movementType: 'CHALLENGE_CREDIT',
    sourceReferenceId: 'ATTEMPT-1',
    description: 'internal 3cd62bbc',
    createdDatetime: '2026-10-08T21:47:00Z',
    reversionOfId: null,
    reversedByEntryId: null,
    ...over,
  },
  lives: null,
  item: null,
  requestedByRole,
});

const rows = (movements: BackendStaffMovement[]): StaffMovementRow[] =>
  toStaffMovements(movements).map(movement => ({
    ...movement,
    student: 'Pérez, J.',
    studentNumber: '45678',
    title: 'Desafío resuelto',
    sale: null,
  }));

describe('StaffMovementsTableComponent', () => {
  let fixture: ComponentFixture<StaffMovementsTableComponent>;

  async function render(movements: StaffMovementRow[]): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [StaffMovementsTableComponent],
      providers: [provideFakeI18n({ 'accounting.staffEconomy.legajo': 'Legajo {{ number }}' })],
    }).compileComponents();
    fixture = TestBed.createComponent(StaffMovementsTableComponent);
    fixture.componentRef.setInput('movements', movements);
    fixture.componentRef.setInput('challengeTitles', new Map([['attempt-1', 'Práctico 3']]));
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const moreButtons = (host: HTMLElement): HTMLButtonElement[] =>
    Array.from(host.querySelectorAll<HTMLButtonElement>('button.more'));

  async function open(host: HTMLElement, index: number): Promise<void> {
    moreButtons(host)[index].click();
    await fixture.whenStable();
  }

  it('shows who and what, with no action besides opening the detail', async () => {
    const host = await render(rows([coins('c1', {})]));
    const text = host.textContent ?? '';
    expect(text).toContain('Pérez, J.');
    expect(text).toContain('Legajo 45678');
    expect(text).toContain('+150');
    expect(host.querySelectorAll('tbody button').length).toBe(1);
    expect(moreButtons(host)[0].getAttribute('aria-expanded')).toBe('false');
  });

  it('puts a decorative avatar beside the name, and the legajo under it only when there is one', async () => {
    const [withNumber] = rows([coins('c1', {})]);
    const host = await render([withNumber, { ...withNumber, id: 'row-2', studentNumber: null }]);
    const cells = Array.from(host.querySelectorAll('.who'));
    expect(cells.length).toBe(2);
    for (const cell of cells) {
      expect(cell.querySelector('generic-avatar')?.getAttribute('aria-hidden')).toBe('true');
      expect(cell.querySelector('.student')?.textContent?.trim()).toBe('Pérez, J.');
    }
    expect(cells[0].querySelector('.file-number')?.textContent?.trim()).toBe('Legajo 45678');
    expect(cells[1].querySelector('.file-number')).toBeNull();
  });

  it('shows the chip and the title of a movement in one column', async () => {
    const host = await render(rows([coins('c1', {})]));
    const headers = Array.from(host.querySelectorAll('thead th')).map(
      th => th.textContent?.trim() ?? '',
    );
    expect(headers).toContain('accounting.staffEconomy.col.movement');
    expect(headers).not.toContain('accounting.staffEconomy.col.type');
    expect(headers).not.toContain('accounting.staffEconomy.col.detail');
    const cell = host.querySelector('.movement');
    expect(cell?.querySelector('generic-badge')?.textContent).toContain(
      'accounting.staffEconomy.chip.challenge',
    );
    expect(cell?.querySelector('.title')?.textContent).toContain('Desafío resuelto');
  });

  it('shows the coins balance after each transaction, and says when it has none', async () => {
    const itemRow: BackendStaffMovement = {
      resource: 'ITEMS',
      studentId: 's1',
      coins: null,
      lives: null,
      requestedByRole: null,
      item: {
        id: 'i1',
        itemInstanceId: 'x-1',
        itemName: 'Escudo',
        itemType: 'SHIELD',
        movementType: 'ACQUIRED',
        remainingUsesAfter: 1,
        maxCharges: 1,
        challengeId: null,
        orderId: 'o-9',
        createdDatetime: '2026-10-08T21:47:00Z',
      },
    };
    const host = await render(rows([coins('c1', {}), coins('c2', { balanceAfter: 0 }), itemRow]));
    const headers = Array.from(host.querySelectorAll('thead th')).map(
      th => th.textContent?.trim() ?? '',
    );
    expect(headers.indexOf('accounting.staffEconomy.col.balance')).toBe(
      headers.indexOf('accounting.staffEconomy.col.amount') + 1,
    );
    const balances = Array.from(host.querySelectorAll('tbody tr')).map(
      tr => tr.querySelector('.balance')?.textContent?.trim() ?? '',
    );
    expect(balances).toEqual(['1.180', '0', '—']);
    const none = host.querySelectorAll('tbody tr')[2];
    expect(none.querySelector('.balance')?.getAttribute('aria-hidden')).toBe('true');
    expect(none.querySelector('.balance + .tpi-sr-only')?.textContent).toContain(
      'accounting.staffEconomy.balanceNone',
    );
  });

  it('stacks the amounts of a row in two lines, the coins on top, whatever came first', async () => {
    const [debit] = toStaffMovements([
      coins('c1', { amount: -50, movementType: 'DIRECT_PURCHASE_DEBIT', sourceReferenceId: 'o-1' }),
    ]);
    const itemRow: BackendStaffMovement = {
      resource: 'ITEMS',
      studentId: 's1',
      coins: null,
      lives: null,
      requestedByRole: null,
      item: {
        id: 'i1',
        itemInstanceId: 'x-1',
        itemName: 'Escudo',
        itemType: 'SHIELD',
        movementType: 'ACQUIRED',
        remainingUsesAfter: 1,
        maxCharges: 1,
        challengeId: null,
        orderId: 'o-1',
        createdDatetime: '2026-10-08T21:47:00Z',
      },
    };
    // The item heads this row and the coins are its leg: the coins still go on top.
    const [joined, single] = rows([itemRow, coins('c2', {})]);
    const host = await render([
      { ...joined, id: 'row-1', legs: [debit] },
      { ...single, id: 'row-2' },
    ]);
    const lines = (id: string): string[] =>
      Array.from(host.querySelectorAll(`tr:has([id="more-${id}"]) .amount-line`)).map(
        line => line.textContent?.replace(/s+/g, ' ').trim() ?? '',
      );
    const joinedLines = lines('row-1');
    expect(joinedLines.length).toBe(2);
    expect(joinedLines[0]).toContain('−50');
    expect(joinedLines[1]).toContain('+1');
    const singleLines = lines('row-2');
    expect(singleLines.length).toBe(1);
    expect(singleLines[0]).toContain('+150');
  });

  it('shows the time of Argentina on a 24-hour clock, whatever the zone of the browser', async () => {
    const host = await render(rows([coins('c1', {})]));
    expect(host.querySelector('.date')?.textContent?.trim()).toBe('08/10/2026 18:47');
  });

  it('never shows an id or the free text of a movement that is not a reversal', async () => {
    const host = await render(rows([coins('c1', {})]));
    await open(host, 0);
    const text = host.textContent ?? '';
    expect(text).not.toContain('3cd62bbc');
    expect(text).not.toContain('ATTEMPT-1');
    expect(text).not.toContain('coins-c1');
  });

  it('opens one detail at a time, named by the button, with the challenge from Motor', async () => {
    const host = await render(rows([coins('c1', {}), coins('c2', {})]));
    const opened: (StaffMovementRow | null)[] = [];
    fixture.componentInstance.opened.subscribe(row => opened.push(row));

    await open(host, 0);
    expect(moreButtons(host)[0].getAttribute('aria-expanded')).toBe('true');
    const panel = moreButtons(host)[0].getAttribute('aria-controls') ?? '';
    expect(host.querySelector(`[id="${panel}"]`)?.textContent).toContain('Práctico 3');

    await open(host, 1);
    expect(moreButtons(host)[0].getAttribute('aria-expanded')).toBe('false');
    expect(opened.map(row => row?.id)).toEqual(['coins-c1', 'coins-c2']);
  });

  it('keeps the detail open when the same movements arrive again', async () => {
    const movements = rows([coins('c1', {}), coins('c2', {})]);
    const host = await render(movements);
    await open(host, 0);

    fixture.componentRef.setInput(
      'movements',
      movements.map(movement => ({ ...movement, title: 'Escudo ×2' })),
    );
    await fixture.whenStable();
    expect(moreButtons(host)[0].getAttribute('aria-expanded')).toBe('true');

    fixture.componentRef.setInput('movements', rows([coins('c3', {})]));
    await fixture.whenStable();
    expect(moreButtons(host)[0].getAttribute('aria-expanded')).toBe('false');
  });

  it('names the author of a manual adjustment, or their role when they are not in the course', async () => {
    const manual = (id: string): BackendStaffMovement => ({
      ...coins(id, { movementType: 'MANUAL_GRANT_CREDIT', description: 'Participación' }, 'ADMIN'),
      requestedBy: 'p-1',
    });
    const [named, unnamed] = rows([manual('m1'), manual('m2')]);
    const host = await render([{ ...named, requester: 'Docente, Ana' }, unnamed]);
    const detail = (index: number): string => {
      const panel = moreButtons(host)[index].getAttribute('aria-controls') ?? '';
      return host.querySelector(`[id="${panel}"]`)?.textContent ?? '';
    };

    await open(host, 0);
    expect(detail(0)).toContain('Participación');
    expect(detail(0)).toContain('accounting.staffEconomy.detail.madeBy');
    expect(detail(0)).toContain('Docente, Ana');
    expect(detail(0)).not.toContain('p-1');

    await open(host, 1);
    expect(detail(1)).toContain('accounting.staffEconomy.detail.role.ADMIN');
  });

  it('jumps from a reversal to its original when both are on the page', async () => {
    const host = await render(
      rows([
        coins(
          'r1',
          {
            movementType: 'COINS_REVERSAL',
            amount: -150,
            description: 'Entrega duplicada',
            reversionOfId: 'c1',
          },
          'PROFESSOR',
        ),
        coins('c1', { reversedByEntryId: 'r1' }),
      ]),
    );
    await open(host, 0);
    expect(host.textContent).toContain('Entrega duplicada');

    const link = Array.from(host.querySelectorAll<HTMLButtonElement>('.linked button'))[0];
    link.click();
    await fixture.whenStable();
    expect(moreButtons(host)[1].getAttribute('aria-expanded')).toBe('true');
  });

  it('keeps the text without the link when the other end is on another page', async () => {
    const host = await render(rows([coins('c1', { reversedByEntryId: 'elsewhere' })]));
    await open(host, 0);
    expect(host.querySelector('.linked')).not.toBeNull();
    expect(host.querySelector('.linked button')).toBeNull();
  });

  it('asks for every movement of the student from the detail of a row', async () => {
    const host = await render(rows([coins('c1', {})]));
    const picked: StaffMovementRow[] = [];
    fixture.componentInstance.studentPicked.subscribe(row => picked.push(row));
    await open(host, 0);

    const button = host.querySelector<HTMLButtonElement>('.student-action button');
    expect(button?.textContent).toContain('accounting.staffEconomy.history.open');
    expect(button?.getAttribute('aria-haspopup')).toBe('dialog');
    button?.click();
    expect(picked.map(row => row.studentId)).toEqual(['s1']);
  });

  it('leaves the student out of a list of one student, with its own ids', async () => {
    await TestBed.configureTestingModule({
      imports: [StaffMovementsTableComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(StaffMovementsTableComponent);
    fixture.componentRef.setInput('movements', rows([coins('c1', {})]));
    fixture.componentRef.setInput('showStudent', false);
    fixture.componentRef.setInput('idPrefix', 'history-');
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).not.toContain('Pérez, J.');
    await open(host, 0);
    expect(moreButtons(host)[0].id).toBe('history-more-coins-c1');
    expect(host.querySelector('[id="history-movement-coins-c1"]')).not.toBeNull();
    expect(host.querySelector('.student-action')).toBeNull();
    expect(host.textContent).not.toContain('Pérez, J.');
  });
});
