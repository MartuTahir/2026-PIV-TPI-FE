import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { BlockState } from '../../../../core/utils/block-state';
import {
  CohortSurveyComment,
  seededShuffle,
} from '../../data-access/cohort-survey-comments.models';
import { CohortSurveyCommentsComponent } from './cohort-survey-comments.component';

const QUESTION = '¿Qué mejorarías del curso?';

const page = (prefix: string, length: number): CohortSurveyComment[] =>
  Array.from({ length }, (_, index) => ({
    text: `${prefix} ${index + 1}`,
    questionText: QUESTION,
  }));

interface RenderOptions {
  pages?: readonly (readonly CohortSurveyComment[])[];
  seed?: string;
  forbidden?: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  moreFailed?: boolean;
}

describe('CohortSurveyCommentsComponent', () => {
  let fixture: ComponentFixture<CohortSurveyCommentsComponent>;
  let retries: number;
  let moreAsked: number;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CohortSurveyCommentsComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(CohortSurveyCommentsComponent);
    retries = 0;
    moreAsked = 0;
    fixture.componentInstance.retry.subscribe(() => retries++);
    fixture.componentInstance.loadMore.subscribe(() => moreAsked++);
  });

  function render(state: BlockState, options: RenderOptions = {}): HTMLElement {
    fixture.componentRef.setInput('state', state);
    fixture.componentRef.setInput('pages', options.pages ?? []);
    fixture.componentRef.setInput('seed', options.seed ?? 'cohort-1');
    fixture.componentRef.setInput('forbidden', options.forbidden ?? false);
    fixture.componentRef.setInput('hasMore', options.hasMore ?? false);
    fixture.componentRef.setInput('loadingMore', options.loadingMore ?? false);
    fixture.componentRef.setInput('moreFailed', options.moreFailed ?? false);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const drawnTexts = (host: HTMLElement): string[] =>
    Array.from(host.querySelectorAll('li.comment')).map(item => item.textContent?.trim() ?? '');

  it('render_loading_showsSkeletonsAndAnnouncesTheLoad', () => {
    // GIVEN / WHEN
    const host = render('loading');

    // THEN
    expect(host.querySelector('[aria-busy="true"] generic-skeleton')).not.toBeNull();
    expect(host.querySelector('[role="status"]')?.textContent).toContain(
      'Cargando comentarios de la encuesta...',
    );
  });

  it('render_comments_listsOnlyTheTextUnderItsQuestionWithTheAnonymityNotice', () => {
    // GIVEN / WHEN
    const host = render('ready', { pages: [page('Comentario', 3)] });

    // THEN
    expect(host.querySelector('h3')?.textContent).toContain('Comentarios de la encuesta');
    expect(host.textContent).toContain('Son anónimos: no se muestra quién los escribió.');
    expect(host.querySelector('.question')?.textContent).toContain(QUESTION);
    expect([...drawnTexts(host)].sort()).toEqual(['Comentario 1', 'Comentario 2', 'Comentario 3']);
    expect(host.querySelector('ul')?.getAttribute('aria-label')).toBe('Comentarios de los alumnos');
  });

  it('render_comments_followTheOrderOfTheSeedNotTheOrderOfArrival', () => {
    // GIVEN
    const first = page('Primera', 20);
    const second = page('Segunda', 5);

    // WHEN
    const host = render('ready', { pages: [first, second], seed: 'cohort-1' });

    // THEN: each page shuffled with its own seed, the second one after the first
    const expected = [
      ...seededShuffle(first, 'cohort-1:0'),
      ...seededShuffle(second, 'cohort-1:1'),
    ].map(comment => comment.text);
    expect(drawnTexts(host)).toEqual(expected);
    expect(drawnTexts(host).slice(0, 20)).not.toEqual(first.map(comment => comment.text));
  });

  it('render_sameSeedTwice_drawsTheSameOrder', () => {
    // GIVEN
    const pages = [page('Comentario', 12)];
    const once = drawnTexts(render('ready', { pages, seed: 'cohort-9' }));

    // WHEN: the same pages arrive again (a new array, as after a reload)
    const again = drawnTexts(render('ready', { pages: [[...pages[0]]], seed: 'cohort-9' }));

    // THEN
    expect(again).toEqual(once);
  });

  it('render_hasMore_offersShowMoreThatEmitsAndMovesTheFocusToTheFirstNewComment', async () => {
    // GIVEN
    const first = page('Primera', 20);
    const host = render('ready', { pages: [first], hasMore: true });

    // WHEN
    host.querySelector<HTMLButtonElement>('.more button')?.click();
    render('ready', { pages: [first], hasMore: true, loadingMore: true });

    // THEN: the button stays, disabled, and says it is loading
    expect(moreAsked).toBe(1);
    const busy = host.querySelector<HTMLButtonElement>('.more button');
    expect(busy?.disabled).toBe(true);
    expect(busy?.textContent).toContain('Cargando más comentarios...');

    // WHEN: the last page arrives
    const second = page('Segunda', 3);
    render('ready', { pages: [first, second], hasMore: false });
    await fixture.whenStable();

    // THEN: no more button, and the focus is on the first comment of the new page
    expect(host.querySelector('.more')).toBeNull();
    const items = host.querySelectorAll<HTMLElement>('li.comment');
    expect(items.length).toBe(23);
    expect(document.activeElement).toBe(items[20]);
  });

  it('render_lastPageNotFull_offersNoShowMore', () => {
    // GIVEN / WHEN
    const host = render('ready', { pages: [page('Comentario', 4)], hasMore: false });

    // THEN
    expect(host.querySelector('.more')).toBeNull();
  });

  it('render_noComments_explainsWhenTheyAreShown', () => {
    // GIVEN / WHEN
    const host = render('ready', { pages: [[]] });

    // THEN
    expect(host.querySelector('generic-empty-state')?.textContent).toContain(
      'Los comentarios se muestran cuando la encuesta está cerrada y alcanza la cantidad mínima de respuestas.',
    );
    expect(host.querySelector('ul')).toBeNull();
    expect(host.textContent).toContain('Son anónimos');
  });

  it('render_error_offersARetryThatEmits', () => {
    // GIVEN
    const host = render('error');

    // WHEN
    host.querySelector<HTMLButtonElement>('app-error-state button')?.click();

    // THEN
    expect(host.textContent).toContain('No pudimos cargar los comentarios');
    expect(retries).toBe(1);
  });

  it('render_forbidden_explainsWhoSeesThemWithoutRetry', () => {
    // GIVEN / WHEN
    const host = render('error', { forbidden: true });

    // THEN
    expect(host.textContent).toContain('No tenés acceso a estos comentarios');
    expect(host.querySelector('app-error-state button')).toBeNull();
  });

  it('render_nextPageFailed_keepsTheCommentsAndOffersARetryInstead', () => {
    // GIVEN
    const host = render('ready', { pages: [page('Primera', 20)], hasMore: true, moreFailed: true });

    // WHEN
    host.querySelector<HTMLButtonElement>('generic-callout button')?.click();

    // THEN
    expect(drawnTexts(host).length).toBe(20);
    expect(host.querySelector('generic-callout')?.textContent).toContain(
      'No pudimos cargar más comentarios.',
    );
    expect(host.querySelector('.more')).toBeNull();
    expect(retries).toBe(1);
  });
});
