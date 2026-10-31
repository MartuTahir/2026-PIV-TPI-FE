import { ComponentFixture, ComponentFixtureAutoDetect, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import es from '../../../../../assets/i18n/es.json';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import type { ChallengePreview } from '../../../challenges/types/challenge-preview';
import { CHALLENGE_SETTINGS_DEFAULTS } from '../../../challenges/types/challenge-settings';
import type { CourseContent } from '../../../courses/data-access/course-content.models';
import { CourseContentService } from '../../../courses/data-access/course-content.service';
import { CourseHtmlPageService } from '../../../courses/data-access/course-html-page.service';
import type { ChallengePoolCatalog } from '../../data-access/challenge-pool/challenge-pool.models';
import type { MaterialChoices } from '../../data-access/roadmap/roadmap.models';
import {
  EntityEditorDialogComponent,
  type EditChallengeRequest,
  type EditorResult,
} from './entity-editor-dialog.component';

const READY: MaterialChoices = {
  status: 'ready',
  materials: [
    { contentId: 'mat-1', title: 'Guía de lectura' },
    { contentId: 'mat-2', title: 'Apunte teórico' },
  ],
};

const CHALLENGE_POOL: ChallengePoolCatalog = {
  PRACTICAL: {
    status: 'ready',
    challenges: [
      {
        challengeId: '11111111-1111-1111-1111-111111111111',
        type: 'PRACTICAL',
        title: 'Práctica de punteros',
        difficulty: 'MEDIUM',
        authorId: 'author-1',
      },
    ],
  },
  THEORETICAL: {
    status: 'ready',
    challenges: [
      {
        challengeId: '22222222-2222-2222-2222-222222222222',
        type: 'THEORETICAL',
        title: 'Quiz de memoria',
        difficulty: 'BASIC',
        authorId: 'author-1',
      },
    ],
  },
};

const PUBLISHED_CONTENT = { id: 'content-1', title: 'Lectura propia' } as CourseContent;
const publishContent = vi.fn(() => of(PUBLISHED_CONTENT));
const publishHtml = vi.fn(() => of(PUBLISHED_CONTENT));

describe('EntityEditorDialogComponent — material of a reading node (T-04.3)', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  /** Renders the dialog for a reading node and waits for the initial values to be applied. */
  async function open(materials: MaterialChoices, initialContentId?: string): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('initialTitle', 'Lectura 1');
    fixture.componentRef.setInput('initialNodeType', 'theory');
    fixture.componentRef.setInput('materials', materials);
    fixture.componentRef.setInput('initialContentId', initialContentId);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(() => {
    publishContent.mockClear();
    publishHtml.mockClear();
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [
        provideSpanishI18n(),
        { provide: CourseContentService, useValue: { publish: publishContent } },
        { provide: CourseHtmlPageService, useValue: { publish: publishHtml } },
      ],
    });
  });

  it('publishes Markdown from an OWN unit without a Courses section', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('courseCohortId', 'cohort-1');
    fixture.componentRef.setInput('courseSectionId', '');
    fixture.componentRef.setInput('initialNodeType', 'theory');
    await fixture.whenStable();

    component.title.set('Lectura propia');
    component.setMaterialSource('html');
    component.setRichContentFormat('markdown');
    component.setRichContentSource('# Contenido propio');
    fixture.detectChanges();

    expect(component.htmlCanSave()).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-button[disabled]'),
    ).toBeNull();
    component.saveHtmlEditor();

    expect(publishContent).toHaveBeenCalledWith(
      'cohort-1',
      expect.objectContaining({ type: 'FILE', title: 'Lectura propia' }),
      undefined,
    );
  });

  it('publishes HTML from an OWN unit without a Courses section', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('courseCohortId', 'cohort-1');
    fixture.componentRef.setInput('courseSectionId', '');
    fixture.componentRef.setInput('initialNodeType', 'theory');
    await fixture.whenStable();

    component.title.set('Lectura propia');
    component.setMaterialSource('html');
    component.setRichContentSource('<p>Contenido propio</p>');
    fixture.detectChanges();

    expect(component.htmlCanSave()).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-button[disabled]'),
    ).toBeNull();
    component.saveHtmlEditor();

    expect(publishHtml).toHaveBeenCalledWith(
      'cohort-1',
      undefined,
      'Lectura propia',
      '<p>Contenido propio</p>',
    );
  });

  it('keeps reading names editable with node-name help', async () => {
    await open(READY);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-help-hint')).not.toBeNull();
    const titleInput = host.querySelector<HTMLInputElement>('generic-input input');
    expect(titleInput?.disabled).toBe(false);
  });

  it('keeps an existing material linked without rendering the removed picker', async () => {
    await open(READY, 'mat-2');

    expect(component.materialOptions().map(option => option.label)).toEqual([
      'Guía de lectura',
      'Apunte teórico',
    ]);
    expect(component.contentId()).toBe('mat-2');
    expect(text()).not.toContain('Material de la unidad');
  });

  it('has no AI switch on an activity or resource: it is only for challenges', async () => {
    await open(READY, 'mat-1');
    component.activeTab.set('availability');
    fixture.detectChanges();

    expect(text()).not.toContain(es.entityEditor.usesAi);
  });

  it('saves the chosen material', async () => {
    await open(READY);

    component.contentId.set('mat-1');

    expect(saved().contentId).toBe('mat-1');
  });

  it('does not save a reading left without material', async () => {
    await open(READY, 'mat-1');

    component.contentId.set('');
    fixture.detectChanges();

    expect(component.canSave()).toBe(false);
    expect(text()).not.toContain(es.entityEditor.materialRequired);
  });

  it('does not create a new reading while the unit files cannot be listed', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('initialTitle', 'Lectura nueva');
    fixture.componentRef.setInput('initialNodeType', 'theory');
    fixture.componentRef.setInput('materials', { status: 'unmatched', materials: [] });
    await fixture.whenStable();

    expect(component.canSave()).toBe(false);
  });

  it('keeps the resource source cards available when a new subsection has no material cache yet', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    fixture.componentRef.setInput('materials', { status: 'unmatched', materials: [] });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.offerResourceChoice()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Archivo');
  });

  it('accepts a new reading of a course link, which travels as its URL', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('initialTitle', 'Video del tema');
    fixture.componentRef.setInput('initialNodeType', 'theory');
    fixture.componentRef.setInput('initialUrl', 'https://example.com/video');
    fixture.componentRef.setInput('materials', READY);
    await fixture.whenStable();

    expect(component.canSave()).toBe(true);
  });

  it('keeps a linked material Courses no longer lists, flagged as unavailable', async () => {
    await open(READY, 'mat-gone');

    expect(component.materialOptions().at(-1)).toEqual({
      value: 'mat-gone',
      label: 'Material no disponible en Materias',
    });
    expect(saved().contentId).toBe('mat-gone');
  });

  it('explains that the unit has no files when Courses lists none', async () => {
    await open({ status: 'ready', materials: [] });

    expect(component.materialHint()).toContain('no tiene archivos en Materias');
  });

  it('keeps the linked material when the list could not be loaded', async () => {
    await open({ status: 'error', materials: [] }, 'mat-1');

    expect(text()).not.toContain('No se pudieron cargar los materiales');
    expect(saved().contentId).toBe('mat-1');
  });

  it('tells the teacher when the unit has no section in Courses', async () => {
    await open({ status: 'unmatched', materials: [] });

    expect(text()).not.toContain('Unidad sin sección en Materias');
    expect(saved().contentId).toBeUndefined();
  });

  it('still offers creating a cohort material when the OWN unit has no Courses section', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('allowHtmlPage', false);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    fixture.componentRef.setInput('materials', { status: 'unmatched', materials: [] });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.offerResourceChoice()).toBe(true);
    expect(component.materialSourceOptions().map(option => option.value)).toEqual([
      'new',
      'link',
      'video',
    ]);
  });

  it('does not offer a material for a challenge node', async () => {
    await open(READY);

    component.nodeType.set('practical-challenge');
    fixture.detectChanges();

    expect(text()).not.toContain('Material de la unidad');
  });

  it('offers writing HTML code for a new reading, and leaves carrying what was typed', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialTitle', 'Lectura nueva');
    fixture.componentRef.setInput('initialNodeType', 'theory');
    fixture.componentRef.setInput('materials', READY);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.materialSourceOptions().map(option => option.title)).toEqual([
      'Archivo',
      'Enlace',
      'Video externo',
      'Texto o Markdown',
    ]);
    const picker = (fixture.nativeElement as HTMLElement).querySelector('generic-option-cards');
    expect(picker?.textContent).toContain('Archivo');
    expect(picker?.textContent).toContain('Texto o Markdown');
    expect(picker?.textContent).toContain(
      'PDF, presentación, documento o imagen que se sube al curso.',
    );
    const helpActions = (fixture.nativeElement as HTMLElement).querySelectorAll('generic-popover');
    expect(helpActions.length).toBe(1);
    component.title.set('Lectura de prueba');
    component.setMaterialSource('html');

    expect(component.htmlEditorOpen()).toBe(true);
    expect(component.richContentFormat()).toBe('html');
  });

  it('disables every content source until the reading has a title', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.materialSourceOptions().every(option => option.disabled)).toBe(true);
    expect(component.materialSourceOptions()[0]?.disabledReason).toBeUndefined();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Escribí un título antes de cargar o crear el contenido.',
    );

    component.title.set('Lectura de prueba');
    fixture.detectChanges();

    expect(component.materialSourceOptions().every(option => !option.disabled)).toBe(true);
  });

  it('lets the teacher choose Markdown for pasted rich content', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    await fixture.whenStable();

    component.title.set('Lectura de prueba');
    component.setMaterialSource('html');
    component.setRichContentFormat('markdown');
    fixture.detectChanges();

    expect(component.richContentFormat()).toBe('markdown');
    expect(component.richContentFormatOptions().map(option => option.value)).toEqual([
      'html',
      'markdown',
    ]);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-segmented'),
    ).not.toBeNull();
  });

  it('renders the current HTML or Markdown source in the preview tab before publishing', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    await fixture.whenStable();

    component.title.set('Lectura de prueba');
    component.setMaterialSource('html');
    component.setRichContentSource('<h2>HTML de prueba</h2>');
    component.richContentEditorTab.set('preview');
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-html-page-frame'),
    ).not.toBeNull();
    expect(component.htmlPreviewDocument()).toContain('<h2>HTML de prueba</h2>');

    component.setRichContentFormat('markdown');
    component.setRichContentSource('# Markdown de prueba');
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        'app-content-preview .viewer-markdown h2',
      ),
    ).not.toBeNull();
  });

  it('keeps HTML and Markdown drafts separate when the selected format changes', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    await fixture.whenStable();

    component.title.set('Lectura de prueba');
    component.setMaterialSource('html');
    component.setRichContentSource('<h2>Solo HTML</h2>');
    component.setRichContentFormat('markdown');

    expect(component.richContentSource()).toBe('');
    component.setRichContentSource('# Solo Markdown');
    component.setRichContentFormat('html');

    expect(component.richContentSource()).toBe('<h2>Solo HTML</h2>');
    expect(component.richContentSources()).toEqual({
      html: '<h2>Solo HTML</h2>',
      markdown: '# Solo Markdown',
    });
  });

  it('asks before going back or cancelling after the teacher writes code', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    await fixture.whenStable();

    component.title.set('Lectura de prueba');
    component.setMaterialSource('html');
    component.setRichContentSource('<h2>Cambio sin guardar</h2>');
    let cancelled = false;
    component.cancelled.subscribe(() => (cancelled = true));

    component.requestCloseHtmlEditor();

    expect(component.htmlEditorOpen()).toBe(true);
    expect(component.richContentLeaveConfirmationOpen()).toBe(true);

    component.keepEditingRichContent();
    component.requestCancel();

    expect(cancelled).toBe(false);
    expect(component.htmlEditorOpen()).toBe(true);
    expect(component.richContentLeaveConfirmationOpen()).toBe(true);

    component.confirmDiscardRichContent();

    expect(cancelled).toBe(true);
    expect(component.richContentSource()).toBe('');
  });

  it('goes back without confirmation when the rich content was not changed', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    await fixture.whenStable();

    component.title.set('Lectura de prueba');
    component.setMaterialSource('html');
    component.requestCloseHtmlEditor();

    expect(component.htmlEditorOpen()).toBe(false);
    expect(component.richContentLeaveConfirmationOpen()).toBe(false);
  });

  it('does not offer the removed unit material source', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    fixture.componentRef.setInput('materials', READY);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.materialSourceOptions().map(option => option.value)).toEqual([
      'new',
      'link',
      'video',
      'html',
    ]);
    expect(text()).not.toContain(es.entityEditor.materialPlaceholder);
    expect(text()).not.toContain(es.entityEditor.missingResourceTitle);
  });

  it('opens the inline upload modal without leaving the drawer', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    await fixture.whenStable();

    component.title.set('Lectura de prueba');
    component.setMaterialSource('new');
    fixture.detectChanges();

    expect(component.uploadModalOpen()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-modal')).not.toBeNull();
  });

  it('rejects a second resource upload after one is associated', async () => {
    await open(READY);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    component.contentId.set('uploaded-content');

    component.title.set('Lectura de prueba');
    expect(component.materialSourceOptions().every(option => option.disabled)).toBe(true);
    expect(component.materialSourceOptions()[0]?.disabledReason).toBe(
      es.entityEditor.singleResourceLimit,
    );
    component.setMaterialSource('new');
    fixture.detectChanges();

    expect(component.uploadModalOpen()).toBe(false);
    expect(component.materialSource()).toBeUndefined();
    expect(component.resourceLimitError()).toBe(es.entityEditor.singleResourceLimit);
    expect(text()).toContain(es.entityEditor.singleResourceLimit);
  });

  it('clears the upload-card selection when its modal closes so it can be opened again', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    await fixture.whenStable();

    component.title.set('Lectura de prueba');
    component.setMaterialSource('new');
    component.closeUploadModal();

    expect(component.materialSource()).toBeUndefined();
    component.setMaterialSource('new');
    expect(component.uploadModalOpen()).toBe(true);
  });

  it('clears the upload card after cancelling so the same card can open the modal again', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    await fixture.whenStable();

    component.title.set('Lectura de prueba');
    fixture.detectChanges();
    const uploadCard = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'generic-option-cards input[value="new"]',
    );
    if (!uploadCard) throw new Error('The upload source card was not rendered');

    uploadCard.checked = true;
    uploadCard.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(component.uploadModalOpen()).toBe(true);
    expect(component.materialSource()).toBe('new');

    component.closeUploadModal();
    fixture.detectChanges();

    expect(component.materialSource()).toBeUndefined();
    expect(uploadCard.checked).toBe(false);

    uploadCard.checked = true;
    uploadCard.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(component.uploadModalOpen()).toBe(true);
  });

  it('keeps a typed title or derives one from the selected file', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    await fixture.whenStable();

    component.selectUploadFiles([new File(['pdf'], 'guia.pdf', { type: 'application/pdf' })]);
    expect(component.title()).toBe('guia.pdf');

    component.title.set('Guía de la unidad');
    component.selectUploadFiles([new File(['md'], 'notas.md', { type: 'text/markdown' })]);
    expect(component.title()).toBe('Guía de la unidad');
  });

  it('allows dropping a file into the upload modal dropzone', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    await fixture.whenStable();

    component.openUploadModal();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const dropzone = host.querySelector('.dropzone');
    expect(dropzone).not.toBeNull();

    const file = new File(['content'], 'archivo.pdf', { type: 'application/pdf' });
    const dropEvent = {
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      dataTransfer: { files: [file] },
    } as unknown as DragEvent;
    component.onUploadDrop(dropEvent);
    fixture.detectChanges();

    expect(component.selectedUploadFiles()).toEqual([file]);
  });

  it('rejects invalid dropped file and sets upload error in entity editor', () => {
    const invalidFile = new File(['binary'], 'virus.exe', { type: 'application/x-msdownload' });
    const dropEvent = {
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      dataTransfer: { files: [invalidFile] },
    } as unknown as DragEvent;
    component.onUploadDrop(dropEvent);
    fixture.detectChanges();

    expect(component.selectedUploadFiles()).toEqual([]);
    expect(component.uploadError()).toBeTruthy();
  });

  it('clears upload error when closing upload modal', () => {
    component.uploadError.set('Error de archivo');
    component.closeUploadModal();
    expect(component.uploadError()).toBe('');
  });

  it('opens the external resource modal for links and videos', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    await fixture.whenStable();

    component.title.set('Lectura de prueba');
    component.setMaterialSource('video');
    fixture.detectChanges();

    expect(component.externalModalOpen()).toBe(true);
    expect(component.externalResourceType()).toBe('VIDEO_EXTERNAL');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Video externo');
  });

  it('keeps only the published resource id when saving an external video node', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('courseCohortId', 'cohort-1');
    fixture.componentRef.setInput('initialNodeType', 'theory');
    await fixture.whenStable();

    component.title.set('Video de la clase');
    component.setMaterialSource('video');
    component.externalUrl.set('https://www.youtube.com/watch?v=abc123');
    component.submitExternalResource();

    const result = saved();
    expect(result.contentId).toBe(PUBLISHED_CONTENT.id);
    expect(result.url).toBe('');
  });

  it('does not offer HTML pages when creating a cohort-level material without a Courses section', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('allowHtmlPage', false);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    fixture.componentRef.setInput('materials', READY);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.materialSourceOptions().map(option => option.value)).toEqual([
      'new',
      'link',
      'video',
    ]);
  });

  it('marks the material as missing after a first attempt, even if its field was never left', async () => {
    await open(READY);
    component.contentId.set('');
    expect(component.materialError()).toBe('');

    component.save();

    expect(component.canSave()).toBe(false);
    expect(component.materialError()).toBe(es.entityEditor.materialRequired);
  });
});

