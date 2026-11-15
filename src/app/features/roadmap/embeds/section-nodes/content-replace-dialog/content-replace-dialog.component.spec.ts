import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { type Mock, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../core/services/toast.service';
import {
  ContentReplaceProgress,
  CourseContent,
} from '../../../../courses/data-access/course-content.models';
import { CourseContentService } from '../../../../courses/data-access/course-content.service';
import { SectionResource } from '../section-resource';
import { ContentReplaceDialogComponent, replaceActionOf } from './content-replace-dialog.component';

const FILE: SectionResource = {
  id: 'k1',
  title: 'Apunte de algoritmos',
  kind: 'FILE',
  icon: 'pdf',
  detail: 'Archivo · 1 MB',
  url: null,
};

const VIDEO: SectionResource = {
  id: 'v1',
  title: 'Clase grabada',
  kind: 'VIDEO',
  icon: 'video',
  detail: 'Video externo',
  url: 'https://www.youtube.com/watch?v=abcdefghijk',
};

const REPLACED = { id: 'k1', title: 'Apunte de algoritmos' } as CourseContent;

interface Setup {
  readonly fixture: ComponentFixture<ContentReplaceDialogComponent>;
  readonly component: ContentReplaceDialogComponent;
  readonly contents: {
    readonly replaceFileWithProgress: Mock<() => Observable<ContentReplaceProgress>>;
    readonly replaceExternal: Mock<() => Observable<CourseContent>>;
    readonly getDownloadUrl: Mock<() => Observable<never>>;
  };
  readonly toast: { readonly success: Mock };
  readonly progress: Subject<ContentReplaceProgress>;
  readonly replaced: Mock;
  readonly closed: Mock;
}

function setup(resource: SectionResource): Setup {
  const progress = new Subject<ContentReplaceProgress>();
  const contents = {
    replaceFileWithProgress: vi.fn((): Observable<ContentReplaceProgress> => progress),
    replaceExternal: vi.fn((): Observable<CourseContent> => of({ ...REPLACED, id: resource.id })),
    // The current version is not read in these tests: the viewer then shows its notice.
    getDownloadUrl: vi.fn((): Observable<never> => throwError(() => new Error('offline'))),
  };
  const toast = { success: vi.fn() };
  TestBed.configureTestingModule({
    imports: [ContentReplaceDialogComponent],
    providers: [
      provideSpanishI18n(),
      { provide: CourseContentService, useValue: contents },
      { provide: ToastService, useValue: toast },
    ],
  });
  const fixture: ComponentFixture<ContentReplaceDialogComponent> = TestBed.createComponent(
    ContentReplaceDialogComponent,
  );
  fixture.componentRef.setInput('resource', resource);
  fixture.detectChanges();
  const component = fixture.componentInstance;
  const replaced = vi.fn();
  const closed = vi.fn();
  component.replaced.subscribe(replaced);
  component.closed.subscribe(closed);
  return { fixture, component, contents, toast, progress, replaced, closed };
}

describe('replaceActionOf', () => {
  it('offers a file replacement for a plain file and a link edit for links and videos', () => {
    expect(replaceActionOf(FILE)).toBe('file');
    expect(replaceActionOf(VIDEO)).toBe('link');
    expect(replaceActionOf({ ...VIDEO, kind: 'LINK' })).toBe('link');
  });

  it('offers nothing for repositories, written pages or rows without a material', () => {
    expect(replaceActionOf({ ...FILE, repository: true })).toBeNull();
    expect(replaceActionOf({ ...FILE, richContentFormat: 'markdown' })).toBeNull();
    expect(replaceActionOf(undefined)).toBeNull();
  });
});

describe('ContentReplaceDialogComponent', () => {
  it('replaces a file showing each step, then announces it and hands the new version over', () => {
    const { fixture, component, contents, toast, progress, replaced } = setup(FILE);
    const pdf = new File(['v2'], 'apunte-v2.pdf');

    component.selectFile([pdf]);
    component.replaceFile();
    progress.next({ stage: 'uploading' });
    fixture.detectChanges();

    const status = (fixture.nativeElement as HTMLElement).querySelector('[role="status"]')!;
    expect(status.textContent).toContain('paso 2 de 3');
    expect(contents.replaceFileWithProgress).toHaveBeenCalledWith('k1', pdf);

    // Closing halfway is ignored: the teacher must see how it ends.
    component.close();
    progress.next({ stage: 'done', content: REPLACED });

    expect(toast.success).toHaveBeenCalledWith('Archivo actualizado', expect.any(String));
    expect(replaced).toHaveBeenCalledWith(REPLACED);
  });

  it('opens in the side panel and takes a file dropped on it', () => {
    const { fixture, component, contents } = setup(FILE);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-drawer')).not.toBeNull();

    const pdf = new File(['v2'], 'apunte-v2.pdf');
    const drop = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [pdf] } });
    component.onDrop(drop);
    component.replaceFile();

    expect(contents.replaceFileWithProgress).toHaveBeenCalledWith('k1', pdf);
  });

  it('previews the picked file before uploading it', async () => {
    const { fixture, component, contents } = setup(FILE);
    const host = fixture.nativeElement as HTMLElement;

    component.selectFile([new File(['hola mundo'], 'apunte-v2.txt', { type: 'text/plain' })]);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector('.replace-preview-title')!.textContent).toContain('apunte-v2.txt');
    expect(host.querySelector('app-content-preview')).not.toBeNull();
    expect(contents.replaceFileWithProgress).not.toHaveBeenCalled();
  });

  it('plays the new video as soon as the address is a video', () => {
    const { fixture, component } = setup(VIDEO);
    const host = fixture.nativeElement as HTMLElement;

    component.onUrlChange('https://youtu.be/zyxwvutsrqp');
    fixture.detectChanges();

    const frame = host.querySelector<HTMLIFrameElement>('app-content-preview iframe')!;
    expect(frame.src).toContain('youtube-nocookie.com/embed/zyxwvutsrqp');
  });

  it('plays the video a link points at, and shows nothing for a plain page', () => {
    const { fixture, component } = setup({
      ...VIDEO,
      kind: 'LINK',
      url: 'https://www.youtube.com/watch?v=hhWYnO-gccg',
    });
    const host = fixture.nativeElement as HTMLElement;
    const frame = (): HTMLIFrameElement | null =>
      host.querySelector<HTMLIFrameElement>('app-content-preview iframe');

    expect(frame()!.src).toContain('youtube-nocookie.com/embed/hhWYnO-gccg');

    component.onUrlChange('https://angular.dev/overview');
    fixture.detectChanges();

    expect(frame()).toBeNull();
  });

  it('rejects a file of a type the backend does not accept, before uploading', () => {
    const { component, contents } = setup(FILE);

    component.selectFile([new File(['x'], 'virus.exe')]);
    component.replaceFile();

    expect(contents.replaceFileWithProgress).not.toHaveBeenCalled();
  });

  it('shows the failure inside the dialog and lets the teacher try again', () => {
    const { fixture, component, contents, replaced } = setup(FILE);
    contents.replaceFileWithProgress.mockReturnValueOnce(throwError(() => new Error('403')));

    component.selectFile([new File(['x'], 'a.pdf')]);
    component.replaceFile();
    fixture.detectChanges();

    const callout = (fixture.nativeElement as HTMLElement).querySelector('generic-callout')!;
    expect(callout.textContent).toContain('La versión anterior sigue disponible');
    expect(replaced).not.toHaveBeenCalled();
  });

  it('starts at the current address and saves a new one for the same content', () => {
    const { component, contents, toast, replaced } = setup(VIDEO);

    component.onUrlChange('https://youtu.be/zyxwvutsrqp');
    component.saveLink();

    expect(contents.replaceExternal).toHaveBeenCalledWith('v1', 'https://youtu.be/zyxwvutsrqp');
    expect(toast.success).toHaveBeenCalledWith('Dirección actualizada', expect.any(String));
    expect(replaced).toHaveBeenCalled();
  });

  it('refuses an address that is not a web address or not a video', () => {
    const { fixture, component, contents } = setup(VIDEO);

    component.onUrlChange('javascript:alert(1)');
    component.saveLink();
    component.onUrlChange('https://www.youtube.com');
    component.saveLink();
    fixture.detectChanges();

    expect(contents.replaceExternal).not.toHaveBeenCalled();
  });

  it('closes when nothing is running', () => {
    const { component, closed } = setup(VIDEO);

    component.close();

    expect(closed).toHaveBeenCalled();
  });

  describe('material the AI tutor could not use', () => {
    const noticeOf = (fixture: ComponentFixture<ContentReplaceDialogComponent>): Element | null =>
      (fixture.nativeElement as HTMLElement).querySelector('app-content-indexing-notice');

    it('says why on top, so the replacement fixes it', () => {
      const { fixture } = setup({
        ...FILE,
        indexing: { status: 'failed', reason: 'INVALID_FILE' },
      });
      expect(noticeOf(fixture)).not.toBeNull();
    });

    it('says nothing while the material is pending or has no indexing state', () => {
      expect(noticeOf(setup(FILE).fixture)).toBeNull();
      TestBed.resetTestingModule();
      const pending = setup({ ...FILE, indexing: { status: 'pending', reason: null } });
      expect(noticeOf(pending.fixture)).toBeNull();
    });
  });
});
