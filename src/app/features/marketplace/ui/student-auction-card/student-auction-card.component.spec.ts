import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import { GenericButtonStyle, GenericIcon, GenericItemIcon, GenericModal } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { FakeI18nPort } from '../../../../core/i18n/i18n-testing';
import { StudentAuctionItem } from '../../data-access/course-auctions-student.models';
import { StudentAuctionCardComponent } from './student-auction-card.component';

describe('StudentAuctionCardComponent', () => {
  let fixture: ComponentFixture<StudentAuctionCardComponent>;

  const mockAuction: StudentAuctionItem = {
    id: 'auction-1',
    status: 'OPEN',
    mode: 'VISIBLE',
    startsAt: new Date(Date.now() - 3_600_000).toISOString(),
    endsAt: new Date(Date.now() + 86_400_000).toISOString(),
    bestBid: 50,
    inFinalPhase: false,
    baseAmount: 10,
    minIncrement: 5,
    lot: {
      templateId: 'shield-1',
      itemType: 'SHIELD',
      name: 'Escudo de Roble',
      description: 'Absorbe 2 fallos en desafíos.',
    },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentAuctionCardComponent],
      providers: [{ provide: I18nPort, useValue: new FakeI18nPort() }],
    }).compileComponents();

    fixture = TestBed.createComponent(StudentAuctionCardComponent);
    fixture.componentRef.setInput('auction', mockAuction);
    fixture.componentRef.setInput('balance', 100);
    fixture.detectChanges();
  });

  it('renders auction title and lot details', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Escudo de Roble');
    expect(el.textContent).toContain('Absorbe 2 fallos en desafíos.');
  });

  it('draws the icon frozen in the lot, or the shape of its strength without one', () => {
    const lotIcon = (): [string, number | undefined, string] => {
      const icon = fixture.debugElement.query(By.directive(GenericItemIcon))
        .componentInstance as GenericItemIcon;
      return [icon.kind(), icon.tier(), icon.variant()];
    };
    fixture.componentRef.setInput('auction', {
      ...mockAuction,
      lot: { ...mockAuction.lot, iconShape: 3, iconVariant: 'emerald' },
    });
    fixture.detectChanges();
    expect(lotIcon()).toEqual(['shield', 3, 'emerald']);

    fixture.componentRef.setInput('auction', {
      ...mockAuction,
      lot: { ...mockAuction.lot, configuration: { charges: 2 } },
    });
    fixture.detectChanges();
    expect(lotIcon()).toEqual(['shield', 2, 'default']);
  });

  it('never reads an unknown balance as 0: no "not enough", the minimum stays offered', () => {
    fixture.componentRef.setInput('balance', null);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).not.toContain('marketplace.studentAuctions.notEnough');
    expect(el.textContent).toContain('marketplace.studentAuctions.bidActive');
    expect(el.querySelector('input')?.value).toBe('55');

    fixture.componentRef.setInput('balance', 20);
    fixture.detectChanges();
    expect(el.textContent).toContain('marketplace.studentAuctions.notEnough');
  });

  it('calculates minBid correctly for VISIBLE mode without own bid', () => {
    // bestBid = 50, minIncrement = 5 -> minBid = 55
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const inputEl = el.querySelector('input');
    if (inputEl) {
      expect(inputEl.placeholder).toBe('55');
    }
  });

  it('allows base amount as minBid when no prior bids exist in VISIBLE auction', () => {
    fixture.componentRef.setInput('auction', {
      ...mockAuction,
      bestBid: null,
      baseAmount: 15,
      minIncrement: 5,
    });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const inputEl = el.querySelector('input');
    if (inputEl) {
      expect(inputEl.placeholder).toBe('15');
    }
  });

  it('indicates LEADING state when own bid is highest in VISIBLE auction', () => {
    fixture.componentRef.setInput('myBid', 50);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('marketplace.studentAuctions.my.LEADING');
  });

  it('indicates OUTBID state when own bid was surpassed', () => {
    fixture.componentRef.setInput('myBid', 40);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('marketplace.studentAuctions.my.OUTBID');
  });

  it('locks out bidding during final blind phase if student has no prior bid', () => {
    fixture.componentRef.setInput('auction', {
      ...mockAuction,
      inFinalPhase: true,
    });
    fixture.componentRef.setInput('myBid', undefined);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('marketplace.studentAuctions.lockedFinal');
    expect(el.querySelector('input')).toBeNull();
  });

  it('renders withdraw button for BLIND auction with active own bid and emits withdraw on click', () => {
    let withdrawEmitted = false;
    fixture.componentInstance.withdraw.subscribe(() => {
      withdrawEmitted = true;
    });

    fixture.componentRef.setInput('auction', {
      ...mockAuction,
      mode: 'BLIND',
    });
    fixture.componentRef.setInput('myBid', 30);
    fixture.componentRef.setInput('canWithdraw', true);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const withdrawBtn = el.querySelector<HTMLButtonElement>('.withdraw-btn');
    expect(withdrawBtn?.textContent).toContain('marketplace.studentAuctions.withdraw');

    withdrawBtn?.click();
    expect(withdrawEmitted).toBe(true);
  });

  it('does not render withdraw button for VISIBLE auction', () => {
    fixture.componentRef.setInput('auction', {
      ...mockAuction,
      mode: 'VISIBLE',
    });
    fixture.componentRef.setInput('myBid', 50);
    fixture.componentRef.setInput('canWithdraw', true);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.withdraw-btn')).toBeNull();
    expect(el.textContent).not.toContain('marketplace.studentAuctions.withdraw');
  });

  it('opens a compact (sm) details modal with key facts when clicking the title button', () => {
    fixture.componentRef.setInput('myBid', 50);
    fixture.detectChanges();
    expect(fixture.componentInstance.detailOpen()).toBe(false);

    const el = fixture.nativeElement as HTMLElement;
    const titleBtn = el.querySelector<HTMLButtonElement>('h3 .title-link');
    expect(titleBtn?.textContent?.trim()).toBe('Escudo de Roble');
    titleBtn?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.detailOpen()).toBe(true);

    const modal = fixture.debugElement.query(By.directive(GenericModal))
      .componentInstance as GenericModal;
    expect(modal.size()).toBe('sm');
    expect(modal.title()).toBe('Escudo de Roble');

    const detailEl = el.querySelector('.auction-detail-modal');
    expect(detailEl).toBeTruthy();
    expect(detailEl?.textContent).toContain('Absorbe 2 fallos en desafíos.');
    expect(detailEl?.textContent).toContain('50');
    expect(detailEl?.textContent).toContain('10');
    expect(detailEl?.textContent).toContain('+5');
    expect(detailEl?.textContent).toContain('marketplace.studentAuctions.my.LEADING');
    expect(detailEl?.textContent).toContain('marketplace.studentAuctions.explain.VISIBLE');

    modal.closed.emit();
    fixture.detectChanges();
    expect(fixture.componentInstance.detailOpen()).toBe(false);
  });

  it('explains the new total and the extra coins when raising an active bid', () => {
    // bestBid = 50, minIncrement = 5 -> the amount starts at the minimum bid, 55.
    fixture.componentRef.setInput('myBid', 50);
    fixture.detectChanges();

    const hint = (fixture.nativeElement as HTMLElement).querySelector('.action-hint');
    expect(hint?.textContent).toContain('marketplace.studentAuctions.raiseActive');
  });

  it('states the coins deducted in singular and hides the amount while leading', () => {
    fixture.componentRef.setInput('auction', { ...mockAuction, minIncrement: 1 });
    fixture.componentRef.setInput('myBid', 50);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.action-hint')?.textContent).toContain(
      'marketplace.studentAuctions.raiseActiveOne',
    );
    expect(el.querySelector('.state')?.textContent).not.toContain(
      'marketplace.studentAuctions.myBid',
    );
    expect(el.querySelector('.min-hint')?.textContent).toContain(
      'marketplace.studentAuctions.minHint',
    );
  });

  it('draws the leading trophy in every appearance, where the kit hides decorative icons', () => {
    fixture.componentRef.setInput('myBid', 50);
    fixture.detectChanges();

    const icon = fixture.debugElement.query(By.css('.state generic-icon'))
      .componentInstance as GenericIcon;
    expect(icon.name()).toBe('trophy');
    expect(icon.rendering()).toBe('line');
  });

  it('shows the own amount in the strip when outbid', () => {
    fixture.componentRef.setInput('myBid', 40);
    fixture.detectChanges();

    const state = (fixture.nativeElement as HTMLElement).querySelector('.state');
    expect(state?.classList).toContain('tone-state-warning');
    expect(state?.textContent).toContain('40');
  });

  describe('amount stepper', () => {
    const input = (): HTMLInputElement =>
      (fixture.nativeElement as HTMLElement).querySelector('input')!;
    const button = (name: 'up' | 'down'): HTMLButtonElement =>
      (fixture.nativeElement as HTMLElement).querySelector('.step-' + name)!;

    it('moves by the configured increment and never goes below the minimum', () => {
      // bestBid = 50, minIncrement = 5 -> starts at the minimum, 55.
      expect(button('down').disabled).toBe(true);

      button('up').click();
      fixture.detectChanges();
      expect(input().value).toBe('60');

      button('down').click();
      fixture.detectChanges();
      expect(input().value).toBe('55');
      expect(button('down').disabled).toBe(true);
    });

    it('stops at the highest amount the balance covers', () => {
      fixture.componentRef.setInput('balance', 58);
      fixture.detectChanges();

      button('up').click();
      fixture.detectChanges();

      expect(input().value).toBe('58');
      expect(button('up').disabled).toBe(true);
    });

    it('moves a blind auction by one coin', () => {
      fixture.componentRef.setInput('auction', {
        ...mockAuction,
        mode: 'BLIND',
        bestBid: undefined,
      });
      fixture.detectChanges();
      expect(input().value).toBe('10');

      button('up').click();
      fixture.detectChanges();

      expect(input().value).toBe('11');
    });

    it('is disabled while the bid is being submitted', () => {
      fixture.componentRef.setInput('isSubmitting', true);
      fixture.detectChanges();

      expect(button('up').disabled).toBe(true);
      expect(button('down').disabled).toBe(true);
    });
  });

  it('words the state and the help texts shorter in the list', () => {
    fixture.componentRef.setInput('layout', 'row');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.state')?.textContent).toContain(
      'marketplace.studentAuctions.my.NONE_SHORT',
    );
    expect(el.querySelector('.min-hint')?.textContent).toContain(
      'marketplace.studentAuctions.minHintShort',
    );
    expect(el.querySelector('.action-hint')?.textContent).toContain(
      'marketplace.studentAuctions.bidActiveShort',
    );
    expect(el.querySelector('generic-input')?.classList).toContain('auction-row-amount');
  });

  it('renders in row layout mode without errors and uses sm button size', () => {
    const firstButton = (): GenericButtonStyle =>
      fixture.debugElement.query(By.css('.bid-btn')).injector.get(GenericButtonStyle);

    expect(firstButton().size()).toBe('md');

    fixture.componentRef.setInput('layout', 'row');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.auction.is-row')).toBeTruthy();
    expect(firstButton().size()).toBe('sm');
  });
});