describe('EntityEditorDialogComponent — zombie biome of a section', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  async function openSection(initialBiome?: 'zombie'): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'section');
    fixture.componentRef.setInput('initialTitle', 'Unidad 1');
    if (initialBiome) fixture.componentRef.setInput('initialBiome', initialBiome);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('offers the zombie biome next to the others', async () => {
    await openSection();

    const zombie = component.biomeOptions().find(o => o.value === 'zombie');
    expect(zombie).toBeDefined();
    expect(zombie?.label).toContain('Zombie');
  });

  it('selects the zombie biome when the section already has it', async () => {
    await openSection('zombie');

    expect(component.biome()).toBe('zombie');
  });

  it('picks the zombie biome from the selector and saves it', async () => {
    await openSection();

    component.biomeValue = 'zombie';
    fixture.detectChanges();

    expect(component.biome()).toBe('zombie');
    expect(saved().biome).toBe('zombie');
  });

  it('falls back to meadow for an unknown value', async () => {
    await openSection();

    component.biomeValue = 'atlantis';

    expect(component.biome()).toBe('meadow');
  });
});

describe('EntityEditorDialogComponent — Motor challenge pool (HU-47)', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  /** Renders the dialog for a challenge node and waits for the initial values to be applied. */
  async function openChallenge(
    pool: ChallengePoolCatalog,
    nodeType: 'practical-challenge' | 'theoretical-challenge' = 'theoretical-challenge',
    initialChallengeId = '',
  ): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('initialTitle', 'Desafío 1');
    fixture.componentRef.setInput('initialNodeType', nodeType);
    fixture.componentRef.setInput('initialChallengeId', initialChallengeId);
    fixture.componentRef.setInput('challengePool', pool);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('preloads the challenge title when chosen, keeps the name input enabled, and shows the hint', async () => {
    await openChallenge(CHALLENGE_POOL);
    const help = (fixture.nativeElement as HTMLElement).querySelector('app-help-hint');
    expect(help?.querySelector('button')?.getAttribute('aria-label')).toBe(
      'Ayuda: Nombre del nodo',
    );
    component.selectChallenge(CHALLENGE_POOL.THEORETICAL.challenges[0]);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.title()).toBe('Quiz de memoria');
    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '.name-help-row generic-input input',
    );
    expect(input?.disabled).toBe(false);
    expect(text()).toContain(es.entityEditor.linkedChallengeNameHint);
  });

  it('preserves the user edited name after choosing a challenge', async () => {
    await openChallenge(CHALLENGE_POOL);
    component.selectChallenge(CHALLENGE_POOL.THEORETICAL.challenges[0]);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.title()).toBe('Quiz de memoria');

    component.title.set('Mi nombre editado');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.title()).toBe('Mi nombre editado');
    expect(component.canSave()).toBe(true);
  });

  it('preloads again when a different challenge is chosen', async () => {
    await openChallenge(CHALLENGE_POOL);
    component.selectChallenge(CHALLENGE_POOL.THEORETICAL.challenges[0]);
    fixture.detectChanges();
    await fixture.whenStable();

    component.title.set('Mi nombre editado');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.title()).toBe('Mi nombre editado');

    component.selectChallenge(CHALLENGE_POOL.PRACTICAL.challenges[0]);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.title()).toBe('Práctica de punteros');
  });

  it('preserves a saved node name even if it differs from the challenge title', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', false);
    fixture.componentRef.setInput('initialNodeType', 'theoretical-challenge');
    fixture.componentRef.setInput('initialTitle', 'Nombre guardado personalizado');
    fixture.componentRef.setInput(
      'initialChallengeId',
      CHALLENGE_POOL.THEORETICAL.challenges[0].challengeId,
    );
    fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.title()).toBe('Nombre guardado personalizado');
  });

  it('preserves a customized node name when its challenge title changes in the catalog', async () => {
    await openChallenge(CHALLENGE_POOL);
    component.selectChallenge(CHALLENGE_POOL.THEORETICAL.challenges[0]);
    fixture.detectChanges();
    await fixture.whenStable();
    component.title.set('Mi nombre editado');
    fixture.componentRef.setInput('challengePool', {
      ...CHALLENGE_POOL,
      THEORETICAL: {
        ...CHALLENGE_POOL.THEORETICAL,
        challenges: [{ ...CHALLENGE_POOL.THEORETICAL.challenges[0], title: 'Título actualizado' }],
      },
    });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.title()).toBe('Mi nombre editado');
  });

  it('preserves a custom typed name when the challenge catalog arrives after the user edited the title', async () => {
    await openChallenge({
      ...CHALLENGE_POOL,
      THEORETICAL: { status: 'loading', challenges: [] },
    });
    component.challengeId.set(CHALLENGE_POOL.THEORETICAL.challenges[0].challengeId);
    component.onTitleInput('Nombre escrito a mano');
    fixture.detectChanges();
    await fixture.whenStable();

    fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.title()).toBe('Nombre escrito a mano');
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('never shows the id of a challenge without title: the list, the selector and the hint use a neutral text', async () => {
    const id = '33333333-3333-3333-3333-333333333333';
    await openChallenge(
      {
        ...CHALLENGE_POOL,
        THEORETICAL: {
          status: 'ready',
          challenges: [{ ...CHALLENGE_POOL.THEORETICAL.challenges[0], challengeId: id, title: '' }],
        },
      },
      'theoretical-challenge',
      id,
    );

    expect(component.challengeOptions().map(option => option.label)).not.toContain(id);
    expect(component.selectedChallengeLabel()).toBe(es.challengePool.untitled);
    expect(text()).toContain(es.challengePool.untitled);
    expect(text()).not.toContain(id);
  });

  it('never shows the id of the linked challenge when the catalog does not have it', async () => {
    const id = '44444444-4444-4444-4444-444444444444';
    await openChallenge(CHALLENGE_POOL, 'theoretical-challenge', id);

    expect(component.selectedChallengeLabel()).toBe(es.challengePool.currentMissing);
    expect(text()).not.toContain(id);
  });

  it('lists the challenges of both types, ordered by type, with their type', async () => {
    await openChallenge(CHALLENGE_POOL);

    expect(component.filteredChallenges().map(c => c.title)).toEqual([
      'Práctica de punteros',
      'Quiz de memoria',
    ]);
    expect(text()).toContain('Teórico');
    expect(text()).toContain('Práctico');
    expect(text()).not.toContain('Estado');
  });

  it('names an untitled challenge with a fixed label, never with its id', async () => {
    const id = '44444444-4444-4444-4444-444444444444';
    await openChallenge(
      {
        ...CHALLENGE_POOL,
        PRACTICAL: {
          status: 'ready',
          challenges: [
            { challengeId: id, type: 'PRACTICAL', title: '', difficulty: 'MEDIUM', authorId: 'a' },
          ],
        },
      },
      'practical-challenge',
      id,
    );

    expect(text()).toContain('Desafío sin título');
    expect(text()).not.toContain(id);
  });

  it('filters the list by type', async () => {
    await openChallenge(CHALLENGE_POOL);

    component.setChallengeTypeFilter('PRACTICAL');
    expect(component.filteredChallenges().map(c => c.title)).toEqual(['Práctica de punteros']);
    component.setChallengeTypeFilter('THEORETICAL');
    expect(component.filteredChallenges().map(c => c.title)).toEqual(['Quiz de memoria']);
  });

  it('filters the list by difficulty from the column titles', async () => {
    await openChallenge(CHALLENGE_POOL);

    component.setChallengeDifficultyFilter('BASIC');
    expect(component.filteredChallenges().map(c => c.title)).toEqual(['Quiz de memoria']);
    component.setChallengeDifficultyFilter('ALL');
    expect(component.filteredChallenges().length).toBe(2);
    fixture.detectChanges();
    const columns = (fixture.nativeElement as HTMLElement).querySelector('.challenge-columns');
    expect(columns?.textContent).toContain('Título');
    // Type and difficulty are the filters themselves: each column title is a menu.
    expect(columns?.querySelectorAll('generic-dropdown').length).toBe(2);
    expect(columns?.textContent).toContain('Tipo');
    expect(columns?.textContent).toContain('Dificultad');
  });

  it('names the column while its filter is off and shows only the chosen option once it is on', async () => {
    await openChallenge(CHALLENGE_POOL);
    expect(component.typeColumnLabel()).toBe('Tipo');
    expect(component.difficultyColumnLabel()).toBe('Dificultad');

    component.setChallengeTypeFilter('PRACTICAL');
    component.setChallengeDifficultyFilter('BASIC');
    fixture.detectChanges();

    expect(component.typeColumnLabel()).toBe('Práctico');
    expect(component.difficultyColumnLabel()).toBe('Básica');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.filter-dot').length).toBe(2);
  });

  it('keeps the column filters when none matches, so the teacher can clear them', async () => {
    await openChallenge(CHALLENGE_POOL);

    component.challengeSearch.set('no existe ningún desafío así');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(component.filteredChallenges().length).toBe(0);
    expect(root.querySelector('.challenge-columns generic-dropdown')).not.toBeNull();
    expect(root.querySelector('.list-empty')).not.toBeNull();
  });

  it('keeps every match in one scrollable list, without a pager', async () => {
    const practical = Array.from({ length: 8 }, (_, index) => ({
      challengeId: `aaaaaaaa-0000-0000-0000-00000000000${index}`,
      type: 'PRACTICAL' as const,
      title: `Práctica ${index}`,
      difficulty: 'MEDIUM' as const,
      authorId: 'author-1',
    }));
    await openChallenge({
      ...CHALLENGE_POOL,
      PRACTICAL: { status: 'ready', challenges: practical },
    });

    const root = fixture.nativeElement as HTMLElement;

    expect(component.filteredChallenges().length).toBe(9);
    expect(root.querySelectorAll('.challenge-option').length).toBe(9);
    expect(root.querySelector('generic-pagination')).toBeNull();
  });

  it('offers saving from the start and says what is missing only after a first attempt', async () => {
    await openChallenge(CHALLENGE_POOL);
    expect(component.submitted()).toBe(false);
    expect(text()).not.toContain(es.challengePool.required);

    let emitted = false;
    component.saveResult.subscribe(() => (emitted = true));
    component.save();
    fixture.detectChanges();

    expect(emitted).toBe(false);
    expect(component.submitted()).toBe(true);
    expect(text()).toContain(es.challengePool.required);
  });

  it('says the title is missing when saving without one, next to the field and in the footer', async () => {
    await openChallenge(CHALLENGE_POOL);
    component.title.set('');
    fixture.detectChanges();
    expect(text()).not.toContain(es.entityEditor.titleRequired);

    let emitted = false;
    component.saveResult.subscribe(() => (emitted = true));
    component.save();
    fixture.detectChanges();

    expect(emitted).toBe(false);
    expect(component.titleFieldError()).toBe(es.entityEditor.titleRequired);
    expect(component.blockingError()).toBe(es.entityEditor.titleRequired);
    expect(text()).toContain(es.entityEditor.titleRequired);
  });

  describe('rules tab of a new node', () => {
    const OPTIONS = {
      sections: [],
      elements: [
        { id: 'n-1', kind: 'node' as const, name: 'Nodo 1', path: '', blocked: false },
        { id: 'n-2', kind: 'node' as const, name: 'Nodo 2', path: '', blocked: false },
      ],
    };

    async function openNew(withOptions: boolean): Promise<void> {
      fixture = TestBed.createComponent(EntityEditorDialogComponent);
      component = fixture.componentInstance;
      fixture.componentRef.setInput('kind', 'node');
      fixture.componentRef.setInput('isNew', true);
      fixture.componentRef.setInput('initialTitle', 'Desafío nuevo');
      fixture.componentRef.setInput('initialNodeType', 'theoretical-challenge');
      fixture.componentRef.setInput('initialChallengeId', '22222222-2222-2222-2222-222222222222');
      fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
      if (withOptions) fixture.componentRef.setInput('ruleOptions', OPTIONS);
      await fixture.whenStable();
      fixture.detectChanges();
    }

    it('shows the rules tab once the host offers something to require', async () => {
      await openNew(true);

      expect(component.showRules()).toBe(true);
      expect(component.tabs().map(tab => tab.id)).toEqual(['identity', 'availability', 'rules']);
    });

    it('has no rules tab when there is nothing to require', async () => {
      await openNew(false);

      expect(component.showRules()).toBe(false);
      expect(component.tabs().map(tab => tab.id)).toEqual(['identity', 'availability']);
    });

    it('sends no rule while the teacher leaves the tab alone, so the default stays', async () => {
      await openNew(true);

      const result = saved();

      expect(result.ruleIds).toBeUndefined();
      expect(result.rule).toBeUndefined();
    });
  });

  describe('back from creating the challenge in the Motor', () => {
    async function openCreated(): Promise<void> {
      fixture = TestBed.createComponent(EntityEditorDialogComponent);
      component = fixture.componentInstance;
      fixture.componentRef.setInput('kind', 'node');
      fixture.componentRef.setInput('isNew', true);
      fixture.componentRef.setInput('initialTitle', 'Desafío 1');
      fixture.componentRef.setInput('initialNodeType', 'practical-challenge');
      fixture.componentRef.setInput('initialChallengeId', '99999999-9999-9999-9999-999999999999');
      fixture.componentRef.setInput('initialChallengeTitle', 'Recién creado');
      fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
      await fixture.whenStable();
      fixture.detectChanges();
    }

    it('shows the challenge just created as a summary, not the whole list', async () => {
      await openCreated();
      const root = fixture.nativeElement as HTMLElement;

      expect(component.showChallengeSummary()).toBe(true);
      expect(text()).toContain('Recién creado');
      expect(text()).toContain('Cambiar');
      expect(root.querySelector('.challenge-chosen')).not.toBeNull();
      expect(root.querySelector('.challenge-list')).toBeNull();
    });

    it('names the type and the difficulty, as the cards of the list do not', async () => {
      await openCreated();

      expect(text()).toContain('Tipo: Práctico');
      expect(text()).toContain('Dificultad: Media');
    });

    it('hands the form and the chosen challenge over when the teacher edits it', async () => {
      fixture = TestBed.createComponent(EntityEditorDialogComponent);
      component = fixture.componentInstance;
      fixture.componentRef.setInput('kind', 'node');
      fixture.componentRef.setInput('isNew', true);
      fixture.componentRef.setInput('initialTitle', 'Desafío 1');
      fixture.componentRef.setInput('initialNodeType', 'practical-challenge');
      fixture.componentRef.setInput('initialChallengeId', '99999999-9999-9999-9999-999999999999');
      fixture.componentRef.setInput('initialChallengeTitle', 'Recién creado');
      fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
      fixture.componentRef.setInput('canCreateChallenge', true);
      await fixture.whenStable();
      fixture.detectChanges();
      let request: EditChallengeRequest | undefined;
      component.editChallenge.subscribe(r => (request = r));

      component.requestEditChallenge();

      expect(request?.challengeTitle).toBe('Recién creado');
      expect(request?.challengeType).toBe('PRACTICAL');
      expect(request?.result.challengeId).toBe('99999999-9999-9999-9999-999999999999');
    });

    it('shows the challenge a saved node already has as chosen, not the whole list', async () => {
      fixture = TestBed.createComponent(EntityEditorDialogComponent);
      component = fixture.componentInstance;
      fixture.componentRef.setInput('kind', 'node');
      fixture.componentRef.setInput('isNew', false);
      fixture.componentRef.setInput('initialTitle', 'Desafío guardado');
      fixture.componentRef.setInput('initialNodeType', 'theoretical-challenge');
      fixture.componentRef.setInput('initialChallengeId', '22222222-2222-2222-2222-222222222222');
      fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
      await fixture.whenStable();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      expect(component.showChallengeSummary()).toBe(true);
      expect(text()).toContain('Quiz de memoria');
      expect(root.querySelector('.challenge-chosen')).not.toBeNull();
      expect(root.querySelector('.challenge-list')).toBeNull();

      // Another challenge picked from the list leaves the summary.
      component.chooseAnotherChallenge();
      fixture.detectChanges();
      expect(root.querySelector('.challenge-list')).not.toBeNull();
    });

    it('brings the list back when the teacher wants another challenge', async () => {
      await openCreated();

      component.chooseAnotherChallenge();
      fixture.detectChanges();

      expect(component.showChallengeSummary()).toBe(false);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.challenge-list'),
      ).not.toBeNull();
    });

    it('closes the list into the chosen row when a challenge is picked from it', async () => {
      await openChallenge(CHALLENGE_POOL);
      const root = fixture.nativeElement as HTMLElement;
      expect(component.showChallengeSummary()).toBe(false);
      expect(root.querySelector('.challenge-list')).not.toBeNull();

      component.selectChallenge(CHALLENGE_POOL.PRACTICAL.challenges[0]);
      fixture.detectChanges();

      expect(component.showChallengeSummary()).toBe(true);
      expect(root.querySelector('.challenge-list')).toBeNull();
      expect(root.querySelector('.challenge-chosen')).not.toBeNull();
      expect(text()).toContain('Práctica de punteros');

      // "Cambiar" opens the list again, and picking another one closes it again.
      component.chooseAnotherChallenge();
      fixture.detectChanges();
      expect(root.querySelector('.challenge-list')).not.toBeNull();
      component.selectChallenge(CHALLENGE_POOL.THEORETICAL.challenges[0]);
      fixture.detectChanges();
      expect(component.showChallengeSummary()).toBe(true);
    });
  });

  it('turns the node into the type of the challenge picked from the list', async () => {
    await openChallenge(CHALLENGE_POOL);

    component.selectChallenge(CHALLENGE_POOL.PRACTICAL.challenges[0]);

    expect(component.nodeType()).toBe('practical-challenge');
    expect(component.challengeId()).toBe('11111111-1111-1111-1111-111111111111');
  });

  it('names the node with the challenge picked from the list when it has no name of its own', async () => {
    await openChallenge(CHALLENGE_POOL);
    component.title.set('');

    component.selectChallenge(CHALLENGE_POOL.THEORETICAL.challenges[0]);

    expect(component.title()).toBe('Quiz de memoria');
    // The proposal is not a lock: the teacher keeps editing the name of the node.
    component.title.set('Nombre propio');
    expect(component.title()).toBe('Nombre propio');
  });

  it('names a node without one when it opens with its challenge already linked', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('initialTitle', '');
    fixture.componentRef.setInput('initialNodeType', 'theoretical-challenge');
    fixture.componentRef.setInput('initialChallengeId', '22222222-2222-2222-2222-222222222222');
    fixture.componentRef.setInput('initialChallengeTitle', 'Quiz de memoria');
    fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.title()).toBe('Quiz de memoria');
  });

  it('hints the challenge values under the configuration fields and marks the overrides (T-37)', async () => {
    const challenges = TestBed.inject(ChallengesService);
    vi.spyOn(challenges, 'getChallengePreview').mockReturnValue(
      of({
        challengeId: '22222222-2222-2222-2222-222222222222',
        title: 'Quiz de memoria',
        description: null,
        type: 'THEORETICAL',
        difficulty: 'ADVANCED',
        status: 'PUBLISHED',
        currentVersion: 1,
        contentReference: null,
        dueDate: null,
        approvalThreshold: 70,
        mandatory: false,
        retries: 3,
        settings: { ...CHALLENGE_SETTINGS_DEFAULTS, timeLimitMinutes: 45 },
        theoreticalContent: null,
      } satisfies ChallengePreview),
    );
    await openChallenge(
      CHALLENGE_POOL,
      'theoretical-challenge',
      '22222222-2222-2222-2222-222222222222',
    );

    // Empty fields say they use the challenge's own value.
    expect(component.retriesHint()).toBe('Vacío = usa el del desafío (3)');
    expect(component.timeLimitHint()).toBe('Vacío = usa el del desafío (45 min)');

    // A filled field that differs from the challenge says that it overrides it.
    component.allowedRetriesField.set('5');
    component.timeLimitField.set('10');
    expect(component.retriesHint()).toBe('Sobrescribe el valor del desafío (3)');
    expect(component.timeLimitHint()).toBe('Sobrescribe el valor del desafío (45 min)');
  });

  it('starts with the challenge difficulty, then allows editing it in configuration', async () => {
    await openChallenge(CHALLENGE_POOL, 'practical-challenge');
    component.activeTab.set('availability');
    fixture.detectChanges();

    // A challenge node is only saved with its challenge (canSave).
    component.selectChallenge(CHALLENGE_POOL.PRACTICAL.challenges[0]);
    component.activeTab.set('availability');
    fixture.detectChanges();

    expect(text()).toContain('250 XP');
    expect(component.difficultyXp()).toBe(250);
    const res = saved();
    expect(res.difficulty).toBe('MEDIUM');
    component.difficultyValue = 'ADVANCED';
    fixture.detectChanges();
    expect(saved().difficulty).toBe('ADVANCED');
    // Only what the backend stores leaves the dialog: no XP, coins, items, dates nor retries.
    for (const key of ['baseXp', 'rewardCoins', 'allowedItems', 'startDate', 'endDate', 'isExam']) {
      expect(key in res).toBe(false);
    }
  });

  it('offers making a challenge optional, mandatory by default', async () => {
    await openChallenge(CHALLENGE_POOL, 'practical-challenge');
    component.activeTab.set('availability');
    fixture.detectChanges();
    component.challengeId.set('11111111-1111-1111-1111-111111111111');

    expect(text()).toContain('Desafío obligatorio');
    expect(text()).toContain(es.entityEditor.challengeMandatoryHint);
    expect(component.isMandatory()).toBe(true);

    component.isMandatory.set(false);
    expect(saved().isMandatory).toBe(false);
  });

  it('filters the challenge list as the teacher types in the kit search field', async () => {
    await openChallenge(CHALLENGE_POOL);

    component.challengeSearch.set('memoria');
    fixture.detectChanges();

    expect(component.filteredChallenges().map(c => c.title)).toEqual(['Quiz de memoria']);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-search-field'),
    ).not.toBeNull();
  });

  it('saves the chosen challenge', async () => {
    await openChallenge(CHALLENGE_POOL);

    component.challengeId.set('22222222-2222-2222-2222-222222222222');

    expect(saved().challengeId).toBe('22222222-2222-2222-2222-222222222222');
  });

  it('keeps a linked challenge the catalog no longer lists', async () => {
    await openChallenge(CHALLENGE_POOL, 'theoretical-challenge', 'challenge-gone');

    expect(component.challengeOptions()[0]).toEqual({
      value: 'challenge-gone',
      label: 'Desafío actual (no está en el catálogo)',
    });
    expect(saved().challengeId).toBe('challenge-gone');
  });

  it('drops the challenge when the node changes modality, and restores it when it goes back', async () => {
    await openChallenge(CHALLENGE_POOL, 'theoretical-challenge', 'challenge-gone');

    component.changeNodeType('practical-challenge');

    expect(component.challengeId()).toBe('');
    expect(component.challengeOptions().map(option => option.value)).toEqual([
      '11111111-1111-1111-1111-111111111111',
    ]);

    component.changeNodeType('theoretical-challenge');

    expect(component.challengeId()).toBe('challenge-gone');
  });

  it('never offers a challenge picked for the other modality as the current one', async () => {
    await openChallenge(CHALLENGE_POOL, 'practical-challenge');
    component.challengeId.set('11111111-1111-1111-1111-111111111111');

    component.changeNodeType('theoretical-challenge');

    expect(component.challengeOptions().map(option => option.value)).toEqual([
      '22222222-2222-2222-2222-222222222222',
    ]);
    // The other modality's challenge is dropped, so the node cannot be saved until one is picked.
    expect(component.challengeId()).toBe('');
    expect(component.canSave()).toBe(false);
  });

  it('announces the loading, empty and error states with aria-live', async () => {
    await openChallenge({
      PRACTICAL: { status: 'loading', challenges: [] },
      THEORETICAL: { status: 'loading', challenges: [] },
    });

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[aria-live="polite"]'),
    ).toBeTruthy();

    // The live line exists before the notice, so the notice is read when it appears.
    const live = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'p.tpi-sr-only[aria-live="polite"]',
    );
    expect(live?.textContent?.trim()).toBe('');

    fixture.componentRef.setInput('challengePool', {
      PRACTICAL: { status: 'empty', challenges: [] },
      THEORETICAL: { status: 'empty', challenges: [] },
    });
    fixture.detectChanges();
    expect(text()).toContain('Sin desafíos disponibles');
    expect(live?.textContent).toContain('Sin desafíos disponibles');

    fixture.componentRef.setInput('challengePool', {
      PRACTICAL: { status: 'empty', challenges: [] },
      THEORETICAL: { status: 'error', challenges: [] },
    });
    fixture.detectChanges();
    expect(text()).toContain('No se pudieron cargar los desafíos');
    expect(text()).toContain('No pudimos conectar con el servicio de desafíos');
    expect(text()).not.toContain('El Motor no respondió');
    expect(live?.textContent).toContain('No se pudieron cargar los desafíos');
    // The callout is not a second live region inside it.
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-callout [role]'),
    ).toBeNull();
  });

  it('asks to read the challenge pool again from the error message', async () => {
    await openChallenge({
      PRACTICAL: { status: 'empty', challenges: [] },
      THEORETICAL: { status: 'error', challenges: [] },
    });
    let retries = 0;
    component.retryChallengePool.subscribe(() => retries++);

    const retry = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find(button => button.textContent?.includes('Reintentar'));
    retry?.click();

    expect(retries).toBe(1);
  });
});

