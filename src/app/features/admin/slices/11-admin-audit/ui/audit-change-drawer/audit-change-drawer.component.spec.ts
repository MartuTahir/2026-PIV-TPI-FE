import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { AuditEntry } from '../../data-access/admin-audit.models';
import { AuditChangeDrawerComponent } from './audit-change-drawer.component';

const CHANGE: AuditEntry = {
  eventId: 'evt-1',
  eventType: 'PARAMETER_CHANGED',
  occurredAt: '2026-10-20T17:30:00Z',
  payload: { resource: 'PAR-13', reason: 'Ajuste de la cátedra' },
  entityKey: 'PAR-13',
  summaryLabel: 'Intentos por desafío',
  oldValue: 3,
  newValue: 5,
};

describe('AuditChangeDrawerComponent (S3-15)', () => {
  let fixture: ComponentFixture<AuditChangeDrawerComponent>;

  const render = (entry: AuditEntry | null): HTMLElement => {
    fixture.componentRef.setInput('entry', entry);
    fixture.componentRef.setInput('title', entry?.summaryLabel ?? '');
    fixture.componentRef.setInput('subtitle', 'Cambio de parámetro · 20/10/2026 14:30');
    fixture.detectChanges();
    return document.body;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(AuditChangeDrawerComponent);
  });

  it('withoutEntry_keepsTheDrawerClosed', () => {
    // GIVEN no entry chosen

    // WHEN
    render(null);

    // THEN
    expect(fixture.componentInstance.entry()).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('app-audit-diff')).toBeNull();
  });

  it('withEntry_showsTheComparisonAndTheReason', () => {
    // GIVEN
    const entry = CHANGE;

    // WHEN
    const page = render(entry);

    // THEN
    expect(page.querySelector('app-audit-diff')).not.toBeNull();
    expect(page.textContent).toContain('Intentos por desafío');
    expect(page.textContent).toContain('Motivo:');
    expect(page.textContent).toContain('Ajuste de la cátedra');
  });

  it('entryWithoutValues_saysItCarriesNoDetail', () => {
    // GIVEN an entry from a backend that predates the before/after (BE #215)
    const entry: AuditEntry = { ...CHANGE, oldValue: null, newValue: null, payload: null };

    // WHEN
    const page = render(entry);

    // THEN
    expect(page.querySelector('app-audit-diff')).toBeNull();
    expect(page.textContent).toContain('Esta entrada no trae el detalle del cambio.');
  });

  it('closingTheDrawer_emitsClosed', () => {
    // GIVEN
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    render(CHANGE);

    // WHEN
    const close = document.body.querySelector<HTMLButtonElement>(
      'generic-drawer button[aria-label="Cerrar"]',
    );
    close?.click();
    fixture.detectChanges();

    // THEN
    expect(close).not.toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
  });
});
