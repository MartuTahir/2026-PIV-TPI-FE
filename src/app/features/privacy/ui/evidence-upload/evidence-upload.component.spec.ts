import { ComponentFixture, TestBed } from '@angular/core/testing';

import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PrivacyApi } from '../../data-access/privacy.api';

import { EVIDENCE_MAX_BYTES, EvidenceUploadComponent } from './evidence-upload.component';

const spanish = {
  'privacy.evidence.choose': 'Elegir archivo',
  'privacy.evidence.replace': 'Reemplazar archivo',
  'privacy.evidence.remove': 'Quitar',
  'privacy.evidence.uploading': 'Subiendo…',
  'privacy.evidence.chosen': 'Archivo elegido',
  'privacy.evidence.typeNotAllowed': 'Solo se aceptan archivos PDF, JPG o PNG.',
  'privacy.evidence.tooLarge': 'El archivo pesa más de 5 MB.',
  'privacy.evidence.failed': 'No pudimos subir el archivo.',
};

interface Internals {
  onSelected(files: File[]): void;
  remove(): void;
}

describe('EvidenceUploadComponent', () => {
  let uploadEvidence: ReturnType<typeof vi.fn>;
  let uploadStaffEvidence: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    uploadEvidence = vi.fn(() => of({ evidenceId: 'ev-1' }));
    uploadStaffEvidence = vi.fn(() => of({ evidenceId: 'ev-2' }));
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(spanish),
        { provide: PrivacyApi, useValue: { uploadEvidence, uploadStaffEvidence } },
      ],
    });
  });

  function render(inputs: Record<string, unknown> = {}): {
    fixture: ComponentFixture<EvidenceUploadComponent>;
    view: Internals;
  } {
    const fixture = TestBed.createComponent(EvidenceUploadComponent);
    fixture.componentRef.setInput('label', 'Comprobante');
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    return { fixture, view: fixture.componentInstance as unknown as Internals };
  }
  const text = (fixture: ComponentFixture<unknown>): string =>
    (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  const pdf = (size = 10): File =>
    new File([new Uint8Array(size)], 'dni.pdf', { type: 'application/pdf' });

  it('uploads the chosen file at once and shows it back with the way to remove it', () => {
    const { fixture, view } = render();
    view.onSelected([pdf()]);
    fixture.detectChanges();
    expect(uploadEvidence).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.value()).toEqual({ id: 'ev-1', name: 'dni.pdf' });
    expect(text(fixture)).toContain('dni.pdf');
    expect(text(fixture)).toContain('Quitar');
    expect(text(fixture)).toContain('Reemplazar archivo');
  });

  it('refuses a type the back end would refuse, before uploading', () => {
    const { fixture, view } = render();
    view.onSelected([new File(['x'], 'a.txt', { type: 'text/plain' })]);
    fixture.detectChanges();
    expect(uploadEvidence).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('Solo se aceptan archivos PDF, JPG o PNG.');
  });

  it('refuses a file over 5 MB, before uploading', () => {
    const { fixture, view } = render();
    view.onSelected([pdf(EVIDENCE_MAX_BYTES + 1)]);
    fixture.detectChanges();
    expect(uploadEvidence).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('más de 5 MB');
  });

  it('says it when the upload fails and keeps no file', () => {
    uploadEvidence.mockReturnValue(throwError(() => new Error('boom')));
    const { fixture, view } = render();
    view.onSelected([pdf()]);
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBeNull();
    expect(text(fixture)).toContain('No pudimos subir el archivo.');
  });

  it('removes the file', () => {
    const { fixture, view } = render();
    view.onSelected([pdf()]);
    view.remove();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBeNull();
    expect(text(fixture)).toContain('Elegir archivo');
  });

  it('uploads on behalf of the person when it is the staff', () => {
    const { view } = render({ staff: true, userId: '44444444-4444-4444-8444-444444444444' });
    view.onSelected([pdf()]);
    expect(uploadStaffEvidence).toHaveBeenCalledWith(
      expect.any(File),
      '44444444-4444-4444-8444-444444444444',
    );
    expect(uploadEvidence).not.toHaveBeenCalled();
  });
});