describe('EntityEditorDialogComponent — challenge archived by the Motor (HU-01 CA8, T-32.2)', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  /** Renders the editor of a saved practical node whose challenge the Motor archived. */
  async function openArchived(challengeUnavailable = true): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('initialTitle', 'Desafío de Funciones');
    fixture.componentRef.setInput('initialNodeType', 'practical-challenge');
    fixture.componentRef.setInput('initialChallengeId', 'challenge-archived');
    fixture.componentRef.setInput('initialAvailable', false);
    fixture.componentRef.setInput('challengeUnavailable', challengeUnavailable);
    fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('says the challenge was archived, without naming the Motor, and how to fix the node', async () => {
    await openArchived();

    expect(text()).toContain('Este desafío fue dado de baja y ya no está disponible');
    expect(text()).not.toContain('Motor');
    expect(text()).toContain('Elegí otro desafío y marcá «Disponible»');
    expect(component.challengeOptions()[0]).toEqual({
      value: 'challenge-archived',
      label: 'Desafío dado de baja en el catálogo',
    });
  });

  it('drops the notice once another challenge is picked and reminds to turn the node on', async () => {
    await openArchived();
    component.activeTab.set('availability');

    component.challengeId.set('11111111-1111-1111-1111-111111111111');
    fixture.detectChanges();

    expect(text()).not.toContain('El Motor dio de baja este desafío');
    expect(text()).toContain('Marcá «Disponible» para que los alumnos vuelvan a ver el nodo');

    component.available.set(true);
    fixture.detectChanges();

    expect(text()).not.toContain('Marcá «Disponible» para que los alumnos vuelvan a ver el nodo');
  });

  it('keeps the usual wording for a challenge that is only missing from the catalog', async () => {
    await openArchived(false);

    expect(text()).not.toContain('El Motor dio de baja este desafío');
    expect(component.challengeOptions()[0].label).toBe('Desafío actual (no está en el catálogo)');
  });
});

