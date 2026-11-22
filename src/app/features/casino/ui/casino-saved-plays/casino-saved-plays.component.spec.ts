import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CasinoSavedPlay } from '../../data-access/casino-play.models';
import { CasinoSavedPlaysComponent } from './casino-saved-plays.component';

const PLAYS: CasinoSavedPlay[] = [
  {
    playId: 1,
    game: 'ROULETTE',
    name: 'Docenas seguras',
    payload: { bets: [{ type: 'DOZEN', selection: 1, amount: 10 }] },
    version: 0,
    createdAt: '2026-11-20T15:00:00Z',
    updatedAt: '2026-11-20T15:00:00Z',
  },
];

describe('CasinoSavedPlaysComponent', () => {
  let fixture: ComponentFixture<CasinoSavedPlaysComponent>;

  function mount(inputs: {
    plays?: readonly CasinoSavedPlay[];
    canSave?: boolean;
    busy?: boolean;
    loading?: boolean;
  }): HTMLElement {
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(CasinoSavedPlaysComponent);
    fixture.componentRef.setInput('plays', inputs.plays ?? []);
    fixture.componentRef.setInput('canSave', inputs.canSave ?? true);
    fixture.componentRef.setInput('busy', inputs.busy ?? false);
    fixture.componentRef.setInput('loading', inputs.loading ?? false);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows friendly empty copy and emits save with trimmed name', () => {
    const host = mount({ plays: [], canSave: true });
    const onSave = vi.fn();
    fixture.componentInstance.save.subscribe(onSave);

    expect(host.textContent).toContain('Todavía no guardaste jugadas');

    const input = host.querySelector('input')!;
    input.value = '  Mi favorita  ';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    host.querySelector('form')?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(onSave).toHaveBeenCalledWith('Mi favorita');
  });

  it('keeps the typed name until the store confirms the save', () => {
    const host = mount({ plays: [], canSave: true });
    const input = host.querySelector('input')!;
    const submit = (): void => {
      input.value = 'Mi favorita';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      host.querySelector('form')?.dispatchEvent(new Event('submit'));
      fixture.componentRef.setInput('busy', true);
      fixture.detectChanges();
    };

    submit();
    fixture.componentRef.setInput('busy', false);
    fixture.componentRef.setInput('error', 'Ya tenés una jugada con ese nombre.');
    fixture.detectChanges();
    expect(input.value).toBe('Mi favorita');

    fixture.componentRef.setInput('error', '');
    submit();
    fixture.componentRef.setInput('busy', false);
    fixture.detectChanges();
    expect(input.value).toBe('');
  });

  it('emits apply and confirms delete via GenericConfirmModal', () => {
    const host = mount({ plays: PLAYS, canSave: false });
    const onApply = vi.fn();
    const onRemove = vi.fn();
    fixture.componentInstance.apply.subscribe(onApply);
    fixture.componentInstance.remove.subscribe(onRemove);

    const applyBtn = Array.from(host.querySelectorAll('button')).find(
      b => b.textContent?.trim() === 'Aplicar',
    );
    applyBtn?.click();
    expect(onApply).toHaveBeenCalledWith(PLAYS[0]);

    const deleteBtn = host.querySelector<HTMLButtonElement>('button[aria-label*="Eliminar"]')!;
    deleteBtn.click();
    fixture.detectChanges();

    expect(document.body.textContent).toContain('¿Eliminar «Docenas seguras»?');
    const confirmBtn = Array.from(
      document.querySelectorAll<HTMLButtonElement>('generic-confirm-modal button'),
    ).find(b => b.textContent?.trim() === 'Eliminar')!;
    confirmBtn.click();
    fixture.detectChanges();

    expect(onRemove).toHaveBeenCalledWith(1);
  });

  it('shows "Disponible pronto" instead of the form when the endpoint is not deployed (R12)', () => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(CasinoSavedPlaysComponent);
    fixture.componentRef.setInput('unavailable', true);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Disponible pronto');
    expect(host.querySelector('form')).toBeNull();
    expect(host.textContent).not.toContain('No pudimos');
  });
});
