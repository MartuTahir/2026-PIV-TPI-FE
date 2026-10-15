import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { describe, expect, it, vi, beforeEach } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CourseContentService } from '../../../courses/data-access/course-content.service';
import {
  DEFAULT_SECTION_SETTINGS_RESPONSE,
  SectionPageResponse,
  SectionResponse,
} from '../../../courses/data-access/section.models';
import { SectionsService } from '../../../courses/data-access/sections.service';
import { ChallengeAttemptService } from '../../../roadmap/data-access/challenge-attempt/challenge-attempt.service';
import { provideRoadmapEditorTesting } from '../../../roadmap/embeds/roadmap-editor.testing';
import { HarborCourseSidebarComponent } from './harbor-course-sidebar.component';

function makeSection(overrides: Partial<SectionResponse> = {}): SectionResponse {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    courseCohortId: 'c-1',
    title: 'Unidad 1',
    description: 'Fundamentos',
    orderIndex: 0,
    isVisible: true,
    isActive: true,
    activeActivityCount: 2,
    settings: DEFAULT_SECTION_SETTINGS_RESPONSE,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

class SectionsServiceStub {
  readonly sectionItems = signal<SectionResponse[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal<unknown>(undefined);
  readonly sectionsResource = {
    value: () =>
      ({
        content: this.sectionItems(),
        page: 0,
        size: 50,
        totalElements: this.sectionItems().length,
        totalPages: 1,
      }) satisfies SectionPageResponse,
    isLoading: this.loading,
    error: this.loadError,
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<SectionPageResponse | undefined>;

  listCohortSections = vi.fn(() => this.sectionsResource);
}

class CourseContentServiceStub {
  readonly contentsResource = {
    value: signal([]),
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<unknown>;

  listSectionContents = vi.fn(() => this.contentsResource);
  getDownloadUrl = vi.fn();
}

describe('HarborCourseSidebarComponent', () => {
  let fixture: ComponentFixture<HarborCourseSidebarComponent>;
  let sectionsService: SectionsServiceStub;
  let router: Router;

  beforeEach(async () => {
    sectionsService = new SectionsServiceStub();
    await TestBed.configureTestingModule({
      imports: [HarborCourseSidebarComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        provideRoadmapEditorTesting(),
        { provide: SectionsService, useValue: sectionsService },
        { provide: CourseContentService, useValue: new CourseContentServiceStub() },
        {
          provide: ChallengeAttemptService,
          useValue: { opening: signal(false), open: vi.fn() },
        },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal(null) },
        },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(HarborCourseSidebarComponent);
  });

  it('shows the empty state when the cohort has no sections', () => {
    fixture.componentRef.setInput('cohortId', 'c-1');
    sectionsService.sectionItems.set([]);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('courses.harbor.sidebar.emptyTitle');
  });

  it('lists real sections with course and roadmap entries', () => {
    fixture.componentRef.setInput('cohortId', 'c-1');
    sectionsService.sectionItems.set([makeSection()]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Unidad 1');
    expect(root.querySelectorAll('ul.section-list > li').length).toBe(1);

    const navigate = vi.spyOn(router, 'navigate');
    const buttons = [...root.querySelectorAll('generic-button')] as HTMLElement[];
    expect(buttons.length).toBeGreaterThanOrEqual(2);
    buttons[0].click();
    expect(navigate).toHaveBeenCalledWith([
      '/courses',
      'c-1',
      'sections',
      '11111111-1111-4111-8111-111111111111',
    ]);
    buttons[1].click();
    expect(navigate).toHaveBeenCalledWith([
      '/roadmap/play',
      'c-1',
      '11111111-1111-4111-8111-111111111111',
    ]);
  });

  it('hides the panel from assistive tech in editor mode', () => {
    fixture.componentRef.setInput('cohortId', 'c-1');
    fixture.componentRef.setInput('editorHidden', true);
    fixture.detectChanges();

    const aside = (fixture.nativeElement as HTMLElement).querySelector('aside');
    expect(aside?.getAttribute('aria-hidden')).toBe('true');
  });

  it('makes the hidden panel non-focusable via inert', () => {
    fixture.componentRef.setInput('cohortId', 'c-1');
    sectionsService.sectionItems.set([makeSection()]);
    fixture.componentRef.setInput('editorHidden', true);
    fixture.detectChanges();

    const aside = (fixture.nativeElement as HTMLElement).querySelector('aside');
    expect(aside?.hasAttribute('inert')).toBe(true);
    for (const button of [...(aside?.querySelectorAll('button') ?? [])]) {
      expect(button.closest('[inert]')).not.toBeNull();
    }

    fixture.componentRef.setInput('editorHidden', false);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('aside')?.hasAttribute('inert'),
    ).toBe(false);
  });

  it('toggles sections like an accordion showing only one at a time', () => {
    const sec1 = makeSection({ id: 's-1', title: 'Unidad 1', orderIndex: 0 });
    const sec2 = makeSection({ id: 's-2', title: 'Unidad 2', orderIndex: 1 });
    fixture.componentRef.setInput('cohortId', 'c-1');
    sectionsService.sectionItems.set([sec1, sec2]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const toggles = [...root.querySelectorAll<HTMLButtonElement>('button.section-toggle')];
    expect(toggles).toHaveLength(2);

    // Initial state: section 1 is open, section 2 is closed
    expect(toggles[0].getAttribute('aria-expanded')).toBe('true');
    expect(toggles[1].getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('#section-content-s-1')).not.toBeNull();
    expect(root.querySelector('#section-content-s-2')).toBeNull();

    // Click section 2: section 2 opens, section 1 closes
    toggles[1].click();
    fixture.detectChanges();

    expect(toggles[0].getAttribute('aria-expanded')).toBe('false');
    expect(toggles[1].getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('#section-content-s-1')).toBeNull();
    expect(root.querySelector('#section-content-s-2')).not.toBeNull();

    // Click section 2 again: collapses section 2
    toggles[1].click();
    fixture.detectChanges();

    expect(toggles[0].getAttribute('aria-expanded')).toBe('false');
    expect(toggles[1].getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('#section-content-s-1')).toBeNull();
    expect(root.querySelector('#section-content-s-2')).toBeNull();
  });

  it('toggles mobile drawer state and updates accessibility attributes', () => {
    fixture.componentRef.setInput('cohortId', 'c-1');
    sectionsService.sectionItems.set([makeSection()]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const aside = root.querySelector('aside');
    const toggleBtn = root.querySelector<HTMLButtonElement>('button.sidebar-mobile-toggle');

    expect(aside?.classList.contains('is-mobile-collapsed')).toBe(true);
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');

    toggleBtn?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.mobileExpanded()).toBe(true);
    expect(aside?.classList.contains('is-mobile-collapsed')).toBe(false);
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('true');

    toggleBtn?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.mobileExpanded()).toBe(false);
    expect(aside?.classList.contains('is-mobile-collapsed')).toBe(true);
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');
  });
});