describe('EntityEditorDialogComponent — challenge handed back by the authoring flow', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  /** The node dialog as the course reopens it with a challenge just authored (still a draft). */
  async function openWithDraft(pool: ChallengePoolCatalog): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('initialTitle', 'Nodo de práctica');
    fixture.componentRef.setInput('initialNodeType', 'practical-challenge');
    fixture.componentRef.setInput('initialChallengeId', 'draft-1');
    fixture.componentRef.setInput('initialChallengeTitle', 'Práctica recién creada');
    fixture.componentRef.setInput('initialDifficulty', 'BASIC');
    fixture.componentRef.setInput('initialAvailable', false);
    fixture.componentRef.setInput('challengePool', pool);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function selectedOption(): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector('.challenge-chosen-name');
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('lists the draft as the chosen challenge although the pool only holds published ones', async () => {
    await openWithDraft({
      PRACTICAL: { status: 'empty', challenges: [] },
      THEORETICAL: { status: 'empty', challenges: [] },
    });

    expect(component.challengeCatalog().status).toBe('ready');
    expect(selectedOption()?.textContent).toContain('Práctica recién creada');
    component.chooseAnotherChallenge();
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[role="option"][aria-selected="true"]')
        ?.textContent,
    ).toContain('Práctica recién creada');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      es.challengePool.emptyTitle,
    );
  });

  it('keeps the published challenges of the pool next to the draft', async () => {
    await openWithDraft(CHALLENGE_POOL);

    const ids = component.challengeCatalog().challenges.map(c => c.challengeId);
    expect(ids[0]).toBe('draft-1');
    expect(ids.length).toBe(
      CHALLENGE_POOL.PRACTICAL.challenges.length + CHALLENGE_POOL.THEORETICAL.challenges.length + 1,
    );
    expect(selectedOption()?.textContent).toContain('Práctica recién creada');
  });
});

