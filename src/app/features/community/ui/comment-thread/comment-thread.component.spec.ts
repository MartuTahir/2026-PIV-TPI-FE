import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { PostComment } from '../../data-access/community.models';
import { CommentThreadComponent } from './comment-thread.component';

describe('CommentThreadComponent', () => {
  let fixture: ComponentFixture<CommentThreadComponent>;
  let component: CommentThreadComponent;

  const fakeDictionary = {
    'community.thread.comments.listLabel': 'Comentarios',
    'community.thread.comments.deleted': 'Comentario eliminado',
    'community.thread.comments.hidden': 'Comentario oculto por moderación',
    'community.thread.comments.delete': 'Eliminar comentario',
    'community.thread.comments.composerLabel': 'Tu comentario',
    'community.thread.comments.placeholder': 'Escribí un comentario...',
    'community.thread.comments.submit': 'Comentar',
    'community.thread.comments.submitting': 'Publicando...',
    'community.thread.comments.cancel': 'Cancelar',
    'community.thread.comments.errors.required': 'Escribí un comentario antes de enviarlo.',
    'community.thread.comments.errors.submitFailed': 'No se pudo publicar el comentario.',
  };

  const baseComment: PostComment = {
    id: 'c-1',
    postId: 'p-1',
    answerId: null,
    authorUserId: 'u-me',
    author: { userId: 'u-me', displayName: 'Ada Lovelace', avatarUrl: null },
    contentText: '¿Probaste con el caso base?',
    isHidden: false,
    isDeleted: false,
    createdAt: '2026-10-22T10:00:00Z',
  };

  const otherComment: PostComment = {
    ...baseComment,
    id: 'c-2',
    authorUserId: 'u-other',
    author: { userId: 'u-other', displayName: 'Alan Turing', avatarUrl: null },
    contentText: 'Sí, funcionó.',
  };

  const deletedComment: PostComment = {
    ...otherComment,
    id: 'c-3',
    contentText: null,
    isDeleted: true,
  };

  const hiddenComment: PostComment = {
    ...otherComment,
    id: 'c-4',
    contentText: null,
    isHidden: true,
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const textarea = (): HTMLTextAreaElement | null => root().querySelector('textarea');
  const buttonByText = (text: string): HTMLButtonElement | undefined =>
    Array.from(root().querySelectorAll<HTMLButtonElement>('button')).find(b =>
      b.textContent?.includes(text),
    );

  const type = (value: string): void => {
    const field = textarea()!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommentThreadComponent],
      providers: [provideFakeI18n(fakeDictionary)],
    }).compileComponents();

    fixture = TestBed.createComponent(CommentThreadComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('comments', [baseComment, otherComment]);
    fixture.componentRef.setInput('currentUserId', 'u-me');
    fixture.componentRef.setInput('canDelete', true);
    fixture.detectChanges();
  });

  describe('list', () => {
    it('renders every comment as plain text with its author, in order', () => {
      const items = root().querySelectorAll('li.comment');
      expect(items.length).toBe(2);
      expect(items[0].textContent).toContain('Ada Lovelace');
      expect(items[0].textContent).toContain('¿Probaste con el caso base?');
      expect(items[1].textContent).toContain('Alan Turing');
    });

    it('renders nothing when there are no comments and the composer is closed', () => {
      fixture.componentRef.setInput('comments', []);
      fixture.detectChanges();

      expect(root().querySelector('ul')).toBeNull();
      expect(textarea()).toBeNull();
    });

    it('shows «Comentario eliminado» instead of the text of a deleted comment', () => {
      fixture.componentRef.setInput('comments', [deletedComment]);
      fixture.detectChanges();

      const item = root().querySelector<HTMLElement>('li.comment')!;
      expect(item.textContent).toContain('Comentario eliminado');
      expect(item.querySelector('button')).toBeNull();
    });

    it('shows a notice for a comment moderation hid from this viewer', () => {
      fixture.componentRef.setInput('comments', [hiddenComment]);
      fixture.detectChanges();

      expect(root().querySelector('li.comment')?.textContent).toContain(
        'Comentario oculto por moderación',
      );
    });

    it('offers delete only on the viewer’s own live comments', () => {
      const items = root().querySelectorAll('li.comment');
      expect(items[0].querySelector('button')?.getAttribute('aria-label')).toBe(
        'Eliminar comentario',
      );
      expect(items[1].querySelector('button')).toBeNull();
    });

    it('hides delete everywhere when the community is read only', () => {
      fixture.componentRef.setInput('canDelete', false);
      fixture.detectChanges();

      expect(root().querySelector('li.comment button')).toBeNull();
    });

    it('asks the host to delete the clicked comment', () => {
      const requested = vi.fn();
      component.deleteRequested.subscribe(requested);

      root().querySelector<HTMLButtonElement>('li.comment button')?.click();

      expect(requested).toHaveBeenCalledWith(baseComment);
    });
  });

  describe('composer', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('composerOpen', true);
      fixture.detectChanges();
    });

    it('opens a labelled plain-text field with a counter', () => {
      expect(textarea()).not.toBeNull();
      expect(root().textContent).toContain('Tu comentario');
      expect(root().textContent).toContain('0/1000');
    });

    it('does not show errors before the first submit', () => {
      expect(root().textContent).not.toContain('Escribí un comentario antes de enviarlo.');
    });

    it('rejects an empty submit with an inline error and emits nothing', () => {
      const submitted = vi.fn();
      component.submitted.subscribe(submitted);

      buttonByText('Comentar')?.click();
      fixture.detectChanges();

      expect(submitted).not.toHaveBeenCalled();
      expect(root().textContent).toContain('Escribí un comentario antes de enviarlo.');
    });

    it('recomputes the error from the current value after the first submit', () => {
      buttonByText('Comentar')?.click();
      fixture.detectChanges();
      expect(root().textContent).toContain('Escribí un comentario antes de enviarlo.');

      type('Ahora sí');

      // No second submit: the error clears as soon as the value is valid
      expect(root().textContent).not.toContain('Escribí un comentario antes de enviarlo.');

      type('   ');
      expect(root().textContent).toContain('Escribí un comentario antes de enviarlo.');
    });

    it('treats whitespace as empty', () => {
      const submitted = vi.fn();
      component.submitted.subscribe(submitted);

      type('    ');
      buttonByText('Comentar')?.click();
      fixture.detectChanges();

      expect(submitted).not.toHaveBeenCalled();
    });

    it('emits the trimmed text on a valid submit', () => {
      const submitted = vi.fn();
      component.submitted.subscribe(submitted);

      type('  Probá con un caso base  ');
      buttonByText('Comentar')?.click();

      expect(submitted).toHaveBeenCalledWith('Probá con un caso base');
    });

    it('keeps what the person typed when the host reports a failure', () => {
      fixture.componentRef.setInput('submitError', 'community.thread.comments.errors.submitFailed');
      type('Mi comentario');
      fixture.detectChanges();

      expect(root().textContent).toContain('No se pudo publicar el comentario.');
      expect(textarea()?.value).toBe('Mi comentario');
    });

    it('disables the form and swaps the label while submitting', () => {
      fixture.componentRef.setInput('submitting', true);
      fixture.detectChanges();

      expect(buttonByText('Publicando...')?.disabled).toBe(true);
      expect(buttonByText('Cancelar')?.disabled).toBe(true);
      expect(textarea()?.disabled).toBe(true);
    });

    it('emits cancelled from the cancel button and from Escape', () => {
      const cancelled = vi.fn();
      component.cancelled.subscribe(cancelled);

      buttonByText('Cancelar')?.click();
      expect(cancelled).toHaveBeenCalledTimes(1);

      textarea()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(cancelled).toHaveBeenCalledTimes(2);
    });

    it('starts empty every time the composer is reopened', () => {
      type('Borrador');

      fixture.componentRef.setInput('composerOpen', false);
      fixture.detectChanges();
      fixture.componentRef.setInput('composerOpen', true);
      fixture.detectChanges();

      expect(textarea()?.value).toBe('');
      expect(root().textContent).not.toContain('Escribí un comentario antes de enviarlo.');
    });
  });
});
