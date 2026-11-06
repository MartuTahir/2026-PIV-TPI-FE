import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import type { CoinAdjustmentDraft } from '../../data-access/coin-adjustment';
import type { StaffStudent } from '../../data-access/staff-economy';
import { CoinAdjustmentPanelComponent } from './coin-adjustment-panel.component';

const STUDENTS: StaffStudent[] = [
  { userId: 'u1', name: 'Pérez, Ana', studentNumber: '412345' },
  { userId: 'u2', name: 'Gómez, Luis', studentNumber: '409871' },
  { userId: 'u3', name: 'Díaz, Sofía', studentNumber: '400001' },
];

/** The panel through its protected API, as the template drives it. */
interface PanelApi {
  search: { set(value: string): void };
  amountText: { set(value: string): void };
  description: { set(value: string): void };
  toggle(id: string, checked: boolean): void;
  toggleVisible(checked: boolean): void;
  submit(): void;
  canSubmit(): boolean;
  visible(): StaffStudent[];
  allVisibleSelected(): boolean;
  selectedCount(): number;
  amountError(): string;
}

describe('CoinAdjustmentPanelComponent', () => {
  let fixture: ComponentFixture<CoinAdjustmentPanelComponent>;
  let panel: PanelApi;
  let drafts: CoinAdjustmentDraft[];

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CoinAdjustmentPanelComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(CoinAdjustmentPanelComponent);
    fixture.componentRef.setInput('students', STUDENTS);
    panel = fixture.componentInstance as unknown as PanelApi;
    drafts = [];
    fixture.componentInstance.submitted.subscribe(draft => drafts.push(draft));
    fixture.detectChanges();
  });

  function fill(amount = '50,50', description = 'Participación clase 12'): void {
    panel.amountText.set(amount);
    panel.description.set(description);
  }

  it('lists every student with a checkbox', () => {
    const items = host().querySelectorAll('.list li');
    expect(items.length).toBe(3);
    expect(host().textContent).toContain('Pérez, Ana');
  });

  it('filters by name or student number, without accents, keeping the selection', () => {
    panel.toggle('u1', true);
    panel.search.set('diaz');
    expect(panel.visible().map(student => student.userId)).toEqual(['u3']);
    panel.search.set('4098');
    expect(panel.visible().map(student => student.userId)).toEqual(['u2']);
    expect(panel.selectedCount()).toBe(1);
  });

  it('sends every active student when "select all" is checked with no search', () => {
    panel.toggleVisible(true);
    fill();
    panel.submit();
    expect(drafts[0].recipients).toEqual({ target: 'ALL_ACTIVE' });
    expect([drafts[0].count, drafts[0].amount, drafts[0].reason]).toEqual([
      3,
      50.5,
      'Participación clase 12',
    ]);
  });

  it('turns "every student" into a selection once one is unchecked', () => {
    panel.toggleVisible(true);
    panel.toggle('u2', false);
    fill();
    panel.submit();
    expect(drafts[0].recipients).toEqual({ target: 'SELECTED', studentIds: ['u1', 'u3'] });
  });

  it('selects only the visible results when there is a search', () => {
    panel.search.set('Gómez');
    panel.toggleVisible(true);
    expect(panel.allVisibleSelected()).toBe(true);
    fill();
    panel.submit();
    expect(drafts[0].recipients).toEqual({ target: 'SINGLE', studentIds: ['u2'] });
  });

  it('cannot send without students, a valid amount or a description', () => {
    expect(panel.canSubmit()).toBe(false);
    panel.toggle('u1', true);
    fill('1,234');
    expect(panel.canSubmit()).toBe(false);
    expect(panel.amountError()).toBe('accounting.coinAdjustment.amount.errors.decimals');
    fill('10', '   ');
    expect(panel.canSubmit()).toBe(false);
    fill('10');
    expect(panel.canSubmit()).toBe(true);
  });

  it('cannot send from the debit tab, which has no backend yet', () => {
    panel.toggle('u1', true);
    fill();
    fixture.componentInstance.mode.set('debit');
    expect(panel.canSubmit()).toBe(false);
    panel.submit();
    expect(drafts).toEqual([]);
  });

  it('lists the students the grant left out', () => {
    fixture.componentRef.setInput('skipped', [
      { id: 'u2', name: 'Gómez, Luis', reasonKey: 'accounting.coinAdjustment.skipped.reason.x' },
    ]);
    fixture.detectChanges();
    expect(host().querySelector('.skipped')?.textContent).toContain('Gómez, Luis');
  });
});
