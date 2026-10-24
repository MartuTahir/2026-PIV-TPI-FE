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

  it('removes unsupported file types from the picker queue and announces the rejection', () => {
    const supported = new File(['code'], 'Main.java');
    const unsupported = new File(['binary'], 'run.exe');

    component.onPickerFilesChange([supported, unsupported]);

    expect(component.pickerFiles()).toEqual([supported]);
    expect(component.rejectedPickerFileCount()).toBe(1);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Se omitieron archivos con formatos no admitidos.',
    );
  });

  it('does not emit unsupported files even if they enter the picker signal directly', () => {
    const supported = new File(['code'], 'Main.java');
    const unsupported = new File(['binary'], 'run.exe');
    const filesSelected = vi.fn();
    component.filesSelected.subscribe(filesSelected);
    component.pickerFiles.set([supported, unsupported]);

    component.confirmSelection();

    expect(filesSelected).toHaveBeenCalledWith([supported]);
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
});
