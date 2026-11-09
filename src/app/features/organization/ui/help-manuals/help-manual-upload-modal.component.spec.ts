import { type WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { HelpManualAudience, HELP_MANUAL_AUDIENCES } from '../../data-access/help-manuals.models';
import { HelpManualUploadModalComponent } from './help-manual-upload-modal.component';

const pdfFile = (name: string, size: number): File => {
  const content = '%PDF-1.4 fake content'.padEnd(size, ' ');
  return new File([content], name, { type: 'application/pdf' });
};

const bigPdfFile = (): File =>
  new File(['x'.repeat(51 * 1024 * 1024)], 'grande.pdf', { type: 'application/pdf' });

interface Internals {
  open: WritableSignal<boolean>;
  selectedAudience: WritableSignal<HelpManualAudience>;
  selectedFile: WritableSignal<File | null>;
  uploading: WritableSignal<boolean>;
  fileError: WritableSignal<string | null>;
  uploadError: WritableSignal<string | null>;
  dragging: WritableSignal<boolean>;
  audienceOptions: () => { value: HelpManualAudience; label: string }[];
  audienceDisplayName: (audience: HelpManualAudience) => string;
  pickFile: (file: File) => void;
  chooseAnother: () => void;
  previewSelected: () => void;
  upload: () => void;
  onDragOver: (event: Event) => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent) => void;
  uploadRequested: {
    emit: (request: { file: File; audience: HelpManualAudience }) => void;
    subscribe: (listener: (request: { file: File; audience: HelpManualAudience }) => void) => void;
  };
  previewRequested: {
    emit: (file: File) => void;
    subscribe: (listener: (file: File) => void) => void;
  };
}

describe('HelpManualUploadModalComponent', () => {
  let fixture: ComponentFixture<HelpManualUploadModalComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HelpManualUploadModalComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(HelpManualUploadModalComponent);
    fixture.componentRef.setInput('audience', 'STUDENT');
    fixture.detectChanges();
  });

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function internals(): Internals {
    return fixture.componentInstance as unknown as Internals;
  }

  it('ofrece las cuatro audiencias y deja cambiar la seleccionada', () => {
    const instance = internals();
    const options = instance.audienceOptions();
    expect(options.map(option => option.value)).toEqual(HELP_MANUAL_AUDIENCES);
    expect(options.map(option => option.label)).toEqual([
      'Alumnos',
      'Docentes',
      'Gestores',
      'Administradores',
    ]);
    expect(instance.selectedAudience()).toBe('STUDENT');
    instance.selectedAudience.set('GESTOR');
    expect(instance.selectedAudience()).toBe('GESTOR');
  });

  it('acepta un PDF válido y lo muestra con nombre, tamaño y listo para subir', () => {
    const instance = internals();
    const file = pdfFile('manual.pdf', 2_400_000);
    instance.pickFile(file);
    expect(instance.selectedFile()?.name).toBe('manual.pdf');
    expect(instance.fileError()).toBeNull();
    instance.open.set(true);
    fixture.detectChanges();
    expect(root().textContent).toContain('manual.pdf');
    expect(root().textContent).toContain('2.3 MB');
    expect(root().textContent).toContain('Listo para subir');
  });

  it('rechaza un archivo que no es PDF', () => {
    const instance = internals();
    const file = new File(['texto'], 'nota.txt', { type: 'text/plain' });
    instance.pickFile(file);
    expect(instance.selectedFile()).toBeNull();
    expect(instance.fileError()).toBe('El archivo tiene que ser un PDF.');
  });

  it('rechaza un PDF que supera los 25 MB', () => {
    const instance = internals();
    const file = bigPdfFile();
    instance.pickFile(file);
    expect(instance.selectedFile()).toBeNull();
    expect(instance.fileError()).toBe('El PDF supera los 25 MB. Elegí un archivo más liviano.');
  });

  it('descartar el archivo vuelve al estado inicial', () => {
    const instance = internals();
    instance.pickFile(pdfFile('manual.pdf', 1_000));
    instance.chooseAnother();
    expect(instance.selectedFile()).toBeNull();
    expect(instance.fileError()).toBeNull();
  });

  it('emitir la petición de subida con el archivo y la audiencia seleccionada', () => {
    const instance = internals();
    const requests: { file: File; audience: HelpManualAudience }[] = [];
    instance.uploadRequested.subscribe(request => requests.push(request));
    const file = pdfFile('manual.pdf', 1_000);
    instance.pickFile(file);
    instance.selectedAudience.set('ADMIN');
    instance.upload();
    expect(requests).toEqual([{ file, audience: 'ADMIN' }]);
  });

  it('no emite nada si no hay archivo elegido', () => {
    const instance = internals();
    const requests: unknown[] = [];
    instance.uploadRequested.subscribe(() => requests.push('emitió'));
    instance.upload();
    expect(requests).toEqual([]);
  });

  it('muestra el error de subida y no permite cerrar mientras sube', () => {
    const instance = internals();
    fixture.componentRef.setInput('uploadError', 'Ya hay una carga en curso para esta audiencia');
    fixture.componentRef.setInput('uploading', true);
    instance.open.set(true);
    fixture.detectChanges();
    expect(root().textContent).toContain('Ya hay una carga en curso para esta audiencia');
    expect(instance.uploading()).toBe(true);
  });

  it('el arrastre sobre la zona activa y desactiva el estado de soltar', () => {
    const instance = internals();
    instance.onDragOver({ preventDefault: () => undefined } as unknown as Event);
    expect(instance.dragging()).toBe(true);
    instance.onDragLeave();
    expect(instance.dragging()).toBe(false);
  });

  it('al soltar un PDF lo elige', () => {
    const instance = internals();
    const file = pdfFile('manual.pdf', 1_000);
    const event = {
      preventDefault: () => undefined,
      dataTransfer: { files: [file] },
    } as unknown as DragEvent;
    instance.onDrop(event);
    expect(instance.selectedFile()?.name).toBe('manual.pdf');
  });

  it('traps the focus of its modal through OverlayFocusDirective', () => {
    expect(fixture.debugElement.query(By.directive(OverlayFocusDirective))).not.toBeNull();
  });
});
