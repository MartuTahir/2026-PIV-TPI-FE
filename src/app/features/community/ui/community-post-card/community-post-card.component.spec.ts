import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { GenericBadge, GenericTooltip } from '@2026-p4-fe/ui';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { FeedCard } from '../../data-access/feed-view';
import { CommunityPostCardComponent, tagTone } from './community-post-card.component';

const card = (overrides: Partial<FeedCard> = {}): FeedCard => ({
  id: 'p1',
  title: 'Excepción en el controlador',
  status: 'unanswered',
  isFeatured: false,
  isHidden: false,
  tags: [],
  extraTagCount: 0,
  authorName: 'Ana María López',
  avatarUrl: null,
  createdAt: '2026-10-17T12:00:00Z',
  createdAgo: 'hace 2 horas',
  score: 3,
  answersCount: 1,
  myVote: 0,
  excerpt: null,
  authorUserId: 'u1',
  postType: 'QUESTION',
  isLocked: false,
  ...overrides,
});

describe('CommunityPostCardComponent', () => {
  let fixture: ComponentFixture<CommunityPostCardComponent>;

  function render(value: FeedCard): HTMLElement {
    fixture.componentRef.setInput('card', value);
    fixture.componentRef.setInput('cohortId', 'c1');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (host: HTMLElement, selector: string): string =>
    host.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  /** What each kit tooltip of the card says, in the order they appear. */
  const tooltipTexts = (): string[] =>
    fixture.debugElement
      .queryAll(By.directive(GenericTooltip))
      .map(tooltip => (tooltip.componentInstance as GenericTooltip).text());

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommunityPostCardComponent],
      providers: [provideRouter([]), provideFakeI18n()],
    });
    fixture = TestBed.createComponent(CommunityPostCardComponent);
  });

  it('is an article whose heading is the one link to the thread', () => {
    const host = render(card());
    const link = host.querySelector('article h3 a');

    expect(link?.textContent?.trim()).toBe('Excepción en el controlador');
    expect(link?.getAttribute('href')).toBe('/courses/c1/community/posts/p1');
    expect(host.querySelector('article')?.getAttribute('aria-labelledby')).toBe(
      host.querySelector('article h3')?.id,
    );
  });

  it('opens the thread from one link only, with the tag filters outside it', () => {
    const host = render(card({ tags: ['java', 'spring'] }));
    const links = host.querySelectorAll('article a');

    expect(links).toHaveLength(1);
    expect(links[0]?.classList).toContain('title-link');
    expect(links[0]?.querySelector('button, a, [tabindex]')).toBeNull();
    for (const button of host.querySelectorAll('.tags button')) {
      expect(button.closest('a')).toBeNull();
    }
  });

  it.each([
    ['resolved', 'community.feed.status.resolved'],
    ['answered', 'community.feed.status.answered'],
    ['unanswered', 'community.feed.status.unanswered'],
  ] as const)('shows one status badge: %s', (status, key) => {
    const host = render(card({ status }));

    expect(host.querySelectorAll('generic-badge')).toHaveLength(1);
    expect(text(host, 'generic-badge')).toBe(key);
  });

  it('puts the status badge, a size bigger, in a column on the right of the title', () => {
    const host = render(card({ status: 'answered', isFeatured: true }));
    const head = host.querySelector('.head');
    const detail = head?.querySelector(':scope > .detail');
    const badge = fixture.debugElement.query(By.css('.detail generic-badge'));

    expect(head?.firstElementChild?.matches('h3.title')).toBe(true);
    expect(head?.lastElementChild).toBe(detail);
    expect((badge.componentInstance as GenericBadge).size()).toBe('md');
    expect(detail?.querySelector('.featured')).not.toBeNull();
  });

  it('marks a featured post with a star that has accessible text', () => {
    const featured = render(card({ isFeatured: true }));
    expect(featured.querySelector('.featured [role="img"]')?.getAttribute('aria-label')).toBe(
      'community.feed.card.featured',
    );

    const plain = render(card({ isFeatured: false }));
    expect(plain.querySelector('.featured')).toBeNull();
  });

  it('paints only the outline with the color of the cohort, and keeps it neutral without one', () => {
    fixture.componentRef.setInput('accentColor', '#3A86FF');
    const painted = render(card()).querySelector('article')!;

    expect(painted.classList).toContain('has-color');
    expect(painted.getAttribute('style')?.toLowerCase()).toContain('#3a86ff');

    fixture.componentRef.setInput('accentColor', null);
    fixture.detectChanges();
    const neutral = (fixture.nativeElement as HTMLElement).querySelector('article')!;

    expect(neutral.classList).not.toContain('has-color');
  });

  it('marks a hidden post, in text', () => {
    expect(text(render(card({ isHidden: true })), '.hidden-mark')).toBe(
      'community.feed.card.hidden',
    );
    expect(render(card({ isHidden: false })).querySelector('.hidden-mark')).toBeNull();
  });

  it('shows the tags it is given as filters, plus the count of the rest', () => {
    const host = render(card({ tags: ['java', 'spring'], extraTagCount: 2 }));
    const buttons = Array.from(host.querySelectorAll<HTMLButtonElement>('.tags button'));

    expect(buttons.map(button => button.textContent?.trim())).toEqual(['java', 'spring']);
    expect(buttons[0]?.getAttribute('aria-label')).toBe('community.feed.card.filterByTag');
    expect(text(host, '.extra-tags')).toContain('+2');
  });

  it('emits the tag the person touches', () => {
    const host = render(card({ tags: ['java', 'spring'] }));
    const selected: string[] = [];
    fixture.componentInstance.tagSelected.subscribe(tag => selected.push(tag));

    host.querySelectorAll<HTMLButtonElement>('.tags button')[1]?.click();

    expect(selected).toEqual(['spring']);
  });

  it('has no tag list when the post has no tags', () => {
    expect(render(card()).querySelector('.tags')).toBeNull();
  });

  it('draws each tag as a kit badge inside its filter button, so the button keeps the focus', () => {
    const host = render(card({ tags: ['java', 'spring'] }));
    const chips = host.querySelectorAll(
      '.tags li.tag-item > generic-tooltip > button > generic-badge',
    );

    expect(chips).toHaveLength(2);
    expect(Array.from(chips).map(chip => chip.textContent?.trim())).toEqual(['java', 'spring']);
  });

  it('paints each tag with its tone: the outline appearance would ignore it', () => {
    render(card({ tags: ['java', 'spring'] }));
    const chips = fixture.debugElement
      .queryAll(By.css('.tag-chip'))
      .map(chip => chip.componentInstance as GenericBadge);

    expect(chips.map(chip => chip.appearance())).toEqual(['soft', 'soft']);
    expect(chips.map(chip => chip.tone())).toEqual([tagTone('java'), tagTone('spring')]);
  });

  it('keeps the whole name of a long tag in the page and cuts only how it looks', () => {
    // 50 characters is the longest name the back accepts for a tag (TAGS.md).
    const longTag = 'programacion-orientada-a-objetos-con-herencia-multiple'.slice(0, 50);
    const host = render(card({ tags: [longTag] }));
    const label = host.querySelector('.tag-label');

    expect(longTag).toHaveLength(50);
    expect(label?.textContent?.trim()).toBe(longTag);
    expect(tooltipTexts()).toContain(longTag);
  });

  it('shows the full name of the author in a tooltip, since a long one is cut with an ellipsis', () => {
    const name = 'Juan Cruz Carreggio de la Vega Montenegro y Etcheverry';
    const host = render(card({ authorName: name }));

    expect(text(host, '.author .author-name')).toBe(name);
    expect(tooltipTexts()).toEqual([name]);
  });

  it.each(['', '   ', 'd249ab58-85b9-4a91-9727-411cdd934abc'])(
    'shows an honest fallback in the feed and tooltip for author %j',
    authorName => {
      const host = render(card({ authorName }));

      expect(text(host, 'app-community-author generic-text')).toBe('community.author.unknown');
      expect(tooltipTexts()).toContain('community.author.unknown');
      expect(host.querySelector('app-community-author generic-avatar')).not.toBeNull();
      if (authorName.trim()) expect(host.textContent).not.toContain(authorName);
    },
  );

  it('renders a trimmed author through the shared kit text without changing navigation or tag filters', () => {
    const host = render(card({ authorName: '  Ada Lovelace  ', tags: ['java'] }));
    const selected: string[] = [];
    fixture.componentInstance.tagSelected.subscribe(tag => selected.push(tag));

    expect(text(host, 'app-community-author generic-text')).toBe('Ada Lovelace');
    expect(host.querySelector('h3 a')?.getAttribute('href')).toBe('/courses/c1/community/posts/p1');
    host.querySelector<HTMLButtonElement>('.tags button')?.click();
    expect(selected).toEqual(['java']);
  });

  describe('tagTone', () => {
    it('is the same for the same tag, however it is written', () => {
      expect(tagTone('Spring')).toBe(tagTone('  spring '));
      expect(tagTone('java')).toBe(tagTone('java'));
    });

    it('stays inside the tones that paint a different color: never red, grey or secondary', () => {
      const names = Array.from({ length: 200 }, (_, index) => `tag-${index}`);
      const tones = new Set(names.map(tagTone));

      expect([...tones].sort()).toEqual(['gold', 'primary', 'success']);
    });

    it('also takes emoji and accents without breaking', () => {
      expect(() => ['🔥urgente', 'ñandú', 'c++', '', '   '].map(tagTone)).not.toThrow();
    });
  });

  it('shows the author avatar, decorative, left of the author name', () => {
    const host = render(card());
    const author = host.querySelector('.byline app-community-author');
    const avatar = author?.querySelector('generic-avatar');
    const name = author?.querySelector('generic-text');

    expect(avatar?.getAttribute('aria-hidden')).toBe('true');
    expect(avatar && name && avatar.compareDocumentPosition(name)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('shows the author photo when there is one, and the initials otherwise', () => {
    const withPhoto = render(card({ avatarUrl: 'https://cdn.test/u1.png' }));

    expect(withPhoto.querySelector('.byline generic-avatar img')?.getAttribute('src')).toBe(
      'https://cdn.test/u1.png',
    );
    expect(render(card()).querySelector('.byline generic-avatar img')).toBeNull();
  });

  it('builds the bottom row from separate parts: author, time, votes and answers', () => {
    const host = render(card({ score: -2, answersCount: 5 }));

    expect(text(host, '.author .author-name')).toBe('Ana María López');
    expect(host.querySelector('time')?.getAttribute('datetime')).toBe('2026-10-17T12:00:00Z');
    expect(text(host, 'time')).toBe('hace 2 horas');
    expect(text(host, '.votes .count-value')).toBe('-2');
    expect(text(host, '.votes .visually-hidden')).toBe('community.feed.card.votes');
    expect(text(host, '.answers .count-value')).toBe('5');
    expect(text(host, '.answers .visually-hidden')).toBe('community.feed.card.answers');
  });
});
