import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { StaffEconomySummaryComponent } from './staff-economy-summary.component';

describe('StaffEconomySummaryComponent', () => {
  let fixture: ComponentFixture<StaffEconomySummaryComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const toggles = (): HTMLButtonElement[] =>
    Array.from(host().querySelectorAll<HTMLButtonElement>('.card button.toggle'));
  const expanded = (): boolean[] =>
    toggles().map(toggle => toggle.getAttribute('aria-expanded') === 'true');
  const mainFigures = (): (string | undefined)[] =>
    Array.from(host().querySelectorAll('.main-figure')).map(el => el.textContent?.trim());

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StaffEconomySummaryComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(StaffEconomySummaryComponent);
    fixture.componentRef.setInput('summary', {
      coins: { inCirculation: 11, earned: 1, spent: 2, reserved: 3, averagePerStudent: null },
      lives: { lostTotal: 22, averagePerStudent: null, studentsWithoutLives: 4 },
      items: { available: 33, equipped: 5, reserved: 6, consumed: 7, revoked: 8 },
    });
    fixture.componentRef.setInput('catalog', {
      offers: 44,
      active: 9,
      unitsSold: 10,
      coinsSpent: 12,
    });
    await fixture.whenStable();
  });

  it('opens with the coins and shows the main figure of the closed ones', () => {
    expect(expanded()).toEqual([true, false, false, false]);
    expect(mainFigures()).toEqual(['22', '33', '44']);
  });

  it('keeps one card open at a time, and can close them all', async () => {
    toggles()[1].click();
    await fixture.whenStable();
    expect(expanded()).toEqual([false, true, false, false]);
    expect(mainFigures()).toEqual(['11', '33', '44']);

    toggles()[1].click();
    await fixture.whenStable();
    expect(expanded()).toEqual([false, false, false, false]);
  });

  it('keeps the help of the title out of the button that opens the card', () => {
    expect(host().querySelectorAll('.card > app-help-hint').length).toBe(2);
    expect(host().querySelector('button.toggle app-help-hint')).toBeNull();
  });

  it('narrows the table from the link of the open card', () => {
    const picked: string[] = [];
    fixture.componentInstance.filterPicked.subscribe(filter => picked.push(filter));
    host().querySelector<HTMLButtonElement>('.card.coins .card-link')?.click();
    expect(picked).toEqual(['coins']);
  });
});
