import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { FeedItem } from '../../data-access/community.models';
import {
  DUPLICATE_SEARCH_DEBOUNCE_MS,
  PostDuplicateDrawerComponent,
  type DuplicateSelection,
} from './post-duplicate-drawer.component';

const item = (id: string, title: string): FeedItem => ({
  id,
  forumId: 'f-1',
  postType: 'QUESTION',
  title,
  status: 'OPEN',
  author: { userId: 'u-1', displayName: 'Ada' },
  tags: [],
  score: 0,
  answersCount: 3,
  isFeatured: false,
  hasAcceptedAnswer: false,
  createdAt: '2026-10-19T10:00:00Z',
});

describe('PostDuplicateDrawerComponent', () => {
  let fixture: ComponentFixture<PostDuplicateDrawerComponent>;
  let host: HTMLElement;
  let searches: string[];
  let confirmed: DuplicateSelection[];

  const flush = (): void => {
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [PostDuplicateDrawerComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(PostDuplicateDrawerComponent);
    fixture.componentRef.setInput('open', true);
    flush();
    host = fixture.nativeElement as HTMLElement;

    searches = [];
    confirmed = [];
    fixture.componentInstance.searched.subscribe(query => searches.push(query));
    fixture.componentInstance.confirmed.subscribe(selection => confirmed.push(selection));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function typeIn(selector: string, text: string): void {
    const field = host.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
    if (!field) throw new Error(`${selector} not rendered`);
    field.value = text;
    field.dispatchEvent(new Event('input'));
    flush();
  }

  const search = (text: string): void => typeIn('generic-search-field input', text);
  const reason = (text: string): void => typeIn('generic-textarea textarea', text);

  function submit(): void {
    const button = Array.from(host.querySelectorAll('button')).find(
      candidate => candidate.textContent?.trim() === 'Marcar como duplicada',
    );
    if (!button) throw new Error('Submit button not rendered');
    button.click();
    flush();
  }

  function pick(label: string): void {
    const radio = Array.from(host.querySelectorAll<HTMLInputElement>('input[type="radio"]')).find(
      candidate => candidate.closest('label')?.textContent?.includes(label),
    );
    if (!radio) throw new Error(`Radio "${label}" not rendered`);
    radio.click();
    flush();
  }

  it('asks for at least two letters before searching', () => {
    expect(host.textContent).toContain('Escribí al menos 2 letras');

    search('a');
    vi.advanceTimersByTime(DUPLICATE_SEARCH_DEBOUNCE_MS);

    expect(searches).toEqual([]);
  });

  it('emits the trimmed query once the typing pauses', () => {
    search('rec');
    vi.advanceTimersByTime(DUPLICATE_SEARCH_DEBOUNCE_MS - 50);
    search('  recursión ');
    vi.advanceTimersByTime(DUPLICATE_SEARCH_DEBOUNCE_MS - 50);
    expect(searches).toEqual([]);

    vi.advanceTimersByTime(50);

    expect(searches).toEqual(['recursión']);
  });

  it('tells the host the search was cleared', () => {
    search('recursión');
    vi.advanceTimersByTime(DUPLICATE_SEARCH_DEBOUNCE_MS);
    search('');
    vi.advanceTimersByTime(DUPLICATE_SEARCH_DEBOUNCE_MS);

    expect(searches).toEqual(['recursión', '']);
  });

  it('lists the results as options with their author and answers', () => {
    search('recursión');
    fixture.componentRef.setInput('results', [item('p-2', '¿Qué es la recursión?')]);
    flush();

    expect(host.textContent).toContain('¿Qué es la recursión?');
    expect(host.textContent).toContain('Ada · 3 respuestas');
  });

  it('says so when nothing matches', () => {
    search('zzz');
    flush();

    expect(host.textContent).toContain('Sin resultados');
  });

  it('shows a search failure as a danger callout', () => {
    search('recursión');
    fixture.componentRef.setInput('searchFailed', true);
    flush();

    expect(host.querySelector('generic-callout[tone="danger"]')?.textContent).toContain(
      'No pudimos buscar preguntas',
    );
  });

  it('needs the original and a reason before confirming', () => {
    search('recursión');
    fixture.componentRef.setInput('results', [item('p-2', '¿Qué es la recursión?')]);
    flush();

    submit();

    expect(host.textContent).toContain('Elegí la pregunta original');
    expect(host.textContent).toContain('El motivo es obligatorio');
    expect(confirmed).toEqual([]);
  });

  it('hands the original and the trimmed reason to the host', () => {
    search('recursión');
    fixture.componentRef.setInput('results', [item('p-2', '¿Qué es la recursión?')]);
    flush();
    pick('¿Qué es la recursión?');
    reason('  misma duda que la original  ');

    submit();

    expect(confirmed).toEqual([{ canonicalPostId: 'p-2', reason: 'misma duda que la original' }]);
  });

  it('drops a pick that the next search no longer lists', () => {
    search('recursión');
    fixture.componentRef.setInput('results', [item('p-2', '¿Qué es la recursión?')]);
    flush();
    pick('¿Qué es la recursión?');

    fixture.componentRef.setInput('results', [item('p-3', 'Otra pregunta')]);
    flush();
    reason('motivo');
    submit();

    expect(confirmed).toEqual([]);
    expect(host.textContent).toContain('Elegí la pregunta original');
  });

  it('shows the failure the host answered', () => {
    fixture.componentRef.setInput('errorKey', 'community.duplicate.errors.invalid');
    flush();

    expect(host.querySelector('generic-callout[tone="danger"]')?.textContent).toContain(
      'La pregunta original no sirve',
    );
  });

  it('starts over when the drawer closes', () => {
    search('recursión');
    reason('algo');

    fixture.componentInstance.open.set(false);
    flush();
    fixture.componentInstance.open.set(true);
    flush();

    expect(host.querySelector<HTMLInputElement>('generic-search-field input')?.value).toBe('');
    expect(host.querySelector<HTMLTextAreaElement>('generic-textarea textarea')?.value).toBe('');
  });
});
