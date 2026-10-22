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
    'community.forumSelector.ariaLabel': 'Foros oficiales de la comunidad',
    'community.forums.selector.archivedTab': '{{ title }} (archivado)',
  };

  const tabButtons = (): HTMLButtonElement[] => {
    const host = fixture.nativeElement as HTMLElement;
    return Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  };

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

  it('transforms forums into tabItems with correct titles and count', () => {
    const tabs = component.tabItems();
    expect(tabs.length).toBe(3);
    expect(tabs[0].label).toBe('General');
    expect(tabs[1].label).toBe('Dudas TP');
  });

  it('lists every forum in server order, archived ones included', () => {
    expect(tabButtons().map(tab => tab.dataset['tabId'])).toEqual(['f-1', 'f-2', 'f-3']);
  });

  it('marks an archived forum with text in its tab name, never by color alone', () => {
    const labels = tabButtons().map(tab => tab.textContent?.replace(/\s+/g, ' ').trim());
    expect(labels).toEqual(['General', 'Dudas TP', 'Foro viejo (archivado)']);
  });

  it('keeps an archived forum selectable', () => {
    const spy = vi.fn();
    component.forumSelected.subscribe(spy);

    tabButtons()[2].click();

    expect(spy).toHaveBeenCalledWith('f-3');
    expect(tabButtons()[2].disabled).toBe(false);
  });

  it('can have an archived forum as the active tab', () => {
    fixture.componentRef.setInput('selectedForumId', 'f-3');
    fixture.detectChanges();

    expect(tabButtons()[2].getAttribute('aria-selected')).toBe('true');
  });

  it('exposes the tabpanel and tab ids the page needs to wire aria-controls', () => {
    const archived = tabButtons()[2];

    expect(component.panelId('f-3')).toBe(archived.getAttribute('aria-controls'));
    expect(component.tabId('f-3')).toBe(archived.id);
  });

  it('renders nothing but the navigation landmark when there are no forums', () => {
    fixture.componentRef.setInput('forums', []);
    fixture.detectChanges();

    const nav = (fixture.nativeElement as HTMLElement).querySelector('nav');
    expect(nav?.getAttribute('aria-label')).toBe('Foros oficiales de la comunidad');
    expect(tabButtons().length).toBe(0);
    expect(component.resolvedActiveId()).toBe('');
  });

  it('falls back to the first forum when the selected id is no longer listed', () => {
    fixture.componentRef.setInput('selectedForumId', 'gone');
    fixture.detectChanges();

    expect(component.resolvedActiveId()).toBe('f-1');
  });

  it('emits forumSelected when onTabChange is called', () => {
    const spy = vi.fn();
    component.forumSelected.subscribe(spy);

    component.onTabChange({ id: 'f-2', label: 'Dudas TP' });

    expect(spy).toHaveBeenCalledWith('f-2');
  });

  it('resolves activeId to selectedForumId or first forum id', () => {
    expect(component.resolvedActiveId()).toBe('f-1');

    fixture.componentRef.setInput('selectedForumId', 'f-2');
    fixture.detectChanges();
    expect(component.resolvedActiveId()).toBe('f-2');
  });
});
