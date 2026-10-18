import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { vi } from 'vitest';

import { GenericCheckbox, GenericDropdown, GenericMenuItem } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseContent } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import {
  DEFAULT_SECTION_SETTINGS_RESPONSE,
  SectionResponse,
} from '../../data-access/section.models';
import { provideRoadmapEditorTesting } from '../../../roadmap/embeds/roadmap-editor.testing';
import { GeneralSectionCardComponent, SectionCardAction } from './general-section-card.component';

const SECTION: SectionResponse = {
  id: 'section-1',
  courseCohortId: 'cohort-200',
  title: 'Unidad 1',
  description: 'Fundamentos',
  orderIndex: 0,
  isVisible: true,
  isActive: true,
  activeActivityCount: 2,
  settings: DEFAULT_SECTION_SETTINGS_RESPONSE,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const SUBSECTION: SectionResponse = {
  ...SECTION,
  id: 'subsection-1',
  parentSectionId: SECTION.id,
  title: 'Material teórico',
};

describe('GeneralSectionCardComponent', () => {
  let fixture: ComponentFixture<GeneralSectionCardComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (selector: string): string => host().querySelector(selector)?.textContent ?? '';

  beforeEach(() => {
    const contentsResource = {
      value: signal<CourseContent[] | undefined>([]),
      isLoading: () => false,
      error: () => undefined,
      reload: vi.fn<() => void>(),
    } as unknown as HttpResourceRef<CourseContent[] | undefined>;

    TestBed.configureTestingModule({
      imports: [GeneralSectionCardComponent],
      providers: [
        provideSpanishI18n(),
        provideRoadmapEditorTesting(),
        {
          provide: CourseContentService,
          useValue: {
            listSectionContents: (): HttpResourceRef<CourseContent[] | undefined> =>
              contentsResource,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(GeneralSectionCardComponent);
    fixture.componentRef.setInput('section', SECTION);
    fixture.componentRef.setInput('position', 0);
  });

  it('shows the title, description and a two-digit position', () => {
    fixture.detectChanges();

    expect(text('.section-title')).toBe('Unidad 1');
    expect(text('.section-description')).toContain('Fundamentos');
    expect(text('.section-index').trim()).toBe('01');
  });

  it('shows the visibility of the section and its subsections by default', () => {
    fixture.componentRef.setInput('subsections', [{ ...SUBSECTION, isVisible: false }]);
    fixture.detectChanges();

    expect(text('.section-heading generic-badge')).toContain('Visible');
    expect(text('.subsection-heading generic-badge')).toContain('Oculta');
  });

  it('hides the visibility of the section and its subsections in the student view', () => {
    fixture.componentRef.setInput('subsections', [SUBSECTION]);
    fixture.componentRef.setInput('studentView', true);
    fixture.detectChanges();

    expect(host().querySelector('.section-heading generic-badge')).toBeNull();
    expect(host().querySelector('.subsection-heading generic-badge')).toBeNull();
    expect(text('.subsection-card')).toContain('Material teórico');
  });

  it('keeps the out-of-index badge in the student view', () => {
    fixture.componentRef.setInput('section', {
      ...SECTION,
      settings: {
        ...SECTION.settings,
        navigation: { ...SECTION.settings.navigation, displayInCourseIndex: false },
      },
    });
    fixture.componentRef.setInput('studentView', true);
    fixture.detectChanges();

    expect(host().querySelectorAll('.section-heading generic-badge').length).toBe(1);
  });

  it('hides the write menus for a read-only role', () => {
    fixture.componentRef.setInput('subsections', [SUBSECTION]);
    fixture.detectChanges();

    expect(host().querySelector('.section-menu-slot')).toBeNull();
    expect(host().querySelector('.content-actions')).toBeNull();
  });

  it('edits the roadmap nodes of the section for whoever can write the course', () => {
    fixture.componentRef.setInput('canWrite', true);
    fixture.detectChanges();

    expect(host().querySelector('app-roadmap-section-nodes')).not.toBeNull();
    expect(text('app-roadmap-section-nodes .nodes-heading')).toContain('Nodos');
  });

  it('opens the challenge dialog of the section from «Añadir contenido», without leaving the page', () => {
    fixture.componentRef.setInput('canWrite', true);
    fixture.detectChanges();
    const emitted: SectionCardAction[] = [];
    fixture.componentInstance.action.subscribe(action => emitted.push(action));
    const resources = { addChallenge: vi.fn<() => void>() };

    fixture.componentInstance.onContentAction(
      SECTION,
      { id: 'add-challenge', label: 'Desafío' },
      resources as unknown as Parameters<GeneralSectionCardComponent['onContentAction']>[2],
    );
    fixture.componentInstance.onContentAction(
      SECTION,
      { id: 'add-resource', label: 'Actividad o recurso' },
      resources as unknown as Parameters<GeneralSectionCardComponent['onContentAction']>[2],
    );

    expect(resources.addChallenge).toHaveBeenCalledTimes(1);
    expect(emitted.map(action => action.item.id)).toEqual(['add-resource']);
  });

  it('shows no roadmap nodes to whoever cannot write the course', () => {
    fixture.componentRef.setInput('canWrite', false);
    fixture.detectChanges();

    expect(host().querySelector('app-roadmap-section-nodes')).toBeNull();
  });

  it('lets a student mark an available prerequisite as completed', () => {
    fixture.componentRef.setInput('studentView', true);
    const prerequisiteSection = {
      ...SECTION,
      isCompletionPrerequisite: true,
    } satisfies SectionResponse;
    fixture.componentRef.setInput('section', prerequisiteSection);
    fixture.componentRef.setInput('completionEligibleSectionIds', new Set([SECTION.id]));
    fixture.componentInstance.sectionExpanded.set(true);
    fixture.detectChanges();

    const completion = fixture.debugElement.query(By.css('generic-checkbox'));
    expect(completion.componentInstance as GenericCheckbox).toBeTruthy();
    expect(text('generic-checkbox')).toContain('Marcar como completada');

    const requested: SectionResponse[] = [];
    fixture.componentInstance.completionRequested.subscribe(section => requested.push(section));
    host().querySelector<HTMLInputElement>('generic-checkbox input')?.click();

    expect(requested).toEqual([prerequisiteSection]);
  });

  it('does not show a completion control for an available section without dependents', () => {
    fixture.componentRef.setInput('studentView', true);
    fixture.detectChanges();

    expect(host().querySelector('generic-checkbox')).toBeNull();
  });

  it('does not show a completion control for a locked student section', () => {
    fixture.componentRef.setInput('studentView', true);
    fixture.componentRef.setInput('section', { ...SECTION, accessState: 'LOCKED' });
    fixture.detectChanges();

    expect(host().querySelector('generic-checkbox')).toBeNull();
    expect(text('.locked-message')).toContain('Este contenido todavía no está disponible');
  });

  it('shows a locked subsection without loading its completion control', () => {
    fixture.componentRef.setInput('studentView', true);
    fixture.componentRef.setInput('subsections', [
      {
        ...SUBSECTION,
        accessState: 'LOCKED',
        isCompleted: false,
        blockedBy: [{ sectionId: SECTION.id, title: 'Unidad 1' }],
      },
    ]);
    fixture.componentInstance.sectionExpanded.set(true);
    fixture.detectChanges();

    expect(text('.subsection-card')).toContain('Bloqueada');
    expect(text('.subsection-card')).toContain('Completá primero: Unidad 1.');
    expect(host().querySelector('.subsection-card generic-checkbox')).toBeNull();
  });

  it('lists a subsection under its parent with its own menu and no third nesting level', () => {
    fixture.componentRef.setInput('canWrite', true);
    fixture.componentRef.setInput('subsections', [SUBSECTION]);
    fixture.detectChanges();

    expect(text('.subsection-card')).toContain('Material teórico');
    const component = fixture.componentInstance;
    expect(component.contentActionItems(false)).toEqual([
      { id: 'add-resource', label: 'Actividad o recurso' },
      { id: 'add-challenge', label: 'Desafío' },
    ]);
    expect(component.contentActionItems(true).map(item => item.id)).toEqual([
      'add-resource',
      'add-challenge',
      'add-subsection',
    ]);
  });

  it('offers view, settings, visibility and delete for each section', () => {
    const items = fixture.componentInstance.sectionActionItems(SECTION);

    expect(items.map(item => item.id)).toEqual(['view', 'settings', 'visibility', 'delete']);
    expect(items.find(item => item.id === 'visibility')?.label).toBe('Ocultar');
    expect(
      fixture.componentInstance.sectionActionItems({ ...SECTION, isVisible: false })[2].label,
    ).toBe('Mostrar');
  });

  it('disables the menu entries only of the section that is being modified', () => {
    fixture.componentRef.setInput('mutatingId', SECTION.id);
    const component = fixture.componentInstance;

    expect(component.sectionActionItems(SECTION).every(item => item.disabled)).toBe(true);
    expect(component.sectionActionItems(SUBSECTION).some(item => item.disabled)).toBe(false);
  });

  it('shows the access restrictions of the section and of its subsections', () => {
    fixture.componentRef.setInput('subsections', [SUBSECTION]);
    fixture.componentRef.setInput('restrictions', {
      [SECTION.id]: ['Bloqueada hasta el 01/11/2026.'],
      [SUBSECTION.id]: ['Bloqueada para quienes no pertenezcan al grupo 2W2.'],
    });
    fixture.detectChanges();

    const blocks = host().querySelectorAll('.section-restrictions');
    expect(blocks.length).toBe(2);
    expect(blocks[0].textContent).toContain('01/11/2026');
    expect(blocks[1].textContent).toContain('grupo 2W2');
  });

  it('shows no restriction block when the section has none', () => {
    fixture.detectChanges();

    expect(host().querySelector('.section-restrictions')).toBeNull();
  });

  it('labels the display style of the section', () => {
    const component = fixture.componentInstance;

    expect(component.displayStyleLabel('BANNER')).toBe('banner');
    expect(component.displayStyleLabel('COMPACT')).toBe('compacto');
    expect(component.displayStyleLabel('CARD')).toBe('tarjeta');
  });

  it('emits the picked entry together with the section it belongs to', () => {
    fixture.componentRef.setInput('canWrite', true);
    fixture.componentRef.setInput('subsections', [SUBSECTION]);
    fixture.detectChanges();
    const emitted: SectionCardAction[] = [];
    fixture.componentInstance.action.subscribe(event => emitted.push(event));
    const item: GenericMenuItem = { id: 'settings', label: 'Configuración' };

    const pick = (selector: string): void => {
      const menu = fixture.debugElement.query(By.css(selector));
      (menu.componentInstance as GenericDropdown).itemSelect.emit(item);
    };
    pick('.section-menu-slot generic-dropdown');
    pick('.subsection-header generic-dropdown');

    expect(emitted).toEqual([
      { section: SECTION, item },
      { section: SUBSECTION, item },
    ]);
  });

  it('renders nested subsections up to 5 levels with subsection add action', () => {
    const sub1: SectionResponse = {
      ...SECTION,
      id: 'sub-1',
      parentSectionId: SECTION.id,
      title: 'Nivel 1',
    };
    const sub2: SectionResponse = {
      ...SECTION,
      id: 'sub-2',
      parentSectionId: 'sub-1',
      title: 'Nivel 2',
    };
    const sub3: SectionResponse = {
      ...SECTION,
      id: 'sub-3',
      parentSectionId: 'sub-2',
      title: 'Nivel 3',
    };
    const sub4: SectionResponse = {
      ...SECTION,
      id: 'sub-4',
      parentSectionId: 'sub-3',
      title: 'Nivel 4',
    };
    const sub5: SectionResponse = {
      ...SECTION,
      id: 'sub-5',
      parentSectionId: 'sub-4',
      title: 'Nivel 5',
    };

    fixture.componentRef.setInput('canWrite', true);
    fixture.componentRef.setInput('allSections', [SECTION, sub1, sub2, sub3, sub4, sub5]);
    fixture.detectChanges();

    expect(text('.subsections')).toContain('Nivel 1');
    expect(text('.subsections')).toContain('Nivel 2');
    expect(text('.subsections')).toContain('Nivel 3');
    expect(text('.subsections')).toContain('Nivel 4');
    expect(text('.subsections')).toContain('Nivel 5');

    const component = fixture.componentInstance;
    expect(component.depthOf(SECTION)).toBe(1);
    expect(component.depthOf(sub1)).toBe(2);
    expect(component.depthOf(sub2)).toBe(3);
    expect(component.depthOf(sub3)).toBe(4);
    expect(component.depthOf(sub4)).toBe(5);
    expect(component.depthOf(sub5)).toBe(6);

    expect(component.canAddSubsection(SECTION)).toBe(true);
    expect(component.canAddSubsection(sub1)).toBe(true);
    expect(component.canAddSubsection(sub4)).toBe(true);
    expect(component.canAddSubsection(sub5)).toBe(false);

    const emitted: SectionCardAction[] = [];
    component.action.subscribe(e => emitted.push(e));
    component.addSubsection(sub1);
    expect(emitted).toEqual([{ section: sub1, item: { id: 'add-subsection', label: '' } }]);
  });
});