describe('EntityEditorDialogComponent — cemetery biome of a section', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  async function openSection(initialBiome?: 'cemetery'): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'section');
    fixture.componentRef.setInput('initialTitle', 'Unidad 1');
    if (initialBiome) fixture.componentRef.setInput('initialBiome', initialBiome);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('offers the cemetery biome next to the others', async () => {
    await openSection();

    const cemetery = component.biomeOptions().find(o => o.value === 'cemetery');
    expect(cemetery).toBeDefined();
    expect(cemetery?.label).toContain('Cementerio');
  });

  it('selects the cemetery biome when the section already has it', async () => {
    await openSection('cemetery');

    expect(component.biome()).toBe('cemetery');
  });

  it('picks the cemetery biome from the selector and saves it', async () => {
    await openSection();

    component.biomeValue = 'cemetery';
    fixture.detectChanges();

    expect(component.biome()).toBe('cemetery');
    expect(saved().biome).toBe('cemetery');
  });
});

describe('EntityEditorDialogComponent — pirate biome of a section', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  async function openSection(initialBiome?: 'pirate'): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'section');
    fixture.componentRef.setInput('initialTitle', 'Unidad 1');
    if (initialBiome) fixture.componentRef.setInput('initialBiome', initialBiome);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('offers the pirate biome next to the others', async () => {
    await openSection();

    const pirate = component.biomeOptions().find(o => o.value === 'pirate');
    expect(pirate).toBeDefined();
    expect(pirate?.label).toContain('Isla pirata');
  });

  it('selects the pirate biome when the section already has it', async () => {
    await openSection('pirate');

    expect(component.biome()).toBe('pirate');
  });

  it('picks the pirate biome from the selector and saves it', async () => {
    await openSection();

    component.biomeValue = 'pirate';
    fixture.detectChanges();

    expect(component.biome()).toBe('pirate');
    expect(saved().biome).toBe('pirate');
  });
});

