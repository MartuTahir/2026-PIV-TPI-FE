import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { SectionsService } from '../../data-access/sections.service';
import { SectionRestrictionsService } from '../../data-access/section-restrictions.service';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import { RoadmapStore } from '../../../roadmap/data-access/roadmap/roadmap.store';
import { SectionResponse } from '../../data-access/section.models';
import { SectionEditorDrawerComponent } from './section-editor-drawer.component';

describe('SectionEditorDrawerComponent', () => {
  let fixture: ComponentFixture<SectionEditorDrawerComponent>;
  let component: SectionEditorDrawerComponent;

  const mockSection: SectionResponse = {
    id: 'section-1',
    cohortId: 'cohort-1',
    title: 'Unidad 1: Introducción',
    description: 'Conceptos fundamentales',
    orderIndex: 0,
    isActive: true,
    settings: {
      revision: 'rev-1',
      presentation: {},
      content: {},
      navigation: {},
      studentExperience: {},
    },
  };

  const sectionsStub = {
    getSectionSettings: vi.fn().mockReturnValue({
      value: signal(null),
      isLoading: signal(false),
      error: signal(null),
      reload: vi.fn(),
    }),
    updateSectionSettings: vi.fn(),
  };

  const restrictionsStub = {
    getRestrictionConfiguration: vi.fn().mockReturnValue({
      value: signal(null),
      isLoading: signal(false),
      error: signal(null),
      reload: vi.fn(),
    }),
    saveRestrictionConfiguration: vi.fn(),
  };

  const groupsStub = {
    getCohortGroups: vi.fn().mockReturnValue({
      value: signal([]),
      isLoading: signal(false),
      error: signal(null),
      reload: vi.fn(),
    }),
  };

  const roadmapStoreStub = {
    courseMap: signal(null),
    updateSection: vi.fn(),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SectionEditorDrawerComponent],
      providers: [
        provideSpanishI18n(),
        { provide: SectionsService, useValue: sectionsStub },
        { provide: SectionRestrictionsService, useValue: restrictionsStub },
        { provide: CohortGroupsService, useValue: groupsStub },
        { provide: RoadmapStore, useValue: roadmapStoreStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SectionEditorDrawerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('section', mockSection);
    fixture.detectChanges();
  });

  it('initializes with section title and default effectiveSection', () => {
    expect(component.effectiveSection().id).toBe('section-1');
    expect(component.effectiveSection().title).toBe('Unidad 1: Introducción');
  });

  it('emits closed output when drawer is dismissed', () => {
    let closed = false;
    component.closed.subscribe(() => (closed = true));

    component.close();
    expect(closed).toBe(true);
  });

  it('updates tab selection', () => {
    expect(component.activeTab()).toBe('identity');
    component.activeTab.set('rules');
    expect(component.activeTab()).toBe('rules');
  });
});
