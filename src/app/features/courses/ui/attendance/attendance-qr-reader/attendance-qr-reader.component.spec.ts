import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import {
  AttendanceQrReaderComponent,
  QrReaderFailure,
  qrReaderSupported,
} from './attendance-qr-reader.component';

describe('qrReaderSupported', () => {
  function view(overrides: Record<string, unknown>): Window & typeof globalThis {
    return {
      isSecureContext: true,
      BarcodeDetector: class {},
      navigator: { mediaDevices: { getUserMedia: () => Promise.resolve() } },
      ...overrides,
    } as unknown as Window & typeof globalThis;
  }

  it('needs the built-in detector, the camera and a secure page', () => {
    expect(qrReaderSupported(view({}))).toBe(true);
    expect(qrReaderSupported(view({ isSecureContext: false }))).toBe(false);
    expect(qrReaderSupported(view({ navigator: {} }))).toBe(false);
    const withoutDetector = view({});
    delete (withoutDetector as unknown as Record<string, unknown>)['BarcodeDetector'];
    expect(qrReaderSupported(withoutDetector)).toBe(false);
    expect(qrReaderSupported(null)).toBe(false);
  });
});

describe('AttendanceQrReaderComponent', () => {
  let fixture: ComponentFixture<AttendanceQrReaderComponent>;

  it('reports that the browser cannot read codes instead of failing', async () => {
    await TestBed.configureTestingModule({
      imports: [AttendanceQrReaderComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(AttendanceQrReaderComponent);
    const failed = vi.fn<(failure: QrReaderFailure) => void>();
    fixture.componentInstance.failed.subscribe(failed);

    fixture.componentRef.setInput('active', true);
    fixture.detectChanges();
    await fixture.whenStable();

    // jsdom has no BarcodeDetector and no camera.
    expect(failed).toHaveBeenCalledWith('unsupported');
  });
});