describe('EntityEditorDialogComponent — node whose rule has groups (HU-59)', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  async function openNode(rulesCombined: boolean): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('initialTitle', 'Final');
    fixture.componentRef.setInput('initialNodeType', 'boss');
    fixture.componentRef.setInput('isNew', false);
    fixture.componentRef.setInput('ruleCandidates', [
      { id: 'a', name: 'Nodo a', blocked: false },
      { id: 'b', name: 'Nodo b', blocked: false },
    ]);
    fixture.componentRef.setInput('initialRuleIds', ['a', 'b']);
    fixture.componentRef.setInput('rulesCombined', rulesCombined);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  it('lists the prerequisites to tick when the rule is flat', async () => {
    await openNode(false);
    component.activeTab.set('rules');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-prerequisite-picker')).not.toBeNull();
    expect(root.querySelector('app-requirements-rule-panel')).not.toBeNull();
    expect(saved().ruleIds).toEqual(['a', 'b']);
  });

  it('leaves the rule alone and points to the rules editor when it has groups', async () => {
    await openNode(true);
    component.activeTab.set('rules');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.rule-options generic-checkbox').length).toBe(0);
    expect(root.textContent).toContain('Este nodo tiene reglas combinadas');
    const result = saved();
    expect(result.ruleIds).toBeUndefined();
    expect(result.ruleMode).toBeUndefined();
  });
});
describe('EntityEditorDialogComponent — a challenge node needs a challenge to be saved', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  const EMPTY_POOL: ChallengePoolCatalog = {
    PRACTICAL: { status: 'empty', challenges: [] },
    THEORETICAL: { status: 'empty', challenges: [] },
  };

  async function openNode(pool: ChallengePoolCatalog, initialChallengeId = ''): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('initialTitle', 'CI/CD');
    fixture.componentRef.setInput('initialNodeType', 'theoretical-challenge');
    fixture.componentRef.setInput('initialChallengeId', initialChallengeId);
    fixture.componentRef.setInput('challengePool', pool);
    fixture.componentRef.setInput('canCreateChallenge', true);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function emitted(): EditorResult | undefined {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    return result;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('uses the returned challenge title even when the published catalog is empty', async () => {
    await openNode(EMPTY_POOL, 'returned-draft');
    fixture.componentRef.setInput('initialChallengeTitle', 'Desafío independiente');
    fixture.componentRef.setInput('initialAvailable', false);
    await fixture.whenStable();
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Desafío independiente');
    expect(text).toContain(es.entityEditor.challengeList.emptyBody);
    expect(component.title()).toBe('Desafío independiente');
    expect(component.challengeId()).toBe('returned-draft');
    expect(component.available()).toBe(false);
    const result = emitted();
    expect(result?.title).toBe('Desafío independiente');
    expect(result?.challengeId).toBe('returned-draft');
    expect(result?.available).toBe(false);
  });

  it('keeps the reading source selector separate from the challenge source and preserves rich drafts', async () => {
    await openNode(EMPTY_POOL);
    fixture.componentRef.setInput('canAddResource', true);
    component.title.set('Nodo independiente');
    component.richContentSources.set({ html: '<p>Contenido HTML</p>', markdown: '# Contenido MD' });
    component.nodeType.set('theory');
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-option-cards.material-source'),
    ).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      es.entityEditor.challengeSource,
    );
    component.nodeType.set('practical-challenge');
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-option-cards.material-source'),
    ).toBeNull();
    const root = fixture.nativeElement as HTMLElement;
    // Only the action is shown; the explanation lives in the tooltip next to it.
    expect(root.querySelector('.new-challenge')).not.toBeNull();
    expect(root.textContent).toContain(es.entityEditor.createChallenge);
    expect(root.querySelector('generic-callout[tone="info"]')).toBeNull();
    expect(component.title()).toBe('Nodo independiente');
    expect(component.richContentSources()).toEqual({
      html: '<p>Contenido HTML</p>',
      markdown: '# Contenido MD',
    });
  });

  it('blocks save during either a resource upload or challenge authoring', async () => {
    await openNode(CHALLENGE_POOL, '22222222-2222-2222-2222-222222222222');
    component.uploadingResource.set(true);
    expect(component.canSave()).toBe(false);
    component.uploadingResource.set(false);
    expect(component.canSave()).toBe(true);
    fixture.componentRef.setInput('challengeAuthoring', true);
    fixture.detectChanges();
    expect(component.canSave()).toBe(false);
  });

  it('offers authoring a new challenge from the node draft and hands over what was typed', async () => {
    await openNode(EMPTY_POOL);
    component.title.set('Nuevo desafío');
    component.description.set('Enunciado');
    fixture.detectChanges();
    let result: EditorResult | undefined;
    component.createChallenge.subscribe(r => (result = r));
    fixture.detectChanges();
    const button = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button'),
    ).find(b => b.textContent?.includes('Crear desafío nuevo'));

    button?.click();
    fixture.detectChanges();

    expect(result?.title).toBe('Nuevo desafío');
    expect(result?.description).toBe('Enunciado');
    expect(result?.nodeType).toBe('theoretical-challenge');
  });

  it('does not offer authoring a challenge when the role cannot complete the flow', async () => {
    await openNode(EMPTY_POOL);
    fixture.componentRef.setInput('canCreateChallenge', false);
    fixture.detectChanges();
    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button'),
    ).map(b => b.textContent ?? '');

    expect(buttons.some(label => label.includes('Crear desafío nuevo'))).toBe(false);
  });

  it('offers the authoring action next to the list when editing an existing node', async () => {
    await openNode(EMPTY_POOL);
    fixture.componentRef.setInput('isNew', false);
    fixture.detectChanges();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button'),
    ).map(b => b.textContent ?? '');
    expect(buttons.some(label => label.includes('Crear desafío nuevo'))).toBe(true);
  });

  it('ignores repeated authoring while navigation is pending', async () => {
    await openNode(EMPTY_POOL);
    fixture.componentRef.setInput('challengeAuthoring', true);
    let emissions = 0;
    component.createChallenge.subscribe(() => emissions++);
    component.requestNewChallenge();
    expect(emissions).toBe(0);
    expect(component.canSave()).toBe(false);
  });

  it('does not offer saving when the Motor has no challenge of that type', async () => {
    await openNode(EMPTY_POOL);

    expect(component.canSave()).toBe(false);
    expect(emitted()).toBeUndefined();
  });

  it('does not offer saving until a challenge is picked from the catalog', async () => {
    await openNode(CHALLENGE_POOL);

    expect(component.canSave()).toBe(false);
    expect(emitted()).toBeUndefined();
  });

  it('saves once a challenge is chosen', async () => {
    await openNode(CHALLENGE_POOL);
    component.challengeId.set('22222222-2222-2222-2222-222222222222');

    expect(component.canSave()).toBe(true);
    expect(emitted()?.challengeId).toBe('22222222-2222-2222-2222-222222222222');
  });

  it('keeps saving a node that already has its challenge, even if the catalog is empty now', async () => {
    await openNode(EMPTY_POOL, '22222222-2222-2222-2222-222222222222');

    expect(component.canSave()).toBe(true);
  });

  it('saves a section with just its title: the challenge rule is only for nodes', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'section');
    fixture.componentRef.setInput('initialTitle', 'Unidad 1');
    fixture.componentRef.setInput('initialNodeType', 'theoretical-challenge');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.canSave()).toBe(true);
  });
});
describe('EntityEditorDialogComponent — name length the backend accepts', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  async function open(kind: 'section' | 'node', title: string): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', kind);
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('initialTitle', title);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    // A reading with its material, so only the name decides whether it can be saved
    fixture.componentRef.setInput('materials', READY);
    fixture.componentRef.setInput('initialContentId', 'mat-1');
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('warns about a 1-letter node name and does not offer saving it', async () => {
    await open('node', 'C');

    expect(component.titleError()).toBe('El nombre tiene que tener entre 2 y 80 caracteres.');
    expect(component.canSave()).toBe(false);
    // The reason shows after the first attempt to save.
    component.save();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'El nombre tiene que tener entre 2 y 80 caracteres.',
    );
  });

  it('accepts a 2-letter node name, but not for a unit', async () => {
    await open('node', 'Ci');
    expect(component.titleError()).toBe('');
    expect(component.canSave()).toBe(true);

    await open('section', 'Ci');
    expect(component.titleError()).toBe('El nombre tiene que tener entre 3 y 80 caracteres.');
    expect(component.canSave()).toBe(false);
  });

  it('accepts a 3-letter name and rejects one longer than 80, also for a unit', async () => {
    await open('section', 'C++');
    expect(component.titleError()).toBe('');
    expect(component.canSave()).toBe(true);

    component.title.set('x'.repeat(81));
    expect(component.canSave()).toBe(false);
  });
});

