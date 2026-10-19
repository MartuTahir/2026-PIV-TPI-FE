import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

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
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommunityForumSelectorComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(CommunityForumSelectorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('forums', mockForums);
    fixture.detectChanges();
  });

  it('transforms forums into tabItems with correct titles and count', () => {
    const tabs = component.tabItems();
    expect(tabs.length).toBe(2);
    expect(tabs[0].label).toBe('General');
    expect(tabs[1].label).toBe('Dudas TP');
  });

  it('emits forumSelected when onTabChange is called', () => {
    const spy = vi.fn();
    component.forumSelected.subscribe(spy);

    component.onTabChange({ id: 'f-2', label: 'Dudas TP' });

    expect(spy).toHaveBeenCalledWith('f-2');
  });

  it('renders new forum button when canCreateForums is true and not read-only', () => {
    fixture.componentRef.setInput('canCreateForums', true);
    fixture.componentRef.setInput('isReadOnly', false);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const button = root.querySelector('.actions button');
    expect(button).toBeTruthy();
  });

  it('hides new forum button when isReadOnly is true', () => {
    fixture.componentRef.setInput('canCreateForums', true);
    fixture.componentRef.setInput('isReadOnly', true);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const button = root.querySelector('.actions button');
    expect(button).toBeNull();
  });
});
