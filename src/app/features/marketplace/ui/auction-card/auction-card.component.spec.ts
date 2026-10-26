import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericBadge } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AuctionListItem } from '../../data-access/auction-manage.models';
import { AuctionAction, toAuctionCardView } from '../../data-access/auction-manage-view';
import { AuctionCardComponent } from './auction-card.component';

const AUCTION: AuctionListItem = {
  id: 'a1',
  status: 'OPEN',
  mode: 'VISIBLE',
  lot: { itemType: 'SHIELD', name: 'Escudo del final' },
  endsAt: '2026-10-21T18:00:00',
  inFinalPhase: true,
};

describe('AuctionCardComponent', () => {
  let fixture: ComponentFixture<AuctionCardComponent>;

  // Before the open auction closes, so its countdown is still running.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 19, 18, 0, 0));
  });
  afterEach(() => vi.useRealTimers());

  async function render(auction: Partial<AuctionListItem> = {}): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [AuctionCardComponent],
      providers: [provideRouter([]), provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(AuctionCardComponent);
    fixture.componentRef.setInput(
      'auction',
      toAuctionCardView(TestBed.inject(I18nPort), { ...AUCTION, ...auction }),
    );
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('draws compact chips, like the other market cards', async () => {
    await render();

    const sizes = fixture.debugElement
      .queryAll(By.directive(GenericBadge))
      .map(badge => (badge.componentInstance as GenericBadge).size());
    expect(sizes).toEqual(['sm', 'sm', 'sm']);
  });

  it('reports its actions from the card', async () => {
    const root = await render();
    const actions: AuctionAction[] = [];
    fixture.componentInstance.action.subscribe(action => actions.push(action));

    Array.from(root.querySelectorAll<HTMLButtonElement>('.card-actions button'))
      .find(button => button.textContent?.trim() === 'Cancelar subasta')
      ?.click();

    expect(actions).toEqual(['cancel']);
  });

  it('dims the lot of an ended auction and keeps a live one in colour', async () => {
    const root = await render({ status: 'CLOSED' });
    expect(root.querySelector('.auction-card')?.classList).toContain('is-inactive');

    fixture.componentRef.setInput('auction', toAuctionCardView(TestBed.inject(I18nPort), AUCTION));
    fixture.detectChanges();
    expect(root.querySelector('.auction-card')?.classList).not.toContain('is-inactive');
  });
});
