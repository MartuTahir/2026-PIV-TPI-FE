import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { DiscoverySection } from '../../data-access/community-discovery.store';
import { FeedTag } from '../../data-access/feed.models';
import { FeedCard } from '../../data-access/feed-view';
import { CommunityDiscoveryComponent } from './community-discovery.component';
import { TAG_EXPLORER_INLINE_COUNT } from '../community-tag-explorer/community-tag-explorer.component';

const EMPTY: DiscoverySection = { cards: [], isLoading: false, hasError: false };

const tags = (count: number): FeedTag[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `t${i}`,
    name: `tag${i}`,
    normalizedName: `tag${i}`,
    usageCount: count - i,
  }));

const makeCard = (id: string, score = 0): FeedCard => ({
  id,
  title: `Post ${id}`,
  status: 'unanswered',
  isFeatured: false,
  isHidden: false,
  tags: [],
  extraTagCount: 0,
  authorName: 'Ana',
  avatarUrl: null,
  createdAt: '2026-10-17T12:00:00Z',
  createdAgo: 'hace 2 horas',
  score,
  answersCount: 0,
  myVote: 0,
  excerpt: null,
  authorUserId: 'u1',
  postType: 'QUESTION',
  isLocked: false,
  images: [],
  files: [],
});

describe('CommunityDiscoveryComponent trending topics', () => {
  let fixture: ComponentFixture<CommunityDiscoveryComponent>;

  const render = (count: number): HTMLElement => {
    fixture = TestBed.createComponent(CommunityDiscoveryComponent);
    fixture.componentRef.setInput('cohortId', 'c1');
    fixture.componentRef.setInput('trending', tags(count));
    fixture.componentRef.setInput('news', EMPTY);
    fixture.componentRef.setInput('mostRated', EMPTY);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const topics = (host: HTMLElement): number => host.querySelectorAll('.topics .topic').length;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommunityDiscoveryComponent],
      providers: [provideRouter([]), provideFakeI18n()],
    });
  });

  it('shows the top tags inline and «Ver todos» only when there are more', () => {
    const fits = render(TAG_EXPLORER_INLINE_COUNT);
    expect(topics(fits)).toBe(TAG_EXPLORER_INLINE_COUNT);
    expect(fits.querySelector('.view-all')).toBeNull();

    const more = render(TAG_EXPLORER_INLINE_COUNT + 5);
    expect(topics(more)).toBe(TAG_EXPLORER_INLINE_COUNT);
    expect(more.querySelector('.view-all')).not.toBeNull();
  });

  it('keeps the click on a tag filtering the feed', () => {
    const host = render(3);
    const picked: string[] = [];
    fixture.componentInstance.tagSelected.subscribe(tag => picked.push(tag));
    host.querySelector<HTMLButtonElement>('.topics .topic')?.click();
    expect(picked).toEqual(['tag0']);
  });

  it('hides «Más valoradas» when its posts are the same as «Novedades» or have no positive votes', () => {
    fixture = TestBed.createComponent(CommunityDiscoveryComponent);
    fixture.componentRef.setInput('cohortId', 'c1');
    fixture.componentRef.setInput('news', {
      cards: [makeCard('p1', 3), makeCard('p2', 1)],
      isLoading: false,
      hasError: false,
    });
    fixture.componentRef.setInput('mostRated', {
      cards: [makeCard('p1', 3), makeCard('p2', 1)],
      isLoading: false,
      hasError: false,
    });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('#discovery-news-title')).not.toBeNull();
    expect(host.querySelector('#discovery-mostRated-title')).toBeNull();

    //Distinct post with score <= 0 is also hidden
    fixture.componentRef.setInput('mostRated', {
      cards: [makeCard('p3', 0)],
      isLoading: false,
      hasError: false,
    });
    fixture.detectChanges();
    expect(host.querySelector('#discovery-mostRated-title')).toBeNull();

    // Distinct post with positive score is shown
    fixture.componentRef.setInput('mostRated', {
      cards: [makeCard('p3', 5)],
      isLoading: false,
      hasError: false,
    });
    fixture.detectChanges();
    expect(host.querySelector('#discovery-mostRated-title')).not.toBeNull();
  });

  it('shows a single empty state with the ask-question action when the forum is empty', () => {
    fixture = TestBed.createComponent(CommunityDiscoveryComponent);
    fixture.componentRef.setInput('cohortId', 'c1');
    fixture.componentRef.setInput('news', EMPTY);
    fixture.componentRef.setInput('mostRated', EMPTY);
    fixture.componentRef.setInput('canAskQuestion', true);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelectorAll('generic-empty-state')).toHaveLength(1);
    const asked: boolean[] = [];
    fixture.componentInstance.askQuestion.subscribe(() => asked.push(true));
    host.querySelector<HTMLButtonElement>('generic-empty-state button')?.click();
    expect(asked).toEqual([true]);
  });
});
