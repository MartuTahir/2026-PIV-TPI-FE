import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { FeedTag } from '../../data-access/feed.models';
import {
  CommunityTagExplorerComponent,
  TAG_EXPLORER_INLINE_COUNT,
} from './community-tag-explorer.component';

const tags = (count: number): FeedTag[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `t${i}`,
    name: `tag${i}`,
    normalizedName: `tag${i}`,
    usageCount: count - i,
  }));

describe('CommunityTagExplorerComponent', () => {
  let fixture: ComponentFixture<CommunityTagExplorerComponent>;
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const viewAll = (): HTMLButtonElement | null => root().querySelector('.view-all');

  function render(count: number): void {
    fixture = TestBed.createComponent(CommunityTagExplorerComponent);
    fixture.componentRef.setInput('heading', 'Tags');
    fixture.componentRef.setInput('tags', tags(count));
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommunityTagExplorerComponent],
      providers: [provideFakeI18n()],
    });
  });

  it('shows the top tags inline and no «Ver todos» when they all fit', () => {
    render(TAG_EXPLORER_INLINE_COUNT);

    expect(root().querySelectorAll('.topics .topic')).toHaveLength(TAG_EXPLORER_INLINE_COUNT);
    expect(viewAll()).toBeNull();
  });

  it('opens a drawer with every tag, filters it by name and emits the picked tag', () => {
    render(TAG_EXPLORER_INLINE_COUNT + 6);
    const picked: string[] = [];
    fixture.componentInstance.tagSelected.subscribe(tag => picked.push(tag));
    expect(root().querySelectorAll('.topics .topic')).toHaveLength(TAG_EXPLORER_INLINE_COUNT);

    viewAll()?.click();
    fixture.detectChanges();
    expect(root().querySelectorAll('.all-topic')).toHaveLength(TAG_EXPLORER_INLINE_COUNT + 6);

    fixture.componentInstance.query.set('tag11');
    fixture.detectChanges();
    const rows = root().querySelectorAll<HTMLButtonElement>('.all-topic');
    expect(rows).toHaveLength(1);

    rows[0]?.click();
    fixture.detectChanges();
    expect(picked).toEqual(['tag11']);
    expect(root().querySelectorAll('.all-topic')).toHaveLength(0);
  });
});
