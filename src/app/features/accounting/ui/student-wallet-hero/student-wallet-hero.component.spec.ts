import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { StudentWalletHeroComponent } from './student-wallet-hero.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('StudentWalletHeroComponent', () => {
  let fixture: ComponentFixture<StudentWalletHeroComponent>;
  let host: HTMLElement;

  const show = (coins: number, reservedCoins?: number): void => {
    fixture.componentRef.setInput('courseName', 'Prueba profe');
    fixture.componentRef.setInput('coins', coins);
    if (reservedCoins !== undefined) fixture.componentRef.setInput('reservedCoins', reservedCoins);
    fixture.detectChanges();
  };
  const text = (): string => (host.textContent ?? '').replace(/\s+/g, ' ');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [StudentWalletHeroComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(StudentWalletHeroComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  it('shows the course, the available coins and where they can be used', () => {
    show(1200);

    expect(text()).toContain('Prueba profe');
    expect(text()).toContain('Monedas disponibles');
    expect(text()).toContain('1.200');
    expect(text()).toContain('Disponibles para usar únicamente en Prueba profe.');
  });

  it('shows the reserved coins only when there are some', () => {
    show(200, 50);
    expect(text()).toContain('Monedas reservadas');
    expect(host.querySelector('.reserved-num')?.textContent).toContain('50');

    fixture.componentRef.setInput('reservedCoins', 0);
    fixture.detectChanges();

    expect(text()).not.toContain('Monedas reservadas');
    expect(host.querySelector('.reserved')).toBeNull();
  });

  it('keeps the help of the available coins, and of the reserved ones when shown', () => {
    show(200);
    expect(host.querySelectorAll('app-help-hint').length).toBe(1);

    fixture.componentRef.setInput('reservedCoins', 50);
    fixture.detectChanges();

    expect(host.querySelectorAll('app-help-hint').length).toBe(2);
  });

  it('asks for the movements of coins', () => {
    const asked = vi.fn();
    fixture.componentInstance.seeMovements.subscribe(asked);
    show(200);

    host.querySelector<HTMLButtonElement>('.see button')?.click();

    expect(text()).toContain('Ver movimientos de monedas');
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('names the section for assistive technology', () => {
    show(200);

    expect(host.querySelector('section')?.getAttribute('aria-label')).toBe(
      'Tus monedas en el curso',
    );
  });
});
