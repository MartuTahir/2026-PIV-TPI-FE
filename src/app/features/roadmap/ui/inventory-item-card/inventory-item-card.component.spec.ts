import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { InventoryItemCardComponent } from './inventory-item-card.component';
import type { InventoryItemView } from '../../data-access/inventory/inventory.models';

function item(over: Partial<InventoryItemView> = {}): InventoryItemView {
  return {
    itemInstanceId: 'inst-1',
    catalogItemId: 'ITEM-X',
    itemName: 'Vida extra',
    itemType: 'LIFE',
    itemEffect: 'Recupera una vida.',
    applicableChallengeScope: 'Todos',
    status: 'AVAILABLE',
    maxCharges: 3,
    remainingUses: 2,
    ...over,
  };
}

describe('InventoryItemCardComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InventoryItemCardComponent],
      providers: [provideSpanishI18n(), provideSpanishI18n()],
    }).compileComponents();
  });

  function render(value: InventoryItemView): ComponentFixture<InventoryItemCardComponent> {
    const fixture = TestBed.createComponent(InventoryItemCardComponent);
    fixture.componentRef.setInput('item', value);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<InventoryItemCardComponent>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function buttons(fixture: ComponentFixture<InventoryItemCardComponent>): HTMLButtonElement[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));
  }

  it('shows the name, the effect, the scope and the remaining uses', () => {
    const t = text(render(item()));
    expect(t).toContain('Vida extra');
    expect(t).toContain('Recupera una vida.');
    expect(t).toContain('Todos');
    expect(t).toContain('2 / 3');
  });

  it('translates the effect, type and scope codes Accounting sends', () => {
    const t = text(
      render(
        item({
          itemType: 'SHIELD',
          itemEffect: 'ABSORB_FAILURE',
          applicableChallengeScope: 'PRACTICAL_ONLY',
        }),
      ),
    );
    expect(t).toContain('Escudo: absorbe un fallo');
    expect(t).toContain('Escudo');
    expect(t).toContain('Solo prácticos');
    expect(t).not.toContain('ABSORB_FAILURE');
    expect(t).not.toContain('SHIELD');
    expect(t).not.toContain('PRACTICAL_ONLY');
  });

  it.each([
    ['AVAILABLE', 'disponible'],
    ['EQUIPPED', 'equipado'],
    ['RESERVED', 'reservado'],
    ['CONSUMED', 'consumido'],
  ])('labels the %s status in Spanish as "%s"', (status, label) => {
    const t = text(render(item({ status })));
    expect(t).toContain(label);
  });

  it('renders an unknown status verbatim instead of failing', () => {
    // Accounting types `status` as a free String on the backend.
    const t = text(render(item({ status: 'LEGACY_UNKNOWN' })));
    expect(t).toContain('LEGACY_UNKNOWN');
  });

  it.each([
    ['AVAILABLE', 'tpi-badge tpi-badge-success tpi-sm', true],
    ['EQUIPPED', 'tpi-badge tpi-badge-primary tpi-sm', true],
    ['RESERVED', 'tpi-badge tpi-badge-gold tpi-sm', true],
    ['CONSUMED', 'tpi-badge tpi-badge-outline tpi-sm', false],
    ['LEGACY_UNKNOWN', 'tpi-badge tpi-badge-outline tpi-sm', false],
  ] as const)('renders the %s badge with its family look', (status, classes, hasIcon) => {
    const fixture = render(item({ status }));
    const badge = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'generic-badge .tpi-badge',
    );
    expect(
      Array.from(badge?.classList ?? [])
        .sort()
        .join(' '),
    ).toBe(classes);
    expect(badge?.querySelector('generic-icon') !== null).toBe(hasIcon);
  });

  it('renders no action button: the card is read-only', () => {
    const fixture = render(item({ status: 'AVAILABLE', remainingUses: 2 }));
    expect(buttons(fixture)).toHaveLength(0);
    expect(text(fixture)).not.toContain('equipar');
    expect(text(fixture)).not.toContain('desequipar');
  });
});
