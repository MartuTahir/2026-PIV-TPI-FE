import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { PostAttachment } from '../../data-access/community.models';
import { PostAttachmentsComponent } from './post-attachments.component';

describe('PostAttachmentsComponent', () => {
  let fixture: ComponentFixture<PostAttachmentsComponent>;
  let component: PostAttachmentsComponent;

  const fakeDictionary = {
    'community.thread.attachments.title': 'Archivos adjuntos',
    'community.thread.attachments.download': 'Descargar',
    'community.thread.attachments.downloadAria': 'Descargar {{ filename }}',
    'community.thread.attachments.delete': 'Eliminar',
    'community.thread.attachments.deleteAria': 'Eliminar archivo adjunto {{ filename }}',
    'community.thread.attachments.deleteConfirmTitle': 'Eliminar archivo adjunto',
    'community.thread.attachments.deleteConfirmMessage':
      '¿Estás seguro de que deseas eliminar «{{ filename }}»?',
    'community.thread.attachments.deleteConfirm': 'Eliminar',
    'community.thread.attachments.deleteCancel': 'Cancelar',
    'community.thread.attachments.preview.open': 'Ver {{ filename }} en grande',
    'community.thread.attachments.preview.loading': 'Cargando vista previa',
    'community.thread.attachments.preview.thumbnailError': 'Sin vista previa',
  };

  const sampleAttachments: PostAttachment[] = [
    {
      id: 'att-1',
      postId: 'post-1',
      filename: 'diagram.png',
      fileSize: 2048,
      contentType: 'image/png',
      uploadedByUserId: 'user-1',
    },
    {
      id: 'att-2',
      postId: 'post-1',
      filename: 'guidelines.pdf',
      fileSize: 1048576,
      contentType: 'application/pdf',
      uploadedByUserId: 'user-2',
    },
    {
      id: 'att-3',
      postId: 'post-1',
      filename: 'source.zip',
      fileSize: 500,
      contentType: 'application/zip',
      uploadedByUserId: 'user-1',
    },
    {
      id: 'att-4',
      postId: 'post-1',
      filename: 'logo.svg',
      fileSize: 300,
      contentType: 'image/svg+xml',
      uploadedByUserId: 'user-2',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PostAttachmentsComponent],
      providers: [provideFakeI18n(fakeDictionary)],
    }).compileComponents();

    fixture = TestBed.createComponent(PostAttachmentsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('attachments', sampleAttachments);
    fixture.componentRef.setInput(
      'previewUrls',
      new Map([['att-1', 'https://garage.example.com/diagram.png']]),
    );
    fixture.componentRef.setInput('currentUserId', 'user-1');
    fixture.componentRef.setInput('isReadOnly', false);
    fixture.componentRef.setInput('isLocked', false);
    fixture.detectChanges();
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('splits images into a thumbnail grid and keeps other files in the list', () => {
    expect(host().querySelectorAll('.image-tile').length).toBe(2);
    const items = host().querySelectorAll('.attachment-item');
    expect(items.length).toBe(2);
    expect(items[0].querySelector('.item-name')?.textContent?.trim()).toBe('guidelines.pdf');
    expect(items[0].querySelector('.item-meta')?.textContent?.trim()).toBe('1.0 MB');
    expect(items[1].querySelector('.item-meta')?.textContent?.trim()).toBe('500 B');
  });

  it('draws the thumbnail once the signed URL is known and a spinner before that', () => {
    const tiles = host().querySelectorAll('.image-tile');
    const img = tiles[0].querySelector<HTMLImageElement>('img.thumb-image')!;
    expect(img.src).toBe('https://garage.example.com/diagram.png');
    expect(tiles[1].querySelector('img')).toBeNull();
    expect(tiles[1].querySelector('generic-spinner')).toBeTruthy();
  });

  it('shows an error state per thumbnail when its URL failed or the image does not load', () => {
    fixture.componentRef.setInput('previewFailedIds', new Set(['att-4']));
    fixture.detectChanges();
    const tiles = host().querySelectorAll('.image-tile');
    expect(tiles[1].querySelector('.thumb-state')?.textContent).toContain('Sin vista previa');

    tiles[0].querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(tiles[0].querySelector('img')).toBeNull();
    expect(tiles[0].querySelector('.thumb-state')?.textContent).toContain('Sin vista previa');
  });

  it('opens the larger preview on the clicked image', () => {
    const tiles = host().querySelectorAll('.image-tile');
    tiles[1].querySelector<HTMLButtonElement>('.thumb')!.click();
    fixture.detectChanges();

    expect(component.previewOpen()).toBe(true);
    expect(component.previewIndex()).toBe(1);
    expect(component.lightboxImages().map(image => image.name)).toEqual([
      'diagram.png',
      'logo.svg',
    ]);
  });

  it('emits downloadRequested for an attachment from the preview', () => {
    const downloadSpy = vi.fn();
    component.downloadRequested.subscribe(downloadSpy);
    component.onPreviewDownload('att-4');
    expect(downloadSpy).toHaveBeenCalledWith(sampleAttachments[3]);
  });

  it('emits downloadRequested when clicking a download button', () => {
    const downloadSpy = vi.fn();
    component.downloadRequested.subscribe(downloadSpy);

    host().querySelector<HTMLButtonElement>('.attachment-item button[genericbutton]')!.click();

    expect(downloadSpy).toHaveBeenCalledWith(sampleAttachments[1]);
  });

  it('shows delete only for attachments uploaded by the current user', () => {
    const tiles = host().querySelectorAll('.image-tile');
    expect(tiles[0].querySelectorAll('.tile-actions button').length).toBe(2);
    expect(tiles[1].querySelectorAll('.tile-actions button').length).toBe(1);

    const items = host().querySelectorAll('.attachment-item');
    expect(items[0].querySelector('.item-actions generic-tooltip button')).toBeNull();
    expect(items[1].querySelector('.item-actions generic-tooltip button')).toBeTruthy();
  });

  it('hides delete buttons when community is read-only or post is locked', () => {
    fixture.componentRef.setInput('isReadOnly', true);
    fixture.detectChanges();
    expect(host().querySelectorAll('.item-actions generic-tooltip button').length).toBe(0);
    expect(host().querySelectorAll('.tile-actions button').length).toBe(2);

    fixture.componentRef.setInput('isReadOnly', false);
    fixture.componentRef.setInput('isLocked', true);
    fixture.detectChanges();
    expect(host().querySelectorAll('.item-actions generic-tooltip button').length).toBe(0);
    expect(host().querySelectorAll('.tile-actions button').length).toBe(2);
  });

  it('opens confirmation modal and emits deleteRequested when confirmed', () => {
    const deleteSpy = vi.fn();
    component.deleteRequested.subscribe(deleteSpy);

    component.onAskDelete(sampleAttachments[0]);
    expect(component.confirmingDelete()).toBe(true);
    expect(component.selectedAttachmentForDelete()).toEqual(sampleAttachments[0]);

    component.onConfirmDelete();
    expect(deleteSpy).toHaveBeenCalledWith(sampleAttachments[0]);
    expect(component.confirmingDelete()).toBe(false);
  });

  it('cancels deletion without emitting deleteRequested', () => {
    const deleteSpy = vi.fn();
    component.deleteRequested.subscribe(deleteSpy);

    component.onAskDelete(sampleAttachments[0]);
    component.onCancelDelete();

    expect(deleteSpy).not.toHaveBeenCalled();
    expect(component.confirmingDelete()).toBe(false);
  });

  it('renders nothing when attachments list is empty', () => {
    fixture.componentRef.setInput('attachments', []);
    fixture.detectChanges();
    expect(host().querySelector('.attachments-section')).toBeNull();
  });

  it('formats invalid or zero file sizes safely', () => {
    expect(component.formatFileSize(null)).toBe('—');
    expect(component.formatFileSize(undefined)).toBe('—');
    expect(component.formatFileSize(-5)).toBe('—');
    expect(component.formatFileSize(0)).toBe('0 B');
  });

  it('identifies correct icon names for file types', () => {
    expect(component.iconNameFor({ ...sampleAttachments[1], filename: 'test.pdf' })).toBe('pdf');
    expect(component.iconNameFor({ ...sampleAttachments[2], filename: 'archive.zip' })).toBe(
      'folder',
    );
    expect(
      component.iconNameFor({
        ...sampleAttachments[0],
        filename: 'code.java',
        contentType: 'text/x-java',
      }),
    ).toBe('scroll');
  });
});
