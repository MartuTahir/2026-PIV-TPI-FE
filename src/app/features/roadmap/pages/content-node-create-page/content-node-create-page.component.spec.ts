import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { TPipe } from '../../../../core/i18n';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CourseContentService } from '../../../courses/data-access/course-content.service';
import { CatalogManageService } from '../../../marketplace/data-access/catalog-manage.service';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
<<<<<<< HEAD
=======
import { NodeDraftStorage } from '../../data-access/node-draft/node-draft.storage';
>>>>>>> origin/develop
import { ContentNodeCreatePageComponent } from './content-node-create-page.component';

const COHORT_ID = 'cohort-1';
const UNIT_ID = 'unit-1';
const RETURN_URL = `/courses/${COHORT_ID}/general/sections/sec-1`;

describe('ContentNodeCreatePageComponent', () => {
  let fixture: ComponentFixture<ContentNodeCreatePageComponent>;
  let navigateByUrl: ReturnType<typeof vi.fn>;
  const addActivityAfterPrevious = vi.fn();
  const addActivityAt = vi.fn();
  const deleteContent = vi.fn();
  const ensureOpen = vi.fn();
  const syncSections = vi.fn();
<<<<<<< HEAD
=======
  const saveNodeEdit = vi.fn();
>>>>>>> origin/develop

  const store = {
    roadmapStatus: signal('ready'),
    sections: signal<unknown[]>([]),
    sectionSync: signal({ status: 'idle' }),
    syncSections,
    connections: signal([]),
    courseCohortId: signal(COHORT_ID),
<<<<<<< HEAD
    sectionById: (id: string): { id: string; name: string } | undefined =>
      id === UNIT_ID ? { id, name: 'Unidad 1' } : undefined,
=======
    sectionById: (id: string): { id: string; name: string; activities: never[] } | undefined =>
      id === UNIT_ID ? { id, name: 'Unidad 1', activities: [] } : undefined,
>>>>>>> origin/develop
    materialChoicesOf: (): { status: string; materials: never[] } => ({
      status: 'unmatched',
      materials: [],
    }),
    loadMaterials: vi.fn(),
    ensureOpen,
    addActivityAfterPrevious,
    addActivityAt,
<<<<<<< HEAD
=======
    saveNodeEdit,
    requirersOf: () => [],
    failureMessage: (_error: unknown, fallback: string): string => fallback,
>>>>>>> origin/develop
  };

  beforeEach(async () => {
    addActivityAfterPrevious.mockReset();
    addActivityAt.mockReset();
<<<<<<< HEAD
=======
    saveNodeEdit.mockReset();
>>>>>>> origin/develop
    ensureOpen.mockReset();
    syncSections.mockReset();
    store.sections.set([]);
    deleteContent.mockReset();
    deleteContent.mockReturnValue(of(undefined));
    store.loadMaterials.mockReset();
    // The hosted editor is the one the side panel already tests: here only the page is under test.
    TestBed.overrideComponent(ContentNodeCreatePageComponent, {
      set: { imports: [TPipe], schemas: [NO_ERRORS_SCHEMA] },
    });
    await TestBed.configureTestingModule({
      imports: [ContentNodeCreatePageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: RoadmapStore, useValue: store },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal(null), canWrite: signal(true) },
        },
        { provide: AuthService, useValue: { currentUser: signal({ id: 'teacher-1' }) } },
        { provide: CourseContentService, useValue: { deleteContent } },
        { provide: TokenStoreService, useValue: { isAdmin: signal(false) } },
        {
          provide: CatalogManageService,
          useValue: {
            catalogResource: (): unknown => ({ error: signal(undefined), value: signal([]) }),
          },
        },
      ],
    }).compileComponents();
    navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    fixture = TestBed.createComponent(ContentNodeCreatePageComponent);
    fixture.componentRef.setInput('cohortId', COHORT_ID);
    fixture.componentRef.setInput('sectionId', 'sec-1');
    fixture.componentRef.setInput('nodeUnitId', UNIT_ID);
    fixture.componentRef.setInput('returnUrl', RETURN_URL);
    fixture.detectChanges();
  });

