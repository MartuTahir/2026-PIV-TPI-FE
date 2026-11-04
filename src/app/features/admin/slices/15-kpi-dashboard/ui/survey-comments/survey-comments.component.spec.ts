import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { SurveyComment } from '../../data-access/survey-comments.models';
import { SurveyCommentsComponent } from './survey-comments.component';

const QUESTION = '¿Qué mejorarías de la cursada?';

const COMMENTS: SurveyComment[] = [
  { questionText: QUESTION, text: 'Más ejemplos en clase.' },
  { questionText: QUESTION, text: 'Los trabajos prácticos estuvieron muy bien.' },
];

describe('SurveyCommentsComponent', () => {
  let fixture: ComponentFixture<SurveyCommentsComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => host().textContent ?? '';
  const button = (label: string): HTMLButtonElement | undefined =>
    Array.from(host().querySelectorAll<HTMLButtonElement>('button')).find(candidate =>
      (candidate.textContent ?? '').includes(label),
    );

  /** Mounts the block in the state given; the rest stays as an idle block that already loaded. */
  function setup(state: {
    comments?: SurveyComment[];
    loading?: boolean;
    hasError?: boolean;
    hasMore?: boolean;
    loaded?: boolean;
  }): void {
    fixture = TestBed.createComponent(SurveyCommentsComponent);
    fixture.componentRef.setInput('comments', state.comments ?? []);
    fixture.componentRef.setInput('loading', state.loading ?? false);
    fixture.componentRef.setInput('hasError', state.hasError ?? false);
    fixture.componentRef.setInput('hasMore', state.hasMore ?? false);
    fixture.componentRef.setInput('loaded', state.loaded ?? true);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SurveyCommentsComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
  });

  it('shows each comment as a list item', () => {
    setup({ comments: COMMENTS });

    const items = Array.from(host().querySelectorAll('li')).map(item => item.textContent?.trim());
    expect(items).toEqual([
      'Más ejemplos en clase.',
      'Los trabajos prácticos estuvieron muy bien.',
    ]);
  });

  it('names the question once, above the comments, and not on every one of them', () => {
    setup({ comments: COMMENTS });

    expect(text().split(QUESTION)).toHaveLength(2);
  });

  it('heads the block and warns that a text can identify who wrote it', () => {
    setup({ comments: COMMENTS });

    expect(host().querySelector('[aria-level="2"]')?.textContent).toContain('Opiniones');
    expect(text()).toContain('pueden identificar');
    expect(text()).toContain('orden aleatorio');
  });

  it('shows a placeholder while the first page is on its way, and no list', () => {
    setup({ loading: true, loaded: false });

    expect(host().querySelector('li')).toBeNull();
    expect(host().querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(text()).toContain('Cargando opiniones');
  });

  it('explains why there is nothing when the page came empty', () => {
    setup({ comments: [], loaded: true });

    expect(text()).toContain('Todavía no hay opiniones');
    expect(text()).toContain('cuando la encuesta cierra');
  });

  it('offers a retry when the first page failed, and asks for it', () => {
    setup({ hasError: true, loaded: false });
    let retried = 0;
    fixture.componentInstance.retry.subscribe(() => retried++);

    expect(text()).toContain('No se pudieron cargar las opiniones');
    button('Reintentar')?.click();

    expect(retried).toBe(1);
  });

  describe('retry of the first page', () => {
    /** The first page failed, and the person asks again: the button goes away while the retry loads. */
    async function retryFromError(): Promise<void> {
      document.body.appendChild(host());
      setup({ hasError: true, loaded: false });
      button('Reintentar')?.click();
      fixture.componentRef.setInput('hasError', false);
      fixture.componentRef.setInput('loading', true);
      fixture.detectChanges();
      await fixture.whenStable();
    }

    it('moves the focus to the first comment and announces how many came when the retry succeeds', async () => {
      await retryFromError();

      fixture.componentRef.setInput('comments', COMMENTS);
      fixture.componentRef.setInput('loading', false);
      fixture.componentRef.setInput('loaded', true);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(document.activeElement).toBe(host().querySelectorAll('li')[0]);
      expect(host().querySelector('.tpi-sr-only[role="status"]')?.textContent).toContain(
        'Opiniones nuevas cargadas: 2',
      );
      host().remove();
    });

    it('moves the focus to the block when the retry succeeds with no comments', async () => {
      await retryFromError();

      fixture.componentRef.setInput('loading', false);
      fixture.componentRef.setInput('loaded', true);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(document.activeElement).toBe(host().querySelector('.survey-comments'));
      host().remove();
    });

    it('keeps no pending focus when the retry fails again, so a later load does not steal it', async () => {
      await retryFromError();
      fixture.componentRef.setInput('loading', false);
      fixture.componentRef.setInput('hasError', true);
      fixture.detectChanges();
      await fixture.whenStable();

      fixture.componentRef.setInput('hasError', false);
      fixture.componentRef.setInput('comments', COMMENTS);
      fixture.componentRef.setInput('loaded', true);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(document.activeElement).toBe(document.body);
      host().remove();
    });
  });

  it('keeps the comments already read when a later page failed, and offers the retry', () => {
    setup({ comments: COMMENTS, hasError: true, hasMore: true });

    expect(host().querySelectorAll('li')).toHaveLength(2);
    expect(text()).toContain('No se pudieron cargar más opiniones');
    expect(button('Reintentar')).toBeDefined();
  });

  it('offers more only while there may be another page, and asks for it', () => {
    setup({ comments: COMMENTS, hasMore: false });
    expect(button('Cargar más')).toBeUndefined();

    fixture.componentRef.setInput('hasMore', true);
    fixture.detectChanges();
    const loadMore = vi.fn();
    fixture.componentInstance.loadMore.subscribe(loadMore);
    button('Cargar más')?.click();

    expect(loadMore).toHaveBeenCalledOnce();
  });

  it('keeps the more button off while a page is on its way', () => {
    setup({ comments: COMMENTS, hasMore: true, loading: true });

    expect(button('Cargar más')?.disabled).toBe(true);
  });

  it('moves the focus to the first new comment and announces how many came, when the last page removes the button', async () => {
    document.body.appendChild(host());
    setup({ comments: COMMENTS, hasMore: true });
    button('Cargar más')?.click();

    fixture.componentRef.setInput('comments', [
      ...COMMENTS,
      { questionText: QUESTION, text: 'Más tiempo para el trabajo final.' },
    ]);
    fixture.componentRef.setInput('hasMore', false);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(button('Cargar más')).toBeUndefined();
    expect(document.activeElement).toBe(host().querySelectorAll('li')[2]);
    expect(host().querySelector('.tpi-sr-only[role="status"]')?.textContent).toContain(
      'Opiniones nuevas cargadas: 1',
    );
    host().remove();
  });

  it('announces a different text on each page of 20, so the live region says it every time', async () => {
    document.body.appendChild(host());
    const many = (count: number): SurveyComment[] =>
      Array.from({ length: count }, (_, index) => ({
        questionText: QUESTION,
        text: `Opinión ${index}`,
      }));
    const status = (): string | null | undefined =>
      host().querySelector('.tpi-sr-only[role="status"]')?.textContent;
    setup({ comments: many(20), hasMore: true });

    button('Cargar más')?.click();
    fixture.componentRef.setInput('comments', many(40));
    fixture.detectChanges();
    await fixture.whenStable();
    const first = status();

    button('Cargar más')?.click();
    fixture.componentRef.setInput('comments', many(60));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(first).toContain('Opiniones nuevas cargadas: 20. Total mostrado: 40');
    expect(status()).toContain('Opiniones nuevas cargadas: 20. Total mostrado: 60');
    expect(status()).not.toBe(first);
    host().remove();
  });

  it('warns that older comments are left out when the list was cut, and says nothing otherwise', () => {
    setup({ comments: COMMENTS });
    expect(text()).not.toContain('1000 más recientes');

    fixture.componentRef.setInput('truncated', true);
    fixture.detectChanges();

    expect(text()).toContain('1000 más recientes');
  });

  it('leaves the focus alone when the comments change without the person asking for a page', async () => {
    document.body.appendChild(host());
    setup({ comments: COMMENTS, hasMore: true });

    fixture.componentRef.setInput('comments', [
      ...COMMENTS,
      { questionText: QUESTION, text: 'Más tiempo para el trabajo final.' },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.activeElement).toBe(document.body);
    host().remove();
  });
});
