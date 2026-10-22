import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StudentAttemptService } from './student-attempt.service';
import { IntegrityTelemetryService } from './integrity-telemetry.service';

describe('IntegrityTelemetryService', () => {
  const sendTelemetry = vi.fn();
  let service: IntegrityTelemetryService;

  beforeEach(() => {
    // The 10 s batch timer starts with the service, so the fake clock has to exist before it does.
    vi.useFakeTimers();
    sendTelemetry.mockReset();
    sendTelemetry.mockReturnValue(new Subject());
    TestBed.configureTestingModule({
      providers: [
        IntegrityTelemetryService,
        { provide: StudentAttemptService, useValue: { sendTelemetry } },
      ],
    });
    service = TestBed.inject(IntegrityTelemetryService);
    service.start('attempt-1', () => 77);
  });

  afterEach(() => {
    service?.stop();
    vi.useRealTimers();
  });

  it('assigns increasing sequence numbers and sends at 200 events', () => {
    for (let index = 0; index < 200; index++) service.record('WINDOW_BLUR');
    expect(sendTelemetry).toHaveBeenCalledOnce();
    const events = sendTelemetry.mock.calls[0][1] as { seq: number; itemVersionId: number }[];
    expect(events).toHaveLength(200);
    expect(events[0].seq).toBe(0);
    expect(events[199].seq).toBe(199);
    expect(events[0].itemVersionId).toBe(77);
  });

  it('keeps a 10 second batch queued and retries the same seq after 429 Retry-After', () => {
    const first = new Subject<{ accepted: number }>();
    const second = new Subject<{ accepted: number }>();
    sendTelemetry.mockReturnValueOnce(first).mockReturnValueOnce(second);
    service.record('WINDOW_BLUR');
    vi.advanceTimersByTime(10_000);
    first.error(
      new HttpErrorResponse({ status: 429, headers: new HttpHeaders({ 'Retry-After': '3' }) }),
    );
    vi.advanceTimersByTime(2999);
    expect(sendTelemetry).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1);
    expect(sendTelemetry).toHaveBeenCalledTimes(2);
    expect(sendTelemetry.mock.calls[1][1]).toEqual(sendTelemetry.mock.calls[0][1]);
    second.next({ accepted: 1 });
    expect(service.pending()).toHaveLength(0);
  });

  it('retries the same batch after a network error', () => {
    const first = new Subject<{ accepted: number }>();
    const second = new Subject<{ accepted: number }>();
    sendTelemetry.mockReturnValueOnce(first).mockReturnValueOnce(second);
    service.record('WINDOW_BLUR');
    service.flush();
    first.error(new HttpErrorResponse({ status: 0 }));
    vi.advanceTimersByTime(1000);
    expect(sendTelemetry).toHaveBeenCalledTimes(2);
    expect(sendTelemetry.mock.calls[1][1]).toEqual(sendTelemetry.mock.calls[0][1]);
    second.next({ accepted: 1 });
  });

  it.each([400, 404, 409])('discards a rejected batch on %i without retry', status => {
    const response = new Subject<{ accepted: number }>();
    sendTelemetry.mockReturnValue(response);
    service.record('WINDOW_BLUR');
    service.flush();
    response.error(new HttpErrorResponse({ status }));
    expect(service.pending()).toHaveLength(0);
  });

  it.each(['copy', 'cut'] as const)(
    'recognizes selected text from a response field after %s',
    action => {
      const field = document.createElement('textarea');
      field.value = 'texto propio para mover';
      document.body.append(field);
      field.setSelectionRange('texto propio '.length, field.value.length);
      field.dispatchEvent(new Event(action, { bubbles: true }));

      expect(service.wasCopied('para mover')).toBe(true);
      expect(service.wasCopied('texto diferente')).toBe(false);
      field.remove();
    },
  );

  it('stops listening for copied text when the attempt stops', () => {
    const field = document.createElement('textarea');
    field.value = 'texto seleccionado';
    document.body.append(field);
    field.setSelectionRange(0, field.value.length);
    service.stop();
    service.start('attempt-1', () => 77);
    service.stop();
    field.dispatchEvent(new Event('cut', { bubbles: true }));

    expect(service.wasCopied('texto seleccionado')).toBe(false);
    field.remove();
  });

  it('uses a JSON beacon for pending events on pagehide', () => {
    const sendBeacon = vi.fn().mockReturnValue(true);
    vi.stubGlobal('navigator', { sendBeacon });
    service.record('PASTE', { length: 10, internal: false });
    window.dispatchEvent(new Event('pagehide'));
    expect(sendBeacon).toHaveBeenCalledOnce();
    const body = sendBeacon.mock.calls[0][1] as Blob;
    expect(body.type).toBe('application/json');
    expect(service.pending()).toHaveLength(0);
    vi.unstubAllGlobals();
  });
});
