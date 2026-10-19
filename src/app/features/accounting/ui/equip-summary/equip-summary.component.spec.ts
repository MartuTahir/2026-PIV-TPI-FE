import { ComponentFixture, TestBed } from '@angular/core/testing';

import type { AccountingItem, EquipSummary } from '../../data-access/accounting.models';
import { EquipSummaryComponent } from './equip-summary.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

const item = (id: string, scope: AccountingItem['scope'], quantity = 1): AccountingItem => ({
  id,
  name: id,
  art: { kind: 'xp-boost', tier: 1 },
  scope,
  quantity,
});

const SUMMARY: EquipSummary = {
  currentLives: 3,
  reservedLives: 1,
  equipped: [item('a', 'ALL', 2), item('b', 'PRACTICAL_ONLY')],
  reserved: [item('c', 'ALL')],
};

describe('EquipSummaryComponent', () => {
  let fixture: ComponentFixture<EquipSummaryComponent>;
  let host: HTMLElement;

  const text = (): string => (host.textContent ?? '').replace(/\s+/g, ' ');
  const set = (name: string, value: unknown): void => {
    fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(EquipSummaryComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  it('shows the lives, the ones at stake and how many items are equipped and in use', () => {
    set('summary', SUMMARY);

    const facts = Array.from(host.querySelectorAll('.fact')).map(fact => [
      fact.querySelector('dt')?.textContent?.trim(),
      fact.querySelector('dd')?.textContent?.replace(/\s+/g, ' ').trim(),
    ]);
    expect(facts).toEqual([
      ['Vidas', '3 (1 en juego en un desafío)'],
      ['Equipados', '3'],
      ['En uso en un desafío', '1'],
    ]);
  });

  it('counts the equipped items by scope', () => {
    set('summary', SUMMARY);

    const badges = Array.from(host.querySelectorAll('.scopes generic-badge')).map(b =>
      b.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(badges).toEqual(['Todos los desafíos: 2', 'Prácticos: 1']);
  });

  it('shows an item of an unknown scope in its own badge, so the count adds up', () => {
    set('summary', { ...SUMMARY, equipped: [item('a', 'ALL'), item('x', 'OTHER')] });

    const badges = Array.from(host.querySelectorAll('.scopes generic-badge')).map(b =>
      b.textContent?.replace(/\s+/g, ' ').trim(),
    );
    const equipped = Array.from(host.querySelectorAll('.fact')).find(
      fact => fact.querySelector('dt')?.textContent?.trim() === 'Equipados',
    );
    expect(equipped?.querySelector('dd')?.textContent?.trim()).toBe('2');
    expect(badges).toEqual(['Todos los desafíos: 1', 'Otro alcance: 1']);
  });

  it('does not mention lives at stake when there are none', () => {
    set('summary', { ...SUMMARY, reservedLives: 0 });

    expect(text()).not.toContain('en juego');
  });

  it('shows a spinner while it loads', () => {
    set('loading', true);

    expect(host.querySelector('.loading[aria-busy="true"] generic-skeleton')).not.toBeNull();
    expect(host.querySelector('[role="status"]')?.textContent?.trim()).not.toBe('');
  });

  it('explains its own failure and asks to retry', () => {
    const retried: boolean[] = [];
    fixture.componentInstance.retry.subscribe(() => retried.push(true));
    set('error', { kind: 'unavailable', status: 503, requestId: 'req-9' });

    expect(text()).toContain('El servicio no está disponible');
    expect(text()).toContain('req-9');
    Array.from(host.querySelectorAll<HTMLElement>('generic-button'))
      .find(b => b.textContent?.includes('Reintentar'))
      ?.click();
    expect(retried.length).toBe(1);
  });
});
