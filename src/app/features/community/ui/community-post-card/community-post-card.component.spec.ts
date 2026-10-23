import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { GenericContentCard } from '@2026-p4-fe/ui';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { FeedCard } from '../../data-access/feed-view';
import { CommunityPostCardComponent } from './community-post-card.component';

const card = (overrides: Partial<FeedCard> = {}): FeedCard => ({
  id: 'p1',
  title: 'Excepción en el controlador',
  status: 'unanswered',
  isFeatured: false,
  isHidden: false,
  tags: [],
  extraTagCount: 0,
  authorName: 'Ana María López',
  createdAt: '2026-10-17T12:00:00Z',
  createdAgo: 'hace 2 horas',
  score: 3,
  answersCount: 1,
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

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommunityPostCardComponent],
      providers: [provideRouter([]), provideFakeI18n()],
    });
    fixture = TestBed.createComponent(CommunityPostCardComponent);
  });

  it('renders a GenericContentCard with title, subtitle and thread url', () => {
    render(card());
    const contentCard = fixture.debugElement.query(By.directive(GenericContentCard));
    expect(contentCard).toBeTruthy();
    expect((contentCard.componentInstance as GenericContentCard).title()).toBe(
      'Excepción en el controlador',
    );
    expect((contentCard.componentInstance as GenericContentCard).href()).toBe(
      '/courses/c1/community/posts/p1',
    );
    expect((contentCard.componentInstance as GenericContentCard).layout()).toBe('row');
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

  it('marks a featured post with a star badge', () => {
    const featured = render(card({ isFeatured: true }));
    expect(featured.querySelectorAll('generic-badge')).toHaveLength(2);
    expect(featured.textContent).toContain('community.feed.card.featured');

    const plain = render(card({ isFeatured: false }));
    expect(plain.textContent).not.toContain('community.feed.card.featured');
  });

  it('passes cohort color to the content card', () => {
    fixture.componentRef.setInput('accentColor', '#3A86FF');
    render(card());
    const contentCard = fixture.debugElement.query(By.directive(GenericContentCard))
      .componentInstance as GenericContentCard;

    expect(contentCard.color()).toBe('#3A86FF');
  });

  it('shows tags in the footer and emits tagSelected when clicked', () => {
    const host = render(card({ tags: ['java', 'spring'] }));
    const selected: string[] = [];
    fixture.componentInstance.tagSelected.subscribe(tag => selected.push(tag));

    const badges = host.querySelectorAll('.tags generic-badge');
    expect(badges).toHaveLength(2);

    (badges[1] as HTMLElement).click();
    expect(selected).toEqual(['spring']);
  });

  it('has no tag list when the post has no tags', () => {
    expect(render(card()).querySelector('.tags')).toBeNull();
  });

  it('builds the subtitle with author, time, answers and votes', () => {
    render(card({ score: -2, answersCount: 5 }));
    const contentCard = fixture.debugElement.query(By.directive(GenericContentCard))
      .componentInstance as GenericContentCard;

    expect(contentCard.subtitle()).toBe('Ana María López · hace 2 horas · 5 respuestas · -2 votos');
  });

  it('formats subtitle correctly for 0 and 1 answers and votes', () => {
    render(card({ score: 1, answersCount: 0 }));
    let contentCard = fixture.debugElement.query(By.directive(GenericContentCard))
      .componentInstance as GenericContentCard;
    expect(contentCard.subtitle()).toBe('Ana María López · hace 2 horas · sin respuestas · 1 voto');

    render(card({ score: 4, answersCount: 1 }));
    contentCard = fixture.debugElement.query(By.directive(GenericContentCard))
      .componentInstance as GenericContentCard;
    expect(contentCard.subtitle()).toBe('Ana María López · hace 2 horas · 1 respuesta · 4 votos');
  });
});
