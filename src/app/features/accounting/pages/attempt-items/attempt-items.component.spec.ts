import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService } from '../../../../core/http';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { BackendInventoryItem } from '../../data-access/accounting-http/backend-accounting.dto';
import { readAttemptItems, saveAttemptItems } from '../../data-access/attempt-items';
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
  const toggle = (): HTMLButtonElement | null =>
    box()?.querySelector<HTMLButtonElement>('button[aria-expanded]') ?? null;
  const rowsText = (): (string | undefined)[] =>
    [...(box()?.querySelectorAll('li') ?? [])].map(li =>
      li.textContent?.replace(/\s+/g, ' ').trim(),
    );

  /** The items the student agreed to enter with, as the roadmap keeps them. */
  function enteredWith(...names: [string, string][]): void {
    saveAttemptItems('att-1', {
      items: names.map(([id, name]) => ({ id, name })),
      courseId: 'c-1',
      challengeId: 'chal-1',
    });
  }

  it('shows, closed, the confirmed items and whether the Motor took each while in progress', async () => {
    enteredWith(['a', 'Escudo'], ['b', 'Poción']);
    render();
    await answer([
      unit('a', 'Escudo', 'RESERVED'),
      unit('b', 'Poción', 'EQUIPPED'),
      unit('stale', 'Bomba', 'RESERVED'),
    ]);

    expect(text()).toContain('Entraste con estos ítems');
    expect(rowsText()).toEqual(['Escudo', 'Poción No entró']);
    expect(text()).toContain('El desafío no tomó los ítems marcados «No entró»');
    expect(text()).toContain('se gastan según el resultado');
    expect(toggle()?.getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps showing the items when the reservation is not visible yet, and reads again on demand', async () => {
    enteredWith(['a', 'Escudo']);
    render();
    await answer([unit('a', 'Escudo', 'EQUIPPED')]);

    expect(rowsText()).toEqual(['Escudo No entró']);
    const refresh = [...(box()?.querySelectorAll('button') ?? [])].find(
      b => b.textContent?.trim() === 'Actualizar',
    );
    refresh?.click();
    fixture.detectChanges();
    await answer([unit('a', 'Escudo', 'RESERVED')]);

    expect(rowsText()).toEqual(['Escudo']);
  });

  it('reads the course and challenge kept on entry when the address does not bring them', async () => {
    enteredWith(['a', 'Escudo']);
    fixture.componentRef.setInput('courseId', null);
    fixture.componentRef.setInput('challengeId', null);
    fixture.componentRef.setInput('attemptId', 'att-1');
    fixture.detectChanges();
    await answer([unit('a', 'Escudo', 'RESERVED')]);

    expect(rowsText()).toEqual(['Escudo']);
  });

  it('shows nothing when the attempt entered without items, whatever else is reserved', async () => {
    render();
    await answer([unit('stale', 'Bomba', 'RESERVED'), unit('b', 'Poción', 'EQUIPPED')]);

    expect(box()).toBeNull();
  });

  it('takes the items from Accounting when it says which challenge reserved them', async () => {
    render();
    await answer([
      unit('a', 'Escudo', 'RESERVED', { reservedChallengeId: 'chal-1' }),
      unit('other', 'Bomba', 'RESERVED', { reservedChallengeId: 'chal-2' }),
    ]);

    expect(rowsText()).toEqual(['Escudo']);
    expect(readAttemptItems('att-1')?.items.map(item => item.id)).toEqual(['a']);
  });

  it('tells, open, which items the result spent and which went back, once it is settled', async () => {
    enteredWith(['a', 'Escudo'], ['b', 'Bomba']);
    render();
    await answer([unit('a', 'Escudo', 'RESERVED'), unit('b', 'Bomba', 'RESERVED')]);

    fixture.componentRef.setInput('settled', true);
    fixture.detectChanges();
    await answer([unit('a', 'Escudo', 'CONSUMED'), unit('b', 'Bomba', 'EQUIPPED')]);

    expect(text()).toContain('Ítems del intento');
    expect(toggle()?.getAttribute('aria-expanded')).toBe('true');
    expect(rowsText()).toEqual(['Escudo Usado', 'Bomba Volvió a tu mochila']);
  });

  it('offers to read again while Accounting has not settled the attempt', async () => {
    enteredWith(['a', 'Escudo']);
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

  it('hides the items for the attempt only once the student confirms it', async () => {
    enteredWith(['a', 'Escudo']);
    render();
    await answer([unit('a', 'Escudo', 'RESERVED')]);
    const modalButton = (label: string): HTMLElement | undefined =>
      [...document.querySelectorAll<HTMLElement>('generic-confirm-modal button')].find(
        button => button.textContent?.trim() === label,
      );

    // The hide button leads the line, and the line carries no help hint.
    expect(box()?.querySelector('.bar')?.firstElementChild?.getAttribute('aria-label')).toBe(
      'Ocultar los ítems del intento',
    );
    expect(box()?.querySelector('app-help-hint')).toBeNull();
    box()
      ?.querySelector<HTMLButtonElement>('button[aria-label="Ocultar los ítems del intento"]')
      ?.click();
    fixture.detectChanges();
    modalButton('Cancelar')?.click();
    fixture.detectChanges();
    expect(box()).not.toBeNull();

    box()
      ?.querySelector<HTMLButtonElement>('button[aria-label="Ocultar los ítems del intento"]')
      ?.click();
    fixture.detectChanges();
    modalButton('Ocultar')?.click();
    fixture.detectChanges();

    expect(box()).toBeNull();
    expect(sessionStorage.getItem('educa_attempt_items_hidden:att-1')).toBe('1');
  });

  it('draws the kept entry at once, with placeholders until the inventory answers', async () => {
    enteredWith(['a', 'Escudo'], ['b', 'Poción']);
    render();

    expect(box()).not.toBeNull();
    expect(toggle()?.textContent).toContain('2');
    expect(box()?.querySelectorAll('generic-skeleton')).toHaveLength(2);
    expect(box()?.querySelector('generic-badge')).toBeNull();

    await answer([unit('a', 'Escudo', 'RESERVED'), unit('b', 'Poción', 'RESERVED')]);

    expect(box()?.querySelector('generic-skeleton')).toBeNull();
    expect(rowsText()).toEqual(['Escudo', 'Poción']);
  });

  it('is a single closed line while answering, and opens its detail from the button', async () => {
    enteredWith(['a', 'Escudo']);
    render();
    await answer([unit('a', 'Escudo', 'RESERVED')]);
    const panel = (): HTMLElement | null =>
      box()?.querySelector<HTMLElement>(`#${toggle()?.getAttribute('aria-controls')}`) ?? null;

    expect(panel()?.hidden).toBe(true);

    toggle()?.click();
    fixture.detectChanges();

    expect(toggle()?.getAttribute('aria-expanded')).toBe('true');
    expect(panel()?.hidden).toBe(false);
  });

  it('over the scene opens only when asked, even with a result, and closes with Esc', async () => {
    enteredWith(['a', 'Escudo']);
    fixture.componentRef.setInput('mode', 'overlay');
    render({ settled: true });
    await answer([unit('a', 'Escudo', 'CONSUMED')]);

    expect(toggle()?.getAttribute('aria-expanded')).toBe('false');
    toggle()?.click();
    fixture.detectChanges();
    expect(toggle()?.getAttribute('aria-expanded')).toBe('true');

    (fixture.nativeElement as HTMLElement).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    fixture.detectChanges();

    expect(toggle()?.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle());
  });

  it('renders nothing and reads nothing without the course', () => {
    render({ courseId: null });

    http.expectNone(ITEMS_URL);
    expect(box()).toBeNull();
  });
});
