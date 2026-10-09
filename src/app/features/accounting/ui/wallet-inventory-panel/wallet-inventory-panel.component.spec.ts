import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { USER_ACCOUNTING_MOCK } from '../../data-access/accounting.mock';
import type { CourseAccounting } from '../../data-access/accounting.models';
import { WalletInventoryPanelComponent } from './wallet-inventory-panel.component';

describe('WalletInventoryPanelComponent', () => {
  let fixture: ComponentFixture<WalletInventoryPanelComponent>;
  let host: HTMLElement;
  const [first, second] = USER_ACCOUNTING_MOCK.courses;

  const showCourse = (course: CourseAccounting): void => {
    fixture.componentRef.setInput('course', course);
    fixture.detectChanges();
  };
  const detail = (): string => host.querySelector('.detail')?.textContent?.trim() ?? '';
  const pickFirstItem = (): void => {
    host.querySelector<HTMLButtonElement>('button.pick')?.click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WalletInventoryPanelComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(WalletInventoryPanelComponent);
    host = fixture.nativeElement as HTMLElement;
    showCourse(first);
  });

  it('shows the detail of the picked item', () => {
    expect(detail()).toContain('Tocá un ítem');

    pickFirstItem();

    expect(host.querySelector('button.pick.selected')).not.toBeNull();
    expect(detail()).not.toContain('Tocá un ítem');
  });

  it('keeps the picked item while the same course refreshes (e.g. after equipping)', () => {
    pickFirstItem();

    showCourse({ ...first });

    expect(host.querySelector('button.pick.selected')).not.toBeNull();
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
    press('Equipar ítems');

    expect(market).toHaveBeenCalledTimes(1);
    expect(manage).toHaveBeenCalledTimes(1);
    expect(host.querySelector('footer [href]')).toBeNull();
  });

  it('forgets the picked item when the student switches to another course', () => {
    pickFirstItem();

    showCourse(second);

    expect(host.querySelector('button.pick.selected')).toBeNull();
    expect(detail()).toContain('Tocá un ítem');
  });

  it('clears the detail when the picked item is no longer available in the course', () => {
    pickFirstItem();
    expect(detail()).not.toContain('Tocá un ítem');

    showCourse({ ...first, unlockedItems: [] });

    expect(host.querySelector('button.pick.selected')).toBeNull();
    expect(detail()).toContain('Tocá un ítem');
  });
});
