import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { Forum } from '../../data-access/community.models';
import { CommunityForumSelectorComponent } from './community-forum-selector.component';

describe('CommunityForumSelectorComponent', () => {
  let component: CommunityForumSelectorComponent;
  let fixture: ComponentFixture<CommunityForumSelectorComponent>;

  const mockForums: Forum[] = [
    {
      id: 'f-1',
      cohortId: 'cohort-1',
      title: 'General',
      description: 'Foro general',
      displayOrder: 1,
      isOfficial: true,
      isArchived: false,
      createdByUserId: 'u-1',
      createdAt: '2026-10-19T00:00:00Z',
    },
    {
      id: 'f-2',
      cohortId: 'cohort-1',
      title: 'Dudas TP',
      description: 'Dudas sobre trabajos prácticos',
      displayOrder: 2,
      isOfficial: true,
      isArchived: false,
      createdByUserId: 'u-1',
      createdAt: '2026-10-19T00:00:00Z',
    },
    {
      id: 'f-3',
      cohortId: 'cohort-1',
      title: 'Foro viejo',
      description: null,
      displayOrder: 3,
      isOfficial: false,
      isArchived: true,
      createdByUserId: 'u-1',
      createdAt: '2026-10-19T00:00:00Z',
    },
  ];

  const dictionary: Record<string, string> = {
    'community.forums.listTitle': 'Foros',
    'community.forums.archivedBadge': 'Archivado',
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const items = (): HTMLElement[] =>
    Array.from(root().querySelectorAll<HTMLElement>('[role="list"] generic-list-item'));
  const itemButton = (index: number): HTMLButtonElement | null =>
    items()[index]?.querySelector('button') ?? null;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommunityForumSelectorComponent],
      providers: [provideFakeI18n(dictionary)],
    }).compileComponents();

    fixture = TestBed.createComponent(CommunityForumSelectorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('forums', mockForums);
    fixture.detectChanges();
  });

  it('is a navigation landmark named by its «Foros» heading', () => {
    const nav = root().querySelector('nav');
    const heading = root().querySelector('h2');

    expect(heading?.textContent?.trim()).toBe('Foros');
    expect(nav?.getAttribute('aria-labelledby')).toBe(heading?.id);
  });

  it('lists one item per forum in server order, with the title only', () => {
    expect(items().map(item => item.querySelector('.title')?.textContent?.trim())).toEqual([
      'General',
      'Dudas TP',
      'Foro viejo',
    ]);
    expect(root().textContent).not.toContain('c/');
    expect(root().querySelector('select')).toBeNull();
  });

  it('marks an archived forum with text, never by color alone', () => {
    expect(items()[2].textContent).toContain('Archivado');
    expect(items()[0].textContent).not.toContain('Archivado');
  });

  it('marks the selected forum with aria-current on its button and a visible style', () => {
    fixture.componentRef.setInput('selectedForumId', 'f-2');
    fixture.detectChanges();

    expect(itemButton(1)?.getAttribute('aria-current')).toBe('page');
    expect(items()[1].classList).toContain('is-selected');
    expect(itemButton(0)?.hasAttribute('aria-current')).toBe(false);
    expect(items()[0].classList).not.toContain('is-selected');
  });

  it('emits the forum id the person activates, archived ones included', () => {
    const spy = vi.fn();
    component.forumSelected.subscribe(spy);

    itemButton(2)?.click();

    expect(spy).toHaveBeenCalledWith('f-3');
  });

  it('emits an empty id when the person activates the selected forum, to unselect it', () => {
    fixture.componentRef.setInput('selectedForumId', 'f-2');
    fixture.detectChanges();
    const spy = vi.fn();
    component.forumSelected.subscribe(spy);

    itemButton(1)?.click();

    expect(spy).toHaveBeenCalledWith('');
  });

  it('falls back to the first forum when the selected id is no longer listed', () => {
    fixture.componentRef.setInput('selectedForumId', 'gone');
    fixture.detectChanges();

    expect(itemButton(0)?.getAttribute('aria-current')).toBe('page');
  });

  it('marks no forum while none is selected, which is the «All forums» view', () => {
    fixture.componentRef.setInput('selectedForumId', null);
    fixture.detectChanges();

    expect(items().some(item => item.classList.contains('is-selected'))).toBe(false);
    expect(itemButton(0)?.hasAttribute('aria-current')).toBe(false);
  });

  it('renders no list when there are no forums', () => {
    fixture.componentRef.setInput('forums', []);
    fixture.detectChanges();

    expect(root().querySelector('[role="list"]')).toBeNull();
  });
});
