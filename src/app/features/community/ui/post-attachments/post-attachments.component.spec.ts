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

  it('renders list of attachments with formatted file size and titles', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const items = compiled.querySelectorAll('.attachment-item');
    expect(items.length).toBe(3);

    const firstItemName = items[0].querySelector('.item-name');
    expect(firstItemName?.textContent?.trim()).toBe('diagram.png');
    expect(firstItemName?.getAttribute('title')).toBeNull();

    const nameTooltip = items[0].querySelector('.item-info generic-tooltip');
    expect(nameTooltip).toBeTruthy();

    const firstItemMeta = items[0].querySelector('.item-meta');
    expect(firstItemMeta?.textContent?.trim()).toBe('2.0 KB');

    const secondItemMeta = items[1].querySelector('.item-meta');
    expect(secondItemMeta?.textContent?.trim()).toBe('1.0 MB');

    const thirdItemMeta = items[2].querySelector('.item-meta');
    expect(thirdItemMeta?.textContent?.trim()).toBe('500 B');
  });

  it('renders thumbnail image for image attachments with url and generic-icon for others', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const items = compiled.querySelectorAll('.attachment-item');

    const img = items[0].querySelector<HTMLImageElement>('img.item-thumbnail')!;
    expect(img).toBeTruthy();
    expect(img.src).toBe('https://garage.example.com/diagram.png');
    expect(img.alt).toBe('diagram.png');

    const pdfIcon = items[1].querySelector('generic-icon');
    expect(pdfIcon).toBeTruthy();
  });

  it('falls back to generic-icon when image thumbnail fails to load (error event)', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const items = compiled.querySelectorAll('.attachment-item');

    const img = items[0].querySelector<HTMLImageElement>('img.item-thumbnail')!;
    expect(img).toBeTruthy();

    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(items[0].querySelector('img.item-thumbnail')).toBeNull();
    const fallbackIcon = items[0].querySelector('generic-icon');
    expect(fallbackIcon).toBeTruthy();
  });

  it('emits downloadRequested when clicking download button', () => {
    const downloadSpy = vi.fn();
    component.downloadRequested.subscribe(downloadSpy);

    const compiled = fixture.nativeElement as HTMLElement;
    const downloadButtons = compiled.querySelectorAll<HTMLButtonElement>('button[genericbutton]');
    downloadButtons[0].click();

    expect(downloadSpy).toHaveBeenCalledWith(sampleAttachments[0]);
  });

  it('shows delete button only for attachments uploaded by current user', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const items = compiled.querySelectorAll('.attachment-item');

    // Item 1 (user-1): author matches currentUserId (user-1) -> delete visible
    const deleteBtnItem1 = items[0].querySelector('.item-actions generic-tooltip button');
    expect(deleteBtnItem1).toBeTruthy();

    // Item 2 (user-2): author does not match currentUserId (user-1) -> delete not visible
    const deleteBtnItem2 = items[1].querySelector('.item-actions generic-tooltip button');
    expect(deleteBtnItem2).toBeNull();

    // Item 3 (user-1): author matches -> delete visible
    const deleteBtnItem3 = items[2].querySelector('.item-actions generic-tooltip button');
    expect(deleteBtnItem3).toBeTruthy();
  });

  it('hides delete buttons when community is read-only or post is locked', () => {
    fixture.componentRef.setInput('isReadOnly', true);
    fixture.detectChanges();

    let compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelectorAll('.item-actions generic-tooltip button').length).toBe(0);

    fixture.componentRef.setInput('isReadOnly', false);
    fixture.componentRef.setInput('isLocked', true);
    fixture.detectChanges();

    compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelectorAll('.item-actions generic-tooltip button').length).toBe(0);
  });

  it('opens confirmation modal and emits deleteRequested when confirmed', () => {
    const deleteSpy = vi.fn();
    component.deleteRequested.subscribe(deleteSpy);

    const compiled = fixture.nativeElement as HTMLElement;
    const deleteBtn = compiled.querySelector<HTMLButtonElement>('generic-tooltip button')!;
    deleteBtn.click();
    fixture.detectChanges();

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
    expect(component.confirmingDelete()).toBe(true);

    component.onCancelDelete();
    expect(deleteSpy).not.toHaveBeenCalled();
    expect(component.confirmingDelete()).toBe(false);
  });

  it('renders nothing when attachments list is empty', () => {
    fixture.componentRef.setInput('attachments', []);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.attachments-section')).toBeNull();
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
