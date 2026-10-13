import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OfferStatusToggleComponent } from './offer-status-toggle.component';

describe('OfferStatusToggleComponent', () => {
  let fixture: ComponentFixture<OfferStatusToggleComponent>;
  let host: HTMLElement;
  let emitted: boolean[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OfferStatusToggleComponent],
      providers: [provideSpanishI18n(), provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(OfferStatusToggleComponent);
    fixture.componentRef.setInput('active', true);
    fixture.componentRef.setInput('offerName', 'Escudo Rúnico');
    host = fixture.nativeElement as HTMLElement;
    emitted = [];
    fixture.componentInstance.statusChange.subscribe(value => emitted.push(value));
    fixture.detectChanges();
  });

  function setInput(
    name: 'active' | 'processing' | 'disabled' | 'error' | 'expired',
    value: boolean | string | null,
  ): void {
    fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  }

  function findButton(text: string): HTMLButtonElement | undefined {
    return Array.from(host.querySelectorAll('button')).find(button =>
      button.textContent?.trim().startsWith(text),
    );
  }

  function clickButton(text: string): void {
    findButton(text)?.click();
    fixture.detectChanges();
  }

  function mainButton(): HTMLButtonElement | null {
    return host.querySelector('.offer-status button');
  }

  function statusBadgeText(): string | undefined {
    return host.querySelector('generic-badge')?.textContent?.trim();
  }

  function dialog(): Element | null {
    return host.querySelector('[role="dialog"]');
  }

  /** Elements that a screen reader would announce on their own (live regions and status roles). */
  function announcingElements(): Element[] {
    return Array.from(host.querySelectorAll('[aria-live], [role="status"]')).filter(
      element => element.closest('[aria-hidden="true"]') === null,
    );
  }

  it('shows an active offer as "Activa" with the action to deactivate it', () => {
    expect(statusBadgeText()).toBe('Activa');
    expect(findButton('Desactivar')).toBeDefined();
  });

  it('shows an inactive offer as "Inactiva" with the action to activate it', () => {
    setInput('active', false);

    expect(statusBadgeText()).toBe('Inactiva');
    expect(findButton('Activar')).toBeDefined();
  });

  it('asks for confirmation before deactivating and does not emit yet', () => {
    clickButton('Desactivar');

    expect(dialog()).not.toBeNull();
    expect(emitted).toEqual([]);
  });

  it('does not leave a title attribute on the modal host (no native browser tooltip)', () => {
    expect(host.querySelector('generic-modal')?.hasAttribute('title')).toBe(false);

    clickButton('Desactivar');

    expect(host.querySelector('generic-modal')?.hasAttribute('title')).toBe(false);
  });

  it('still titles the confirmation dialog for assistive technology', () => {
    clickButton('Desactivar');

    expect(dialog()?.getAttribute('aria-label')).toBe('¿Desactivar esta oferta?');
    expect(host.querySelector('[role="dialog"] h2')?.textContent).toContain(
      '¿Desactivar esta oferta?',
    );
  });

  it('emits false and closes the confirmation when the deactivation is confirmed', () => {
    clickButton('Desactivar');
    clickButton('Sí, desactivar');

    expect(emitted).toEqual([false]);
    expect(dialog()).toBeNull();
  });

  it('does not emit when the deactivation is cancelled', () => {
    clickButton('Desactivar');
    clickButton('Cancelar');

    expect(emitted).toEqual([]);
    expect(dialog()).toBeNull();
  });

  it('activates an inactive offer without asking for confirmation', () => {
    setInput('active', false);

    clickButton('Activar');

    expect(emitted).toEqual([true]);
    expect(dialog()).toBeNull();
  });

  it('disables the action, shows the spinner and announces it while processing', () => {
    setInput('processing', true);

    const liveRegion = host.querySelector('[aria-live="polite"]');
    expect(mainButton()?.disabled).toBe(true);
    expect(host.querySelector('generic-spinner')).not.toBeNull();
    expect(liveRegion?.textContent).toContain('Desactivando la oferta');
  });

  it('announces the processing state only once (the spinner is hidden from assistive tech)', () => {
    setInput('processing', true);

    const announcers = announcingElements();
    expect(announcers.length).toBe(1);
    expect(announcers[0]?.getAttribute('aria-live')).toBe('polite');
    expect(host.querySelector('generic-spinner')?.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('announces the activation while an inactive offer is being activated', () => {
    setInput('active', false);
    setInput('processing', true);

    const liveRegion = host.querySelector('[aria-live="polite"]');
    expect(liveRegion?.textContent).toContain('Activando la oferta');
  });

  it('keeps the action label and the offer name on the button while processing', () => {
    setInput('processing', true);

    expect(mainButton()?.textContent).toContain('Desactivar');
    expect(mainButton()?.textContent).toContain('Escudo Rúnico');
  });

  it('ignores clicks that reach the host while processing', () => {
    setInput('processing', true);

    host.querySelector('.offer-status generic-button')?.dispatchEvent(new Event('click'));
    fixture.detectChanges();

    expect(emitted).toEqual([]);
    expect(dialog()).toBeNull();
  });

  it('stays disabled when the disabled input is set, even if not processing', () => {
    setInput('disabled', true);

    expect(mainButton()?.disabled).toBe(true);
  });

  it('includes the offer name in the action for screen readers', () => {
    expect(findButton('Desactivar')?.textContent).toContain('Escudo Rúnico');
  });

  it('shows the error of the last attempt as an alert', () => {
    setInput('error', 'No se pudo cambiar el estado. Probá de nuevo.');

    expect(host.querySelector('[role="alert"]')?.textContent).toContain('No se pudo cambiar');
  });

  it('shows an expired offer as Vencida and offers no action (US-6518 T03)', () => {
    setInput('expired', true);

    expect(statusBadgeText()).toBe('Vencida');
    expect(mainButton()).toBeNull();
    expect(host.textContent).toContain('Publicá una oferta nueva');
    expect(emitted).toEqual([]);
  });
});
