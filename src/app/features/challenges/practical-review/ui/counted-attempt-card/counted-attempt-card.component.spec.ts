import { provideSystemSettingsTesting } from '../../../../../core/config/system-settings/system-settings.testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { CountedAttemptView } from '../../data-access/attempt-feedback.rules';
import { CountedAttemptCardComponent } from './counted-attempt-card.component';

const view = (patch: Partial<CountedAttemptView> = {}): CountedAttemptView => ({
  isThisAttempt: true,
  otherAttemptId: null,
  countedScore: 85,
  rule: 'BEST',
  attemptsLeft: 1,
  ...patch,
});

describe('CountedAttemptCardComponent', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideSystemSettingsTesting(), provideSpanishI18n(), provideRouter([])],
    }),
  );

  const render = (counted: CountedAttemptView | null): HTMLElement => {
    const fixture = TestBed.createComponent(CountedAttemptCardComponent);
    fixture.componentRef.setInput('counted', counted);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('renders nothing while no attempt counts yet', () => {
    expect(render(null).querySelector('[data-testid="counted-attempt"]')).toBeNull();
  });

  it('says the reviewed attempt is the one that counts, without a link', () => {
    const host = render(view());
    expect(host.textContent).toContain('Este es el intento que cuenta');
    expect(host.querySelector('[data-testid="counted-attempt-link"]')).toBeNull();
  });

  it('links to the review of the attempt that counts when it is another one', () => {
    const host = render(view({ isThisAttempt: false, otherAttemptId: 'a3' }));
    expect(host.textContent).toContain('Para este nodo cuenta otro intento');
    const link = host.querySelector<HTMLAnchorElement>('[data-testid="counted-attempt-link"]');
    expect(link?.getAttribute('href')).toBe('/attempts/a3/review');
    expect(link?.textContent).toContain('Ver el intento que cuenta');
  });

  it('explains the BEST rule', () => {
    expect(render(view({ rule: 'BEST' })).textContent).toContain('Cuenta tu mejor intento.');
  });

  it('explains the LAST rule', () => {
    expect(render(view({ rule: 'LAST' })).textContent).toContain(
      'Cuenta tu último intento cerrado.',
    );
  });

  it('explains the FIRST_PASSED rule', () => {
    expect(render(view({ rule: 'FIRST_PASSED' })).textContent).toContain(
      'Cuenta tu primer intento aprobado.',
    );
  });

  it('omits the rule line when the rule is unknown', () => {
    expect(
      render(view({ rule: null })).querySelector('[data-testid="counted-attempt-rule"]'),
    ).toBeNull();
  });

  it('shows the counted score formatted for the interface language', () => {
    const score = render(view({ countedScore: 76.5 })).querySelector(
      '[data-testid="counted-attempt-score"]',
    );
    expect(score?.textContent).toContain('Nota que cuenta: 76,5.');
  });

  it('shows a zero counted score instead of hiding it', () => {
    const score = render(view({ countedScore: 0 })).querySelector(
      '[data-testid="counted-attempt-score"]',
    );
    expect(score?.textContent).toContain('Nota que cuenta: 0.');
  });

  it('omits the score line when Motor sends no counted score', () => {
    expect(
      render(view({ countedScore: null })).querySelector('[data-testid="counted-attempt-score"]'),
    ).toBeNull();
  });

  it('leaves the attempts left to the page budget line', () => {
    expect(render(view({ attemptsLeft: 2 })).textContent).not.toContain('Intentos restantes');
  });
});
