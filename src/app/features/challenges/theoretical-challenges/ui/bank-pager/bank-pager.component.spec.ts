import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { BankPagerComponent } from './bank-pager.component';

describe('BankPagerComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  let fixture: ComponentFixture<BankPagerComponent>;
  let emitted: number[];

  const render = (page: number, totalPages: number, disabled = false): void => {
    fixture = TestBed.createComponent(BankPagerComponent);
    fixture.componentRef.setInput('page', page);
    fixture.componentRef.setInput('totalPages', totalPages);
    fixture.componentRef.setInput('disabled', disabled);
    fixture.componentInstance.pageChange.subscribe(value => emitted.push(value));
    fixture.detectChanges();
  };

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const button = (text: string): HTMLButtonElement => {
    const found = Array.from(host().querySelectorAll('button')).find(candidate =>
      candidate.textContent?.includes(text),
    );
    if (!found) {
      throw new Error(`Button not found: ${text}`);
    }
    return found;
  };

  beforeEach(() => {
    emitted = [];
  });

  it('hides itself when the listing fits in a single page', () => {
    render(0, 1);

    expect(host().querySelector('nav')).toBeNull();
  });

  it('shows the page one-based, as the professor reads it', () => {
    render(1, 3);

    expect(host().querySelector('.pager-status')?.textContent?.trim()).toBe('Página 2 de 3');
  });

  it('asks for the previous and the next page', () => {
    render(1, 3);

    button('Anterior').click();
    button('Siguiente').click();

    expect(emitted).toEqual([0, 2]);
  });

  it('cannot go before the first page nor after the last one', () => {
    render(0, 2);
    expect(button('Anterior').disabled).toBe(true);
    expect(button('Siguiente').disabled).toBe(false);

    render(1, 2);
    expect(button('Anterior').disabled).toBe(false);
    expect(button('Siguiente').disabled).toBe(true);

    fixture.componentInstance.goTo(2);
    fixture.componentInstance.goTo(-1);
    expect(emitted).toEqual([]);
  });

  it('blocks both buttons while disabled', () => {
    render(1, 3, true);

    expect(button('Anterior').disabled).toBe(true);
    expect(button('Siguiente').disabled).toBe(true);
    fixture.componentInstance.goTo(2);
    expect(emitted).toEqual([]);
  });

  it('names the navigation for assistive technologies', () => {
    render(0, 2);
    fixture.componentRef.setInput('label', 'Paginación del banco');
    fixture.detectChanges();

    expect(host().querySelector('nav')?.getAttribute('aria-label')).toBe('Paginación del banco');
  });
});