<<<<<<< HEAD
=======
  it('loads an existing node, opens the editor in edit mode and returns with its selection', () => {
    const node = {
      id: 'node-1',
      name: 'Contenido',
      type: 'theory',
      isMandatory: true,
      positionX: 0,
      positionY: 0,
    };
    store.sections.set([{ id: UNIT_ID, name: 'Unidad 1', activities: [node], subsections: [] }]);
    fixture.componentRef.setInput('nodeId', node.id);
    fixture.detectChanges();
    expect(fixture.componentInstance.node()).toEqual(node);
    const editor = (fixture.nativeElement as HTMLElement).querySelector<
      HTMLElement & { isNew: boolean }
    >('app-entity-editor-dialog')!;
    expect(editor.isNew).toBe(false);
    saveNodeEdit.mockImplementation(
      (_unit: unknown, _current: unknown, _dto: unknown, _changes: unknown, onOk: () => void) =>
        onOk(),
    );
    fixture.componentInstance.onSave({ title: 'Actualizado', description: '', nodeType: 'theory' });
    expect(saveNodeEdit).toHaveBeenCalledWith(
      UNIT_ID,
      node,
      expect.objectContaining({ name: 'Actualizado' }),
      expect.anything(),
      expect.any(Function),
      expect.any(Function),
      { inlineError: true },
    );
    expect(navigateByUrl).toHaveBeenCalledWith(expect.stringContaining('select=node-1'));
  });

  it('keeps the edited reading open and reports a save failure', () => {
    const node = {
      id: 'node-1',
      name: 'Contenido',
      type: 'theory',
      isMandatory: true,
      positionX: 0,
      positionY: 0,
    };
    store.sections.set([{ id: UNIT_ID, name: 'Unidad 1', activities: [node], subsections: [] }]);
    fixture.componentRef.setInput('nodeId', node.id);
    fixture.detectChanges();
    saveNodeEdit.mockImplementation(
      (
        _unit: unknown,
        _node: unknown,
        _dto: unknown,
        _changes: unknown,
        _ok: unknown,
        fail: (error: unknown) => void,
      ) => fail(new Error('rejected')),
    );
    fixture.componentInstance.onSave({ title: 'Actualizado', description: '', nodeType: 'theory' });
    expect(fixture.componentInstance.saveError()).not.toBe('');
    expect(fixture.componentInstance.saving()).toBe(false);
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('resumes the saved resource draft once when returning to its unit', () => {
    const drafts = TestBed.inject(NodeDraftStorage);
    drafts.save({
      unitId: UNIT_ID,
      courseSectionId: 'sec-1',
      intent: 'resource',
      knownIds: [],
      savedAt: Date.now(),
      form: {
        title: 'Borrador',
        description: 'Texto',
        url: '',
        isMandatory: true,
        heading: 'Content',
        nodeType: 'theory',
      },
    });
    fixture.componentRef.setInput('resumeNodeDraft', '1');
    fixture.detectChanges();
    expect(fixture.componentInstance.draft()?.form.title).toBe('Borrador');
    expect(drafts.peek(UNIT_ID)).toBeNull();
  });

>>>>>>> origin/develop
  it('opens the course roadmap and reads the files of the unit on its own store', () => {
    expect(ensureOpen).toHaveBeenCalledWith(COHORT_ID);
    expect(store.loadMaterials).toHaveBeenCalled();
  });

  it('finds the unit of the Courses section when its own store does not have the id it was sent with', () => {
    store.sections.set([
      {
        id: 'unit-new',
        name: 'Subsección nueva',
        courseSectionId: 'sec-1',
        order: 1,
        activities: [],
        subsections: [],
      },
    ]);
    fixture.componentRef.setInput('nodeUnitId', 'unknown-unit');
    fixture.detectChanges();

    expect(fixture.componentInstance.unit()?.id).toBe('unit-new');
    expect(fixture.componentInstance.unitMissing()).toBe(false);
    expect(syncSections).not.toHaveBeenCalled();
  });

  it('syncs Courses once when the unit is nowhere, before giving up', () => {
    fixture.componentRef.setInput('nodeUnitId', 'unknown-unit');
    fixture.detectChanges();

    expect(syncSections).toHaveBeenCalledTimes(1);
    expect(syncSections).toHaveBeenCalledWith({ quiet: true });
  });

  it('goes back to the course page it came from', () => {
    expect(fixture.componentInstance.exitUrl()).toBe(RETURN_URL);
    expect(TestBed.inject(Router).serializeUrl(fixture.componentInstance.backLink())).toBe(
      RETURN_URL,
    );
  });

  it('publishes the files in the Courses section of the route', () => {
    expect(fixture.componentInstance.courseSectionId()).toBe('sec-1');
  });

  it('creates the reading at the end of the unit and returns to the course', () => {
    addActivityAfterPrevious.mockImplementation((_unit: string, _dto: unknown, done: () => void) =>
      done(),
    );

    fixture.componentInstance.onSave({
      title: 'Apunte de listas',
      description: '',
      nodeType: 'theory',
      isMandatory: true,
    });

    expect(addActivityAfterPrevious).toHaveBeenCalledTimes(1);
    expect(addActivityAfterPrevious.mock.calls[0]?.[0]).toBe(UNIT_ID);
    expect(addActivityAfterPrevious.mock.calls[0]?.[1]).toMatchObject({
      name: 'Apunte de listas',
      type: 'theory',
    });
    expect(navigateByUrl).toHaveBeenCalledWith(RETURN_URL);
    expect(fixture.componentInstance.saving()).toBe(false);
  });

  it('saves the rule at the end of the unit when the teacher set one', () => {
    fixture.componentInstance.onSave({
      title: 'Lectura con reglas',
      description: '',
      nodeType: 'theory',
      isMandatory: true,
      ruleIds: ['node-a'],
      ruleMode: 'AND',
    });

    expect(addActivityAfterPrevious).not.toHaveBeenCalled();
    expect(addActivityAt).toHaveBeenCalledTimes(1);
    expect(addActivityAt.mock.calls[0]?.[0]).toBe(UNIT_ID);
    expect(addActivityAt.mock.calls[0]?.[2]).toBe('__end');
    expect(addActivityAt.mock.calls[0]?.[5]).toMatchObject({ op: 'AND' });
  });

  it('keeps the page when the save fails, ready to try again', () => {
    addActivityAfterPrevious.mockImplementation(
      (_unit: string, _dto: unknown, _done: () => void, failed: () => void) => failed(),
    );

    fixture.componentInstance.onSave({
      title: 'Apunte',
      description: '',
      nodeType: 'theory',
      isMandatory: true,
    });

    expect(navigateByUrl).not.toHaveBeenCalled();
    expect(fixture.componentInstance.saving()).toBe(false);
  });

  it('does not create a reading without a title', () => {
    fixture.componentInstance.onSave({
      title: '   ',
      description: '',
      nodeType: 'theory',
      isMandatory: true,
    });

    expect(addActivityAfterPrevious).not.toHaveBeenCalled();
    expect(addActivityAt).not.toHaveBeenCalled();
  });

  it('can be left right away when nothing was typed', () => {
    expect(fixture.componentInstance.canLeave('/courses')).toBe(true);
    expect(fixture.componentInstance.pendingNavigation()).toBeNull();
  });

  describe('leaving with resources published from the page', () => {
    function holdResources(resources: { id: string; title: string }[]): void {
      // The hosted editor is not rendered here: stand in for what the page reads from it.
      const fakeEditor = {
        publishedResources: (): { id: string; title: string }[] => resources,
        formDirty: (): boolean => false,
      };
      (fixture.componentInstance as unknown as { editor: () => unknown }).editor = (): unknown =>
        fakeEditor;
    }

    it('asks before leaving instead of leaving the resources loose', () => {
      holdResources([{ id: 'r1', title: 'Apunte.pdf' }]);

      fixture.componentInstance.cancel();

      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(fixture.componentInstance.pendingNavigation()).toEqual({ url: RETURN_URL });
      expect(fixture.componentInstance.sessionResourceNames()).toBe('Apunte.pdf');
    });

    it('holds the route guard while a resource is published and no node is saved', () => {
      holdResources([{ id: 'r1', title: 'Apunte.pdf' }]);

      expect(fixture.componentInstance.canLeave('/courses')).toBe(false);
      expect(fixture.componentInstance.pendingNavigation()).toEqual({ url: '/courses' });
    });

    it('does not let the teacher leave with the resources loose', () => {
      holdResources([{ id: 'r1', title: 'Apunte.pdf' }]);
      fixture.componentInstance.cancel();

      fixture.componentInstance.confirmLeave();

      expect(deleteContent).not.toHaveBeenCalled();
      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(fixture.componentInstance.pendingNavigation()).not.toBeNull();
    });

    it('deletes every resource published from the page and then leaves', () => {
      holdResources([
        { id: 'r1', title: 'Apunte.pdf' },
        { id: 'r2', title: 'Enlace' },
      ]);
      fixture.componentInstance.cancel();

      fixture.componentInstance.removeResourcesAndLeave();

      expect(deleteContent).toHaveBeenCalledWith('r1', { quiet: true });
      expect(deleteContent).toHaveBeenCalledWith('r2', { quiet: true });
      expect(navigateByUrl).toHaveBeenCalledWith(RETURN_URL);
      expect(fixture.componentInstance.removingResources()).toBe(false);
    });

    it('stays when a resource cannot be deleted, and says so', () => {
      holdResources([{ id: 'r1', title: 'Apunte.pdf' }]);
      deleteContent.mockReturnValue(throwError(() => new Error('boom')));
      fixture.componentInstance.cancel();

      fixture.componentInstance.removeResourcesAndLeave();

      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(fixture.componentInstance.removalFailed()).toBe(true);
      expect(fixture.componentInstance.pendingNavigation()).not.toBeNull();
    });

    it('leaves right away when nothing was published', () => {
      holdResources([]);

      fixture.componentInstance.cancel();

      expect(navigateByUrl).toHaveBeenCalledWith(RETURN_URL);
    });
  });
});
