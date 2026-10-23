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
    'community.forumSelector.label': 'Foro',
    'community.forums.selector.archivedTab': '{{ title }} (archivado)',
  };

  const select = (): HTMLSelectElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector('select');

  const optionLabels = (): string[] =>
    Array.from(select()?.options ?? []).map(option => option.textContent?.trim() ?? '');

  const choose = (forumId: string): void => {
    const control = select()!;
    control.value = forumId;
    control.dispatchEvent(new Event('change'));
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

  it('renders a select labelled with the forum key, one option per forum in server order', () => {
    const control = select();
    const label = (fixture.nativeElement as HTMLElement).querySelector(
      `label[for="${control?.id}"]`,
    );

    expect(label?.textContent?.trim()).toBe('Foro');
    expect(Array.from(control?.options ?? []).map(option => option.value)).toEqual([
      'f-1',
      'f-2',
      'f-3',
    ]);
  });

  it('marks an archived forum with text in its option, never by color alone', () => {
    expect(optionLabels()).toEqual(['General', 'Dudas TP', 'Foro viejo (archivado)']);
  });

  it('shows the selected forum as the value of the select', () => {
    fixture.componentRef.setInput('selectedForumId', 'f-2');
    fixture.detectChanges();

    expect(select()?.value).toBe('f-2');
  });

  it('emits the forum id the person picks, archived ones included', () => {
    const spy = vi.fn();
    component.forumSelected.subscribe(spy);

    choose('f-3');

    expect(spy).toHaveBeenCalledWith('f-3');
  });

  it('falls back to the first forum when the selected id is no longer listed', () => {
    fixture.componentRef.setInput('selectedForumId', 'gone');
    fixture.detectChanges();

    expect(select()?.value).toBe('f-1');
  });

  it('renders no select when there are no forums', () => {
    fixture.componentRef.setInput('forums', []);
    fixture.detectChanges();

    expect(select()).toBeNull();
  });
});
