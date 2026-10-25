import { By } from '@angular/platform-browser';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GenericCallout, GenericFileModal, GenericProgress } from '@2026-p4-fe/ui';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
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
});
