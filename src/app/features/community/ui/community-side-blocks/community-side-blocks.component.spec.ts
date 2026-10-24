import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { SidePost } from '../../data-access/community-side.store';
import { CommunitySideBlocksComponent } from './community-side-blocks.component';

const sidePost = (id: string): SidePost => ({
  id,
  title: `Pregunta ${id}`,
  meta: 'General · ayer',
});

describe('CommunitySideBlocksComponent', () => {
  let fixture: ComponentFixture<CommunitySideBlocksComponent>;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const block = (title: string): HTMLElement | null =>
    Array.from(root().querySelectorAll<HTMLElement>('generic-section-card')).find(card =>
      card.textContent?.includes(title),
    ) ?? null;

  function render(inputs: Record<string, unknown> = {}): void {
    const values: Record<string, unknown> = {
      cohortId: 'c1',
      tags: ['java', 'spring'],
      unanswered: [sidePost('p1'), sidePost('p2')],
      featured: [sidePost('p3')],
      ...inputs,
    };
    for (const [name, value] of Object.entries(values)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommunitySideBlocksComponent],
      providers: [provideRouter([]), provideFakeI18n()],
    });
    fixture = TestBed.createComponent(CommunitySideBlocksComponent);
  });

  it('shows three titled sections with level-2 headings', () => {
    render();

    expect(block('community.side.tags.title')).not.toBeNull();
    expect(block('community.side.unanswered.title')).not.toBeNull();
    expect(block('community.side.featured.title')).not.toBeNull();
    expect(root().querySelectorAll('h2')).toHaveLength(3);
  });

  it('lists the popular tags as filter buttons that pass the tag up', () => {
    render();
    const tags: string[] = [];
    fixture.componentInstance.tagSelected.subscribe(tag => tags.push(tag));
    const buttons = Array.from(
      block('community.side.tags.title')!.querySelectorAll<HTMLButtonElement>(
        '[role="list"] button',
      ),
    );

    expect(buttons.map(button => button.textContent?.trim())).toEqual(['java', 'spring']);
    expect(buttons[0].getAttribute('aria-label')).toBe('community.feed.card.filterByTag');
    buttons[1].click();
    expect(tags).toEqual(['spring']);
  });

  it('links each post to its thread, with the forum and the time as a second line', () => {
    render();
    const links = Array.from(
      block('community.side.unanswered.title')!.querySelectorAll<HTMLAnchorElement>(
        '[role="list"] generic-list-item a',
      ),
    );

    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/courses/c1/community/posts/p1',
      '/courses/c1/community/posts/p2',
    ]);
    expect(links[0].querySelector('.title')?.textContent?.trim()).toBe('Pregunta p1');
    expect(links[0].querySelector('.meta')?.textContent?.trim()).toBe('General · ayer');
    expect(
      block('community.side.featured.title')!
        .querySelector('generic-list-item a')
        ?.getAttribute('href'),
    ).toBe('/courses/c1/community/posts/p3');
  });

  it('hides each block that has nothing to show', () => {
    render({ tags: [], unanswered: [], featured: [sidePost('p3')] });

    expect(block('community.side.tags.title')).toBeNull();
    expect(block('community.side.unanswered.title')).toBeNull();
    expect(block('community.side.featured.title')).not.toBeNull();
  });
});
