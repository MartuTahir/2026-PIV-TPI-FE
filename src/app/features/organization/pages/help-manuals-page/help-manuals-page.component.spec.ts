import { signal, type WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { HelpManual, HelpManualAudience } from '../../data-access/help-manuals.models';
import { HelpManualsService } from '../../data-access/help-manuals.service';
import { HelpManualsPageComponent } from './help-manuals-page.component';

const sampleManual = (
  audience: HelpManualAudience,
  overrides: Partial<HelpManual> = {},
): HelpManual => ({
  id: `manual-${audience}`,
  audience,
  version: 'v1',
  status: 'ACTIVE',
  file: { name: 'manual-ayuda.pdf', size: 2_400_000 },
  failureReason: null,
  sourceFormat: 'PDF',
  report: null,
  activatedAt: null,
  ...overrides,
});

const indexingManual = (audience: HelpManualAudience): HelpManual => ({
  id: `manual-${audience}`,
  audience,
  version: 'v1',
  status: 'INDEXING',
  file: { name: 'manual-ayuda.pdf', size: 2_400_000 },
  failureReason: null,
  sourceFormat: 'PDF',
  report: null,
  activatedAt: null,
});

// i18n-exempt: test data mirrors a Spanish report the backend writes
const markdownManual = (
  audience: HelpManualAudience,
  overrides: Partial<HelpManual> = {},
): HelpManual =>
  sampleManual(audience, {
    file: { name: 'ManualAlumno.zip', size: 412_345 },
    sourceFormat: 'MARKDOWN',
    activatedAt: '2026-11-13T15:04:05Z',
    report: {
      publishedFeatures: 49,
      skippedFeatures: 1,
      imageCount: 9,
      warningCount: 0,
      entries: [
        {
          severity: 'SKIPPED',
          code: 'FEATURE_WITHOUT_BLOCKS',
          featureNumber: '1.1',
          featureTitle: 'Acceso al curso', // i18n-exempt: backend text
          message: 'No tiene ninguno de los cinco apartados del molde.', // i18n-exempt: backend text
          line: 9,
        },
      ],
    },
    ...overrides,
  });

interface ManualsResource {
  value: WritableSignal<HelpManual[] | undefined>;
  error: WritableSignal<unknown>;
  hasValue: WritableSignal<boolean>;
  isLoading: WritableSignal<boolean>;
  reload: ReturnType<typeof vi.fn>;
}

const resource: ManualsResource = {
  value: signal<HelpManual[] | undefined>([]),
  error: signal<unknown>(null),
  hasValue: signal(true),
  isLoading: signal(false),
  reload: vi.fn(),
};

const fileRequest = vi.fn((): Observable<Blob> => of(new Blob(['%PDF'])));

const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };

interface Internals {
  uploadOpen: WritableSignal<boolean>;
  uploadAudience: WritableSignal<HelpManualAudience>;
  uploadError: WritableSignal<string | null>;
  uploading: WritableSignal<boolean>;
  uploadProgress: WritableSignal<number | null>;
  downloadMarkdown: (row: Record<string, unknown>) => void;
  discardOpen: WritableSignal<boolean>;
  discardTarget: WritableSignal<HelpManual | null>;
  previewOpen: WritableSignal<boolean>;
  previewActionsDisabled: () => boolean;
  previewSource: WritableSignal<string | null>;
  previewLoading: WritableSignal<boolean>;
  previewError: WritableSignal<string>;
  openPreview: (row: Record<string, unknown>) => void;
  retry: () => void;
  onUploadRequested: (request: { file: File; audience: HelpManualAudience }) => void;
  openUpload: (manual: HelpManual | null) => void;
  discard: (manual: HelpManual) => void;
  confirmUpload: () => void;
  confirmUploadOpen: WritableSignal<boolean>;
  menuItems: (row: {
    audience: HelpManualAudience;
    indexing: boolean;
  }) => { id: string; label: string; danger?: boolean; disabled?: boolean }[];
  runMenu: (row: { audience: HelpManualAudience }, item: { id: string }) => void;
  manualsResource: ManualsResource;
}

