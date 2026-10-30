import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { AuditEntry } from '../../data-access/admin-audit.models';
import { AuditChangeDrawerComponent, COPIED_FEEDBACK_MS } from './audit-change-drawer.component';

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
    fixture.componentRef.setInput('heading', entry?.summaryLabel ?? '');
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

  it('withEntry_explainsBeforeAndAfterBesideItsHeadingNotInsideIt', () => {
    // GIVEN / WHEN
    const page = render(CHANGE);

    // THEN: one help, named after its topic, and outside every heading
    const triggers = Array.from(
      page.querySelectorAll<HTMLButtonElement>('app-help-hint button[aria-haspopup]'),
    );
    expect(triggers).toHaveLength(1);
    expect(triggers.map(button => button.getAttribute('aria-label'))).toEqual([
      'Ayuda: Antes y después',
    ]);
    expect(triggers[0].closest('h1, h2, h3, h4, [role="heading"]')).toBeNull();

    // AND the heading it explains is a level 3, under the drawer title
    const heading = page.querySelector('.title-row generic-title [role="heading"]');
    expect(heading?.getAttribute('aria-level')).toBe('3');
    expect(heading?.textContent?.trim()).toBe('Antes y después');
  });

  it('creationEntry_explainsBeforeAndAfterToo', () => {
    // GIVEN a parameter created from the catalog: no previous value
    const creation: AuditEntry = {
      ...CHANGE,
      eventType: 'PARAMETER_DEFINITION_CREATED',
      oldValue: null,
      newValue: { param_key: 't10.unit.characters_limit', default_value: 500 },
    };

    // WHEN
    const page = render(creation);

    // THEN
    const triggers = page.querySelectorAll('app-help-hint button[aria-haspopup]');
    expect(triggers).toHaveLength(1);
    expect(page.textContent).toContain('nuevo registro');
  });

  it('helpOpen_escape_closesOnlyTheHelpAndGivesTheFocusBackToItsButton', async () => {
    // GIVEN the help open inside the drawer
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    const page = render(CHANGE);
    const trigger = page.querySelector<HTMLButtonElement>('app-help-hint button[aria-haspopup]');
    trigger?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const help = (): HTMLElement | null =>
      document.querySelector<HTMLElement>('[role="dialog"][aria-label="Antes y después"]');
    expect(help()).not.toBeNull();

    // WHEN
    help()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    // THEN the help closes, the drawer stays open and the focus is back on the 'i'
    expect(help()).toBeNull();
    expect(closed).not.toHaveBeenCalled();
    expect(page.querySelector('app-audit-diff')).not.toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('entryWithoutValues_saysItCarriesNoDetail', () => {
    // GIVEN an entry from a backend that predates the before/after (BE #215)
    const entry: AuditEntry = { ...CHANGE, oldValue: null, newValue: null, payload: null };

    // WHEN
    const page = render(entry);

    // THEN
    expect(page.querySelector('app-audit-diff')).toBeNull();
    expect(page.textContent).toContain('Esta entrada no trae el detalle del cambio.');
    expect(page.querySelector('app-help-hint')).toBeNull();
  });

  describe('trace', () => {
    const TRACEPARENT = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

    afterEach(() => {
      vi.useRealTimers();
      if (originalClipboard) {
        Object.defineProperty(navigator, 'clipboard', originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, 'clipboard');
      }
    });

    /** Replaces the read-only `navigator.clipboard` of jsdom with a spy. */
    function stubClipboard(): ReturnType<typeof vi.fn> {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      return writeText;
    }

    it('entryWithTrace_showsItWhole', () => {
      // GIVEN
      const entry: AuditEntry = { ...CHANGE, correlationId: TRACEPARENT };

      // WHEN
      const page = render(entry);

      // THEN: support needs the whole id, not a preview
      expect(page.querySelector('.trace-id')?.textContent?.trim()).toBe(TRACEPARENT);
      expect(page.textContent).toContain('Traza');
    });

    it('entryWithoutTrace_saysNoneWasRecorded', () => {
      // GIVEN
      const entry: AuditEntry = { ...CHANGE, correlationId: '  ' };

      // WHEN
      const page = render(entry);

      // THEN
      expect(page.querySelector('.trace-id')).toBeNull();
      expect(page.textContent).toContain('Sin traza registrada');
    });

    it('copyButton_click_copiesTheTraceAndAnnouncesIt', async () => {
      // GIVEN
      vi.useFakeTimers();
      const writeText = stubClipboard();
      const page = render({ ...CHANGE, correlationId: TRACEPARENT });
      const button = page.querySelector<HTMLButtonElement>('.trace button');

      // WHEN
      button?.click();
      await Promise.resolve();
      fixture.detectChanges();

      // THEN
      expect(button?.getAttribute('aria-label')).toBe('Copiar traza');
      expect(writeText).toHaveBeenCalledWith(TRACEPARENT);
      expect(page.querySelector('[aria-live="polite"]')?.textContent?.trim()).toBe('Traza copiada');
    });

    it('copyButton_clipboardRefusesTheWrite_announcesNothing', async () => {
      // GIVEN
      const writeText = stubClipboard();
      writeText.mockRejectedValue(new Error('NotAllowedError'));
      const page = render({ ...CHANGE, correlationId: TRACEPARENT });

      // WHEN
      await fixture.componentInstance.copyTrace(TRACEPARENT);
      fixture.detectChanges();

      // THEN: "copied" is never said for a trace the clipboard did not take
      expect(fixture.componentInstance.copied()).toBeNull();
      expect(page.querySelector('[aria-live="polite"]')?.textContent?.trim()).toBe('');
    });

    it('copyTrace_withATraceThatIsNotText_neverTouchesTheClipboard', async () => {
      // GIVEN a malformed payload reached the drawer
      const writeText = stubClipboard();
      render({ ...CHANGE, correlationId: TRACEPARENT });

      // WHEN
      await fixture.componentInstance.copyTrace(42);
      fixture.detectChanges();

      // THEN
      expect(writeText).not.toHaveBeenCalled();
      expect(fixture.componentInstance.copied()).toBeNull();
    });

    it('copyTrace_withoutAClipboard_announcesNothing', async () => {
      // GIVEN a browser where the clipboard API is not exposed
      Reflect.deleteProperty(navigator, 'clipboard');
      const page = render({ ...CHANGE, correlationId: TRACEPARENT });

      // WHEN
      await fixture.componentInstance.copyTrace(TRACEPARENT);
      fixture.detectChanges();

      // THEN: the button still works, it just has nothing to confirm
      expect(fixture.componentInstance.copied()).toBeNull();
      expect(page.querySelector('[aria-live="polite"]')?.textContent?.trim()).toBe('');
    });

    it('copyButton_afterTheFeedbackTime_goesBackToCopy', async () => {
      // GIVEN
      vi.useFakeTimers();
      stubClipboard();
      const page = render({ ...CHANGE, correlationId: TRACEPARENT });
      page.querySelector<HTMLButtonElement>('.trace button')?.click();
      await Promise.resolve();

      // WHEN
      vi.advanceTimersByTime(COPIED_FEEDBACK_MS);
      fixture.detectChanges();

      // THEN
      expect(fixture.componentInstance.copied()).toBeNull();
      expect(page.querySelector('[aria-live="polite"]')?.textContent?.trim()).toBe('');
    });
  });

  it('backendEnglishReason_isShownTranslated', () => {
    // GIVEN a creation whose reason the backend wrote in English
    const creation: AuditEntry = {
      ...CHANGE,
      eventType: 'PARAMETER_DEFINITION_CREATED',
      oldValue: null,
      newValue: { param_key: 'PAR-30' },
      payload: { reason: 'Initial dynamic parameter definition creation' },
    };

    // WHEN
    const page = render(creation);

    // THEN
    expect(page.textContent).toContain('Alta inicial del parámetro dinámico');
    expect(page.textContent).not.toContain('Initial dynamic parameter definition creation');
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
