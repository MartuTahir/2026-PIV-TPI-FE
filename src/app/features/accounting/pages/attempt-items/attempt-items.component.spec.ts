import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericTooltip } from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../core/http';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { BackendInventoryItem } from '../../data-access/accounting-http/backend-accounting.dto';
import { readAttemptItems, saveAttemptItems } from '../../data-access/attempt-items';
import { SETTLE_RETRY_MS } from '../../data-access/attempt-rewards';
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
    vi.useRealTimers();
  });

  function render(
    inputs: { courseId?: string | null; settled?: boolean; open?: boolean } = {},
  ): void {
    fixture.componentRef.setInput(
      'courseId',
      inputs.courseId === undefined ? 'c-1' : inputs.courseId,
    );
    fixture.componentRef.setInput('challengeId', 'chal-1');
    fixture.componentRef.setInput('attemptId', 'att-1');
    fixture.componentRef.setInput('settled', inputs.settled ?? false);
    fixture.componentRef.setInput('open', inputs.open ?? false);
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
    box()?.querySelector<HTMLButtonElement>('.toggle button') ?? null;
  /** What the "?" next to the hide button explains right now. */
  const helpText = (): string =>
    (
      fixture.debugElement.query(By.directive(GenericTooltip))?.componentInstance as
        GenericTooltip | undefined
    )?.text() ?? '';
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
    expect(rowsText()).toEqual(['Escudo', 'Poción No se usó todavía']);
    // The explanations live in the "?", not under the list.
    expect(text()).not.toContain('se gastan según el resultado');
    expect(helpText()).toBe(
      'Quedan reservados para este intento y se gastan según el resultado. ' +
        'Los ítems marcados «No se usó todavía» siguen equipados y no se gastan.',
    );
    expect(toggle()?.getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps showing the items the challenge did not take, with no button to read again', async () => {
    enteredWith(['a', 'Escudo']);
    render();
    await answer([unit('a', 'Escudo', 'EQUIPPED')]);

    expect(rowsText()).toEqual(['Escudo No se usó todavía']);
    expect(text()).not.toContain('Actualizar');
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
    render({ open: true });
    await answer([
      unit('a', 'Escudo', 'RESERVED', { reservedChallengeId: 'chal-1' }),
      unit('other', 'Bomba', 'RESERVED', { reservedChallengeId: 'chal-2' }),
    ]);

    expect(rowsText()).toEqual(['Escudo']);
    expect(readAttemptItems('att-1')?.items.map(item => item.id)).toEqual(['a']);
  });

  it('does not take a reservation as the entry before the page knows the attempt is open', async () => {
    // A finished attempt whose grade has not arrived yet: the reservation may be another attempt's.
    render();
    await answer([unit('a', 'Escudo', 'RESERVED', { reservedChallengeId: 'chal-1' })]);

    expect(box()).toBeNull();
    expect(readAttemptItems('att-1')).toBeNull();
  });

  it('tells which items the result spent and which went back, once it is settled', async () => {
    enteredWith(['a', 'Escudo'], ['b', 'Bomba']);
    render();
    await answer([unit('a', 'Escudo', 'RESERVED'), unit('b', 'Bomba', 'RESERVED')]);

    fixture.componentRef.setInput('settled', true);
    fixture.detectChanges();
    await answer([unit('a', 'Escudo', 'CONSUMED'), unit('b', 'Bomba', 'EQUIPPED')]);

    expect(text()).toContain('Ítems del intento');
    // The detail floats over the page, so a result does not open it on its own.
    expect(toggle()?.getAttribute('aria-expanded')).toBe('false');
    expect(rowsText()).toEqual(['Escudo Usado', 'Bomba Volvió a tu mochila']);
  });

  it('reads again on its own while Accounting has not settled the attempt', async () => {
    enteredWith(['a', 'Escudo']);
    render();
    await answer([unit('a', 'Escudo', 'RESERVED')]);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fixture.componentRef.setInput('settled', true);
    fixture.detectChanges();
    await answer([unit('a', 'Escudo', 'RESERVED')]);

    expect(text()).toContain('Liquidando');
    expect(helpText()).toBe('Todavía se está liquidando el intento: los ítems siguen reservados.');
    expect(text()).not.toContain('Actualizar');
    http.expectNone(ITEMS_URL);

    vi.advanceTimersByTime(SETTLE_RETRY_MS[0]);
    fixture.detectChanges();
    await answer([unit('a', 'Escudo', 'CONSUMED')]);

    expect(text()).toContain('Usado');
    expect(text()).not.toContain('Liquidando');
    expect(helpText()).toBe('Con el resultado, cada ítem dice si se usó o volvió a tu mochila.');
  });

  it('stops reading again once the retries run out', async () => {
    enteredWith(['a', 'Escudo']);
    render();
    await answer([unit('a', 'Escudo', 'RESERVED')]);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fixture.componentRef.setInput('settled', true);
    fixture.detectChanges();
    await answer([unit('a', 'Escudo', 'RESERVED')]);

    for (const wait of SETTLE_RETRY_MS) {
      vi.advanceTimersByTime(wait);
      fixture.detectChanges();
      await answer([unit('a', 'Escudo', 'RESERVED')]);
    }
    vi.advanceTimersByTime(60_000);
    fixture.detectChanges();

    http.expectNone(ITEMS_URL);
    expect(text()).toContain('Liquidando');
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

    // The hide button leads the line, and the help comes right after it.
    const bar = box()?.querySelector('.bar');
    expect(bar?.firstElementChild?.getAttribute('aria-label')).toBe(
      'Ocultar los ítems del intento',
    );
    expect(bar?.children[1]?.tagName.toLowerCase()).toBe('generic-tooltip');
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

  it('opens only when asked, even with a result, and closes with Esc', async () => {
    enteredWith(['a', 'Escudo']);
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
