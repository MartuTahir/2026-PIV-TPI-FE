import { By } from '@angular/platform-browser';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GenericCallout, GenericFileModal, GenericProgress } from '@2026-p4-fe/ui';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { englishI18n, provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AttachmentUploadItem } from '../../data-access/community.models';
import { PostAttachmentUploadComponent } from './post-attachment-upload.component';

describe('PostAttachmentUploadComponent', () => {
  let fixture: ComponentFixture<PostAttachmentUploadComponent>;
  let component: PostAttachmentUploadComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PostAttachmentUploadComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(PostAttachmentUploadComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('uses the institutional file modal with the backend file types and 5 MB limit', () => {
    const modal = fixture.debugElement.query(By.directive(GenericFileModal))
      .componentInstance as GenericFileModal;

    expect(modal.accept()).toContain('.java');
    expect(modal.accept()).toContain('.png');
    expect(modal.multiple()).toBe(true);
    expect(modal.maxSizeMb()).toBe(5);
  });

  it('provides an actionable rejection message for files that exceed the size limit (ERR-206)', () => {
    const modal = fixture.debugElement.query(By.directive(GenericFileModal))
      .componentInstance as GenericFileModal;

    const message = modal.rejectionMessage()('video.mp4', 5);
    expect(message).toContain('video.mp4');
    expect(message).toContain('5 MB');
    expect(message).toContain('Seleccioná un archivo más liviano o comprimilo');
    expect(message).not.toBe('video.mp4 supera 5 MB');
  });

  it('renders visible rejection error and emits rejected output when a dropped file exceeds 5 MB', () => {
    component.pickerOpen.set(true);
    fixture.detectChanges();

    const modal = fixture.debugElement.query(By.directive(GenericFileModal))
      .componentInstance as GenericFileModal;
    const rejectedSpy = vi.fn();
    modal.rejected.subscribe(rejectedSpy);

    const oversized = new File(['oversized content'], 'video.mp4', { type: 'video/mp4' });
    Object.defineProperty(oversized, 'size', { value: 5 * 1024 * 1024 + 1 });

    modal.onDrop({
      preventDefault: vi.fn(),
      dataTransfer: { files: [oversized] },
    } as unknown as DragEvent);
    fixture.detectChanges();

    expect(rejectedSpy).toHaveBeenCalledWith([{ file: oversized, reason: 'size' }]);
    expect(modal.error()).toBe(
      'El archivo video.mp4 supera el límite de 5 MB. Seleccioná un archivo más liviano o comprimilo antes de continuar.',
    );
    expect(modal.files()).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'El archivo video.mp4 supera el límite de 5 MB. Seleccioná un archivo más liviano o comprimilo antes de continuar.',
    );
  });

  it('accepts files at the exact 5 MB limit without rejection', () => {
    component.pickerOpen.set(true);
    fixture.detectChanges();

    const modal = fixture.debugElement.query(By.directive(GenericFileModal))
      .componentInstance as GenericFileModal;
    const rejectedSpy = vi.fn();
    modal.rejected.subscribe(rejectedSpy);

    const boundary = new File(['exact content'], 'photo.png', { type: 'image/png' });
    Object.defineProperty(boundary, 'size', { value: 5 * 1024 * 1024 });

    modal.onDrop({
      preventDefault: vi.fn(),
      dataTransfer: { files: [boundary] },
    } as unknown as DragEvent);
    fixture.detectChanges();

    expect(rejectedSpy).not.toHaveBeenCalled();
    expect(modal.error()).toBe('');
    expect(modal.files()).toEqual([boundary]);
  });

  it('rejects the entire batch when any file in multiple selection exceeds the limit', () => {
    component.pickerOpen.set(true);
    fixture.detectChanges();

    const modal = fixture.debugElement.query(By.directive(GenericFileModal))
      .componentInstance as GenericFileModal;
    const rejectedSpy = vi.fn();
    modal.rejected.subscribe(rejectedSpy);

    const valid = new File(['valid'], 'doc.pdf', { type: 'application/pdf' });
    Object.defineProperty(valid, 'size', { value: 1024 * 1024 });
    const invalid = new File(['invalid'], 'large.mp4', { type: 'video/mp4' });
    Object.defineProperty(invalid, 'size', { value: 6 * 1024 * 1024 });

    modal.onDrop({
      preventDefault: vi.fn(),
      dataTransfer: { files: [valid, invalid] },
    } as unknown as DragEvent);
    fixture.detectChanges();

    expect(rejectedSpy).toHaveBeenCalledWith([{ file: invalid, reason: 'size' }]);
    expect(modal.error()).toContain('large.mp4');
    expect(modal.errors()).toHaveLength(1);
    expect(modal.files()).toEqual([]);
  });

  it('translates the rejection message into English when English dictionary is active', () => {
    const en = englishI18n();
    const enMessage = en.t('community.attachments.rejectionMessage', {
      name: 'video.mp4',
      maxSizeMb: 5,
    });
    expect(enMessage).toBe(
      'File video.mp4 exceeds the 5 MB limit. Select a smaller file or compress it before continuing.',
    );
  });

  it('emits selected files when the author confirms the accessible picker', () => {
    const file = new File(['code'], 'Main.java', { type: 'text/x-java' });
    const filesSelected = vi.fn();
    component.filesSelected.subscribe(filesSelected);
    component.pickerFiles.set([file]);

    component.confirmSelection();

    expect(filesSelected).toHaveBeenCalledWith([file]);
    expect(component.pickerFiles()).toEqual([]);
    expect(component.pickerOpen()).toBe(false);
  });

  it('renders per-file progress and text errors instead of relying on color alone', () => {
    const item: AttachmentUploadItem = {
      id: 'upload-1',
      file: new File(['code'], 'Main.java'),
      progress: 42,
      status: 'uploading',
      errorKey: null,
    };
    const invalid: AttachmentUploadItem = {
      id: 'upload-2',
      file: new File(['binary'], 'run.exe'),
      progress: 0,
      status: 'invalid',
      errorKey: 'community.attachments.errors.unsupportedType',
    };
    fixture.componentRef.setInput('items', [item, invalid]);
    fixture.detectChanges();

    expect(fixture.debugElement.queryAll(By.directive(GenericProgress))).toHaveLength(1);
    expect(fixture.debugElement.queryAll(By.directive(GenericCallout))).toHaveLength(1);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Main.java');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('run.exe');
  });

  it('shows a retry action only when the host enables retry for a failed item', () => {
    const failed: AttachmentUploadItem = {
      id: 'upload-failed',
      file: new File(['code'], 'Main.java'),
      progress: 37,
      status: 'failed',
      errorKey: 'community.attachments.errors.uploadFailed',
    };
    fixture.componentRef.setInput('items', [failed]);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Reintentar');

    fixture.componentRef.setInput('showRetryAction', true);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Reintentar');
  });

  it('previews queued images locally and revokes the object URL when they leave the queue', () => {
    const createUrl = vi.fn((file: Blob) => `blob:${(file as File).name}`);
    const revokeUrl = vi.fn();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: revokeUrl }),
    );

    const image: AttachmentUploadItem = {
      id: 'img-1',
      file: new File(['x'], 'diagram.png', { type: 'image/png' }),
      progress: 0,
      status: 'queued',
      errorKey: null,
    };
    const code: AttachmentUploadItem = {
      id: 'code-1',
      file: new File(['x'], 'Main.java', { type: 'text/x-java' }),
      progress: 0,
      status: 'queued',
      errorKey: null,
    };
    fixture.componentRef.setInput('items', [image, code]);
    fixture.detectChanges();

    const thumbs = (fixture.nativeElement as HTMLElement).querySelectorAll('img.file-thumb');
    expect(thumbs.length).toBe(1);
    expect(thumbs[0].getAttribute('src')).toBe('blob:diagram.png');
    expect(createUrl).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('items', [code]);
    fixture.detectChanges();
    expect(revokeUrl).toHaveBeenCalledWith('blob:diagram.png');
    expect((fixture.nativeElement as HTMLElement).querySelector('img.file-thumb')).toBeNull();

    fixture.componentRef.setInput('items', [image]);
    fixture.detectChanges();
    fixture.destroy();
    expect(revokeUrl).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it('collapses into a single compact button when compact is true and items is empty', () => {
    fixture.componentRef.setInput('compact', true);
    fixture.componentRef.setInput('items', []);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.upload-copy')).toBeNull();
    const compactContainer = element.querySelector('.attachment-upload-compact');
    expect(compactContainer).not.toBeNull();
    expect(compactContainer?.querySelector('generic-button')).not.toBeNull();
  });

  it('keeps the same picker button element when the queue goes from empty to filled', () => {
    fixture.componentRef.setInput('compact', true);
    fixture.componentRef.setInput('items', []);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const before = element.querySelector('.upload-header generic-button');

    fixture.componentRef.setInput('items', [
      {
        id: 'item-1',
        file: new File(['x'], 'doc.pdf', { type: 'application/pdf' }),
        progress: 0,
        status: 'queued',
        errorKey: null,
      } satisfies AttachmentUploadItem,
    ]);
    fixture.detectChanges();

    expect(before?.isConnected).toBe(true);
    expect(element.querySelector('.upload-header generic-button')).toBe(before);
  });

  it('keeps file selection enabled while actionsDisabled locks remove, retry and upload', () => {
    fixture.componentRef.setInput('showUploadAction', true);
    fixture.componentRef.setInput('actionsDisabled', true);
    fixture.componentRef.setInput('items', [
      {
        id: 'item-1',
        file: new File(['x'], 'doc.pdf', { type: 'application/pdf' }),
        progress: 0,
        status: 'queued',
        errorKey: null,
      } satisfies AttachmentUploadItem,
    ]);
    fixture.detectChanges();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const choose = buttons.find(b => b.textContent?.includes('Elegir archivos'));
    expect(choose?.disabled).toBe(false);
    const others = buttons.filter(b => b !== choose);
    expect(others.length).toBeGreaterThan(0);
    expect(others.every(b => b.disabled)).toBe(true);
  });

  it('expands the full section when compact is true but there are queue items', () => {
    const item: AttachmentUploadItem = {
      id: 'item-1',
      file: new File(['x'], 'doc.pdf', { type: 'application/pdf' }),
      progress: 0,
      status: 'queued',
      errorKey: null,
    };
    fixture.componentRef.setInput('compact', true);
    fixture.componentRef.setInput('items', [item]);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.upload-copy')).not.toBeNull();
    expect(element.querySelector('.attachment-upload-compact')).toBeNull();
  });

  it('labels the modal confirm button as upload when showUploadAction is enabled', () => {
    fixture.componentRef.setInput('showUploadAction', true);
    component.pickerOpen.set(true);
    fixture.detectChanges();

    const modalElement = fixture.nativeElement as HTMLElement;
    expect(modalElement.textContent).toContain('Subir archivos');

    fixture.componentRef.setInput('showUploadAction', false);
    fixture.detectChanges();
    expect(modalElement.textContent).toContain('Agregar seleccionados');
  });
});
