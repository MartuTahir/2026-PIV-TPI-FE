import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { COURSES_FIXTURE } from '../../data-access/accounting.fixtures';
import type { CourseAccounting } from '../../data-access/accounting.models';
import { WalletInventoryPanelComponent } from './wallet-inventory-panel.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('WalletInventoryPanelComponent', () => {
  let fixture: ComponentFixture<WalletInventoryPanelComponent>;
  let host: HTMLElement;
  const [first, second] = COURSES_FIXTURE;

  const showCourse = (course: CourseAccounting): void => {
    fixture.componentRef.setInput('course', course);
    fixture.detectChanges();
  };
  const detail = (): string => host.querySelector('.detail')?.textContent?.trim() ?? '';
  const pickFirstItem = (): void => {
    host.querySelector<HTMLButtonElement>('.items generic-item-tile button')?.click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: AuthService, useValue: { currentUser: signal({ role: 'student' }) } },
      ],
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

  it('shows the detail of the picked item', () => {
    expect(detail()).toContain('Tocá un ítem');

    pickFirstItem();

    expect(
      host.querySelector('.items generic-item-tile button[aria-pressed="true"]'),
    ).not.toBeNull();
    expect(detail()).not.toContain('Tocá un ítem');
  });

  it('keeps the picked item while the same course refreshes (e.g. after a reload)', () => {
    pickFirstItem();

    showCourse({ ...first });

    expect(
      host.querySelector('.items generic-item-tile button[aria-pressed="true"]'),
    ).not.toBeNull();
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
    press('Ver inventario');

    expect(market).toHaveBeenCalledTimes(1);
    expect(manage).toHaveBeenCalledTimes(1);
    expect(host.querySelector('footer [href]')).toBeNull();
  });

  it('forgets the picked item when the student switches to another course', () => {
    pickFirstItem();

    showCourse(second);

    expect(host.querySelector('.items generic-item-tile button[aria-pressed="true"]')).toBeNull();
    expect(detail()).toContain('Tocá un ítem');
  });

  it('clears the detail when the picked item is no longer available in the course', () => {
    pickFirstItem();
    expect(detail()).not.toContain('Tocá un ítem');

    showCourse({ ...first, unlockedItems: [] });

    expect(host.querySelector('.items generic-item-tile button[aria-pressed="true"]')).toBeNull();
    expect(detail()).toContain('Tocá un ítem');
  });

  it('shows the equipped items by scope and how many are reserved', () => {
    const badges = Array.from(host.querySelectorAll('.equipped generic-badge')).map(b =>
      b.textContent?.trim(),
    );

    expect(badges).toEqual(['Todos los desafíos', 'Teóricos']);
    expect(host.querySelector('.reserved')?.textContent).toContain('1 en uso en un desafío');
  });

  it('counts every owned unit, in any state', () => {
    // Angular Avanzado: 7 available, 3 equipped, 1 reserved.
    expect(host.querySelector('.count')?.textContent).toContain('11 ítems');
  });

  it('explains an equipped item too, with its scope and the units owned', () => {
    host.querySelector<HTMLButtonElement>('.equipped generic-item-tile button')?.click();
    fixture.detectChanges();

    expect(detail()).toContain(first.equippedItems[0].name);
    expect(detail()).toContain('Tenés 1');
  });
});
