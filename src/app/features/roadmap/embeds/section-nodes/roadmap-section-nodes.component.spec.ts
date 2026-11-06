import { Location } from '@angular/common';
import { Component, TemplateRef, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { DECORATIVE_ICON_NAMES } from '@2026-p4-fe/ui';
import { Observable, Subject, map, of, switchMap, throwError } from 'rxjs';
import { type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n, spanishI18n } from '../../../../core/i18n/i18n-testing';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { meWithRole } from '../../../../testing/me-with-role.testing';
import { RequestOptions } from '../../../../core/http';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import type { ChallengeLookup } from '../../../challenges/types/challenge-response';
import type {
  CourseContent,
  CourseContentDraft,
} from '../../../courses/data-access/course-content.models';
import { CourseContentService } from '../../../courses/data-access/course-content.service';
import type { ChallengePoolCatalog } from '../../data-access/challenge-pool/challenge-pool.models';
import { SaveFeedbackService } from '../../data-access/feedback/save-feedback.service';
import {
  type NodeWizardDraft,
  NodeDraftStorage,
} from '../../data-access/node-draft/node-draft.storage';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import {
  ITEM_EFFECTS,
  type Activity,
  type EditableActivity,
  type NodeType,
  type Section,
} from '../../data-access/roadmap/roadmap.models';
import { isEditableActivity } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { EntityEditorDialogComponent } from '../../ui/entity-editor-dialog/entity-editor-dialog.component';
import { NODE_TYPE_LABEL } from '../../ui/labels';
import { NodeCreationWizardComponent } from '../../ui/node-creation-wizard/node-creation-wizard.component';
import { provideRoadmapEditorTesting } from '../roadmap-editor.testing';
import { RoadmapUnitSettingsComponent } from '../unit-settings/roadmap-unit-settings.component';
import { RoadmapSectionNodesComponent } from './roadmap-section-nodes.component';
import type { SectionResource } from './section-resource';

describe('RoadmapSectionNodesComponent (roadmap nodes of a Courses section)', () => {
  type Fixture = ComponentFixture<RoadmapSectionNodesComponent>;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRoadmapEditorTesting(),
        {
          provide: ChallengesService,
          useValue: {
            getChallengePreview: (): Observable<{ retries: number }> => of({ retries: 2 }),
            getOwnChallenges: (): Observable<{ content: never[] }> => of({ content: [] }),
            // The lookup of the real service on the list page; the tests spy on getOwnChallenges.
            findChallenge(
              this: Pick<ChallengesService, 'getOwnChallenges'>,
              id: string,
              options?: RequestOptions,
            ): Observable<ChallengeLookup | undefined> {
              return this.getOwnChallenges({ size: 100 }, options).pipe(
                map(page => page.content.find(item => item.id === id)),
              );
            },
          },
        },
      ],
    });
    // The page around the sections opens the cohort and reads its materials.
    store().open(COURSE_SEED_ID);
    store().loadMaterials();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  function store(): RoadmapStore {
    return TestBed.inject(RoadmapStore);
  }

  /** Mounts the nodes of the Courses section with this title. */
  function mount(sectionTitle: string): Fixture {
    const fixture = TestBed.createComponent(RoadmapSectionNodesComponent);
    fixture.componentRef.setInput('sectionTitle', sectionTitle);
    fixture.detectChanges();
    return fixture;
  }

  /** Opens the challenge picker of the node dialog: the list lives behind «Cambiar desafío». */
  function openChallengePicker(): void {
    const i18n = spanishI18n();
    const labels = [
      i18n.t('entityEditor.challengePicker.change'),
      i18n.t('entityEditor.challengePicker.pickChallenge'),
    ];
    const hosts = document.querySelectorAll('.roadmap-node-dialogs');
    const host = hosts[hosts.length - 1];
    const trigger = Array.from(host?.querySelectorAll<HTMLElement>('generic-button') ?? []).find(
      button => labels.some(label => (button.textContent ?? '').includes(label)),
    );
    trigger?.click();
  }

  function buttonLabels(): string[] {
    const hosts = document.querySelectorAll('.roadmap-node-dialogs');
    const host = hosts[hosts.length - 1];
    return Array.from(host?.querySelectorAll<HTMLElement>('generic-button') ?? []).map(
      button => button.textContent ?? '',
    );
  }

  function asProfessor(): void {
    TestBed.inject(TokenStoreService).setFromMe(meWithRole('PROFESSOR'));
  }

  /**
   * Opens the node dialog on a new challenge of the mounted unit. «Añadir → Desafío» now goes to
   * its own page, so the dialog for a new challenge node is opened directly.
   */
  function openNewChallenge(fixture: Fixture): void {
    const unit = fixture.componentInstance.unit();
    if (!unit) throw new Error('the section is not a unit');
    fixture.componentInstance.newNode(
      unit.id,
      'theoretical-challenge',
      'roadmapNodes.newChallengeHeading',
    );
  }

  /** First unit of the seed that matches, with its nodes mounted. */
  function unitWhere(match: (section: Section) => boolean): { fixture: Fixture; section: Section } {
    const section = store().sections().find(match);
    if (!section) throw new Error('the seed has no unit to test against');
    return { fixture: mount(section.name), section };
  }

  function firstNodeWhere(match: (activity: EditableActivity) => boolean): {
    fixture: Fixture;
    section: Section;
    node: EditableActivity;
  } {
    const { fixture, section } = unitWhere(s =>
      s.activities.some(activity => isEditableActivity(activity) && match(activity)),
    );
    const node = section.activities.filter(isEditableActivity).find(match);
    if (!node) throw new Error('the seed has no node to test against');
    return { fixture, section, node };
  }

  /** A node row of the list, for a node the store returned (it only ever lists editable nodes). */
  function nodeRow(node: Activity): { kind: 'node'; node: EditableActivity } {
    if (!isEditableActivity(node)) throw new Error('the node is not editable');
    return { kind: 'node', node };
  }

  function text(fixture: Fixture): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  /**
   * What the section header says about the same unit: its biome slot (with the hidden badge) and
   * its unit rule, which the header shows as text when locked and as a tooltip when open.
   */
  function headerText(fixture: Fixture): string {
    const header = TestBed.createComponent(RoadmapUnitSettingsComponent);
    header.componentRef.setInput('sectionTitle', fixture.componentInstance.sectionTitle());
    header.componentRef.setInput('canWrite', true);
    header.detectChanges();
    const shown = (header.nativeElement as HTMLElement).textContent ?? '';
    return `${shown} ${header.componentInstance.unitRuleText()}`;
  }

  function nodeIds(sectionId: string): string[] {
    return (
      store()
        .sectionById(sectionId)
        ?.activities.map(a => a.id) ?? []
    );
  }

  function buttonByText(fixture: Fixture, label: string): HTMLElement {
    const button = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button'),
    ).find(b => b.textContent?.includes(label));
    if (!button) throw new Error(`no "${label}" button to click`);
    return button;
  }

  it('lists the nodes of the unit named after the section, ignoring case', () => {
    const section = store().sections()[0];
    const fixture = mount(section.name.toUpperCase());

    expect(text(fixture)).toContain('Nodos');
    for (const node of section.activities) expect(text(fixture)).toContain(node.name);
    expect(fixture.componentInstance.unit()?.id).toBe(section.id);
  });

  describe('type of each node, under its name', () => {
    function typeTexts(fixture: Fixture): string[] {
      return Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('li .node-type'),
        el => el.textContent?.trim() ?? '',
      );
    }

    it('writes the type of every node of the unit, in its order', () => {
      const { fixture, section } = unitWhere(s => s.activities.length > 1);

      expect(typeTexts(fixture)).toEqual(
        section.activities
          .filter(isEditableActivity)
          .map(node => spanishI18n().t(NODE_TYPE_LABEL[node.type])),
      );
    });

    it('puts the type right after the name, apart from it', () => {
      const { fixture, node } = firstNodeWhere(() => true);
      const copy = (fixture.nativeElement as HTMLElement).querySelector('li .node-copy');
      const type = copy?.querySelector('.node-type');

      expect(type?.previousElementSibling?.textContent).toContain(node.name);
      expect(type?.textContent).not.toContain(node.name);
    });

    it('adds the recovery profile to the type of a recovery node', () => {
      const { fixture, section, node } = firstNodeWhere(
        activity => activity.type === 'practical-challenge',
      );
      const component = fixture.componentInstance;
      component.editNode(section.id, node);

      component.onSave({
        title: node.name,
        description: node.description ?? '',
        nodeType: node.type,
        livesPolicy: 'RECOVERY',
      });
      fixture.detectChanges();

      expect(typeTexts(fixture)).toContain('Desafío práctico - Recuperación de vida');
    });

    it('names a challenge node by its kind of challenge', () => {
      const { fixture } = firstNodeWhere(a => a.type === 'practical-challenge');

      expect(typeTexts(fixture)).toContain('Desafío práctico');
    });

    it('shows the type of a node created in the unit as soon as it is saved', () => {
      const { fixture } = unitWhere(() => true);
      const component = fixture.componentInstance;

      openNewChallenge(fixture);
      component.onSave({ title: 'Parcial', description: '', nodeType: 'boss' });
      fixture.detectChanges();

      expect(typeTexts(fixture).at(-1)).toBe('Examen final');
    });

    it('writes no type for a resource of the section that is not a node yet', () => {
      const section = store().sections()[0];
      const fixture = TestBed.createComponent(RoadmapSectionNodesComponent);
      fixture.componentRef.setInput('sectionTitle', section.name);
      fixture.componentRef.setInput('resources', [
        {
          id: 'content-file-1',
          title: 'Apunte suelto',
          kind: 'FILE',
          icon: 'pdf',
          detail: 'Archivo · 240 KB',
          url: null,
        },
      ] satisfies SectionResource[]);
      fixture.detectChanges();
      const row = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('li')).find(
        li => li.textContent?.includes('Apunte suelto'),
      );

      expect(row).toBeDefined();
      expect(row?.querySelector('.node-type')).toBeNull();
      expect(typeTexts(fixture)).toHaveLength(section.activities.length);
    });
  });

  it('says the section is not a unit yet when the roadmap has no unit with its name', () => {
    const fixture = mount('Sección nueva que todavía no se sincronizó');

    expect(fixture.componentInstance.unit()).toBeUndefined();
    expect(text(fixture)).toContain('todavía no es una unidad del roadmap');
    expect(() => buttonByText(fixture, 'Asistente')).toThrow();
  });

  it('has no sync button and no way to edit the section itself', () => {
    const { fixture } = unitWhere(() => true);

    expect(text(fixture)).not.toContain('Sincronizar');
    for (const action of ['addSection', 'editSection', 'moveSection', 'removeSection']) {
      expect(action in fixture.componentInstance).toBe(false);
    }
  });

  it('creates a node of the chosen type in the unit', () => {
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;

    openNewChallenge(fixture);
    expect(component.editing()?.sectionId).toBe(section.id);
    component.onSave({ title: 'Parcial', description: '', nodeType: 'boss' });
    fixture.detectChanges();

    const node = store().sectionById(section.id)?.activities.at(-1);
    expect(node?.name).toBe('Parcial');
    expect(node?.type).toBe('boss');
    expect(component.detailsOf(nodeRow(node!))).toContain('Examen final');
    expect(component.editing()).toBeNull();
  });

  it('never opens the editor on a unit boundary (HU-64)', () => {
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;

    component.editNode(section.id, {
      id: 'start-1',
      name: 'Bienvenidos',
      boundary: 'start',
      isMandatory: true,
      allowedRetries: 0,
      positionX: 0,
      positionY: 0,
    });

    expect(component.editing()).toBeNull();
  });

  it('tells the teacher the course is still loading instead of doing nothing', () => {
    const { fixture } = unitWhere(() => true);
    const component = fixture.componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const errorToast = vi.spyOn(TestBed.inject(SaveFeedbackService), 'error');
    vi.spyOn(store(), 'courseCohortId').mockReturnValue(null);

    component.addChallenge();

    expect(navigate).not.toHaveBeenCalled();
    expect(errorToast).toHaveBeenCalledWith(expect.stringContaining('cargando'));
  });

  it('takes «Añadir contenido → Desafío» to the challenge page of the unit, with the way back', () => {
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    expect(() => buttonByText(fixture, '+ Nodo')).toThrow();
    // The assistant button moved out of the units (sections workspace of the course).
    expect(() => buttonByText(fixture, 'Asistente')).toThrow();

    component.addChallenge();

    expect(component.editing()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(
      ['/courses', store().courseCohortId(), 'general', 'challenge', 'new'],
      {
        queryParams: { nodeUnitId: section.id, returnUrl: `${router.url}#section-${section.id}` },
      },
    );
  });

  it('comes back to the section the teacher was in, not to the top of the course', () => {
    const { fixture } = unitWhere(() => true);
    fixture.componentRef.setInput('courseSectionId', 'course-section-1');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.addContent();

    expect(navigate.mock.calls[0]?.[1]?.queryParams?.['returnUrl']).toMatch(
      /#section-course-section-1$/,
    );
  });

  it('names the Courses section in the challenge page when the unit has one', () => {
    const { fixture } = unitWhere(() => true);
    fixture.componentRef.setInput('courseSectionId', 'course-section-1');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.addChallenge();

    expect(navigate.mock.calls[0]?.[0]).toEqual([
      '/courses',
      store().courseCohortId(),
      'general',
      'sections',
      'course-section-1',
      'challenge',
      'new',
    ]);
  });

  it('shows its dialogs at the end of the body, out of the section card, and removes them on close', () => {
    const { fixture } = unitWhere(() => true);
    const host = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance;

    openNewChallenge(fixture);
    fixture.detectChanges();

    const dialog = document.querySelector('app-entity-editor-dialog');
    expect(dialog).not.toBeNull();
    expect(host.contains(dialog)).toBe(false);
    expect(dialog?.closest('.roadmap-node-dialogs')?.parentElement).toBe(document.body);

    component.cancelEditing();
    fixture.detectChanges();

    expect(document.querySelector('app-entity-editor-dialog')).toBeNull();

    fixture.destroy();

    expect(document.querySelector('.roadmap-node-dialogs')).toBeNull();
    expect(document.body.isConnected).toBe(true);
  });

  /**
   * Holds the Courses sync in flight until `settle`, which brings the unit named `unitName` the way
   * the sync would (or none).
   */
  function holdSync(): {
    sync: MockInstance<RoadmapStore['syncSections']>;
    settle: (unitName?: string) => void;
  } {
    const state = (store() as unknown as { _sectionSync: { set: (s: unknown) => void } })
      ._sectionSync;
    const sync = vi
      .spyOn(store(), 'syncSections')
      .mockImplementation(() => state.set({ status: 'syncing' }));
    const settle = (unitName?: string): void => {
      if (unitName) store().addSection({ name: unitName, biome: 'Forest', xpThreshold: 0 });
      state.set({ status: 'idle' });
    };
    return { sync, settle };
  }

  it('opens the challenge page on «Desafío» once the sync brings the unit', () => {
    const fixture = mount('Sección nueva que todavía no se sincronizó');
    const { sync, settle } = holdSync();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.addChallenge();
    fixture.componentInstance.addChallenge();
    expect(sync).toHaveBeenCalledTimes(1);
    expect(sync).toHaveBeenCalledWith({ quiet: true });
    expect(navigate).not.toHaveBeenCalled();

    settle('Sección nueva que todavía no se sincronizó');
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0]?.[1]?.queryParams).toMatchObject({
      nodeUnitId: fixture.componentInstance.unit()?.id,
    });
  });

  it('synchronizes a missing section before opening the content page', () => {
    const fixture = mount('Otra sección no sincronizada');
    const { settle } = holdSync();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(fixture.componentInstance.addContent()).toBe(true);
    expect(fixture.componentInstance.editing()).toBeNull();
    expect(navigate).not.toHaveBeenCalled();

    settle('Otra sección no sincronizada');
    fixture.detectChanges();

    expect(fixture.componentInstance.editing()).toBeNull();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0]?.[0]).toEqual([
      '/courses',
      store().courseCohortId(),
      'general',
      'content',
      'new',
    ]);
    expect(navigate.mock.calls[0]?.[1]?.queryParams).toMatchObject({
      nodeUnitId: fixture.componentInstance.unit()?.id,
    });
  });

  it('names the Courses section in the content page when the unit has one', () => {
    const { fixture } = unitWhere(() => true);
    fixture.componentRef.setInput('courseSectionId', 'course-section-1');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(fixture.componentInstance.addContent()).toBe(true);

    expect(fixture.componentInstance.editing()).toBeNull();
    expect(navigate.mock.calls[0]?.[0]).toEqual([
      '/courses',
      store().courseCohortId(),
      'general',
      'sections',
      'course-section-1',
      'content',
      'new',
    ]);
  });

  it('leaves the biome to the section header (app-roadmap-unit-settings)', () => {
    const { fixture } = unitWhere(() => true);

    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Bioma de la unidad');
  });

  it('keeps the dialog open when a new node has no name', () => {
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    const before = section.activities.length;

    component.newNode(section.id);
    component.onSave({ title: '  ', description: '' });

    expect(component.editing()).not.toBeNull();
    expect(store().sectionById(section.id)?.activities.length).toBe(before);
  });

  it('edits a node keeping what the dialog does not show', () => {
    const { fixture, section, node } = firstNodeWhere(a => a.type === 'practical-challenge');
    const component = fixture.componentInstance;

    component.editNode(section.id, node);
    component.onSave({
      title: 'Nuevo nombre',
      description: 'Otra',
      nodeType: node.type,
      allowedRetries: node.allowedRetries ?? null,
      timeLimitMinutes: node.timeLimitMinutes ?? null,
    });

    const saved = store()
      .sectionById(section.id)
      ?.activities.find(a => a.id === node.id);
    expect(saved?.name).toBe('Nuevo nombre');
    expect(saved?.description).toBe('Otra');
    expect(saved?.isMandatory).toBe(node.isMandatory);
    // The dialog keeps the challenge's attempts override when it is not changed.
    expect(saved?.allowedRetries).toBe(node.allowedRetries);
  });

  it('saves the configuration tab of an existing node as overrides of that node', () => {
    const { fixture, section, node } = firstNodeWhere(a => a.type === 'practical-challenge');
    const component = fixture.componentInstance;

    component.editNode(section.id, node);
    component.onSave({
      title: node.name,
      description: node.description ?? '',
      nodeType: node.type,
      allowedRetries: 3,
      timeLimitMinutes: 45,
      difficulty: 'hard',
      livesPolicy: 'STANDARD',
      availableFrom: '2026-11-10T10:00:00.000Z',
      availableUntil: '2026-11-20T10:00:00.000Z',
      allowedItemEffects: ['ABSORB_FAILURE'],
      usesAi: false,
      aiRoles: ['TUTOR'],
    });

    const saved = store()
      .sectionById(section.id)
      ?.activities.find(a => a.id === node.id);
    expect(saved?.allowedRetries).toBe(3);
    expect(saved?.timeLimitMinutes).toBe(45);
    expect(saved?.difficulty).toBe('hard');
    expect(saved?.availableFrom).toBe('2026-11-10T10:00:00.000Z');
    expect(saved?.availableUntil).toBe('2026-11-20T10:00:00.000Z');
    expect(saved?.allowedItemEffects).toEqual(['ABSORB_FAILURE']);
    expect(saved?.usesAi).toBe(false);
    expect(saved?.aiRoles).toEqual(['TUTOR']);
  });

  it('changes mandatory reading of a content node from the dialog (HU-11, T-11.4)', () => {
    const { fixture, section, node } = firstNodeWhere(a => a.type === 'theory');
    const component = fixture.componentInstance;

    component.editNode(section.id, node);
    expect(component.editing()?.isMandatory).toBe(node.isMandatory);
    component.onSave({
      title: node.name,
      description: node.description ?? '',
      nodeType: node.type,
      isMandatory: !node.isMandatory,
    });

    const saved = store()
      .sectionById(section.id)
      ?.activities.find(a => a.id === node.id);
    expect(saved?.isMandatory).toBe(!node.isMandatory);
  });

  it('lists an optional node in the same list as the mandatory ones', () => {
    const section = store().sections()[0];
    const fixture = mount(section.name);
    const component = fixture.componentInstance;
    const before = component.rows().filter(row => row.kind === 'node').length;

    component.newNode(section.id, 'theory', 'roadmapNodes.newContentHeading');
    component.onSave({
      title: 'Lectura opcional',
      description: '',
      nodeType: 'theory',
      isMandatory: false,
    });

    const rows = component.rows();
    const saved = store().sectionById(section.id)?.activities.at(-1);
    expect(saved?.isMandatory).toBe(false);
    expect(rows.filter(row => row.kind === 'node')).toHaveLength(before + 1);
    expect(rows.some(row => row.kind === 'node' && row.node.id === saved?.id)).toBe(true);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Lectura opcional');
  });

  it('shows two small arrows per node right before its ⋮ menu, disabled at the ends of the unit', () => {
    const { fixture, section } = unitWhere(s => s.activities.length >= 2);
    const root = fixture.nativeElement as HTMLElement;
    const first = section.activities[0];
    const last = section.activities[section.activities.length - 1];
    const ups = root.querySelectorAll<HTMLButtonElement>('li .move-up button');
    const downs = root.querySelectorAll<HTMLButtonElement>('li .move-down button');
    const actions = root.querySelector<HTMLElement>('li .node-actions');

    expect(actions?.lastElementChild?.classList).toContain('row-menu');
    expect(actions?.lastElementChild?.previousElementSibling?.classList).toContain('move-arrows');
    expect(ups[0].getAttribute('aria-label')).toBe(`Subir ${first.name}`);
    expect(ups[0].textContent?.trim()).toBe('');
    expect(ups[0].disabled).toBe(true);
    expect(downs[0].disabled).toBe(false);
    expect(downs[downs.length - 1].getAttribute('aria-label')).toBe(`Bajar ${last.name}`);
    expect(downs[downs.length - 1].disabled).toBe(true);
    const hint = root.querySelector('.drag-hint')?.textContent ?? '';
    expect(hint).toContain('flechas');
    expect(hint).toContain('Alt + ↑');
  });

  it('moves a node with its arrow, announces its place and keeps the focus on the arrow', async () => {
    // Three nodes or more: the first one moved down is not the last, so its ↓ stays enabled.
    const { fixture, section } = unitWhere(s => s.activities.length >= 3);
    const root = fixture.nativeElement as HTMLElement;
    const [first, second] = section.activities;
    const firstKey = root.querySelectorAll<HTMLElement>('li')[0].dataset['rowKey']!;

    root.querySelectorAll<HTMLButtonElement>('li .move-down button')[0].click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(nodeIds(section.id).slice(0, 2)).toEqual([second.id, first.id]);
    expect(root.querySelector('.move-status')?.textContent).toContain(
      `«${first.name}» quedó en la posición 2 de`,
    );
    const movedRow = root.querySelector<HTMLElement>(`li[data-row-key="${CSS.escape(firstKey)}"]`);
    expect(document.activeElement).toBe(movedRow?.querySelector('.move-down button'));
  });

  it('gives the focus to the row when its arrow takes the node to an end of the unit', async () => {
    const { fixture, section } = unitWhere(s => s.activities.length >= 3);
    const root = fixture.nativeElement as HTMLElement;
    const keyOf = (index: number): string =>
      root.querySelectorAll<HTMLElement>('li')[index].dataset['rowKey']!;
    const rowWithKey = (key: string): HTMLElement | null =>
      root.querySelector<HTMLElement>(`li[data-row-key="${CSS.escape(key)}"]`);
    const settle = async (): Promise<void> => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    // The second node goes up and becomes the first: its ↑ turns disabled.
    const secondKey = keyOf(1);
    root.querySelectorAll<HTMLButtonElement>('li .move-up button')[1].click();
    await settle();

    expect(nodeIds(section.id)[0]).toBe(section.activities[1].id);
    expect(
      rowWithKey(secondKey)?.querySelector<HTMLButtonElement>('.move-up button')?.disabled,
    ).toBe(true);
    expect(document.activeElement).toBe(rowWithKey(secondKey));

    // The one before last goes down and becomes the last: its ↓ turns disabled.
    const total = nodeIds(section.id).length;
    const beforeLastKey = keyOf(total - 2);
    root.querySelectorAll<HTMLButtonElement>('li .move-down button')[total - 2].click();
    await settle();

    expect(document.activeElement).toBe(rowWithKey(beforeLastKey));
  });

  it('keeps «Editar nodo» and «Eliminar» inside the ⋮ menu, named after the node', () => {
    const { fixture, section } = unitWhere(s => s.activities.length >= 2);
    const component = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const row = component.rows().find(r => r.kind === 'node')!;
    const menu = component.rowMenus().get(component.rowKey(row)) ?? [];

    expect(menu.map(item => item.label)).toEqual(['Editar nodo', 'Eliminar']);
    expect(menu.find(item => item.id === 'delete')?.danger).toBe(true);
    expect(root.querySelector('li .row-menu button')?.getAttribute('aria-label')).toBe(
      `Acciones del nodo ${section.activities[0].name}`,
    );
  });

  it('opens the editor from «Editar nodo» of the menu', () => {
    const { fixture, node } = firstNodeWhere(() => true);
    const component = fixture.componentInstance;
    const row = component.rows().find(r => r.kind === 'node' && r.node.id === node.id)!;

    component.onRowMenuPick({ id: 'edit', label: 'Editar nodo' }, row);

    expect(component.editing()).toMatchObject({ isNew: false });
  });

  it('lets the node row receive focus and move with its advertised shortcut', async () => {
    const { fixture, section } = unitWhere(s => s.activities.length >= 2);
    const root = fixture.nativeElement as HTMLElement;
    const [first, second] = section.activities;
    const firstRow = root.querySelectorAll<HTMLElement>('li')[0];

    expect(firstRow.tabIndex).toBe(0);
    expect(firstRow.getAttribute('aria-keyshortcuts')).toBe('Alt+ArrowUp Alt+ArrowDown');
    firstRow.focus();
    firstRow.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }),
    );
    fixture.detectChanges();
    await fixture.whenStable();

    expect(nodeIds(section.id).slice(0, 2)).toEqual([second.id, first.id]);
    expect(document.activeElement).toBe(firstRow);
  });

  it('restores focus immediately when moving a node up, before the save responds', async () => {
    const { fixture, section } = unitWhere(s => s.activities.length >= 3);
    const root = fixture.nativeElement as HTMLElement;
    const [first, second] = section.activities;
    const secondRow = root.querySelectorAll<HTMLElement>('li')[1];
    const request = new Subject<void>();
    vi.spyOn(TestBed.inject(RoadmapDataPort), 'reorderActivity').mockReturnValue(request);

    secondRow.focus();
    secondRow.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true }),
    );
    fixture.detectChanges();
    await fixture.whenStable();

    expect(nodeIds(section.id).slice(0, 2)).toEqual([second.id, first.id]);
    expect(document.activeElement).toBe(secondRow);

    request.next();
    request.complete();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(secondRow);
  });

  it('queues three consecutive shortcuts and keeps focus through each saved move', async () => {
    const { fixture, section } = unitWhere(s => s.activities.length >= 4);
    const root = fixture.nativeElement as HTMLElement;
    const movedNode = section.activities[3];
    const movedRow = root.querySelectorAll<HTMLElement>('li')[3];
    const requests = [
      new Subject<void>(),
      new Subject<void>(),
      new Subject<void>(),
      new Subject<void>(),
    ];
    let requestIndex = 0;
    const port = TestBed.inject(RoadmapDataPort);
    vi.spyOn(port, 'reorderActivity').mockImplementation(() => requests[requestIndex++]);

    movedRow.focus();
    movedRow.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true }),
    );
    movedRow.blur();
    for (let index = 0; index < 2; index++) {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true }),
      );
    }
    fixture.detectChanges();
    await fixture.whenStable();

    expect(requestIndex).toBe(1);
    expect(document.activeElement).toBe(movedRow);
    expect(nodeIds(section.id)).toEqual([
      movedNode.id,
      section.activities[0].id,
      section.activities[1].id,
      section.activities[2].id,
      ...section.activities.slice(4).map(node => node.id),
    ]);

    requests[0].next();
    requests[0].complete();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(requestIndex).toBe(2);
    expect(document.activeElement).toBe(movedRow);
    expect(nodeIds(section.id)).toEqual([
      movedNode.id,
      section.activities[0].id,
      section.activities[1].id,
      section.activities[2].id,
      ...section.activities.slice(4).map(node => node.id),
    ]);

    // The moved node is already at the top, so another up shortcut is ignored.
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true }),
    );
    expect(requestIndex).toBe(2);

    requests[1].next();
    requests[1].complete();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(requestIndex).toBe(3);
    expect(document.activeElement).toBe(movedRow);
    expect(nodeIds(section.id)).toEqual([
      movedNode.id,
      section.activities[0].id,
      section.activities[1].id,
      section.activities[2].id,
      ...section.activities.slice(4).map(node => node.id),
    ]);

    requests[2].next();
    requests[2].complete();
    fixture.detectChanges();
    await fixture.whenStable();

    // The network is idle now. If focus briefly fell to body after the second render, the next
    // shortcut still belongs to the same node and must not need a click or page reload.
    movedRow.blur();
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }),
    );
    expect(requestIndex).toBe(4);
    expect(nodeIds(section.id).slice(0, 2)).toEqual([section.activities[0].id, movedNode.id]);
    requests[3].next();
    requests[3].complete();
  });

  it('keeps all DOM rows and the chosen neighbor across five shortcuts and stale refreshes', async () => {
    const { fixture, section } = unitWhere(s => s.activities.length >= 4);
    const root = fixture.nativeElement as HTMLElement;
    const staleRoadmap = structuredClone(store().roadmap()!);
    const expectedOrder = section.activities.map(node => node.id);
    const movedId = expectedOrder[3];
    const rowsById = new Map(
      Array.from(root.querySelectorAll<HTMLElement>('li[data-row-key]')).map(element => [
        element.dataset['rowKey'],
        element,
      ]),
    );
    const movedRow = rowsById.get(movedId)!;
    const requests = Array.from({ length: 5 }, () => new Subject<void>());
    const port = TestBed.inject(RoadmapDataPort);
    let requestIndex = 0;
    const reorder = vi
      .spyOn(port, 'reorderActivity')
      .mockImplementation(() => requests[requestIndex++]);
    const read = vi.spyOn(port, 'getRoadmap');
    const expectRenderedOrder = (): void => {
      const elements = Array.from(root.querySelectorAll<HTMLElement>('li[data-row-key]'));
      expect(elements.map(element => element.dataset['rowKey'])).toEqual(expectedOrder);
      for (const element of elements) {
        expect(element).toBe(rowsById.get(element.dataset['rowKey']));
      }
      expect(document.activeElement).toBe(movedRow);
    };

    movedRow.focus();
    for (const [index, direction] of ['up', 'up', 'up', 'down', 'down'].entries()) {
      const oldRead = new Subject<typeof staleRoadmap>();
      read.mockReturnValueOnce(oldRead);
      store().reload();
      const from = expectedOrder.indexOf(movedId);
      const to = from + (direction === 'up' ? -1 : 1);
      const neighborId = expectedOrder[to];
      expectedOrder.splice(from, 1);
      expectedOrder.splice(to, 0, movedId);
      movedRow.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: direction === 'up' ? 'ArrowUp' : 'ArrowDown',
          altKey: true,
          bubbles: true,
        }),
      );
      fixture.detectChanges();
      await fixture.whenStable();
      expectRenderedOrder();
      expect(reorder).toHaveBeenLastCalledWith(
        COURSE_SEED_ID,
        section.id,
        movedId,
        neighborId,
        direction === 'up',
      );

      requests[index].next();
      requests[index].complete();
      fixture.detectChanges();
      await fixture.whenStable();
      expectRenderedOrder();

      // A read started before the movement is canceled, so its late response cannot undo
      // the visible order or change which neighbor the next shortcut will use.
      oldRead.next(staleRoadmap);
      oldRead.complete();
      fixture.detectChanges();
      await fixture.whenStable();
      expectRenderedOrder();
    }
  });

  it('honors a fresh server insertion and external order after a completed move', () => {
    const { fixture, section } = unitWhere(unit => unit.activities.length >= 2);
    const component = fixture.componentInstance;
    const [first, second] = component.rows().filter(row => row.kind === 'node');
    component.onRowDragStart({ preventDefault: () => undefined } as unknown as DragEvent, second);
    component.onRowDrop(section.id, first);
    fixture.detectChanges();

    const fresh = structuredClone(store().roadmap()!);
    const unit = fresh.sections.find(candidate => candidate.id === section.id)!;
    const inserted = { ...unit.activities[0], id: 'inserted-in-middle', sortOrder: 2 };
    unit.activities.splice(1, 0, inserted);
    const read = vi.spyOn(TestBed.inject(RoadmapDataPort), 'getRoadmap').mockReturnValue(of(fresh));
    store().reload();
    fixture.detectChanges();
    expect(
      component
        .rows()
        .slice(0, 3)
        .map(row => component.rowKey(row)),
    ).toEqual([second.node.id, inserted.id, first.node.id]);

    const external = structuredClone(fresh);
    const externalUnit = external.sections.find(candidate => candidate.id === section.id)!;
    externalUnit.activities.reverse();
    read.mockReturnValue(of(external));
    store().reload();
    fixture.detectChanges();
    expect(component.rows().map(row => component.rowKey(row))).toEqual(
      externalUnit.activities.map(node => node.id),
    );
  });

  it('recovers lost focus only for the last focused list when several sections are expanded', async () => {
    const sections = store()
      .sections()
      .filter(section => section.activities.length >= 2);
    const firstFixture = mount(sections[0].name);
    const secondFixture = mount(sections[1].name);
    const firstRow = (firstFixture.nativeElement as HTMLElement).querySelector<HTMLElement>('li')!;
    const secondRow = (secondFixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'li',
    )!;
    firstRow.focus();
    secondRow.focus();
    secondRow.blur();
    const reorder = vi.spyOn(TestBed.inject(RoadmapDataPort), 'reorderActivity');

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }),
    );
    firstFixture.detectChanges();
    secondFixture.detectChanges();
    await secondFixture.whenStable();

    expect(reorder).toHaveBeenCalledExactlyOnceWith(
      COURSE_SEED_ID,
      sections[1].id,
      sections[1].activities[0].id,
      sections[1].activities[1].id,
      false,
    );
    expect(document.activeElement).toBe(secondRow);
  });

  it('ignores arrows without Alt, and never moves past the ends of the unit', () => {
    const { fixture, section } = unitWhere(s => s.activities.length >= 2);
    const root = fixture.nativeElement as HTMLElement;
    const before = nodeIds(section.id);
    const rows = root.querySelectorAll<HTMLElement>('li');
    const press = (row: HTMLElement, key: string, altKey: boolean): void => {
      row.dispatchEvent(new KeyboardEvent('keydown', { key, altKey, bubbles: true }));
      fixture.detectChanges();
    };

    press(rows[0], 'ArrowDown', false);
    press(rows[0], 'ArrowUp', true);
    press(rows[section.activities.length - 1], 'ArrowDown', true);

    expect(nodeIds(section.id)).toEqual(before);
  });

  /** A unit with three editable nodes where the 2nd and 3rd require the 1st (or none, if asked). */
  function nodeWithDependents(withDependents: boolean): {
    fixture: Fixture;
    section: Section;
    node: EditableActivity;
    dependents: EditableActivity[];
  } {
    const { fixture, section } = unitWhere(
      s => s.activities.filter(isEditableActivity).length >= 3,
    );
    const [first, second, third] = section.activities.filter(isEditableActivity);
    if (withDependents) {
      store().saveRules(second.id, { mode: 'AND', prerequisiteIds: [first.id] });
      store().saveRules(third.id, { mode: 'AND', prerequisiteIds: [first.id] });
      fixture.detectChanges();
      return { fixture, section, node: first, dependents: [second, third] };
    }
    const free = section.activities
      .filter(isEditableActivity)
      .find(activity => fixture.componentInstance.dependentsOf(activity.id).length === 0);
    if (!free) throw new Error('the seed has no node without dependents');
    return { fixture, section, node: free, dependents: [] };
  }

  it('removes a node nothing depends on at once, from «Eliminar» of its menu', () => {
    const { fixture, section, node } = nodeWithDependents(false);
    const component = fixture.componentInstance;
    const row = component.rows().find(r => r.kind === 'node' && r.node.id === node.id)!;

    component.onRowMenuPick({ id: 'delete', label: 'Eliminar' }, row);
    fixture.detectChanges();

    expect(component.pendingRemoval()).toBeNull();
    expect(nodeIds(section.id)).not.toContain(node.id);
  });

  it('asks about a node other nodes require, names them and removes it with «Borrar igual»', () => {
    const { fixture, section, node, dependents } = nodeWithDependents(true);
    const component = fixture.componentInstance;
    // The dialogs are drawn in their own container at the end of the body, not inside the list.
    const root = document.body;

    component.removeRow({ kind: 'node', node });
    fixture.detectChanges();

    expect(nodeIds(section.id)).toContain(node.id);
    const dialog = root.querySelector('generic-modal');
    for (const dependent of dependents) expect(dialog?.textContent).toContain(dependent.name);
    const actions = Array.from(
      root.querySelectorAll<HTMLButtonElement>('generic-modal .modal-actions button'),
    );
    expect(actions.map(button => button.textContent?.trim())).toEqual([
      'Cancelar',
      'Borrar igual',
      'Editar dependientes',
    ]);

    // The real «Borrar igual» button of the dialog, not the handler called by hand.
    actions[1].click();
    fixture.detectChanges();

    expect(nodeIds(section.id)).not.toContain(node.id);
  });

  it('keeps a required node when the removal is cancelled', () => {
    const { fixture, section, node } = nodeWithDependents(true);
    const component = fixture.componentInstance;

    component.removeRow({ kind: 'node', node });
    fixture.detectChanges();
    const cancel = document.body.querySelector<HTMLButtonElement>(
      'generic-modal .modal-actions button',
    );
    if (!cancel) throw new Error('the dialog has no cancel button');
    cancel.click();
    fixture.detectChanges();

    expect(component.pendingRemoval()).toBeNull();
    expect(nodeIds(section.id)).toContain(node.id);
  });

  it('opens the rules of each dependent in turn and comes back to this page', () => {
    const { fixture, node, dependents } = nodeWithDependents(true);
    const component = fixture.componentInstance;
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const here = router.url;

    component.removeRow({ kind: 'node', node });
    component.editDependents({ kind: 'node', node });

    expect(component.pendingRemoval()).toBeNull();
    const first = router.parseUrl(navigate.mock.calls[0][0] as string);
    expect(first.root.children['primary'].segments.at(-1)?.path).toBe('requirements');
    expect(first.queryParams['id']).toBe(dependents[0].id);
    const second = router.parseUrl(first.queryParams['returnUrl'] as string);
    expect(second.queryParams['id']).toBe(dependents[1].id);
    expect(second.queryParams['returnUrl']).toBe(here);
  });

  it('opens the node assistant with the unit preselected, and saves its node', () => {
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    const before = section.activities.length;

    component.openWizard(section.id);
    fixture.detectChanges();
    expect(component.wizardSectionId()).toBe(section.id);
    expect(document.body.textContent).toContain('Asistente de nodo');

    component.onWizardSave({
      sectionId: section.id,
      node: {
        name: 'Lectura del asistente',
        type: 'theory',
        isMandatory: true,
        allowedRetries: 1,
      },
      position: '__end',
    });
    fixture.detectChanges();

    const saved = store().sectionById(section.id)?.activities;
    expect(saved?.length).toBe(before + 1);
    expect(saved?.at(-1)?.name).toBe('Lectura del asistente');
    expect(component.wizardSectionId()).toBeNull();
  });

  describe('«Subir archivo» of the node assistant (audit 2026-10-27, theme 05)', () => {
    const DRAFT: CourseContentDraft = {
      type: 'FILE',
      title: 'Guía.pdf',
      file: new File(['x'], 'Guía.pdf', { type: 'application/pdf' }),
    };

    function publishing(answer: Observable<CourseContent>): MockInstance {
      return vi.spyOn(TestBed.inject(CourseContentService), 'publish').mockReturnValue(answer);
    }

    it('publishes the file in the Courses section and hands the assistant what was published', () => {
      const { fixture, section } = unitWhere(() => true);
      const component = fixture.componentInstance;
      const published = { id: 'content-9', title: 'Guía.pdf' } as CourseContent;
      const publish = publishing(of(published));
      component.openWizard(section.id);
      fixture.detectChanges();
      const wizard = fixture.debugElement.query(By.directive(NodeCreationWizardComponent))
        .componentInstance as NodeCreationWizardComponent;

      // Through the assistant's own output: the embed listens to it.
      wizard.contentUploadRequested.emit({
        draft: DRAFT,
        courseSectionId: 'course-section-1',
      });
      fixture.detectChanges();

      expect(publish).toHaveBeenCalledWith(store().courseCohortId(), DRAFT, 'course-section-1');
      expect(component.uploadedContent()).toEqual(published);
      expect(component.contentUploading()).toBe(false);
      expect(wizard.uploadedContent()).toEqual(published);
    });

    it('keeps a failed upload in the assistant, with its error', () => {
      const { fixture, section } = unitWhere(() => true);
      const component = fixture.componentInstance;
      publishing(throwError(() => ({ status: 503 })));
      component.openWizard(section.id);
      fixture.detectChanges();

      component.onWizardContentUpload({ draft: DRAFT, courseSectionId: 'course-section-1' });

      expect(component.contentUploadError()).toBeTruthy();
      expect(component.uploadedContent()).toBeNull();
      expect(component.wizardSectionId()).toBe(section.id);
    });
  });

  it('saves the assistant node only once when the action fires twice', () => {
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    const add = vi.spyOn(store(), 'addActivityAt').mockImplementation(() => undefined);
    const node = {
      name: 'Nodo único',
      type: 'theory',
      isMandatory: true,
      allowedRetries: 1,
    } as const;

    component.onWizardSave({ sectionId: section.id, node, position: '__end' });
    component.onWizardSave({ sectionId: section.id, node, position: '__end' });

    expect(add).toHaveBeenCalledTimes(1);
    expect(component.wizardSaving()).toBe(true);
  });

  it('reorders a node by dragging it before another one', () => {
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    const nodeRows = component.rows().filter(r => r.kind === 'node');
    const dragging = nodeRows[nodeRows.length - 1];
    const target = nodeRows[0];
    if (dragging.kind !== 'node' || target.kind !== 'node') throw new Error('no node rows');

    component.onRowDragStart({ preventDefault: () => undefined } as unknown as DragEvent, dragging);
    component.onRowDrop(section.id, target);
    fixture.detectChanges();

    const after = store().sectionById(section.id)?.activities ?? [];
    expect(after[0].id).toBe(dragging.node.id);
  });

  it('moves a node onto the next row even when the pointer is in its upper half', () => {
    const { fixture, section } = unitWhere(unit => unit.activities.length >= 2);
    const component = fixture.componentInstance;
    const nodes = component.rows().filter(row => row.kind === 'node');
    const [dragging, target] = nodes;
    const targetElement = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
      'li[data-row-key]',
    )[1];
    vi.spyOn(targetElement, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      height: 40,
    } as DOMRect);

    component.onRowDragStart({ preventDefault: () => undefined } as unknown as DragEvent, dragging);
    component.onRowDragOver(
      {
        preventDefault: () => undefined,
        currentTarget: targetElement,
        clientY: 105,
      } as unknown as DragEvent,
      target,
    );
    component.onRowDrop(section.id, target);
    fixture.detectChanges();

    expect(
      component
        .rows()
        .slice(0, 2)
        .map(row => component.rowKey(row)),
    ).toEqual([component.rowKey(target), component.rowKey(dragging)]);
    store().reload();
    expect(
      store()
        .sectionById(section.id)
        ?.activities.slice(0, 2)
        .map(node => node.id),
    ).toEqual([target.node.id, dragging.node.id]);
  });

  it('renders five consecutive native drops immediately and persists their final order', async () => {
    const { fixture, section } = unitWhere(unit => unit.activities.length >= 4);
    const component = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const expected = section.activities.map(node => node.id);
    const movedId = expected[3];
    const rowElements = new Map(
      Array.from(root.querySelectorAll<HTMLElement>('li[data-row-key]')).map(element => [
        element.dataset['rowKey'],
        element,
      ]),
    );
    const movedRow = rowElements.get(movedId)!;
    const port = TestBed.inject(RoadmapDataPort);
    const persist = port.reorderActivity.bind(port);
    const responses = Array.from({ length: 5 }, () => new Subject<void>());
    let requestIndex = 0;
    vi.spyOn(port, 'reorderActivity').mockImplementation((...args) =>
      responses[requestIndex++].pipe(switchMap(() => persist(...args))),
    );
    const expectOrder = (): void => {
      const elements = Array.from(root.querySelectorAll<HTMLElement>('li[data-row-key]'));
      expect(elements.map(element => element.dataset['rowKey'])).toEqual(expected);
      for (const element of elements) {
        expect(element).toBe(rowElements.get(element.dataset['rowKey']));
      }
    };

    for (const direction of ['up', 'up', 'up', 'down', 'down']) {
      expect(movedRow.draggable).toBe(true);
      const from = expected.indexOf(movedId);
      const to = from + (direction === 'up' ? -1 : 1);
      const target = rowElements.get(expected[to])!;
      movedRow.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
      component.dropBefore.set(direction === 'up');
      const drop = new Event('drop', { bubbles: true, cancelable: true });
      target.dispatchEvent(drop);
      expect(drop.defaultPrevented).toBe(true);
      expected.splice(from, 1);
      expected.splice(to, 0, movedId);
      fixture.detectChanges();
      await fixture.whenStable();
      expectOrder();
      expect(requestIndex).toBe(1);
    }

    for (const response of responses) {
      response.next();
      response.complete();
      fixture.detectChanges();
      await fixture.whenStable();
      expectOrder();
    }
    expect(requestIndex).toBe(5);
    store().reload();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(nodeIds(section.id)).toEqual(expected);
    expectOrder();
  });

  it('drops a material between two challenges, creating its reading node there', () => {
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    const nodeRows = component.rows().filter(r => r.kind === 'node');
    const secondChallenge = nodeRows[1];
    if (secondChallenge?.kind !== 'node') throw new Error('need two node rows');

    // A material of the section that is not a node yet.
    const material = {
      id: 'mat-x',
      title: 'Material nuevo',
      kind: 'FILE' as const,
      icon: 'pdf' as const,
      detail: 'Archivo · 1 KB',
      url: null,
    };
    const resourceRow = { kind: 'resource' as const, resource: material };

    component.onRowDragStart(
      { preventDefault: () => undefined } as unknown as DragEvent,
      resourceRow,
    );
    component.onRowDrop(section.id, secondChallenge);
    fixture.detectChanges();

    const after = store().sectionById(section.id)?.activities ?? [];
    const created = after.find(a => a.contentId === 'mat-x');
    expect(created).toBeDefined();
    // It lands before the second node it was dropped onto.
    expect(after[1].id).toBe(created?.id);
  });

  it('saves the rules assistant and closes it', () => {
    const { fixture, node } = firstNodeWhere(() => true);
    const component = fixture.componentInstance;

    component.openRules(node.id);
    fixture.detectChanges();
    expect(document.body.textContent).toContain(`Reglas de «${node.name}»`);

    component.onRulesSave(node.id, { mode: 'OR', prerequisiteIds: [] });

    expect(component.rulesNodeId()).toBeNull();
  });

  it('names what each node requires, and says when one is open from the start', () => {
    const connection = store().connections()[0];
    const { fixture } = firstNodeWhere(a => a.id === connection?.nodeDestinationId);
    const origin = store()
      .sections()
      .flatMap(s => s.activities)
      .find(a => a.id === connection?.nodeOriginId);

    const destNode = store()
      .sections()
      .flatMap(s => s.activities)
      .find(a => a.id === connection?.nodeDestinationId);

    expect(
      fixture.componentInstance.prerequisiteCountFor(connection.nodeDestinationId),
    ).toBeGreaterThan(0);
    expect(destNode).toBeDefined();
    expect(fixture.componentInstance.detailsOf(nodeRow(destNode!))).toContain(
      `Requiere: ${origin?.name}`,
    );
    expect((fixture.nativeElement as HTMLElement).querySelector('.node-details')).toBeNull();
  });

  it('shows the rule of the unit and saves the units it requires', () => {
    const sections = store().sections();
    if (sections.length < 2) throw new Error('The seed course needs two units');
    const [first, second] = sections;
    const fixture = mount(second.name);
    const component = fixture.componentInstance;

    expect(headerText(fixture)).toContain('Unidad abierta desde el inicio');
    // Order no longer limits eligibility: every other unit is offered, never the owner itself.
    const offered = component
      .unitCandidates(second.id)
      .filter(c => !c.blocked)
      .map(c => c.id);
    expect(offered).toContain(first.id);
    expect(offered).not.toContain(second.id);

    component.openUnitRules();
    fixture.detectChanges();
    expect(document.body.textContent).toContain(`Reglas de la unidad «${second.name}»`);

    component.onUnitRulesSave(second.id, { mode: 'AND', prerequisiteIds: [first.id] });
    fixture.detectChanges();

    expect(store().sectionById(second.id)?.prerequisiteSectionIds).toEqual([first.id]);
    expect(component.unitRulesOpen()).toBe(false);
    expect(headerText(fixture)).toContain(`Se abre al completar: ${first.name}`);
  });

  it('saves a unit rule with a minimum XP, shows it and opens the editor with it', () => {
    const [first, second] = store().sections();
    const fixture = mount(second.name);
    const component = fixture.componentInstance;
    const rule = { op: 'AND' as const, operands: [{ elementId: first.id }], minXp: 500 };

    component.onUnitRulesSave(second.id, { mode: 'AND', prerequisiteIds: [first.id], rule });
    fixture.detectChanges();

    expect(store().sectionById(second.id)?.rule).toEqual(rule);
    expect(headerText(fixture)).toContain(`Se abre al completar: ${first.name} · XP mínimo: 500`);

    component.openUnitRules();
    fixture.detectChanges();
    const input = document.body.querySelector<HTMLInputElement>('.xp-field input');
    expect(input?.value).toBe('500');
  });

  it('reads a unit rule with groups and XP as it is, not as a flat «all»', () => {
    const [first, second, third] = store().sections();
    const fixture = mount(third.name);
    fixture.componentInstance.onUnitRulesSave(third.id, {
      mode: 'AND',
      prerequisiteIds: [first.id, second.id],
      rule: {
        op: 'AND',
        operands: [
          { elementId: first.id },
          { op: 'OR', operands: [{ elementId: second.id }], minXp: 100 },
        ],
        minXp: 500,
      },
    });
    fixture.detectChanges();

    expect(headerText(fixture)).toContain(
      `Se abre al completar: ${first.name} y (${second.name}, al menos 100 XP), al menos 500 XP`,
    );
    expect(text(fixture)).not.toContain('(todas)');
  });

  it('keeps the editor open and the rule as it was when the unit rule is rejected', () => {
    const [first, second] = store().sections();
    const fixture = mount(second.name);
    const component = fixture.componentInstance;
    component.openUnitRules();

    component.onUnitRulesSave(second.id, {
      mode: 'AND',
      prerequisiteIds: [first.id],
      rule: { op: 'AND', operands: [{ elementId: first.id }], minXp: -1 },
    });

    expect(component.unitRulesOpen()).toBe(true);
    expect(store().sectionById(second.id)?.rule).toBeUndefined();
  });

  it('creates a new node without prerequisites, open from the start', () => {
    const { fixture, section } = unitWhere(s => s.activities.length > 0);
    const component = fixture.componentInstance;

    openNewChallenge(fixture);
    component.onSave({ title: 'Nodo suelto', description: '', nodeType: 'theory' });
    fixture.detectChanges();

    const created = store().sectionById(section.id)?.activities.at(-1);
    expect(created?.name).toBe('Nodo suelto');
    expect(
      store()
        .connections()
        .some(c => c.nodeDestinationId === created?.id),
    ).toBe(false);
    expect(component.detailsOf(nodeRow(created!))).not.toContain('Requiere:');
  });

  it('saves lives policy and availability from the dialog, persisting a reload (T-41.3)', () => {
    const { fixture, section, node } = firstNodeWhere(a => a.type === 'practical-challenge');
    const component = fixture.componentInstance;

    component.editNode(section.id, node);
    expect(component.editing()?.livesPolicy).toBe(node.livesPolicy);
    component.onSave({
      title: node.name,
      description: node.description ?? '',
      nodeType: node.type,
      livesPolicy: 'RECOVERY',
      available: false,
    });
    if (component.pendingTurnOff()) component.confirmTurnOff();

    expect(component.editing()).toBeNull();
    store().open(COURSE_SEED_ID);
    const reloaded = store()
      .sectionById(section.id)
      ?.activities.find(a => a.id === node.id);
    expect(reloaded?.livesPolicy).toBe('RECOVERY');
    expect(reloaded?.available).toBe(false);
  });

  it('does not save availability when the node edit fails (chained save)', () => {
    const { fixture, section, node } = firstNodeWhere(() => true);
    const component = fixture.componentInstance;
    const port = TestBed.inject(RoadmapDataPort);
    vi.spyOn(port, 'updateActivity').mockReturnValue(throwError(() => new Error('edit rejected')));
    const availability = vi.spyOn(port, 'updateAvailability');

    component.editNode(section.id, node);
    component.onSave({
      title: 'Nuevo nombre',
      description: '',
      nodeType: node.type,
      available: false,
    });
    if (component.pendingTurnOff()) component.confirmTurnOff();

    expect(component.editing()).not.toBeNull();
    expect(availability).not.toHaveBeenCalled();
  });

  it('asks before turning off a required node, cancels without saving, then uses turnOff', () => {
    const section = store().sections()[0];
    const node = section.activities[0];
    const fixture = mount(section.name);
    const component = fixture.componentInstance;
    const edit = vi.spyOn(store(), 'editActivity');
    const turnOff = vi.spyOn(store(), 'turnOff');
    const result = {
      title: node.name,
      description: node.description ?? '',
      nodeType: node.type,
      available: false,
    };

    component.editNode(section.id, node);
    component.onSave(result);
    fixture.detectChanges();
    expect(component.pendingTurnOff()?.requirerNames).toContain(section.activities[1].name);
    expect(document.body.querySelector('app-turn-off-confirm')).not.toBeNull();
    expect(edit).not.toHaveBeenCalled();
    component.cancelTurnOff();
    expect(component.editing()).not.toBeNull();
    expect(turnOff).not.toHaveBeenCalled();

    component.onSave(result);
    component.confirmTurnOff();
    expect(turnOff).toHaveBeenCalledWith(node.id, expect.any(Function), expect.any(Function));
  });

  it('turns off a node without requirers without opening the confirmation', () => {
    const { fixture, section, node } = firstNodeWhere(
      activity => store().requirersOf(activity.id).length === 0,
    );
    const component = fixture.componentInstance;
    const turnOff = vi.spyOn(store(), 'turnOff');
    component.editNode(section.id, node);

    component.onSave({
      title: node.name,
      description: node.description ?? '',
      nodeType: node.type,
      available: false,
    });

    expect(component.pendingTurnOff()).toBeNull();
    expect(turnOff).toHaveBeenCalledOnce();
  });

  it('saves an empty item list on a challenge without an override, so it allows no item', () => {
    const { fixture, section, node } = firstNodeWhere(
      a => a.type === 'practical-challenge' && a.allowedItemEffects === undefined,
    );
    const component = fixture.componentInstance;
    const effects = vi.spyOn(TestBed.inject(RoadmapDataPort), 'updateItemEffects');

    component.editNode(section.id, node);
    component.onSave({
      title: node.name,
      description: node.description ?? '',
      nodeType: node.type,
      allowedItemEffects: [],
    });

    expect(effects).toHaveBeenCalledWith(COURSE_SEED_ID, node.id, []);
  });

  it('does not save the items of a challenge without an override when every item stays ticked', () => {
    const { fixture, section, node } = firstNodeWhere(
      a => a.type === 'practical-challenge' && a.allowedItemEffects === undefined,
    );
    const component = fixture.componentInstance;
    const effects = vi.spyOn(TestBed.inject(RoadmapDataPort), 'updateItemEffects');

    component.editNode(section.id, node);
    component.onSave({
      title: node.name,
      description: node.description ?? '',
      nodeType: node.type,
      allowedItemEffects: [...ITEM_EFFECTS],
    });

    expect(effects).not.toHaveBeenCalled();
  });

  it('saves whether the node uses the AI on its own endpoint, persisting a reload', () => {
    const { fixture, section, node } = firstNodeWhere(a => a.type === 'practical-challenge');
    const component = fixture.componentInstance;

    component.editNode(section.id, node);
    component.onSave({
      title: node.name,
      description: node.description ?? '',
      nodeType: node.type,
      usesAi: true,
    });

    expect(component.editing()).toBeNull();
    store().open(COURSE_SEED_ID);
    const reloaded = store()
      .sectionById(section.id)
      ?.activities.find(a => a.id === node.id);
    expect(reloaded?.usesAi).toBe(true);
  });

  it('closes the editor when the backend has no AI endpoint yet (404)', () => {
    const { fixture, section, node } = firstNodeWhere(a => a.type === 'practical-challenge');
    const component = fixture.componentInstance;
    const port = TestBed.inject(RoadmapDataPort);
    vi.spyOn(port, 'updateAiUsage').mockReturnValue(throwError(() => ({ status: 404 })));

    component.editNode(section.id, node);
    component.onSave({
      title: node.name,
      description: node.description ?? '',
      nodeType: node.type,
      usesAi: true,
    });

    // The node is already stored: only the AI flag waits for the backend.
    expect(component.editing()).toBeNull();
  });

  describe('node the teacher switched off with «Disponible»', () => {
    /** Rewrites the first practical node of the seed the way the backend answers for it. */
    function editFirstChallengeNode(change: Partial<Activity>): { fixture: Fixture } {
      const target = store()
        .sections()
        .flatMap(s => s.activities)
        .find(a => a.type === 'practical-challenge');
      if (!target) throw new Error('the seed has no practical node');
      const port = TestBed.inject(RoadmapDataPort);
      const original = port.getRoadmap.bind(port);
      vi.spyOn(port, 'getRoadmap').mockImplementation(id =>
        original(id).pipe(
          map(roadmap => ({
            ...roadmap,
            sections: roadmap.sections.map(s => ({
              ...s,
              activities: s.activities.map(a => (a.id === target.id ? { ...a, ...change } : a)),
            })),
          })),
        ),
      );
      store().reload();
      const { fixture } = firstNodeWhere(a => a.id === target.id);
      return { fixture };
    }

    it('tells the teacher that the students do not see it, with a flag of its own', () => {
      const { fixture } = editFirstChallengeNode({ available: false });

      expect(text(fixture)).toContain('No disponible: los alumnos no lo ven');
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelectorAll('.node-flag')).toHaveLength(1);
    });

    it('leaves a node whose challenge was archived to its own flag', () => {
      const { fixture } = editFirstChallengeNode({ available: false, challengeUnavailable: true });

      expect(text(fixture)).toContain('Desafío dado de baja');
      expect(text(fixture)).not.toContain('No disponible: los alumnos no lo ven');
    });
  });

  describe('node whose challenge the Motor archived (HU-01 CA8, T-32.2)', () => {
    /** Marks a challenge node of the seed the way the backend does on CHALLENGE_ARCHIVED. */
    function archiveFirstChallengeNode(): { fixture: Fixture; section: Section; node: Activity } {
      const target = store()
        .sections()
        .flatMap(s => s.activities)
        .find(a => a.type === 'practical-challenge');
      if (!target) throw new Error('the seed has no practical node');
      const port = TestBed.inject(RoadmapDataPort);
      const original = port.getRoadmap.bind(port);
      vi.spyOn(port, 'getRoadmap').mockImplementation(id =>
        original(id).pipe(
          map(roadmap => ({
            ...roadmap,
            sections: roadmap.sections.map(s => ({
              ...s,
              activities: s.activities.map(a =>
                a.id === target.id ? { ...a, available: false, challengeUnavailable: true } : a,
              ),
            })),
          })),
        ),
      );
      store().reload();
      return firstNodeWhere(a => a.id === target.id);
    }

    it('flags the node so the teacher tells it apart from one turned off by hand', () => {
      const { fixture, node } = archiveFirstChallengeNode();

      expect(text(fixture)).toContain('Desafío dado de baja');
      expect(fixture.componentInstance.detailsOf(nodeRow(node))).toContain(
        'Desafío dado de baja: elegí otro',
      );
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelectorAll('.node-flag')).toHaveLength(1);
    });

    it('shows the name of a challenge dado de baja as text, not as a way into its data', () => {
      const { fixture, node } = archiveFirstChallengeNode();

      const row = (fixture.nativeElement as HTMLElement).querySelector('.node-flag')?.parentElement;
      expect(row?.querySelector('.node-title')?.textContent).toContain(node.name);
      expect(row?.querySelector('.node-title-link')).toBeNull();
    });

    it('opens the editor knowing the challenge was archived', () => {
      const { fixture, section, node } = archiveFirstChallengeNode();
      const component = fixture.componentInstance;

      component.editNode(section.id, node);

      expect(component.editing()?.challengeUnavailable).toBe(true);
      expect(component.editing()?.available).toBe(false);
    });
  });

  it('shows the Motor retries read-only, and falls back to the catalogue if not the author', () => {
    const { fixture, section, node } = firstNodeWhere(a => !!a.challengeId);
    const component = fixture.componentInstance;

    component.editNode(section.id, node);
    expect(component.retriesFromMotor()).toBe(2);
    component.cancelEditing();
    expect(component.retriesFromMotor()).toBeNull();

    const challenges = TestBed.inject(ChallengesService);
    vi.spyOn(challenges, 'getChallengePreview').mockReturnValue(
      throwError(() => new Error('403 forbidden')),
    );
    vi.spyOn(challenges, 'getOwnChallenges').mockReturnValue(
      of({ content: [{ id: node.challengeId, retries: 4 }] }) as unknown as ReturnType<
        ChallengesService['getOwnChallenges']
      >,
    );

    component.editNode(section.id, node);

    expect(component.retriesFromMotor()).toBe(4);
  });

  it('keeps the retries of the node selected last when an earlier read answers late', () => {
    const nodes = store()
      .sections()
      .flatMap(section =>
        section.activities
          .filter(isEditableActivity)
          .filter(node => !!node.challengeId)
          .map(node => ({ section, node })),
      );
    const [first, second] = nodes;
    if (!first || !second) throw new Error('the seed needs two nodes with a challenge');

    const firstRead = new Subject<{ retries: number }>();
    const secondRead = new Subject<{ retries: number }>();
    const challenges = TestBed.inject(ChallengesService);
    vi.spyOn(challenges, 'getChallengePreview').mockImplementation(
      challengeId =>
        (challengeId === first.node.challengeId ? firstRead : secondRead) as unknown as ReturnType<
          ChallengesService['getChallengePreview']
        >,
    );

    const component = firstNodeWhere(a => a.id === first.node.id).fixture.componentInstance;
    component.editNode(first.section.id, first.node);
    component.editNode(second.section.id, second.node);

    secondRead.next({ retries: 5 });
    firstRead.next({ retries: 9 });

    expect(component.retriesFromMotor()).toBe(5);
  });

  it('shows saved typed node and section requirements and their dependents', () => {
    const sections = store().sections();
    const owner = sections.find(
      section => section.activities.filter(isEditableActivity).length >= 2,
    );
    const other = sections.find(section => section.id !== owner?.id);
    if (!owner || !other) throw new Error('the seed needs two sections and two nodes');
    const [required, dependent] = owner.activities.filter(isEditableActivity);
    dependent.rule = {
      op: 'AND',
      operands: [
        { elementId: required.id, elementType: 'NODE' },
        { elementId: other.id, elementType: 'SECTION' },
      ],
    };
    const fixture = mount(owner.name);
    const connections = fixture.componentInstance.savedConnections();
    expect(connections.get(dependent.id)?.requirements.join(' ')).toContain(required.name);
    expect(connections.get(dependent.id)?.requirements.join(' ')).toContain(other.name);
    expect(connections.get(required.id)?.dependents).toContain(dependent.name);
    expect(text(fixture)).not.toContain('Conexiones');
  });

  it('reads a combined rule with its «or», not as a list that looks like «all»', () => {
    const sections = store().sections();
    const owner = sections.find(
      section => section.activities.filter(isEditableActivity).length >= 2,
    );
    const other = sections.find(section => section.id !== owner?.id);
    if (!owner || !other) throw new Error('the seed needs two sections and two nodes');
    const [required, dependent] = owner.activities.filter(isEditableActivity);
    const join = (op: 'AND' | 'OR'): string => {
      dependent.rule = {
        op,
        operands: [
          { elementId: required.id, elementType: 'NODE' },
          { elementId: other.id, elementType: 'SECTION' },
        ],
      };
      const fixture = mount(owner.name);
      return fixture.componentInstance.savedConnections().get(dependent.id)?.ruleText ?? '';
    };

    expect(join('OR')).toBe(`Requiere: ${required.name} o ${other.name}`);
    expect(join('AND')).toBe(`Requiere: ${required.name} y ${other.name}`);
  });

  describe('dependency focus (what a node needs, shown on hover or focus)', () => {
    /** A unit with three nodes or more, where the third one requires only the first one. */
    function unitWithRule(): { fixture: Fixture; section: Section; rows: HTMLElement[] } {
      const section = store()
        .sections()
        .find(s => s.activities.length >= 3);
      if (!section) throw new Error('the seed has no unit with three nodes');
      const [first, , third] = section.activities;
      store().updateRules(third.id, 'AND', [first.id]);
      const fixture = mount(section.name);
      return { fixture, section, rows: rowsOf(fixture) };
    }

    function rowsOf(fixture: Fixture): HTMLElement[] {
      return Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('li[data-row-key]'),
      );
    }

    function hover(fixture: Fixture, row: HTMLElement): void {
      row.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      fixture.detectChanges();
    }

    it('only reacts to the pointer when it moves to another row, not across one row', () => {
      const { fixture, section, rows } = unitWithRule();
      const [first, , third] = section.activities;
      const component = fixture.componentInstance;

      hover(fixture, rows[2]);
      expect(component.focusedNodeId()).toBe(third.id);

      // Crossing the children of the same row does no work at all.
      component.focusedNodeId.set(null);
      const child = rows[2].querySelector('.node-copy');
      if (!child) throw new Error('the row has no content');
      hover(fixture, child as HTMLElement);
      expect(component.focusedNodeId()).toBeNull();

      hover(fixture, rows[0]);
      expect(component.focusedNodeId()).toBe(first.id);
    });

    it('shows prerequisite chips at rest without arrows or fading', () => {
      const { fixture } = unitWithRule();
      const root = fixture.nativeElement as HTMLElement;

      expect(fixture.componentInstance.focusedNodeId()).toBeNull();
      expect(root.querySelector('.dependency-chip')).not.toBeNull();
      expect(
        root.querySelector('.dep-focus, .dep-prerequisite, .dep-dimmed, .dep-badge'),
      ).toBeNull();
    });

    it('on hover, marks the node and its prerequisites while keeping the chips visible', async () => {
      const { fixture, section, rows } = unitWithRule();
      const [first, second, third] = section.activities;

      hover(fixture, rows[2]);
      await fixture.whenStable();
      fixture.detectChanges();

      expect(fixture.componentInstance.focusedNodeId()).toBe(third.id);
      expect(rows[2].classList).toContain('dep-focus');
      expect(rows[0].classList).toContain('dep-prerequisite');
      expect(rows[0].querySelector('.dep-badge')).toBeNull();
      expect(rows[2].querySelector('.dependency-list')?.textContent).toContain(first.name);
      expect(rows[1].classList).toContain('dep-dimmed');
      expect(rows[2].querySelector('.dep-panel')).toBeNull();
      expect(rows[2].querySelector('.dependency-list')?.textContent).not.toContain(second.name);
      expect(rows[2].querySelectorAll('.dependency-chip')).toHaveLength(1);
    });

    it('takes a prerequisite chip to its node and focuses its action', () => {
      const { fixture, rows } = unitWithRule();
      const destination = rows[0];
      destination.scrollIntoView = vi.fn();
      rows[2].querySelector<HTMLElement>('.dependency-chip')?.click();

      expect(destination.scrollIntoView).toHaveBeenCalled();
      fixture.destroy();
    });

    it('also follows the keyboard focus, closes with Escape and clears when it leaves', async () => {
      const { fixture, section, rows } = unitWithRule();
      const control = rows[2].querySelector<HTMLElement>('.node-actions button');
      if (!control) throw new Error('the row has no control to focus');

      control.focus();
      fixture.detectChanges();
      expect(fixture.componentInstance.focusedNodeId()).toBe(section.activities[2].id);

      control.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();
      expect(fixture.componentInstance.focusedNodeId()).toBeNull();
      expect(rows[2].querySelector('.dependency-list')).not.toBeNull();

      hover(fixture, rows[1]);
      expect(fixture.componentInstance.focusedNodeId()).toBe(section.activities[1].id);
      control.blur();
      (fixture.nativeElement as HTMLElement).dispatchEvent(new MouseEvent('mouseleave'));
      await new Promise(resolve => setTimeout(resolve, 200));
      fixture.detectChanges();

      expect(fixture.componentInstance.focusedNodeId()).toBeNull();
      expect((fixture.nativeElement as HTMLElement).querySelector('.dep-dimmed')).toBeNull();
    });

    it('names prerequisites in the saved connections and disclosure', async () => {
      const sections = store().sections();
      const index = sections.findIndex((s, i) => i > 0 && s.activities.length >= 2);
      if (index < 1) throw new Error('the seed has no second unit with two nodes');
      const section = sections[index];
      const other = sections[0];
      const outside = other.activities[0];
      const [first, second] = section.activities;
      store().updateRules(second.id, 'OR', [first.id, outside.id]);
      const fixture = mount(section.name);
      const rows = rowsOf(fixture);

      hover(fixture, rows[1]);
      await fixture.whenStable();
      fixture.detectChanges();

      expect(rows[1].querySelector('.dependency-details')).toBeNull();
      const dependencyText = rows[1].textContent ?? '';
      expect(dependencyText).toContain(outside.name);
      expect(dependencyText).toContain(first.name);
    });

    it('shows no dependencies for open nodes and keeps saved requirements readable', () => {
      const { fixture, section, rows } = unitWithRule();
      const [first] = section.activities;

      // Saved requirements remain available without hover.
      expect(rows[2].textContent).toContain(first.name);

      store().updateRules(first.id, 'AND', []);
      fixture.detectChanges();
      hover(fixture, rows[0]);

      expect(rows[0].querySelector('.dependency-list')).toBeNull();
    });

    it('drops the focus as soon as a drag starts', () => {
      const { fixture, rows } = unitWithRule();
      const component = fixture.componentInstance;

      hover(fixture, rows[2]);
      component.onRowDragStart(
        { preventDefault: () => undefined } as unknown as DragEvent,
        component.rows()[2],
      );
      hover(fixture, rows[1]);

      expect(component.focusedNodeId()).toBeNull();
      component.onRowDragEnd();
    });
  });

  describe('material of a reading node (T-04.3)', () => {
    it('links the material chosen in the dialog and shows the title Courses gives it', () => {
      const { fixture, section, node } = firstNodeWhere(a => a.type === 'theory' && !a.contentId);
      const component = fixture.componentInstance;
      const material = store().materialChoicesOf(section.id).materials[0];

      component.editNode(section.id, node);
      component.onSave({
        title: node.name,
        description: '',
        nodeType: 'theory',
        contentId: material.contentId,
      });
      fixture.detectChanges();

      const saved = store()
        .sectionById(section.id)
        ?.activities.find(a => a.id === node.id);
      expect(saved?.contentId).toBe(material.contentId);
      expect(fixture.componentInstance.detailsOf(nodeRow(saved!))).toContain(
        `Material: ${material.title}`,
      );
    });

    it('flags a linked material Courses no longer lists', () => {
      const { fixture, section, node } = firstNodeWhere(a => a.type === 'theory');
      store().editActivity(
        section.id,
        node.id,
        { ...node, contentId: 'mat-gone' },
        () => undefined,
      );
      fixture.detectChanges();

      const updated = store()
        .sectionById(section.id)
        ?.activities.find(a => a.id === node.id);
      expect(fixture.componentInstance.detailsOf(nodeRow(updated!))).toContain(
        'Material: no disponible en Materias',
      );
    });
  });

  describe('resources of the section are its reading nodes', () => {
    const FILE: SectionResource = {
      id: 'content-file-1',
      title: 'Apunte de la unidad',
      kind: 'FILE',
      icon: 'pdf',
      detail: 'Archivo · 240 KB',
      url: null,
    };
    const LINK: SectionResource = {
      id: 'content-link-1',
      title: 'Lectura complementaria',
      kind: 'LINK',
      icon: 'link',
      detail: 'Enlace externo',
      url: 'https://example.org/lectura',
    };

    function mountWith(resources: SectionResource[]): { fixture: Fixture; section: Section } {
      const section = store().sections()[0];
      const fixture = TestBed.createComponent(RoadmapSectionNodesComponent);
      fixture.componentRef.setInput('sectionTitle', section.name);
      fixture.componentRef.setInput('resources', resources);
      fixture.detectChanges();
      return { fixture, section };
    }

    function rowOf(fixture: Fixture, title: string): HTMLElement {
      const row = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('li')).find(
        li => li.textContent?.includes(title),
      );
      if (!row) throw new Error(`no row for ${title}`);
      return row;
    }

    it('heads the list «Nodos» and lists a resource without node as one more node', () => {
      const { fixture, section: _section } = mountWith([FILE, LINK]);
      const rows = fixture.componentInstance.rows();

      expect(text(fixture)).toContain('Nodos');
      expect(text(fixture)).not.toContain('Recursos');
      const fileRow = rows.find(r => r.resource?.id === FILE.id);
      const linkRow = rows.find(r => r.resource?.id === LINK.id);
      expect(fileRow).toBeDefined();
      expect(fixture.componentInstance.detailsOf(fileRow!)).toContain('Archivo · 240 KB');
      expect(linkRow).toBeDefined();
      expect(fixture.componentInstance.detailsOf(linkRow!)).toContain(
        'Los alumnos lo ven en la lista',
      );
      const linkAnchor = rowOf(fixture, LINK.title).querySelector<HTMLAnchorElement>(
        'a.node-title-link',
      );
      expect(linkAnchor?.getAttribute('href')).toBe(LINK.url);
      // The anchor opens in a new tab and drops the opener, with the note that says so.
      expect(linkAnchor?.getAttribute('target')).toBe('_blank');
      expect(linkAnchor?.getAttribute('rel')).toBe('noopener noreferrer');
      expect(linkAnchor?.querySelector('.sr-only')?.textContent).toContain('pestaña nueva');
      expect((fixture.nativeElement as HTMLElement).querySelector('.node-details')).toBeNull();
    });

    it('asks before deleting a material from Courses, and deletes it only once confirmed', () => {
      const { fixture } = mountWith([FILE]);
      const component = fixture.componentInstance;
      const removed: string[] = [];
      component.removeResource.subscribe(id => removed.push(id));
      const row = component.rows().find(r => r.resource?.id === FILE.id);
      if (!row) throw new Error('no row for the material');

      component.removeRow(row);
      fixture.detectChanges();
      expect(removed).toEqual([]);
      // The material is deleted from the course, not unlinked: the confirmation says so.
      expect(component.removalTexts(row).lead).toBe('roadmapNodes.removeResourceConfirmLead');

      // The confirmation lives in its own container at the end of the body: click its real
      // confirm button, the flow the teacher uses (the kit closes the modal after emitting).
      const modal = document.querySelector('generic-confirm-modal');
      const buttons = Array.from(
        modal?.querySelectorAll<HTMLButtonElement>('.tpi-modal-foot button') ?? [],
      );
      expect(buttons.map(button => button.textContent?.trim())).toEqual([
        'Cancelar',
        'Eliminar material',
      ]);
      buttons[1].click();
      fixture.detectChanges();

      expect(removed).toEqual([FILE.id]);
      expect(component.pendingRemoval()).toBeNull();
    });

    it('keeps the material when the confirmation is dismissed with Escape', () => {
      const { fixture } = mountWith([FILE]);
      const component = fixture.componentInstance;
      const removed: string[] = [];
      component.removeResource.subscribe(id => removed.push(id));
      const row = component.rows().find(r => r.resource?.id === FILE.id);
      if (!row) throw new Error('no row for the material');

      component.removeRow(row);
      fixture.detectChanges();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();

      expect(component.pendingRemoval()).toBeNull();
      expect(removed).toEqual([]);
    });

    it('offers every node action on a resource', () => {
      const { fixture } = mountWith([FILE]);
      const component = fixture.componentInstance;
      const row = component.rows().find(r => r.resource?.id === FILE.id);
      if (!row) throw new Error('no row for the material');
      const labels = (component.rowMenus().get(component.rowKey(row)) ?? []).map(i => i.label);

      // A material that is not a node yet has nothing to move.
      expect(labels).toEqual(['Editar nodo', 'Reemplazar archivo', 'Eliminar']);
      // Rules are edited inside the node dialog now: no separate button on the row.
      expect(rowOf(fixture, FILE.title).querySelector('generic-button')).toBeNull();
    });

    it('offers «Editar enlace o video» for a link and nothing to replace in a repository', () => {
      const repository: SectionResource = { ...FILE, id: 'repo-1', repository: true };
      const { fixture } = mountWith([LINK, repository]);
      const component = fixture.componentInstance;
      const labelsOf = (id: string): string[] => {
        const row = component.rows().find(r => r.resource?.id === id);
        if (!row) throw new Error('no row for the material');
        return (component.rowMenus().get(component.rowKey(row)) ?? []).map(i => i.label);
      };

      expect(labelsOf(LINK.id)).toEqual(['Editar nodo', 'Editar enlace o video', 'Eliminar']);
      expect(labelsOf('repo-1')).toEqual(['Editar nodo', 'Eliminar']);
    });

    it('opens the replacement of a material and asks the page to read it again once done', () => {
      const { fixture } = mountWith([FILE]);
      const component = fixture.componentInstance;
      const row = component.rows().find(r => r.resource?.id === FILE.id);
      if (!row) throw new Error('no row for the material');
      let reloads = 0;
      component.resourceUploaded.subscribe(() => reloads++);

      component.onRowMenuPick({ id: 'replace', label: 'Reemplazar archivo' }, row);
      fixture.detectChanges();

      expect(component.replacingResource()).toEqual(FILE);
      // The dialogs are drawn in their own container at the end of the body.
      expect(document.body.querySelector('app-content-replace-dialog')).not.toBeNull();

      component.onResourceReplaced();
      fixture.detectChanges();

      expect(component.replacingResource()).toBeNull();
      expect(reloads).toBe(1);
    });

    it('edits a resource as a new reading node linked to it', () => {
      const { fixture, section } = mountWith([FILE]);
      const component = fixture.componentInstance;
      const row = component.rows().find(r => r.kind === 'resource');
      if (!row) throw new Error('no resource row');

      component.edit(row);
      expect(component.editing()).toMatchObject({
        isNew: true,
        sectionId: section.id,
        title: FILE.title,
        nodeType: 'theory',
        contentId: FILE.id,
      });
      component.onSave({
        title: FILE.title,
        description: '',
        nodeType: 'theory',
        contentId: FILE.id,
      });
      fixture.detectChanges();

      const linked = component.rows().find(r => r.kind === 'node' && r.resource?.id === FILE.id);
      expect(linked).toBeDefined();
      expect(component.rows().some(r => r.kind === 'resource')).toBe(false);
    });

    it('identifies a GitHub repository when opening its node editor', () => {
      const repository = { ...FILE, repository: true };
      const { fixture, section } = mountWith([repository]);
      const component = fixture.componentInstance;
      const row = component.rows().find(entry => entry.resource?.id === repository.id);
      if (!row) throw new Error('no repository row');

      component.edit(row);
      expect(component.editing()?.repositoryContentId).toBe(repository.id);

      const existingNode = section.activities.find(activity => activity.type === 'theory');
      if (!existingNode) throw new Error('no node in section');
      component.editNode(section.id, { ...existingNode, contentId: repository.id });
      expect(component.editing()?.repositoryContentId).toBe(repository.id);
    });

    it('deletes a unique attached resource when its node is deleted', () => {
      const { fixture, section } = mountWith([FILE]);
      const component = fixture.componentInstance;
      const resourceRow = component.rows().find(r => r.kind === 'resource');
      if (!resourceRow) throw new Error('no resource row');

      component.edit(resourceRow);
      component.onSave({
        title: FILE.title,
        description: '',
        nodeType: 'theory',
        contentId: FILE.id,
      });
      fixture.detectChanges();

      const nodeRow = component.rows().find(r => r.kind === 'node' && r.resource?.id === FILE.id);
      if (nodeRow?.kind !== 'node') throw new Error('no linked node row');
      const removed: string[] = [];
      component.removeResource.subscribe(id => removed.push(id));

      component.removeRow(nodeRow);

      expect(component.pendingRemoval()).toBe(nodeRow);
      expect(
        store()
          .sectionById(section.id)
          ?.activities.some(activity => activity.name === FILE.title),
      ).toBe(true);
      component.confirmRemoval();

      expect(removed).toEqual([FILE.id]);
      expect(
        store()
          .sectionById(section.id)
          ?.activities.some(activity => activity.name === FILE.title),
      ).toBe(false);
    });

    it('opens an HTML or Markdown resource directly in the rich-content side sheet', () => {
      const richResource = { ...FILE, richContentFormat: 'markdown' as const };
      const { fixture, section } = mountWith([richResource]);
      const component = fixture.componentInstance;
      const row = component.rows().find(entry => entry.kind === 'resource');
      if (!row) throw new Error('no resource row');

      component.editRichContent(row, 'markdown');

      expect(component.editing()).toMatchObject({
        isNew: true,
        sectionId: section.id,
        contentId: richResource.id,
        richContentFormat: 'markdown',
      });
    });

    it('turns a link into its reading node before opening its rules', () => {
      const { fixture, section } = mountWith([LINK]);
      const component = fixture.componentInstance;
      const row = component.rows().find(r => r.kind === 'resource');
      if (!row) throw new Error('no resource row');

      component.rules(row);
      fixture.detectChanges();

      const created = store()
        .sectionById(section.id)
        ?.activities.find(a => a.resourceUrl === LINK.url);
      expect(created?.type).toBe('theory');
      expect(created?.name).toBe(LINK.title);
      expect(component.rulesNodeId()).toBe(created?.id);
    });

    it('opens what the page draws under an expandable resource from its title', () => {
      @Component({
        template: `
          <ng-template #detail let-resource>
            <p class="detail-probe">{{ resource.title }}</p>
          </ng-template>
        `,
      })
      class DetailProbe {
        readonly detail = viewChild.required<TemplateRef<{ $implicit: SectionResource }>>('detail');
      }
      const probe = TestBed.createComponent(DetailProbe);
      probe.detectChanges();
      const REPOSITORY: SectionResource = { ...FILE, id: 'content-repo-1', expandable: true };
      const { fixture } = mountWith([REPOSITORY]);
      fixture.componentRef.setInput('resourceDetail', probe.componentInstance.detail());
      fixture.detectChanges();
      let opened = '';
      fixture.componentInstance.openResource.subscribe(id => (opened = id));
      const title = rowOf(fixture, FILE.title).querySelector<HTMLElement>('.node-title-link');
      expect(title?.getAttribute('aria-expanded')).toBe('false');

      title?.click();
      fixture.detectChanges();

      expect(opened).toBe('');
      expect(title?.getAttribute('aria-expanded')).toBe('true');
      expect(rowOf(fixture, FILE.title).querySelector('.node-detail')?.textContent).toContain(
        FILE.title,
      );

      title?.click();
      fixture.detectChanges();
      expect(rowOf(fixture, FILE.title).querySelector('.node-detail')).toBeNull();
    });

    it('asks the page to open a file through Courses', () => {
      const { fixture } = mountWith([FILE]);
      let opened = '';
      fixture.componentInstance.openResource.subscribe(id => (opened = id));

      rowOf(fixture, FILE.title).querySelector<HTMLElement>('.node-title-link')?.click();

      expect(opened).toBe(FILE.id);
    });

    it.each(['html', 'markdown'] as const)('opens a %s resource from the node title', format => {
      const richResource: SectionResource = {
        ...FILE,
        kind: 'LINK',
        url: null,
        richContentFormat: format,
      };
      const { fixture } = mountWith([richResource]);
      let opened = '';
      fixture.componentInstance.openResource.subscribe(id => (opened = id));

      rowOf(fixture, richResource.title).querySelector<HTMLElement>('.node-title-link')?.click();

      expect(opened).toBe(richResource.id);
    });

    it('hides unit configuration, drag hint, and editing actions when canWrite is false', () => {
      const { fixture } = mountWith([FILE]);
      fixture.componentRef.setInput('canWrite', false);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;

      expect(el.querySelector('.unit-head')).toBeNull();
      expect(el.querySelector('.drag-hint')).toBeNull();
      expect(el.querySelector('.node-actions')).toBeNull();
      expect(el.querySelector('li')?.getAttribute('draggable')).toBe('false');
    });

    it('emits openChallenge when a challenge node is clicked in read-only mode', () => {
      const { fixture, section } = unitWhere(s =>
        s.activities.some(
          a => a.type === 'theoretical-challenge' || a.type === 'practical-challenge',
        ),
      );
      fixture.componentRef.setInput('canWrite', false);
      fixture.detectChanges();

      const challengeNode = section.activities.find(
        a =>
          (a.type === 'theoretical-challenge' || a.type === 'practical-challenge') &&
          !!a.challengeId,
      );
      if (!challengeNode) throw new Error('no challenge node in seed section');

      let clickedNode: Activity | undefined;
      fixture.componentInstance.openChallenge.subscribe(node => (clickedNode = node));

      const row = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
        `#roadmap-node-${challengeNode.id}`,
      );
      row?.querySelector<HTMLElement>('button.node-title-link')?.click();

      expect(clickedNode).toEqual(challengeNode);
    });
  });

  it('shows an icon for every node type, the exam too, also in the sober appearance', () => {
    const { fixture } = unitWhere(() => true);
    const types: NodeType[] = [
      'theory',
      'theoretical-challenge',
      'practical-challenge',
      'boss',
      'milestone',
    ];

    for (const type of types) {
      const icon = fixture.componentInstance.iconOf({
        kind: 'node',
        node: { type } as EditableActivity,
      });
      // GenericIcon hides decorative names (trophy, medal…) in the sober appearance.
      expect(DECORATIVE_ICON_NAMES.has(icon)).toBe(false);
    }
  });

  it('opens the challenge creation of the unit, with the way back to the section', () => {
    asProfessor();
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const saveDraft = vi.spyOn(TestBed.inject(NodeDraftStorage), 'save');
    openNewChallenge(fixture);

    component.onCreateChallenge(section.id, {
      title: 'Parcial',
      description: 'Primer parcial',
      nodeType: 'theoretical-challenge',
      difficulty: 'medium',
    });

    const saved = saveDraft.mock.calls[0]?.[0];
    expect(saved?.unitId).toBe(section.id);
    expect(saved?.intent).toBe('challenge');
    expect(saved?.form).toMatchObject({
      title: 'Parcial',
      description: 'Primer parcial',
      nodeType: 'theoretical-challenge',
      difficulty: 'medium',
    });
    expect(component.editing()).not.toBeNull();
    expect(navigate.mock.calls[0]?.[0]).toEqual(['/challenges', 'new']);
    const queryParams = navigate.mock.calls[0]?.[1]?.queryParams;
    expect(queryParams).toMatchObject({
      description: 'Primer parcial',
      difficulty: 'MEDIUM',
      origin: 'course',
      courseCohortId: store().courseCohortId(),
      nodeUnitId: section.id,
      returnUrl: router.url,
      title: 'Parcial',
    });
    expect(queryParams).not.toHaveProperty('type');
  });

  it('always sends a non-empty node name as the Motor title', () => {
    asProfessor();
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    openNewChallenge(fixture);

    component.onCreateChallenge(section.id, {
      title: '  Parcial  ',
      description: '',
    });

    expect(navigate.mock.calls[0]?.[1]?.queryParams).toMatchObject({ title: 'Parcial' });
  });

  it('does not send title in queryParams when the node name matches an existing challenge title', () => {
    asProfessor();
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    const pool = component.challengePoolStore as unknown as {
      catalog: {
        set: (catalog: ChallengePoolCatalog) => void;
      };
    };
    pool.catalog.set({
      THEORETICAL: { status: 'empty', challenges: [] },
      PRACTICAL: {
        status: 'ready',
        challenges: [
          {
            challengeId: 'chal-1',
            type: 'PRACTICAL',
            title: 'Desafío Existente',
            difficulty: 'MEDIUM',
            authorId: 'author-1',
          },
        ],
      },
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    openNewChallenge(fixture);

    component.onCreateChallenge(section.id, {
      title: '  desafío existente  ',
      description: '',
      challengeId: 'chal-1',
    });

    const queryParams = navigate.mock.calls[0]?.[1]?.queryParams as
      Record<string, unknown> | undefined;
    expect(queryParams?.['title']).toBeUndefined();
  });

  it('keeps sending the modality of an existing challenge node to the creation form', () => {
    asProfessor();
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.editNode(section.id, {
      id: 'existing-node',
      name: 'Parcial',
      type: 'practical-challenge',
    } as Activity);

    component.onCreateChallenge(section.id, {
      title: 'Parcial',
      description: '',
      nodeType: 'practical-challenge',
    });

    const queryParams = navigate.mock.calls[0]?.[1]?.queryParams as
      Record<string, unknown> | undefined;
    expect(queryParams?.['type']).toBe('PRACTICAL');
  });

  it('comes back to the same saved node, not a new one, after authoring its challenge', () => {
    asProfessor();
    const section = store()
      .sections()
      .find(candidate => candidate.activities.length > 0);
    expect(section).toBeDefined();
    if (!section) return;
    const node = section.activities[0];
    const first = mount(section.name);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    first.componentInstance.editNode(section.id, node);

    first.componentInstance.onCreateChallenge(section.id, {
      title: 'Nombre que escribió',
      description: '',
      nodeType: 'practical-challenge',
    });
    expect(TestBed.inject(NodeDraftStorage).waitingSectionIds()).not.toEqual([]);
    first.destroy();

    const returned = mount(section.name);
    expect(returned.componentInstance.editing()).toMatchObject({
      isNew: false,
      sectionId: section.id,
      nodeId: node.id,
      title: 'Nombre que escribió',
    });
  });

  it('opens the data of a practical challenge first when editing it from its node', () => {
    asProfessor();
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    component.editNode(section.id, {
      id: 'existing-node',
      name: 'Parcial',
      type: 'practical-challenge',
    } as Activity);

    component.onEditChallenge(section.id, {
      result: {
        title: 'Parcial',
        description: '',
        nodeType: 'practical-challenge',
        challengeId: 'challenge-77',
        usesAi: true,
      },
      challengeTitle: 'Parcial',
      challengeType: 'PRACTICAL',
    } as unknown as Parameters<typeof component.onEditChallenge>[1]);

    // The challenge data comes first; its screen continues to the content from there.
    expect(navigate.mock.calls[0]?.[0]).toEqual(['/challenges', 'challenge-77', 'edit']);
    expect(navigate.mock.calls[0]?.[1]?.queryParams).toMatchObject({
      origin: 'course',
      nodeUnitId: section.id,
      returnUrl: router.url,
    });
  });

  it('does not offer a new challenge in the node dialog: the course creates them on their own page', async () => {
    asProfessor();
    const section = store().sections()[0];
    const fixture = mount(section.name);

    openNewChallenge(fixture);
    await fixture.whenStable();
    fixture.detectChanges();
    openChallengePicker();
    fixture.detectChanges();

    expect(buttonLabels().some(label => label.includes('Crear desafío nuevo'))).toBe(false);
  });

  it('assigns the pool but does not offer challenge authoring to a GESTOR', async () => {
    TestBed.inject(TokenStoreService).setFromMe(meWithRole('GESTOR'));
    const section = store().sections()[0];
    const fixture = mount(section.name);

    openNewChallenge(fixture);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(buttonLabels().some(label => label.includes('Crear desafío nuevo'))).toBe(false);
  });

  it('passes sectionId in queryParams when courseSectionId is provided', () => {
    asProfessor();
    const { fixture, section } = unitWhere(() => true);
    fixture.componentRef.setInput('courseSectionId', 'sec-123');
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.editNode(section.id, {
      id: 'existing-node',
      name: 'Parcial',
      type: 'practical-challenge',
    } as Activity);
    fixture.componentInstance.onCreateChallenge(section.id, {
      title: 'Parcial',
      description: '',
      nodeType: 'practical-challenge',
    });

    const queryParams = navigate.mock.calls[0]?.[1]?.queryParams as
      Record<string, unknown> | undefined;
    expect(queryParams?.['sectionId']).toBe('sec-123');
    expect(queryParams?.['type']).toBe('PRACTICAL');
  });

  it('reopens the new reading with the state it had after uploading its resource', () => {
    const section = store().sections()[0];
    const first = mount(section.name);
    first.componentInstance.newNode(section.id, 'theory', 'roadmapNodes.newContentHeading');
    first.componentInstance.leaveToAddResource({
      title: 'Lectura',
      description: 'Antes de subir el archivo',
      nodeType: 'theory',
      isMandatory: false,
    });
    first.destroy();

    const returned = mount(section.name);
    const editing = returned.componentInstance.editing();

    expect(editing).toMatchObject({
      isNew: true,
      sectionId: section.id,
      heading: 'roadmapNodes.newContentHeading',
      title: 'Lectura',
      description: 'Antes de subir el archivo',
      nodeType: 'theory',
      isMandatory: false,
    });
    expect(Array.isArray(editing?.pendingLink?.knownIds)).toBe(true);
  });

  it('says the section is not a unit, and creates none, when the sync does not bring it', () => {
    const fixture = mount('Subsección que no es unidad');
    const addSection = vi.spyOn(store(), 'addSection');
    const { settle } = holdSync();
    const errorToast = vi.spyOn(TestBed.inject(SaveFeedbackService), 'error');

    fixture.componentInstance.addChallenge();
    settle();
    fixture.detectChanges();

    expect(addSection).not.toHaveBeenCalled();
    expect(fixture.componentInstance.editing()).toBeNull();
    expect(errorToast).toHaveBeenCalledWith(spanishI18n().t('roadmapNodes.unitMissing'));

    // The flag is released: a later click asks again.
    fixture.componentInstance.addChallenge();
    expect(store().syncSections).toHaveBeenCalledTimes(2);
  });

  it('shows why the sync failed instead of saying the section is not a unit', () => {
    const fixture = mount('Sección con sync caída');
    holdSync();
    const errorToast = vi.spyOn(TestBed.inject(SaveFeedbackService), 'error');

    fixture.componentInstance.addChallenge();
    (store() as unknown as { _sectionSync: { set: (s: unknown) => void } })._sectionSync.set({
      status: 'error',
      message: spanishI18n().t('roadmapStore.syncDown'),
      retryable: true,
    });
    fixture.detectChanges();

    const shown = errorToast.mock.calls[0][0];
    expect(shown).toBe(spanishI18n().t('roadmapStore.syncDown'));
    expect(shown).not.toMatch(/Materias|Motor|backend/i);
    expect(shown).toContain('Intentá de nuevo más tarde');
    expect(fixture.componentInstance.editing()).toBeNull();
  });

  it.each([false, 'reject'])(
    'keeps the mounted draft when authoring navigation returns %s',
    async result => {
      asProfessor();
      const { fixture, section } = unitWhere(() => true);
      const component = fixture.componentInstance;
      openNewChallenge(fixture);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
      if (result === 'reject') navigate.mockRejectedValue(new Error('private server detail'));
      else navigate.mockResolvedValue(false);
      const feedback = vi.spyOn(TestBed.inject(SaveFeedbackService), 'error');
      component.onCreateChallenge(section.id, {
        title: 'Prueba',
        description: 'Mi texto',
        nodeType: 'theoretical-challenge',
        allowedRetries: 0,
        timeLimitMinutes: 30,
      });
      expect(component.challengeAuthoring()).toBe(true);
      await vi.waitFor(() => expect(component.challengeAuthoring()).toBe(false));
      expect(component.editing()).not.toBeNull();
      expect(TestBed.inject(NodeDraftStorage).take(section.id)).toBeNull();
      expect(feedback).toHaveBeenCalledWith(
        spanishI18n().t('roadmapNodes.challengeAuthoringFailed'),
      );
    },
  );

  it('refuses navigation if storage cannot preserve the node draft', () => {
    asProfessor();
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    openNewChallenge(fixture);
    vi.spyOn(TestBed.inject(NodeDraftStorage), 'save').mockReturnValue(false);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    component.onCreateChallenge(section.id, { title: 'Prueba', description: '' });
    expect(navigate).not.toHaveBeenCalled();
    expect(component.editing()).not.toBeNull();
    expect(component.challengeAuthoring()).toBe(false);
  });

  it('prevents repeated authoring and preserves the existing node identity and overrides', async () => {
    asProfessor();
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    component.editNode(section.id, {
      id: 'existing-node',
      name: 'Prueba',
      type: 'practical-challenge',
    } as Activity);
    let settle: (value: boolean) => void = () => {
      throw new Error('navigation did not start');
    };
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation(
      () =>
        new Promise<boolean>(resolve => {
          settle = resolve;
        }),
    );
    const form = {
      title: 'Prueba',
      description: 'Texto',
      nodeType: 'practical-challenge' as const,
      availableFrom: '2026-10-24T12:00:00Z',
      allowedRetries: 0,
      timeLimitMinutes: 30,
      allowedItemEffects: ['ABSORB_FAILURE' as const],
      ruleIds: ['previous'],
      ruleMode: 'OR' as const,
    };
    component.onCreateChallenge(section.id, form);
    component.onCreateChallenge(section.id, form);
    expect(navigate).toHaveBeenCalledTimes(1);
    const draft = TestBed.inject(NodeDraftStorage).take(section.id);
    expect(draft?.nodeId).toBe('existing-node');
    expect(draft?.form).toMatchObject(form);
    settle(true);
    await fixture.whenStable();
  });

  function assistantDraft(sectionId: string): NodeWizardDraft {
    return {
      sectionId,
      nodeType: 'theoretical-challenge',
      position: '__start',
      name: 'Prueba',
      description: 'Texto del nodo',
      contentId: '',
      challengeId: '',
      difficulty: 'MEDIUM',
      isMandatory: false,
      livesPolicy: 'RECOVERY',
      usesAi: true,
      available: true,
      availableFromField: '2026-10-24T10:00',
      availableUntilField: '',
      allowedRetriesField: '0',
      timeLimitField: '30',
      ruleIds: ['previous'],
      ruleMode: 'OR',
    };
  }

  it('returns to the assistant with the new draft challenge and never creates a node automatically', () => {
    const section = store().sections()[0];
    const wizard = assistantDraft(section.id);
    vi.spyOn(TestBed.inject(ChallengesService), 'getOwnChallenges').mockReturnValue(
      of(challengePage('DRAFT', 'PRACTICAL')) as unknown as ReturnType<
        ChallengesService['getOwnChallenges']
      >,
    );
    TestBed.inject(NodeDraftStorage).save({
      unitId: section.id,
      courseSectionId: '',
      intent: 'challenge',
      knownIds: [],
      savedAt: Date.now(),
      wizard,
      form: {
        heading: 'roadmapNodes.newChallengeHeading',
        title: wizard.name,
        description: wizard.description,
        url: '',
        isMandatory: false,
        nodeType: wizard.nodeType,
      },
    });
    TestBed.inject(Location).replaceState('/courses/x', '', {
      createdChallengeForNode: { nodeUnitId: section.id, challengeId: 'motor-new-1' },
    });
    const add = vi.spyOn(store(), 'addActivityAt');
    const fixture = mount(section.name);
    expect(add).not.toHaveBeenCalled();
    expect(fixture.componentInstance.editing()).toBeNull();
    expect(fixture.componentInstance.wizardDraft()).toMatchObject({
      ...wizard,
      name: 'Bucles',
      nodeType: 'practical-challenge',
      challengeId: 'motor-new-1',
      difficulty: 'BASIC',
      available: false,
      challengeCreatedNotice: true,
    });
    expect(TestBed.inject(NodeDraftStorage).peek(section.id)?.wizard?.name).toBe('Bucles');
    expect(TestBed.inject(NodeDraftStorage).peek(section.id)?.form.title).toBe('Bucles');
  });

  it('preserves the assistant target unit while using its host as the return anchor', async () => {
    asProfessor();
    const section = store().sections()[0];
    const fixture = mount(section.name);
    const component = fixture.componentInstance;
    component.openWizard(section.id);
    const wizard = assistantDraft('another-unit');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.onWizardCreateChallenge(wizard);
    const saved = TestBed.inject(NodeDraftStorage).take(section.id);
    expect(saved?.wizard?.sectionId).toBe('another-unit');
    expect(saved?.unitId).toBe(section.id);
    expect(navigate.mock.calls[0]?.[1]?.queryParams).toMatchObject({ title: 'Prueba' });
    await fixture.whenStable();
  });

  /** Saves the draft the challenge dialog leaves before going to the authoring form. */
  function saveChallengeDraft(section: Section): void {
    TestBed.inject(NodeDraftStorage).save({
      unitId: section.id,
      courseSectionId: '',
      intent: 'challenge',
      knownIds: [],
      savedAt: Date.now(),
      form: {
        heading: 'roadmapNodes.newChallengeHeading',
        title: 'Bucles',
        description: 'Practicar for',
        url: '',
        isMandatory: false,
        nodeType: 'theoretical-challenge',
        livesPolicy: 'RECOVERY',
      },
    });
  }

  /** Page the Motor returns for the challenge authored from the first unit. */
  function challengePage(
    status: 'DRAFT' | 'PUBLISHED',
    type: 'THEORETICAL' | 'PRACTICAL' = 'THEORETICAL',
  ): {
    content: {
      id: string;
      title: string;
      description: string;
      type: string;
      difficulty: string;
      status: string;
    }[];
  } {
    return {
      content: [
        {
          id: 'motor-new-1',
          title: 'Bucles',
          description: 'Practicar for',
          type,
          difficulty: 'BASIC',
          status,
        },
      ],
    };
  }

  /** Leaves the draft and the history state, and has the Motor answer with that status. */
  function handBack(
    status: 'DRAFT' | 'PUBLISHED',
    type: 'THEORETICAL' | 'PRACTICAL' = 'THEORETICAL',
  ): Section {
    const section = store().sections()[0];
    vi.spyOn(TestBed.inject(ChallengesService), 'getOwnChallenges').mockReturnValue(
      of(challengePage(status, type)) as unknown as ReturnType<
        ChallengesService['getOwnChallenges']
      >,
    );
    saveChallengeDraft(section);
    TestBed.inject(Location).replaceState('/courses/x', '', {
      createdChallengeForNode: { nodeUnitId: section.id, challengeId: 'motor-new-1' },
    });
    return section;
  }

  it('reopens the node dialog with the authored challenge selected and the state it had', () => {
    const location = TestBed.inject(Location);
    const section = handBack('PUBLISHED');
    const add = vi.spyOn(store(), 'addActivityAfterPrevious');

    const fixture = mount(section.name);

    expect(add).not.toHaveBeenCalled();
    expect(fixture.componentInstance.editing()).toMatchObject({
      isNew: true,
      sectionId: section.id,
      heading: 'roadmapNodes.newChallengeHeading',
      title: 'Bucles',
      description: 'Practicar for',
      isMandatory: false,
      nodeType: 'theoretical-challenge',
      challengeId: 'motor-new-1',
      difficulty: 'BASIC',
      livesPolicy: 'RECOVERY',
      available: true,
      challengeCreatedNotice: true,
    });
    expect(location.getState()).not.toHaveProperty('createdChallengeForNode');
  });

  /** Comes back from the content editor of a challenge whose node the creation page made. */
  function handBackLinked(status: 'DRAFT' | 'PUBLISHED', publishVisible: boolean): Section {
    const section = store().sections()[0];
    vi.spyOn(TestBed.inject(ChallengesService), 'getOwnChallenges').mockReturnValue(
      of(challengePage(status, 'THEORETICAL')) as unknown as ReturnType<
        ChallengesService['getOwnChallenges']
      >,
    );
    TestBed.inject(Location).replaceState('/courses/x', '', {
      createdChallengeForNode: {
        nodeUnitId: section.id,
        challengeId: 'motor-new-1',
        nodeId: 'node-linked',
        publishVisible,
      },
    });
    return section;
  }

  it('only reports a challenge whose node already exists, and shows it once published', () => {
    const section = handBackLinked('PUBLISHED', true);
    const availability = vi
      .spyOn(store(), 'updateAvailability')
      .mockImplementation(() => undefined);
    const add = vi.spyOn(store(), 'addActivityAfterPrevious');

    const fixture = mount(section.name);

    expect(fixture.componentInstance.editing()).toBeNull();
    expect(add).not.toHaveBeenCalled();
    expect(availability).toHaveBeenCalledWith('node-linked', true);
  });

  it('keeps the node of a draft challenge hidden', () => {
    const section = handBackLinked('DRAFT', true);
    const availability = vi
      .spyOn(store(), 'updateAvailability')
      .mockImplementation(() => undefined);

    const fixture = mount(section.name);

    expect(fixture.componentInstance.editing()).toBeNull();
    expect(availability).not.toHaveBeenCalled();
  });

  it('keeps hidden a published challenge the teacher did not want visible yet', () => {
    const section = handBackLinked('PUBLISHED', false);
    const availability = vi
      .spyOn(store(), 'updateAvailability')
      .mockImplementation(() => undefined);

    mount(section.name);

    expect(availability).not.toHaveBeenCalled();
  });

  describe('the authored challenge cannot be found (audit ERR-281)', () => {
    const CREATED_MISSING = (): string => spanishI18n().t('roadmapNodes.createdChallengeMissing');

    function expectMissingToast(errorToast: { mock: { calls: unknown[][] } }): void {
      expect(errorToast.mock.calls[0][0]).toBe(CREATED_MISSING());
      expect(CREATED_MISSING()).not.toMatch(/Motor|backend/i);
      expect(CREATED_MISSING()).toContain('Asignalo desde la lista');
    }

    it('tells so when the catalogue does not list it', () => {
      const section = handBack('PUBLISHED');
      vi.spyOn(TestBed.inject(ChallengesService), 'getOwnChallenges').mockReturnValue(
        of({ content: [] }) as unknown as ReturnType<ChallengesService['getOwnChallenges']>,
      );
      const errorToast = vi.spyOn(TestBed.inject(SaveFeedbackService), 'error');

      mount(section.name);

      expectMissingToast(errorToast);
    });

    it('says it could not read it when the catalogue read fails, once: no toast of its own', () => {
      const section = handBack('PUBLISHED');
      const read = vi
        .spyOn(TestBed.inject(ChallengesService), 'getOwnChallenges')
        .mockReturnValue(throwError(() => ({ status: 503 })));
      const errorToast = vi.spyOn(TestBed.inject(SaveFeedbackService), 'error');

      mount(section.name);

      // a failed read is not "it does not exist": it says it could not be read, once
      const failed = spanishI18n().t('roadmapNodes.createdChallengeLookupFailed');
      expect(errorToast).toHaveBeenCalledTimes(1);
      expect(errorToast.mock.calls[0][0]).toBe(failed);
      expect(failed).not.toBe(CREATED_MISSING());
      const options = read.mock.calls[0][1];
      expect(options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    });
  });

  it('turns a new node into a practical challenge node when a practical challenge was authored', async () => {
    const section = handBack('PUBLISHED', 'PRACTICAL');

    const fixture = mount(section.name);
    const dialog = fixture.debugElement.query(By.directive(EntityEditorDialogComponent))
      .componentInstance as EntityEditorDialogComponent;
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.editing()).toMatchObject({
      isNew: true,
      nodeType: 'practical-challenge',
      challengeId: 'motor-new-1',
    });
    expect(dialog.nodeType()).toBe('practical-challenge');
    expect(dialog.challengeId()).toBe('motor-new-1');
  });

  it('retains the title and selected draft across section remounts after the return state is consumed', async () => {
    const section = handBack('DRAFT', 'PRACTICAL');
    const first = mount(section.name);
    await first.whenStable();
    expect(TestBed.inject(NodeDraftStorage).peek(section.id)?.form.title).toBe('Bucles');
    first.destroy();
    const replacement = mount(section.name);
    await replacement.whenStable();
    replacement.detectChanges();
    const dialog = replacement.debugElement.query(By.directive(EntityEditorDialogComponent))
      .componentInstance as EntityEditorDialogComponent;
    expect(dialog.title()).toBe('Bucles');
    expect(dialog.challengeId()).toBe('motor-new-1');
    expect(dialog.available()).toBe(false);
    expect(dialog.selectedChallengeLabel()).toBe('Bucles');
    replacement.componentInstance.cancelEditing();
    expect(TestBed.inject(NodeDraftStorage).peek(section.id)).toBeNull();
  });

  it('reopens a draft challenge unavailable, for the professor to turn on', () => {
    const section = handBack('DRAFT');

    const fixture = mount(section.name);

    expect(fixture.componentInstance.editing()).toMatchObject({
      challengeId: 'motor-new-1',
      available: false,
    });
  });

  it('selects the authored challenge on the dialog already open when the Motor answers later', async () => {
    const section = store().sections()[0];
    const answer = new Subject<ReturnType<typeof challengePage>>();
    vi.spyOn(TestBed.inject(ChallengesService), 'getOwnChallenges').mockReturnValue(
      answer.asObservable() as unknown as ReturnType<ChallengesService['getOwnChallenges']>,
    );
    saveChallengeDraft(section);
    TestBed.inject(Location).replaceState('/courses/x', '', {
      createdChallengeForNode: { nodeUnitId: section.id, challengeId: 'motor-new-1' },
    });

    const fixture = mount(section.name);
    const debugDialog = fixture.debugElement.query(By.directive(EntityEditorDialogComponent));
    if (!debugDialog) throw new Error('the node dialog did not open');
    const dialog = debugDialog.componentInstance as EntityEditorDialogComponent;
    await fixture.whenStable();

    expect(dialog.challengeId()).toBe('');

    answer.next(challengePage('DRAFT'));
    answer.complete();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(dialog.challengeId()).toBe('motor-new-1');
    expect(dialog.canSave()).toBe(true);
    expect(dialog.available()).toBe(false);
    expect(dialog.challengeOptions()[0]?.label).toBe('Bucles');
  });

  it('offers the whole course challenge pool, including other authors’ challenges, in the node dialog', async () => {
    const { fixture } = unitWhere(() => true);
    const pool = fixture.componentInstance.challengePoolStore as unknown as {
      catalog: {
        set: (catalog: ChallengePoolCatalog) => void;
      };
    };
    pool.catalog.set({
      THEORETICAL: {
        status: 'ready',
        challenges: [
          {
            challengeId: 'foreign-1',
            type: 'THEORETICAL',
            title: 'Desafío de otra cátedra',
            difficulty: 'BASIC',
            authorId: 'someone-else',
          },
        ],
      },
      PRACTICAL: { status: 'empty', challenges: [] },
    });
    fixture.detectChanges();

    openNewChallenge(fixture);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    openChallengePicker();
    fixture.detectChanges();

    expect(document.body.textContent).toContain('Desafío de otra cátedra');
  });

  it('keeps the node name when returning from editing its linked challenge, and updates it when choosing a different one', () => {
    const section = store().sections()[0];
    vi.spyOn(TestBed.inject(ChallengesService), 'getOwnChallenges').mockReturnValue(
      of({
        content: [
          {
            id: 'challenge-x',
            title: 'Bucles',
            description: 'Practicar for',
            type: 'THEORETICAL',
            difficulty: 'BASIC',
            status: 'PUBLISHED',
          },
          {
            id: 'challenge-y',
            title: 'Recursión',
            description: 'Practicar recursión',
            type: 'THEORETICAL',
            difficulty: 'BASIC',
            status: 'PUBLISHED',
          },
        ],
      }) as unknown as ReturnType<ChallengesService['getOwnChallenges']>,
    );

    // 1. Returning from editing linked challenge X: keeps name 'Ejercicio 3', updates challengeTitle to 'Bucles'
    TestBed.inject(NodeDraftStorage).save({
      unitId: section.id,
      courseSectionId: '',
      intent: 'challenge',
      knownIds: [],
      savedAt: Date.now(),
      form: {
        heading: 'roadmapNodes.newChallengeHeading',
        title: 'Ejercicio 3',
        description: 'Practicar for',
        url: '',
        isMandatory: false,
        nodeType: 'theoretical-challenge',
        livesPolicy: 'RECOVERY',
        challengeId: 'challenge-x',
      },
    });
    TestBed.inject(Location).replaceState('/courses/x', '', {
      createdChallengeForNode: { nodeUnitId: section.id, challengeId: 'challenge-x' },
    });

    const fixture = mount(section.name);
    expect(fixture.componentInstance.editing()?.title).toBe('Ejercicio 3');
    expect(fixture.componentInstance.editing()?.challengeTitle).toBe('Bucles');
    expect(fixture.componentInstance.editing()?.challengeId).toBe('challenge-x');
    fixture.destroy();

    // 2. Returning from creating/choosing a different challenge Y: takes challenge title 'Recursión'
    TestBed.inject(NodeDraftStorage).save({
      unitId: section.id,
      courseSectionId: '',
      intent: 'challenge',
      knownIds: [],
      savedAt: Date.now(),
      form: {
        heading: 'roadmapNodes.newChallengeHeading',
        title: 'Ejercicio 3',
        description: 'Practicar for',
        url: '',
        isMandatory: false,
        nodeType: 'theoretical-challenge',
        livesPolicy: 'RECOVERY',
        challengeId: 'challenge-x',
      },
    });
    TestBed.inject(Location).replaceState('/courses/x', '', {
      createdChallengeForNode: { nodeUnitId: section.id, challengeId: 'challenge-y' },
    });

    const fixtureDifferent = mount(section.name);
    expect(fixtureDifferent.componentInstance.editing()?.title).toBe('Recursión');
    expect(fixtureDifferent.componentInstance.editing()?.challengeTitle).toBe('Recursión');
    expect(fixtureDifferent.componentInstance.editing()?.challengeId).toBe('challenge-y');
  });
});
