import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { COURSES_FIXTURE } from '../../data-access/accounting.fixtures';
import type { AccountingItem, CourseAccounting } from '../../data-access/accounting.models';
import { EconomyStatsComponent } from './economy-stats.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('EconomyStatsComponent', () => {
  let fixture: ComponentFixture<EconomyStatsComponent>;
  let host: HTMLElement;
  const [course] = COURSES_FIXTURE;

  const item = (
    id: string,
    kind: string,
    art: AccountingItem['art'],
    quantity: number,
  ): AccountingItem => ({
    id,
    name: id,
    art,
    kind,
    scope: 'ALL',
    quantity,
  });
  const show = (value: CourseAccounting): void => {
    fixture.componentRef.setInput('course', value);
    fixture.detectChanges();
  };
  const text = (): string => (host.textContent ?? '').replace(/\s+/g, ' ');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n(), provideRouter([])],
      imports: [EconomyStatsComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(EconomyStatsComponent);
    host = fixture.nativeElement as HTMLElement;
    show(course);
  });

  it('shows lives, coins and the XP left to the next level', () => {
    expect(text()).toContain('4/5');
    expect(text()).toContain('450');
    expect(text()).toContain('4.540');
    expect(text()).toContain('340 / 700');
    expect(text()).toContain('Nivel 8 · faltan 360 XP para el 9');
  });

  it('shows the latest XP as the kit empty state, with its icon', () => {
    fixture.componentRef.setInput('parts', 'xp');
    fixture.detectChanges();
    const empty = host.querySelector('.xp-recent generic-empty-state');

    expect(empty?.querySelector('generic-icon')).not.toBeNull();
    expect(empty?.textContent).toContain('Sin detalle de XP');
    expect(empty?.textContent).toContain('Por ahora Roadmap solo informa tu XP total del curso');
  });

  describe('help', () => {
    const triggers = (): HTMLButtonElement[] =>
      Array.from(host.querySelectorAll<HTMLButtonElement>('app-help-hint button[aria-haspopup]'));

    it('explains coins, reserved coins and lives, each next to its own name, and leaves XP without help', () => {
      const labels = triggers().map(button => button.getAttribute('aria-label'));

      expect(labels).toEqual(['Ayuda: Monedas', 'Ayuda: Monedas reservadas', 'Ayuda: Vidas']);
      expect(host.querySelector('.xp app-help-hint')).toBeNull();
      expect(host.querySelector('.reserved .res-name app-help-hint')).not.toBeNull();
      expect(host.querySelector('.lives .res-name app-help-hint')).not.toBeNull();
      expect(host.querySelector('.coins .res-name app-help-hint')).not.toBeNull();
    });

    it('opens the definition of coins from its button', async () => {
      triggers()[0].click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const panel = document.querySelector('[role="dialog"]');
      expect(panel?.textContent).toContain('Las monedas son lo que ganás en la plataforma');
    });

    it('does not take over the filter buttons of lives and coins', () => {
      const emitted = vi.fn();
      fixture.componentInstance.filter.subscribe(emitted);

      triggers()[0].click();

      expect(emitted).not.toHaveBeenCalled();
    });
  });

  it('says the last level is the maximum instead of pointing to a next one', () => {
    show({ ...course, level: 10, currentXp: 1000, levelXp: 1000 });

    expect(text()).toContain('Nivel 10 · nivel máximo');
    expect(text()).not.toContain('para el 11');
  });

  it('says the XP is unavailable instead of showing a level it does not know', () => {
    show({ ...course, xpUnavailable: true });

    expect(text()).toContain('XP no disponible');
    expect(text()).not.toContain('Nivel');
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('does not talk about life potions: buying a life credits lives, it creates no item', () => {
    show({ ...course, unlockedItems: [item('potion', 'LIFE', { kind: 'heart', tier: 1 }, 2)] });

    expect(text()).not.toContain('poción');
    expect(text()).not.toContain('pociones');
  });

  it('offers a shortcut to filter the movements by lives or coins', () => {
    const filter = vi.fn<(resource: string) => void>();
    fixture.componentInstance.filter.subscribe(filter);

    const links = Array.from(host.querySelectorAll<HTMLButtonElement>('generic-button button'));
    links[0].click();
    links[1].click();

    expect(filter.mock.calls).toEqual([['coins'], ['lives']]);
  });

  it('shows the coins held by auction bids next to the coins, with a link to the auctions of the course', () => {
    const cells = Array.from(host.querySelectorAll('.res')).map(cell => cell.classList[1]);
    const reserved = host.querySelector('.res.reserved')!;
    const link = reserved.querySelector<HTMLAnchorElement>('a[genericButton]');

    expect(cells.slice(0, 3)).toEqual(['coins', 'reserved', 'lives']);
    expect(reserved.textContent).toContain('Monedas reservadas');
    expect(reserved.querySelector('.res-num')?.textContent?.trim()).toBe('120');
    expect(link?.textContent).toContain('Ver mis subastas');
    expect(link?.getAttribute('href')).toBe(`/marketplace/course/${course.courseId}/auctions`);
  });

  it('marks the cell of the active filter and offers to clear it', () => {
    const filter = vi.fn<(resource: string) => void>();
    fixture.componentInstance.filter.subscribe(filter);
    fixture.componentRef.setInput('active', 'coins');
    fixture.detectChanges();

    const coins = host.querySelector('.res.coins');
    expect(coins?.classList).toContain('active');
    expect(coins?.textContent).toContain('Quitar filtro');
    coins?.querySelector<HTMLButtonElement>('generic-button button')?.click();

    expect(filter).toHaveBeenCalledWith('all');
  });
});
