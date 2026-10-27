import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import { SystemSettingsService } from '../../../../core/config/system-settings';
import { provideSystemSettingsTesting } from '../../../../core/config/system-settings/system-settings.testing';
import { InventoryHudComponent } from './inventory-hud.component';
import { InventoryItemCardComponent } from '../inventory-item-card/inventory-item-card.component';
import { LivesComponent } from '../lives/lives.component';
import { MAX_LIVES, inventorySeed } from '../../data-access/mocks/inventory.seed';
import { COURSE_SEED_ID, DEMO_STUDENT_ID } from '../../data-access/mocks/seed';
import type { InventoryView } from '../../data-access/inventory/inventory.models';

function view(over: Partial<InventoryView> = {}): InventoryView {
  return { ...inventorySeed(COURSE_SEED_ID, DEMO_STUDENT_ID), ...over };
}

describe('InventoryHudComponent', () => {
  it('updates the stale timestamp when Backoffice changes the clock or zone', () => {
    const fixture = render(view({ stale: true, retrievedAt: '2026-10-17T01:30:00Z' }));
    expect(text(fixture)).toContain('16/10/2026 22:30');
    const settings = TestBed.inject(SystemSettingsService);
    settings.update('SYS-03', 'yyyy-MM-dd hh:mm a').subscribe();
    fixture.detectChanges();
    expect(text(fixture)).toContain('2026-10-16 10:30');
    expect(text(fixture)).not.toContain('22:30');
    settings.update('SYS-02', 'UTC').subscribe();
    fixture.detectChanges();
    expect(text(fixture)).toContain('2026-10-17 01:30');
  });
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InventoryHudComponent],
      providers: [provideSystemSettingsTesting(), provideSpanishI18n(), provideSpanishI18n()],
    }).compileComponents();
  });

  function render(value: InventoryView): ComponentFixture<InventoryHudComponent> {
    const fixture = TestBed.createComponent(InventoryHudComponent);
    fixture.componentRef.setInput('view', value);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<InventoryHudComponent>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function sel(fixture: ComponentFixture<InventoryHudComponent>, selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  // `DebugElement.componentInstance` is `any` in the Angular API, so it is narrowed
  // once here instead of on every use.
  function cardsOf(fixture: ComponentFixture<InventoryHudComponent>): InventoryItemCardComponent[] {
    return fixture.debugElement
      .queryAll(By.directive(InventoryItemCardComponent))
      .map(c => c.componentInstance as InventoryItemCardComponent);
  }

  function livesOf(fixture: ComponentFixture<InventoryHudComponent>): LivesComponent {
    const debug = fixture.debugElement.query(By.directive(LivesComponent));
    if (!debug) {
      throw new Error('app-lives was not rendered');
    }
    return debug.componentInstance as LivesComponent;
  }

  it('shows the current lives, never the reserved ones', () => {
    const fixture = render(view({ currentLives: 2, reservedLives: 1, freeLives: 1 }));
    // `app-lives` receives currentLives only.
    const lives = livesOf(fixture);
    expect(lives.current()).toBe(2);
    expect(lives.max()).toBe(MAX_LIVES);
    expect(text(fixture)).toContain('2 de 3 vidas');
    expect(text(fixture)).toContain('1 libres');
  });

  it('renders one card per item, keyed by instance', () => {
    const v = view();
    const fixture = render(v);
    const cards = cardsOf(fixture);
    expect(cards).toHaveLength(v.items.length);
  });

  it('shows no empty state when there are items', () => {
    expect(sel(render(view()), 'generic-empty-state')).toBeNull();
  });

  it('shows the empty state instead of the list when nothing is owned', () => {
    const fixture = render(view({ items: [] }));
    expect(sel(fixture, 'generic-empty-state')).not.toBeNull();
    expect(fixture.debugElement.queryAll(By.directive(InventoryItemCardComponent))).toHaveLength(0);
  });

  it('hides the degradation notice while the data is current', () => {
    expect(sel(render(view()), 'generic-callout')).toBeNull();
  });

  it('shows the degradation notice with the backend text and the read instant', () => {
    const fixture = render(view({ stale: true, notice: 'Accounting no respondió' }));
    const t = text(fixture);
    expect(sel(fixture, 'generic-callout')).not.toBeNull();
    expect(t).toContain('Datos desactualizados');
    expect(t).toContain('Accounting no respondió');
    expect(t).toContain('Última lectura');
  });

  it('says when the data was last read in words, not as the raw instant (HU-16 CA3)', () => {
    const at = '2026-10-16T15:30:00Z';
    const t = text(
      render(view({ stale: true, notice: 'Accounting no respondió', retrievedAt: at })),
    );

    expect(t).not.toContain(at);
    expect(t).toMatch(/Última lectura: 16\/10/);
  });

  it('keeps the text the backend sent when the read instant cannot be parsed', () => {
    const t = text(render(view({ stale: true, notice: null, retrievedAt: 'sin fecha' })));

    expect(t).toContain('Última lectura: sin fecha');
  });

  it('falls back to a default notice when the backend sends a stale view with no text', () => {
    const fixture = render(view({ stale: true, notice: null }));
    expect(text(fixture)).toContain('Accounting no respondió');
  });

  it('still lists the items while degraded: the last known data is shown', () => {
    const v = view({ stale: true, notice: 'Accounting no respondió' });
    const fixture = render(v);
    expect(sel(fixture, 'generic-callout')).not.toBeNull();
    expect(fixture.debugElement.queryAll(By.directive(InventoryItemCardComponent))).toHaveLength(
      v.items.length,
    );
  });

  it('emits refresh from the degraded notice', () => {
    const fixture = render(view({ stale: true, notice: 'Accounting no respondió' }));
    let refreshed = 0;
    fixture.componentInstance.refresh.subscribe(() => refreshed++);
    const button = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find(b => b.textContent?.includes('volver a intentar'));
    button?.click();
    expect(refreshed).toBe(1);
  });

  it('offers no equip or unequip control: the HUD is read-only', () => {
    const fixture = render(view());
    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).map(b => b.textContent ?? '');
    expect(buttons.some(b => b.includes('equipar'))).toBe(false);
    expect(buttons.some(b => b.includes('desequipar'))).toBe(false);
  });
});

// Register the locale used by the real regional formatter.
beforeEach(() => registerLocaleData(localeEsAr, 'es-AR'));
