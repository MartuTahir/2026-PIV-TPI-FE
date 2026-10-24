import { ComponentFixture, TestBed } from '@angular/core/testing';

import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseContent } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import { SectionContentUploaderComponent } from './section-content-uploader.component';

const CONFIRMED_CONTENT: CourseContent = {
  id: 'content-uploaded-1',
  courseCohortId: 'cohort-1',
  courseSectionId: 'section-1',
  type: 'FILE',
  title: 'apunte.pdf',
  externalUrl: null,
  fileName: 'apunte.pdf',
  contentType: 'application/pdf',
  size: 1024,
  status: 'READY',
  createdDatetime: '2026-10-24T10:00:00Z',
};

describe('SectionContentUploaderComponent (HU-69, #582)', () => {
  let fixture: ComponentFixture<SectionContentUploaderComponent>;
  let component: SectionContentUploaderComponent;
  let contentService: {
    publish: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    contentService = {
      publish: vi.fn(() => of(CONFIRMED_CONTENT)),
    };

    await TestBed.configureTestingModule({
      imports: [SectionContentUploaderComponent],
      providers: [
        provideSpanishI18n(),
        { provide: CourseContentService, useValue: contentService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SectionContentUploaderComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('courseCohortId', 'cohort-1');
    fixture.componentRef.setInput('courseSectionId', 'section-1');
    fixture.detectChanges();
  });

  it('renders type selector with allowed types and defaults to FILE', () => {
    expect(component.selectedType()).toBe('FILE');
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-segmented')).not.toBeNull();
    expect(host.querySelector('generic-import-button')).not.toBeNull();
  });

  it('does not render modal dialogs (usable inside existing modals/drawers, CA1/CA2)', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-modal')).toBeNull();
    expect(host.querySelector('generic-drawer')).toBeNull();
  });

  it('publishes a valid file and emits contentCreated', () => {
    const file = new File(['dummy content'], 'apunte.pdf', { type: 'application/pdf' });
    const emitted: CourseContent[] = [];
    component.contentCreated.subscribe(c => emitted.push(c));

    component.selectFiles([file]);
    fixture.detectChanges();

    component.submitFile();

    expect(contentService.publish).toHaveBeenCalledWith(
      'cohort-1',
      { type: 'FILE', title: 'apunte.pdf', file },
      'section-1',
    );
    expect(emitted).toEqual([CONFIRMED_CONTENT]);
    expect(component.selectedFiles()).toEqual([]);
  });

  it('shows error and emits uploadError when file validation fails', () => {
    const emptyFile = new File([], 'empty.pdf', { type: 'application/pdf' });
    const errors: string[] = [];
    component.uploadError.subscribe(err => errors.push(err));

    component.selectFiles([emptyFile]);
    component.submitFile();
    fixture.detectChanges();

    expect(contentService.publish).not.toHaveBeenCalled();
    expect(errors.length).toBe(1);
    expect(component.requestError()).not.toBe('');
  });

  it('switches to external link mode, validates title and URL, and publishes', () => {
    const emitted: CourseContent[] = [];
    component.contentCreated.subscribe(c => emitted.push(c));

    const linkContent: CourseContent = {
      ...CONFIRMED_CONTENT,
      id: 'link-1',
      type: 'LINK',
      title: 'Documentación Oficial',
      externalUrl: 'https://angular.dev',
    };
    contentService.publish.mockReturnValue(of(linkContent));

    component.onTypeChange('LINK');
    fixture.detectChanges();

    // Submit with empty fields
    component.submitExternal();
    expect(component.requestError()).toContain('título');

    // Provide title and valid URL
    component.title.set('Documentación Oficial');
    component.externalUrl.set('https://angular.dev');
    component.submitExternal();

    expect(contentService.publish).toHaveBeenCalledWith(
      'cohort-1',
      { type: 'LINK', title: 'Documentación Oficial', url: 'https://angular.dev' },
      'section-1',
    );
    expect(emitted).toEqual([linkContent]);
  });

  it('shows error and allows retry when publishing fails (CA3)', () => {
    contentService.publish.mockReturnValue(
      throwError(() => ({ status: 500, error: { message: 'Upload error' } })),
    );

    const file = new File(['content'], 'apunte.pdf', { type: 'application/pdf' });
    component.selectFiles([file]);
    component.submitFile();
    fixture.detectChanges();

    expect(component.requestError()).not.toBe('');
    expect(component.lastDraft()).not.toBeNull();

    // Now mock success and retry
    contentService.publish.mockReturnValue(of(CONFIRMED_CONTENT));
    component.retry();

    expect(contentService.publish).toHaveBeenCalledTimes(2);
    expect(component.requestError()).toBe('');
    expect(component.lastDraft()).toBeNull();
  });
});
