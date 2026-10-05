import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { MarketAccessComponent } from './market-access.component';

describe('MarketAccessComponent', () => {
  let fixture: ComponentFixture<MarketAccessComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [MarketAccessComponent] }).compileComponents();

    fixture = TestBed.createComponent(MarketAccessComponent);
    fixture.detectChanges();
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('asks the page to open the Market when the student presses the call to action', () => {
    let opened = 0;
    fixture.componentInstance.openMarket.subscribe(() => opened++);

    const cta = host().querySelector<HTMLElement>('.market-access-cta');
    expect(cta).toBeTruthy();

    cta!.click();

    expect(opened).toBe(1);
  });

  it('offers no local commerce: no prices and no buy control (T-40.4)', () => {
    const text = host().textContent ?? '';

    expect(text).not.toContain('Comprar');
    expect(text).not.toContain('🪙');
    expect(text).not.toContain('Monedas');
    expect(host().querySelector('.market-access-title')?.textContent).toContain('Mercado');
  });

  it('tells the student that E is the keyboard shortcut to reach the Market', () => {
    expect(host().querySelector('kbd')?.textContent).toContain('E');
    expect(host().textContent).toContain('Mercado');
  });
});
