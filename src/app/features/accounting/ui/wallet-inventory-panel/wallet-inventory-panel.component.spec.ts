import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { COURSES_FIXTURE } from '../../data-access/accounting.fixtures';
import type { CourseAccounting } from '../../data-access/accounting.models';
import { WalletInventoryPanelComponent } from './wallet-inventory-panel.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('WalletInventoryPanelComponent', () => {
  let fixture: ComponentFixture<WalletInventoryPanelComponent>;
  let host: HTMLElement;
  const [first] = COURSES_FIXTURE;

  const showCourse = (course: CourseAccounting): void => {
    fixture.componentRef.setInput('course', course);
    fixture.detectChanges();
  };
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [WalletInventoryPanelComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(WalletInventoryPanelComponent);
    host = fixture.nativeElement as HTMLElement;
    showCourse(first);
  });

  it('explains the item statuses from a help button beside the title, not inside it', () => {
    const trigger = host.querySelector<HTMLButtonElement>('app-help-hint button[aria-haspopup]');

    expect(trigger?.getAttribute('aria-label')).toBe('Ayuda: Ítems');
    expect(host.querySelector('.title-row #wallet-inventory-title')).not.toBeNull();
    expect(host.querySelector('h2 app-help-hint')).toBeNull();
  });

  it('puts Mercado first and Ver equipamiento last', () => {
    const labels = Array.from(host.querySelectorAll('footer generic-button')).map(b =>
      b.textContent?.trim(),
    );

    expect(labels).toEqual(['Mercado', 'Ver equipamiento']);
  });

  it('asks the page to open the market and the inventory instead of linking by itself', () => {
    const market = vi.fn<() => void>();
    const manage = vi.fn<() => void>();
    fixture.componentInstance.market.subscribe(market);
    fixture.componentInstance.manage.subscribe(manage);
    const press = (label: string): void =>
      Array.from(host.querySelectorAll<HTMLElement>('footer generic-button'))
        .find(button => button.textContent?.includes(label))
        ?.click();

    press('Mercado');
    press('Ver equipamiento');

    expect(market).toHaveBeenCalledTimes(1);
    expect(manage).toHaveBeenCalledTimes(1);
    expect(host.querySelector('footer [href]')).toBeNull();
  });

  it('shows the backpack rows with the equipped units, the free slots and the reserved count', () => {
    const badges = Array.from(host.querySelectorAll('.compartment generic-badge')).map(b =>
      b.textContent?.trim(),
    );

    expect(badges).toEqual(['Prácticos', 'Teóricos', 'Accesorios']);
    // Angular Avanzado: 3 equipped units fill 3 of the 9 slots.
    expect(host.querySelectorAll('.compartment app-accounting-item-slot').length).toBe(3);
    expect(host.querySelectorAll('.compartment generic-item-slot').length).toBe(6);
    expect(host.querySelector('.reserved')?.textContent).toContain('1 en uso en un desafío');
  });

  it('shows only the equipped items, without the available ones nor a detail line', () => {
    expect(host.textContent).not.toContain('Disponibles');
    expect(host.textContent).not.toContain('Tocá un ítem');
    expect(host.querySelectorAll('generic-item-tile').length).toBe(3);
  });

  it('counts every owned unit, in any state', () => {
    // Angular Avanzado: 7 available, 3 equipped, 1 reserved.
    expect(host.querySelector('.count')?.textContent).toContain('11 ítems');
  });
});