describe('HelpManualsPageComponent', () => {
  let fixture: ComponentFixture<HelpManualsPageComponent>;

  beforeEach(() => {
    resource.value.set([]);
    resource.error.set(null);
    resource.hasValue.set(true);
    resource.isLoading.set(false);
    resource.reload.mockClear();
    toast.success.mockClear();
    toast.error.mockClear();
    fileRequest.mockClear();
    TestBed.configureTestingModule({
      imports: [HelpManualsPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: ToastService, useValue: toast },
        {
          provide: HelpManualsService,
          useValue: {
            manuals: vi.fn(() => resource),
            upload: vi.fn((): Observable<HelpManual> => of(undefined as unknown as HelpManual)),
            discard: vi.fn((): Observable<void> => of(undefined)),
            file: fileRequest,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(HelpManualsPageComponent);
    fixture.detectChanges();
  });

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function internals(): Internals {
    return fixture.componentInstance as unknown as Internals;
  }

  function manualsValue(manuals: HelpManual[]): void {
    resource.value.set(manuals);
    fixture.detectChanges();
  }

  it('renderiza una fila fija por audiencia, siempre en el mismo orden', () => {
    manualsValue([sampleManual('STUDENT'), sampleManual('PROFESSOR')]);
    const text = root().textContent ?? '';
    expect(text.indexOf('Alumnos')).toBeGreaterThanOrEqual(0);
    expect(text.indexOf('Docentes')).toBeGreaterThan(text.indexOf('Alumnos'));
    expect(text.indexOf('Gestores')).toBeGreaterThan(text.indexOf('Docentes'));
    expect(text.indexOf('Administradores')).toBeGreaterThan(text.indexOf('Gestores'));
  });

  it('muestra versión, archivo y badge Activo cuando hay un manual activo', () => {
    manualsValue([sampleManual('STUDENT')]);
    expect(root().textContent).toContain('v1');
    expect(root().textContent).toContain('Activo');
    expect(root().textContent).toContain('manual-ayuda.pdf');
    expect(root().textContent).toContain('2.3 MB');
  });

  it('muestra guion y sin archivo cuando la audiencia no tiene manual', () => {
    manualsValue([]);
    expect(root().textContent).toContain('Sin manual');
    expect(root().textContent).toContain('—');
    expect(root().textContent).toContain('Sin archivo cargado');
  });

  it('sin manual cargado no muestra vista previa ni el menú de acciones', () => {
    manualsValue([]);
    expect(root().textContent).not.toContain('Vista previa');
    expect(root().querySelector('generic-dropdown')).toBeNull();
  });

  it('con un intento fallido marca el estado como error y no ofrece Resubir', () => {
    manualsValue([
      sampleManual('ADMIN', { status: 'FAILED', failureReason: 'Estructura inválida' }),
    ]);
    expect(root().textContent).toContain('Error al cargar');
    expect(root().textContent).toContain('Estructura inválida');
    const reupload = Array.from(root().querySelectorAll('generic-button')).find(b =>
      b.textContent?.includes('Resubir'),
    );
    expect(reupload).toBeUndefined();
  });

  it('la vista previa abierta sigue el estado vivo de la fila (indexando)', () => {
    manualsValue([sampleManual('STUDENT')]);
    internals().openPreview({ audience: 'STUDENT', fileName: 'x.pdf', fileManualId: null });
    expect(internals().previewActionsDisabled()).toBe(false);
    manualsValue([sampleManual('STUDENT'), indexingManual('STUDENT')]);
    expect(internals().previewActionsDisabled()).toBe(true);
    manualsValue([sampleManual('STUDENT')]);
    expect(internals().previewActionsDisabled()).toBe(false);
  });

  it('muestra Indexando cuando hay una carga en curso', () => {
    manualsValue([indexingManual('STUDENT')]);
    expect(root().textContent).toContain('Indexando…');
  });

  it('con una versión activa y una carga fallida dice que la activa sigue y por qué falló', () => {
    manualsValue([
      sampleManual('STUDENT'),
      sampleManual('STUDENT', { status: 'FAILED', failureReason: 'Estructura inválida' }),
    ]);
    expect(root().textContent).toContain(
      'La versión activa se sigue usando. La última carga falló: Estructura inválida',
    );
  });

  it('ofrece actualizar si hay manual y borrar solo si hay un intento fallido', () => {
    const failed: HelpManual = {
      ...sampleManual('PROFESSOR', { status: 'FAILED', failureReason: 'Estructura inválida' }),
    };
    manualsValue([sampleManual('STUDENT'), failed]);
    const instance = internals();
    const row = (
      audience: HelpManualAudience,
    ): { audience: HelpManualAudience; indexing: boolean } => ({
      audience,
      indexing: false,
    });
    expect(instance.menuItems(row('STUDENT')).map(item => item.id)).toEqual(['update']);
    expect(instance.menuItems(row('GESTOR'))).toEqual([]);
    const items = instance.menuItems(row('PROFESSOR'));
    expect(items.map(item => item.id)).toEqual(['update', 'discard']);
    expect(items.find(item => item.id === 'discard')?.danger).toBe(true);
  });

  it('abre el diálogo de subida con la audiencia de la fila preseleccionada y se cierra', () => {
    const instance = internals();
    instance.openUpload(sampleManual('GESTOR'));
    fixture.detectChanges();
    expect(instance.uploadOpen()).toBe(true);
    expect(instance.uploadAudience()).toBe('GESTOR');
    expect(root().textContent).toContain('Subir manual');
    instance.uploadOpen.set(false);
    fixture.detectChanges();
    expect(root().textContent).not.toContain('Reemplaza al manual actual de Gestores');
  });

  it('abre el diálogo para descartar un intento fallido', () => {
    const instance = internals();
    instance.discard(sampleManual('ADMIN', { status: 'FAILED' }));
    fixture.detectChanges();
    expect(instance.discardOpen()).toBe(true);
    expect(root().textContent).toContain('¿Borrar el intento fallido de Administradores?');
    expect(root().textContent).toContain('sigue respondiendo');
    instance.discardOpen.set(false);
    fixture.detectChanges();
    expect(root().textContent).not.toContain('¿Borrar el intento fallido de Administradores?');
  });

  it('muestra el estado de error de la lista y reintenta al hacer clic', () => {
    resource.error.set(new HttpErrorResponse({ status: 403, error: { code: 'FORBIDDEN' } }));
    fixture.detectChanges();
    expect(root().textContent).toContain('No se pudieron cargar los manuales');
    const instance = internals();
    instance.retry();
    expect(resource.reload).toHaveBeenCalled();
  });

  it('shows the indexing of a new version next to the active one', () => {
    manualsValue([sampleManual('STUDENT'), indexingManual('STUDENT')]);
    expect(root().textContent).toContain('Activo · indexando nueva versión');
  });

  describe('polling while a manual indexes', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('reads the list again with a growing delay', () => {
      manualsValue([indexingManual('STUDENT')]);
      vi.advanceTimersByTime(3000);
      expect(resource.reload).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(4500);
      expect(resource.reload).toHaveBeenCalledTimes(2);
    });

    it('does not ask while the tab is hidden', () => {
      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      manualsValue([indexingManual('STUDENT')]);
      vi.advanceTimersByTime(60_000);
      expect(resource.reload).not.toHaveBeenCalled();
      hidden.mockRestore();
    });

    it('gives up after the attempt limit and offers a retry', () => {
      manualsValue([indexingManual('STUDENT')]);
      vi.advanceTimersByTime(60 * 60_000);
      fixture.detectChanges();
      const calls = resource.reload.mock.calls.length;
      expect(calls).toBe(40);
      expect(root().textContent).toContain('dejamos de actualizar la lista sola');
      vi.advanceTimersByTime(60_000);
      expect(resource.reload).toHaveBeenCalledTimes(calls);
    });
  });

  it('muestra el estado de carga mientras lee la lista', () => {
    resource.hasValue.set(false);
    resource.error.set(null);
    fixture.detectChanges();
    expect(root().querySelector('generic-skeleton')).not.toBeNull();
  });

  it('al subir con éxito: cierra el diálogo, tosta y recarga la lista', () => {
    const instance = internals();
    const file = new File(['%PDF-1.4 fake'], 'manual.pdf', { type: 'application/pdf' });
    const service = TestBed.inject(HelpManualsService);
    instance.openUpload(sampleManual('PROFESSOR'));
    fixture.detectChanges();
    instance.onUploadRequested({ file, audience: 'PROFESSOR' });
    fixture.detectChanges();
    expect(root().textContent).toContain('Vas a publicar «manual.pdf» para Docentes');
    expect(service.upload).not.toHaveBeenCalled();
    instance.confirmUpload();
    fixture.detectChanges();
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Docentes'));
    expect(resource.reload).toHaveBeenCalled();
    expect(instance.uploadOpen()).toBe(false);
  });

  it('si falla la subida, mantiene el diálogo abierto y muestra el error mapeado', () => {
    const instance = internals();
    const file = new File(['%PDF-1.4 fake'], 'manual.pdf', { type: 'application/pdf' });
    const service = TestBed.inject(HelpManualsService);
    service.upload = vi.fn((): Observable<HelpManual> =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { code: 'UPLOAD_IN_PROGRESS', params: {} },
          }),
      ),
    );
    instance.openUpload(sampleManual('STUDENT'));
    fixture.detectChanges();
    instance.onUploadRequested({ file, audience: 'STUDENT' });
    instance.confirmUpload();
    fixture.detectChanges();
    expect(instance.uploadOpen()).toBe(true);
    expect(instance.uploading()).toBe(false);
    expect(root().textContent).toContain('Ya hay una indexación en curso para esta audiencia');
    expect(toast.error).not.toHaveBeenCalled();
  });
  describe('manual Markdown', () => {
    it('muestra el reporte con número, título y motivo de lo omitido, y la fecha de la versión activa', () => {
      manualsValue([markdownManual('STUDENT')]);
      const text = root().textContent ?? '';
      expect(text).toContain('49 funcionalidades publicadas');
      expect(text).toContain('1 omitidas');
      expect(text).toContain('1.1');
      expect(text).toContain('Acceso al curso');
      expect(text).toContain('No tiene ninguno de los cinco apartados del molde.');
      expect(text).toContain('Activa desde');
    });

    it('ofrece Descargar Markdown y no Vista previa', () => {
      manualsValue([markdownManual('STUDENT')]);
      const labels = Array.from(root().querySelectorAll('generic-button')).map(b =>
        (b.textContent ?? '').trim(),
      );
      expect(labels).toContain('Descargar Markdown');
      expect(labels).not.toContain('Vista previa');
    });

    it('un manual PDF sigue mostrando Vista previa, sin reporte ni Descargar Markdown', () => {
      manualsValue([sampleManual('STUDENT')]);
      const labels = Array.from(root().querySelectorAll('generic-button')).map(b =>
        (b.textContent ?? '').trim(),
      );
      expect(labels).toContain('Vista previa');
      expect(labels).not.toContain('Descargar Markdown');
      expect(root().querySelector('app-help-manual-report')).toBeNull();
    });

    it('descarga el archivo con el id del manual y lo guarda con extensión .md', () => {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:md');
      const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);
      fileRequest.mockClear();
      internals().downloadMarkdown({
        fileName: 'ManualAlumno.zip',
        fileManualId: 'manual-STUDENT',
      });
      expect(fileRequest).toHaveBeenCalledWith('manual-STUDENT');
      expect(click).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith('blob:md');
      revoke.mockRestore();
      click.mockRestore();
    });

    it('si la descarga falla avisa una sola vez y no descarga nada', () => {
      fileRequest.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
      internals().downloadMarkdown({
        fileName: 'ManualAlumno.zip',
        fileManualId: 'manual-STUDENT',
      });
      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('No pudimos descargar'));
    });
  });

  describe('subida con progreso', () => {
    it('pasa el archivo y la audiencia al servicio y muestra el progreso mientras sube', () => {
      const instance = internals();
      const service = TestBed.inject(HelpManualsService);
      let report: ((percent: number) => void) | undefined;
      const pending = new Subject<HelpManual>();
      service.upload = vi.fn((_request: unknown, onProgress?: (percent: number) => void) => {
        report = onProgress;
        return pending.asObservable();
      });
      const file = new File(['PK'], 'manual.zip', { type: 'application/zip' });
      instance.openUpload(null);
      fixture.detectChanges();
      instance.onUploadRequested({ file, audience: 'STUDENT' });
      instance.confirmUpload();
      fixture.detectChanges();

      expect(service.upload).toHaveBeenCalledWith(
        { file, audience: 'STUDENT' },
        expect.any(Function),
      );
      expect(instance.uploading()).toBe(true);
      report?.(40);
      fixture.detectChanges();
      expect(instance.uploadProgress()).toBe(40);
      expect(root().querySelector('generic-progress')).not.toBeNull();

      pending.next(markdownManual('STUDENT', { status: 'INDEXING' }));
      pending.complete();
      fixture.detectChanges();
      expect(instance.uploading()).toBe(false);
      expect(instance.uploadProgress()).toBeNull();
      expect(resource.reload).toHaveBeenCalled();
    });

    const uploadFailures: [number, string, string][] = [
      [400, 'El servidor no aceptó el paquete', 'rechazo del paquete'],
      [401, 'Tu sesión venció', 'sesión vencida'],
      [403, 'No tenés permiso para subir manuales', 'sin permiso'],
      [409, 'Ya hay una indexación en curso', 'otra subida en curso'],
      [413, 'es demasiado pesado', 'demasiado grande'],
      [500, 'No pudimos subir el manual', 'genérico'],
    ];

    it.each(uploadFailures)(
      'en un %i muestra un texto del diccionario (%#: %s), nunca el detalle del servidor',
      (status, expected) => {
        const instance = internals();
        const service = TestBed.inject(HelpManualsService);
        service.upload = vi.fn((): Observable<HelpManual> =>
          throwError(
            () =>
              new HttpErrorResponse({
                status,
                // i18n-exempt: backend text that must never reach the screen
                error: { status, detail: 'DETALLE-DEL-SERVIDOR' },
              }),
          ),
        );
        instance.openUpload(null);
        fixture.detectChanges();
        instance.onUploadRequested({ file: new File(['PK'], 'm.zip'), audience: 'STUDENT' });
        instance.confirmUpload();
        fixture.detectChanges();
        expect(instance.uploadError()).toContain(expected);
        expect(instance.uploadError()).not.toContain('DETALLE-DEL-SERVIDOR');
        expect(instance.uploadProgress()).toBeNull();
      },
    );
  });

  describe('vista previa de un manual guardado', () => {
    const createUrl = vi.spyOn(URL, 'createObjectURL');
    const row = { fileName: 'manual-ayuda.pdf', fileManualId: 'manual-STUDENT' };

    beforeEach(() => {
      createUrl.mockReset();
      createUrl.mockReturnValue('blob:preview');
    });

    it('pide el archivo por id y lo muestra con una URL de objeto', () => {
      internals().openPreview(row);
      expect(fileRequest).toHaveBeenCalledWith('manual-STUDENT');
      expect(internals().previewSource()).toBe('blob:preview');
      expect(internals().previewLoading()).toBe(false);
      expect(internals().previewError()).toBe('');
    });

    it('en 404 avisa que el manual ya no existe y refresca la lista', () => {
      fileRequest.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 404 })));
      internals().openPreview(row);
      expect(internals().previewError()).toContain('ya no existe');
      expect(internals().previewSource()).toBeNull();
      expect(resource.reload).toHaveBeenCalled();
    });

    it('en 403 y en otros fallos muestra su propio mensaje sin refrescar', () => {
      fileRequest.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 403 })));
      internals().openPreview(row);
      expect(internals().previewError()).toContain('permiso');
      fileRequest.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
      internals().openPreview(row);
      expect(internals().previewError()).toContain('No se pudo cargar');
      expect(resource.reload).not.toHaveBeenCalled();
    });

    it('sin archivo en la fila no hace ningún pedido', () => {
      internals().openPreview({ fileName: 'Sin archivo cargado', fileManualId: null });
      expect(fileRequest).not.toHaveBeenCalled();
    });
  });
});