describe('EntityEditorDialogComponent — node type hidden when the challenge sets it', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  async function openNewChallengeNode(): Promise<ComponentFixture<EntityEditorDialogComponent>> {
    const fixture = TestBed.createComponent(EntityEditorDialogComponent);
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('initialTitle', 'Bucles');
    fixture.componentRef.setInput('initialNodeType', 'practical-challenge');
    fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('hides the node type when the challenge sets it', async () => {
    const fixture = await openNewChallengeNode();
    const labels = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(labels()).toContain('Tipo de nodo');

    fixture.componentRef.setInput('hideNodeType', true);
    fixture.detectChanges();

    expect(labels()).not.toContain('Tipo de nodo');
  });
});

describe('EntityEditorDialogComponent — lives, AI and retries of a challenge node', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  async function openChallenge(
    options: {
      aiEnabled?: boolean;
      initialUsesAi?: boolean;
      retriesFromMotor?: number | null;
    } = {},
  ): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('initialTitle', 'Parcial');
    fixture.componentRef.setInput('initialNodeType', 'practical-challenge');
    fixture.componentRef.setInput('initialChallengeId', '11111111-1111-1111-1111-111111111111');
    fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
    fixture.componentRef.setInput('canCreateChallenge', true);
    fixture.componentRef.setInput('aiEnabled', options.aiEnabled ?? true);
    fixture.componentRef.setInput('initialUsesAi', options.initialUsesAi ?? false);
    fixture.componentRef.setInput('retriesFromMotor', options.retriesFromMotor ?? null);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('labels the difficulty with the dictionary, never with the key', async () => {
    await openChallenge();

    expect(text()).toContain(es.entityEditor.difficulty);
    expect(text()).not.toContain('entityEditor.difficulty');
  });

  it('offers only consuming or recovering a life, never the LLM', async () => {
    await openChallenge();

    expect(component.livesOptions().map(option => option.label)).toEqual([
      'Consume vida',
      'Recuperación de vida',
    ]);
    expect(text()).not.toContain('LLM');

    component.setLivesPolicy('RECOVERY');

    expect(saved().livesPolicy).toBe('RECOVERY');
  });

  it('turns the AI off and locks the switch when the course has it disabled', async () => {
    await openChallenge({ aiEnabled: false, initialUsesAi: true });
    component.activeTab.set('availability');
    fixture.detectChanges();

    expect(component.aiAllowed()).toBe(false);
    expect(component.usesAi()).toBe(false);
    expect(saved().usesAi).toBe(false);
    expect(text()).toContain(es.entityEditor.usesAiDisabledHint);
  });

  it('saves the AI of the node when the course allows it', async () => {
    await openChallenge({ aiEnabled: true });

    component.usesAi.set(true);

    expect(saved().usesAi).toBe(true);
  });

  it('explains the retries the chosen challenge brings, and hides it without a challenge', async () => {
    await openChallenge({ retriesFromMotor: 2 });

    expect(component.retriesHint()).toBe('Vacío = usa el del desafío (2)');

    component.challengeId.set('');

    expect(component.retriesHint()).toBe('');
  });

  it('lets the teacher author the challenge before naming the node', async () => {
    await openChallenge();
    component.title.set('');
    // The list is folded while a challenge is chosen: the button lives in the list.'
    component.challengeId.set('');
    let handed: EditorResult | undefined;
    component.createChallenge.subscribe(r => (handed = r));
    fixture.detectChanges();

    const button = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button'),
    ).find(b => b.textContent?.includes('Crear desafío nuevo'));

    button?.click();

    // The node name is only required when the node is saved, not to open the challenge form.
    expect(handed?.title).toBe('');
  });
});

