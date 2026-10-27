import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService } from '../../../../core/http';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { BackendInventoryItem } from '../../data-access/accounting-http/backend-accounting.dto';
import { AttemptItemsComponent } from './attempt-items.component';

const ITEMS_URL = '/api/accounting/courses/c-1/accounts/me/items';

function unit(
  id: string,
  name: string,
  status: BackendInventoryItem['status'],
  extra: Partial<BackendInventoryItem> = {},
): BackendInventoryItem {
  return {
    itemInstanceId: id,
    itemName: name,
    itemType: 'SHIELD',
    status,
    createdDatetime: '2026-10-19T10:00:00Z',
    ...extra,
  };
}

describe('AttemptItemsComponent', () => {
  let fixture: ComponentFixture<AttemptItemsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AttemptItemsComponent],
      providers: [
        provideSpanishI18n(),
        provideHttpClient(),
        provideHttpClientTesting(),
        HttpGenericService,
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AttemptItemsComponent);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  function render(inputs: { courseId?: string | null; settled?: boolean } = {}): void {
    fixture.componentRef.setInput(
      'courseId',
      inputs.courseId === undefined ? 'c-1' : inputs.courseId,
    );
    fixture.componentRef.setInput('challengeId', 'chal-1');
    fixture.componentRef.setInput('attemptId', 'att-1');
    fixture.componentRef.setInput('settled', inputs.settled ?? false);
    fixture.detectChanges();
  }

  async function answer(items: BackendInventoryItem[]): Promise<void> {
    http.expectOne(ITEMS_URL).flush({ items });
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const box = (): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector('[data-testid="attempt-items"]');
  const text = (): string => box()?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  it('shows the items the attempt entered with while it is in progress', async () => {
    render();
    await answer([unit('a', 'Escudo', 'RESERVED'), unit('b', 'Poción', 'EQUIPPED')]);

    expect(text()).toContain('Entraste con estos ítems');
    expect(text()).toContain('Escudo');
    expect(text()).not.toContain('Poción');
    expect(text()).toContain('se gastan según el resultado');
  });

  it('says so when the attempt entered without items', async () => {
    render();
    await answer([unit('b', 'Poción', 'EQUIPPED')]);

    expect(text()).toContain('Entraste sin ítems');
  });

  it('tells which items the result spent and which went back, once it is settled', async () => {
    render();
    await answer([unit('a', 'Escudo', 'RESERVED'), unit('b', 'Bomba', 'RESERVED')]);

    fixture.componentRef.setInput('settled', true);
    fixture.detectChanges();
    await answer([unit('a', 'Escudo', 'CONSUMED'), unit('b', 'Bomba', 'EQUIPPED')]);

    expect(text()).toContain('Ítems del intento');
    const rows = [...(box()?.querySelectorAll('li') ?? [])].map(li =>
      li.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(rows).toEqual(['Escudo Usado', 'Bomba Volvió a tu mochila']);
  });

  it('offers to read again while Accounting has not settled the attempt', async () => {
    render();
    await answer([unit('a', 'Escudo', 'RESERVED')]);
    fixture.componentRef.setInput('settled', true);
    fixture.detectChanges();
    await answer([unit('a', 'Escudo', 'RESERVED')]);

    expect(text()).toContain('Liquidando');
    const refresh = [...(box()?.querySelectorAll('button') ?? [])].find(
      b => b.textContent?.trim() === 'Actualizar',
    );
    refresh?.click();
    fixture.detectChanges();
    await answer([unit('a', 'Escudo', 'CONSUMED')]);

    expect(text()).toContain('Usado');
    expect(text()).not.toContain('Liquidando');
  });

  it('uses Accounting record when the result is opened without the entry of this tab', async () => {
    render({ settled: true });
    await answer([unit('a', 'Escudo', 'CONSUMED', { consumedChallengeId: 'chal-1' })]);

    expect(text()).toContain('Escudo Usado');
  });

  it('claims nothing after the result when nothing tells what was spent', async () => {
    render({ settled: true });
    await answer([unit('a', 'Escudo', 'CONSUMED')]);

    expect(box()).toBeNull();
  });

  it('renders nothing and reads nothing without the course', () => {
    render({ courseId: null });

    http.expectNone(ITEMS_URL);
    expect(box()).toBeNull();
  });
});
