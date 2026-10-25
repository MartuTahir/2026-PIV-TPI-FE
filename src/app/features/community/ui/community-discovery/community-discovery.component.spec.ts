import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { FeedTag } from '../../data-access/feed.models';
import { CommunityDiscoveryComponent } from './community-discovery.component';
import { TAG_EXPLORER_INLINE_COUNT } from '../community-tag-explorer/community-tag-explorer.component';

const EMPTY = { cards: [], isLoading: false, hasError: false };

const tags = (count: number): FeedTag[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `t${i}`,
    name: `tag${i}`,
    normalizedName: `tag${i}`,
    usageCount: count - i,
  }));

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
});