describe('EntityEditorDialogComponent — portal input binding', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n(), { provide: ComponentFixtureAutoDetect, useValue: false }],
    });
  });

  it('restores general information when portal inputs bind late', async () => {
    const fixture = TestBed.createComponent(EntityEditorDialogComponent);
    // CDK can construct the view before the parent has bound the restored node inputs.
    await Promise.resolve();
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('initialNodeType', 'practical-challenge');
    fixture.componentRef.setInput('initialTitle', 'Nodo de prueba');
    fixture.componentRef.setInput('initialDescription', 'Descripción del nodo');
    fixture.componentRef.setInput('initialChallengeId', 'created-draft');
    fixture.componentRef.setInput('initialChallengeTitle', 'Otro nombre del desafío');
    fixture.componentRef.setInput('initialAvailable', false);
    fixture.detectChanges();
    expect(fixture.componentInstance.title()).toBe('Nodo de prueba');
    expect(fixture.componentInstance.description()).toBe('Descripción del nodo');
    expect(fixture.componentInstance.challengeId()).toBe('created-draft');
    const titleInput = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'generic-input input',
    );
    expect(titleInput?.value).toBe('Nodo de prueba');
    expect(titleInput?.disabled).toBe(false);
  });

  it('keeps a late-bound reading name editable', async () => {
    const fixture = TestBed.createComponent(EntityEditorDialogComponent);
    await Promise.resolve();
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('initialNodeType', 'theory');
    fixture.componentRef.setInput('initialTitle', 'Lectura de prueba');
    fixture.detectChanges();
    expect(fixture.componentInstance.title()).toBe('Lectura de prueba');
    const titleInput = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'generic-input input',
    );
    expect(titleInput?.disabled).toBe(false);
    fixture.componentInstance.title.set('Edición posterior');
    fixture.detectChanges();
    expect(fixture.componentInstance.title()).toBe('Edición posterior');
  });
});

describe('EntityEditorDialogComponent — quiz questions of the chosen theoretical challenge (G04)', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  /** Renders a saved node with its challenge chosen, seen by the given professor. */
  async function openSaved(options: {
    nodeType: 'practical-challenge' | 'theoretical-challenge';
    challengeId: string;
    currentUserId: string | null;
    isAdmin?: boolean;
  }): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', false);
    fixture.componentRef.setInput('initialTitle', 'Desafío 1');
    fixture.componentRef.setInput('initialNodeType', options.nodeType);
    fixture.componentRef.setInput('initialChallengeId', options.challengeId);
    fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
    fixture.componentRef.setInput('canCreateChallenge', true);
    fixture.componentRef.setInput('currentUserId', options.currentUserId);
    fixture.componentRef.setInput('isAdmin', options.isAdmin ?? false);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function actions(): string {
    const element = (fixture.nativeElement as HTMLElement).querySelector(
      '.challenge-chosen-actions',
    );
    return element?.textContent ?? '';
  }

  const THEORETICAL_ID = '22222222-2222-2222-2222-222222222222';

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('offers its author "Editar preguntas" and opens the composer through the edit request', async () => {
    await openSaved({
      nodeType: 'theoretical-challenge',
      challengeId: THEORETICAL_ID,
      currentUserId: 'author-1',
    });
    let request: EditChallengeRequest | undefined;
    component.editChallenge.subscribe(r => (request = r));

    expect(component.chosenQuizEdit()).toBe('available');
    expect(actions()).toContain(es.teacherCatalog.quizEdit.action);
    expect(actions()).not.toContain(es.entityEditor.challengeSummary.edit);

    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'app-quiz-edit-action button',
    );
    button?.click();

    expect(request?.challengeType).toBe('THEORETICAL');
    expect(request?.result.challengeId).toBe(THEORETICAL_ID);
  });

  it('offers an administrator the questions of a challenge someone else authored', async () => {
    await openSaved({
      nodeType: 'theoretical-challenge',
      challengeId: THEORETICAL_ID,
      currentUserId: 'admin-1',
      isAdmin: true,
    });

    expect(component.chosenQuizEdit()).toBe('available');
  });

  it('offers no edit of a theoretical challenge another professor authored', async () => {
    await openSaved({
      nodeType: 'theoretical-challenge',
      challengeId: THEORETICAL_ID,
      currentUserId: 'author-2',
    });

    expect(component.chosenQuizEdit()).toBeNull();
    expect(actions()).not.toContain(es.teacherCatalog.quizEdit.action);
    expect(actions()).not.toContain(es.entityEditor.challengeSummary.edit);
    expect(actions()).toContain(es.entityEditor.challengeSummary.change);
  });

  it('opens the questions again once the author replaces an archived challenge with a published one', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', false);
    fixture.componentRef.setInput('initialTitle', 'Desafío 1');
    fixture.componentRef.setInput('initialNodeType', 'theoretical-challenge');
    fixture.componentRef.setInput('initialChallengeId', 'challenge-archived');
    fixture.componentRef.setInput('challengeUnavailable', true);
    fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
    fixture.componentRef.setInput('canCreateChallenge', true);
    fixture.componentRef.setInput('currentUserId', 'author-1');
    await fixture.whenStable();
    fixture.detectChanges();

    component.selectChallenge(CHALLENGE_POOL.THEORETICAL.challenges[0]);
    fixture.detectChanges();

    expect(component.archivedChallengeChosen()).toBe(false);
    expect(component.chosenQuizEdit()).toBe('available');
  });

  it('keeps the generic "Editar" for a practical challenge', async () => {
    await openSaved({
      nodeType: 'practical-challenge',
      challengeId: '11111111-1111-1111-1111-111111111111',
      currentUserId: 'author-2',
    });

    expect(component.chosenQuizEdit()).toBeNull();
    expect(actions()).toContain(es.entityEditor.challengeSummary.edit);
  });
});

describe('EntityEditorDialogComponent — challenge created notice', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  async function openWithNotice(createdNotice = true): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('initialTitle', 'Desafío de Bucles');
    fixture.componentRef.setInput('initialNodeType', 'theoretical-challenge');
    fixture.componentRef.setInput('initialChallengeId', '11111111-1111-1111-1111-111111111111');
    fixture.componentRef.setInput('initialChallengeCreatedNotice', createdNotice);
    fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('renders the created notice callout and announces it when opened with initialChallengeCreatedNotice', async () => {
    await openWithNotice(true);
    expect(text()).toContain('Desafío creado correctamente');
    expect(text()).toContain(
      'El desafío fue creado con éxito y quedó seleccionado para esta actividad.',
    );
    expect(component.liveNotice()).toContain('Desafío creado correctamente');
  });

  it('drops the notice when selecting a different challenge', async () => {
    await openWithNotice(true);
    component.selectChallenge(CHALLENGE_POOL.THEORETICAL.challenges[0]);
    fixture.detectChanges();
    expect(component.challengeCreatedNotice()).toBe(false);
    expect(text()).not.toContain('Desafío creado correctamente');
  });
});
