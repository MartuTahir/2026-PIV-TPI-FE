import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it, vi } from 'vitest';

import {
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericEmptyState,
  GenericInput,
  GenericOptionCards,
  GenericSegmented,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type {
  ChallengePoolChoices,
  ChallengePoolItem,
} from '../../data-access/challenge-pool/challenge-pool.models';
import { ExistingChallengeDrawerComponent } from './existing-challenge-drawer.component';

const SAMPLE_ITEMS: ChallengePoolItem[] = [
  {
    challengeId: 'ch-1',
    type: 'THEORETICAL',
    title: 'Árboles binarios de búsqueda',
    difficulty: 'BASIC',
    authorId: 'author-1',
  },
  {
    challengeId: 'ch-2',
    type: 'PRACTICAL',
    title: 'Consultas con JOIN',
    difficulty: 'MEDIUM',
    authorId: 'author-1',
  },
  {
    challengeId: 'ch-3',
    type: 'PRACTICAL',
    title: 'Recursión y memorización',
    difficulty: 'ADVANCED',
    authorId: 'author-2',
  },
];

@Component({
  selector: 'app-existing-challenge-drawer-host',
  imports: [ExistingChallengeDrawerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-existing-challenge-drawer
      [(open)]="open"
      [items]="items()"
      [status]="status()"
      [value]="value()"
      [xpFor]="xpFor()"
      (chosen)="onChosen($event)"
      (retry)="onRetry()"
    />
  `,
})
class DrawerHostComponent {
  readonly open = signal(false);
  readonly items = signal<readonly ChallengePoolItem[]>(SAMPLE_ITEMS);
  readonly status = signal<ChallengePoolChoices['status']>('ready');
  readonly value = signal<string | null>(null);
  readonly xpFor = signal<(difficulty: string) => number | null>(() => null);
  readonly onChosen = vi.fn<(challengeId: string) => void>();
  readonly onRetry = vi.fn<() => void>();
}

describe('ExistingChallengeDrawerComponent', () => {
  async function createHost(initial?: {
    open?: boolean;
    items?: ChallengePoolItem[];
    status?: ChallengePoolChoices['status'];
    value?: string | null;
    xpFor?: (difficulty: string) => number | null;
  }): Promise<ComponentFixture<DrawerHostComponent>> {
    await TestBed.configureTestingModule({
      imports: [DrawerHostComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    const fixture = TestBed.createComponent(DrawerHostComponent);
    if (initial?.items !== undefined) fixture.componentInstance.items.set(initial.items);
    if (initial?.status !== undefined) fixture.componentInstance.status.set(initial.status);
    if (initial?.value !== undefined) fixture.componentInstance.value.set(initial.value);
    if (initial?.xpFor !== undefined) fixture.componentInstance.xpFor.set(initial.xpFor);
    fixture.componentInstance.open.set(initial?.open ?? true);
    fixture.detectChanges();
    return fixture;
  }

  function rootOf(fixture: ComponentFixture<DrawerHostComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function searchInput(fixture: ComponentFixture<DrawerHostComponent>): HTMLInputElement {
    return rootOf(fixture).querySelector<HTMLInputElement>('generic-input input')!;
  }

  function typeSearch(fixture: ComponentFixture<DrawerHostComponent>, query: string): void {
    const input = searchInput(fixture);
    input.value = query;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function filterButtons(fixture: ComponentFixture<DrawerHostComponent>): HTMLButtonElement[] {
    return Array.from(
      rootOf(fixture).querySelectorAll<HTMLButtonElement>('generic-segmented button'),
    );
  }

  function radioInputs(fixture: ComponentFixture<DrawerHostComponent>): HTMLInputElement[] {
    return Array.from(
      rootOf(fixture).querySelectorAll<HTMLInputElement>(
        'generic-option-cards input[type="radio"]',
      ),
    );
  }

  function footerButtons(fixture: ComponentFixture<DrawerHostComponent>): GenericButton[] {
    return fixture.debugElement
      .queryAll(By.css('.drawer-footer generic-button'))
      .map(debugEl => debugEl.componentInstance as GenericButton);
  }

  function footerNativeButtons(
    fixture: ComponentFixture<DrawerHostComponent>,
  ): HTMLButtonElement[] {
    return Array.from(
      rootOf(fixture).querySelectorAll<HTMLButtonElement>('.drawer-footer generic-button button'),
    );
  }

  it('renders drawer title, subtitle, search, type filter, and list without usage-count text', async () => {
    const fixture = await createHost();
    const drawer = fixture.debugElement.query(By.directive(GenericDrawer))
      .componentInstance as GenericDrawer;
    const input = fixture.debugElement.query(By.directive(GenericInput))
      .componentInstance as GenericInput;
    const segmented = fixture.debugElement.query(By.directive(GenericSegmented))
      .componentInstance as GenericSegmented;

    expect(drawer.side()).toBe('right');
    expect(drawer.size()).toBe('lg');
    expect(drawer.modal()).toBe(true);
    expect(drawer.title()).toBe('Usar un desafío existente');
    expect(drawer.subtitle()).toBe(
      'Sus reglas ya están definidas: el curso las usa tal como están.',
    );
    expect(drawer.closeLabel()).toBe('Cerrar');
    expect(input.labelHidden()).toBe(true);
    expect(segmented.fullWidth()).toBe(true);
    expect(segmented.label()).toBe('Filtrar por tipo');

    const text = rootOf(fixture).textContent ?? '';
    expect(text).toContain('Buscar desafío');
    expect(text).toContain('Desafíos existentes');
    expect(text).not.toMatch(/Usado en \d+ cursos?/i);
    expect(radioInputs(fixture)).toHaveLength(3);
  });

  it('filters by title case- and accent-insensitively', async () => {
    const fixture = await createHost();

    typeSearch(fixture, 'arboles');
    expect(radioInputs(fixture).map(input => input.value)).toEqual(['ch-1']);

    typeSearch(fixture, 'JOIN');
    expect(radioInputs(fixture).map(input => input.value)).toEqual(['ch-2']);

    typeSearch(fixture, 'MEMORIZACION');
    expect(radioInputs(fixture).map(input => input.value)).toEqual(['ch-3']);
  });

  it('narrows the list by type filter and combines with search', async () => {
    const fixture = await createHost();
    const [allBtn, theoreticalBtn, practicalBtn] = filterButtons(fixture);

    expect(allBtn.textContent?.trim()).toBe('Todos');
    expect(theoreticalBtn.textContent?.trim()).toBe('Teóricos');
    expect(practicalBtn.textContent?.trim()).toBe('Prácticos');

    practicalBtn.click();
    fixture.detectChanges();
    expect(radioInputs(fixture).map(input => input.value)).toEqual(['ch-2', 'ch-3']);

    typeSearch(fixture, 'join');
    expect(radioInputs(fixture).map(input => input.value)).toEqual(['ch-2']);

    theoreticalBtn.click();
    fixture.detectChanges();
    expect(radioInputs(fixture)).toHaveLength(0);
    expect(rootOf(fixture).textContent).toContain('No hay desafíos con ese nombre.');

    typeSearch(fixture, '');
    expect(radioInputs(fixture).map(input => input.value)).toEqual(['ch-1']);

    allBtn.click();
    fixture.detectChanges();
    expect(radioInputs(fixture)).toHaveLength(3);
  });

  it('renders meta line with XP when xpFor returns a number and without XP when it returns null', async () => {
    const xpMap: Record<string, number | null> = {
      BASIC: 100,
      MEDIUM: 0,
      ADVANCED: null,
    };
    const fixture = await createHost({ xpFor: difficulty => xpMap[difficulty] ?? null });

    const cards = fixture.debugElement.query(By.directive(GenericOptionCards))
      .componentInstance as GenericOptionCards;
    expect(cards.options()).toEqual([
      {
        value: 'ch-1',
        title: 'Árboles binarios de búsqueda',
        description: 'Teórico · Fácil · 100 XP',
      },
      {
        value: 'ch-2',
        title: 'Consultas con JOIN',
        description: 'Práctico · Medio · 0 XP',
      },
      {
        value: 'ch-3',
        title: 'Recursión y memorización',
        description: 'Práctico · Difícil',
      },
    ]);
  });

  it('keeps confirm disabled until a row is picked, updates pending without emitting, then emits and closes on confirm', async () => {
    const fixture = await createHost({ value: null });
    const host = fixture.componentInstance;

    const [, confirmBtn] = footerButtons(fixture);
    expect(confirmBtn.disabled()).toBe(true);

    const radios = radioInputs(fixture);
    radios[1].click();
    radios[1].dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(host.onChosen).not.toHaveBeenCalled();
    expect(confirmBtn.disabled()).toBe(false);
    expect(host.open()).toBe(true);

    footerNativeButtons(fixture)[1].click();
    fixture.detectChanges();

    expect(host.onChosen).toHaveBeenCalledExactlyOnceWith('ch-2');
    expect(host.open()).toBe(false);
  });

  it('closes without emitting on cancel, close button, and Escape', async () => {
    const fixture = await createHost({ value: 'ch-1' });
    const host = fixture.componentInstance;

    const radios = radioInputs(fixture);
    radios[2].click();
    radios[2].dispatchEvent(new Event('change'));
    fixture.detectChanges();

    footerNativeButtons(fixture)[0].click();
    fixture.detectChanges();
    expect(host.open()).toBe(false);
    expect(host.onChosen).not.toHaveBeenCalled();

    host.open.set(true);
    fixture.detectChanges();
    rootOf(fixture)
      .querySelector<HTMLButtonElement>(
        'generic-drawer .tpi-drawer-head button[aria-label="Cerrar"]',
      )!
      .click();
    fixture.detectChanges();
    expect(host.open()).toBe(false);
    expect(host.onChosen).not.toHaveBeenCalled();

    host.open.set(true);
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(host.open()).toBe(false);
    expect(host.onChosen).not.toHaveBeenCalled();
  });

  it('resets pending to value(), clears query, and sets filter to ALL each time it opens', async () => {
    const fixture = await createHost({ open: false, value: 'ch-1' });
    const host = fixture.componentInstance;

    host.open.set(true);
    fixture.detectChanges();
    expect(radioInputs(fixture).find(input => input.checked)?.value).toBe('ch-1');
    expect(searchInput(fixture).value).toBe('');

    typeSearch(fixture, 'join');
    filterButtons(fixture)[2].click();
    fixture.detectChanges();
    const joinedRadio = radioInputs(fixture)[0];
    joinedRadio.click();
    joinedRadio.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(joinedRadio.checked).toBe(true);

    // Cancel discards pending, query, and filter.
    footerNativeButtons(fixture)[0].click();
    fixture.detectChanges();

    host.value.set('ch-3');
    host.open.set(true);
    fixture.detectChanges();

    expect(searchInput(fixture).value).toBe('');
    expect(filterButtons(fixture)[0].getAttribute('aria-pressed')).toBe('true');
    expect(radioInputs(fixture).map(input => input.value)).toEqual(['ch-1', 'ch-2', 'ch-3']);
    expect(radioInputs(fixture).find(input => input.checked)?.value).toBe('ch-3');
  });

  it('renders loading, error (+retry), empty, and no-results states', async () => {
    const fixture = await createHost({ status: 'loading', items: [] });
    const host = fixture.componentInstance;

    const spinner = fixture.debugElement.query(By.directive(GenericSpinner));
    expect(spinner).not.toBeNull();
    expect((spinner.componentInstance as GenericSpinner).label()).toBe('Cargando tus desafíos…');
    expect(rootOf(fixture).textContent).toContain('Cargando tus desafíos…');
    expect(
      (
        fixture.debugElement.query(By.directive(GenericInput)).componentInstance as GenericInput
      ).disabled(),
    ).toBe(true);
    expect(
      (
        fixture.debugElement.query(By.directive(GenericSegmented))
          .componentInstance as GenericSegmented
      ).disabled(),
    ).toBe(true);

    host.status.set('error');
    fixture.detectChanges();
    const callout = fixture.debugElement.query(By.directive(GenericCallout));
    expect(callout).not.toBeNull();
    expect((callout.componentInstance as GenericCallout).tone()).toBe('danger');
    expect((callout.nativeElement as HTMLElement).textContent).toContain(
      'No pudimos traer tus desafíos. Probá de nuevo.',
    );
    const retryButton = (callout.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'generic-button button',
    )!;
    expect(retryButton.textContent?.trim()).toBe('Reintentar');
    retryButton.click();
    expect(host.onRetry).toHaveBeenCalledOnce();

    host.status.set('empty');
    fixture.detectChanges();
    const emptyState = fixture.debugElement.query(By.directive(GenericEmptyState));
    expect(emptyState).not.toBeNull();
    expect((emptyState.nativeElement as HTMLElement).textContent).toContain(
      'Todavía no tenés desafíos para reutilizar.',
    );

    host.items.set(SAMPLE_ITEMS);
    host.status.set('ready');
    fixture.detectChanges();
    typeSearch(fixture, 'inexistente');
    expect(fixture.debugElement.query(By.directive(GenericOptionCards))).toBeNull();
    expect(rootOf(fixture).textContent).toContain('No hay desafíos con ese nombre.');
  });
});
