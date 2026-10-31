import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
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
    courseCohortId: 'cohort-1',
    title: 'Unidad 1: Introducción',
    description: 'Conceptos fundamentales',
    orderIndex: 0,
    isVisible: true,
    isActive: true,
    activeActivityCount: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    settings: {
      revision: 1,
      schemaVersion: 1,
      presentation: {
        displayStyle: 'CARD',
        accentColor: '#3b82f6',
        icon: 'book',
        collapsedByDefault: false,
        collapsible: true,
        showDescription: true,
        showActivityCount: true,
      },
      content: {
        format: 'HTML',
        html: '<p>Contenido</p>',
      },
      navigation: {
        displayInCourseIndex: true,
        openMode: 'INLINE',
        permalinkEnabled: true,
      },
      studentExperience: {
        showProgress: true,
        showCompletion: true,
      },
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
    getRestrictions: vi.fn().mockReturnValue(of({ conditions: [] })),
    getRestrictionConfiguration: vi.fn().mockReturnValue({
      value: signal(null),
      isLoading: signal(false),
      error: signal(null),
      reload: vi.fn(),
    }),
    saveRestrictionConfiguration: vi.fn(),
  };

  const groupsStub = {
    listGroups: vi.fn().mockReturnValue({
      value: signal([]),
      hasValue: signal(true),
      isLoading: signal(false),
      error: signal(null),
      reload: vi.fn(),
    }),
    getCohortGroups: vi.fn().mockReturnValue({
      value: signal([]),
      hasValue: signal(true),
      isLoading: signal(false),
      error: signal(null),
      reload: vi.fn(),
    }),
  };

  const roadmapStoreStub = {
    courseMap: signal(null),
    unitOfCourseSection: vi.fn().mockReturnValue(undefined),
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
