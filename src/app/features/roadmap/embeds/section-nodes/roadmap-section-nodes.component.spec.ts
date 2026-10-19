import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { DECORATIVE_ICON_NAMES } from '@2026-p4-fe/ui';
import { Observable, map, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import type { Activity, NodeType, Section } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { provideRoadmapEditorTesting } from '../roadmap-editor.testing';
import { RoadmapSectionNodesComponent } from './roadmap-section-nodes.component';
import type { SectionResource } from './section-resource';

describe('RoadmapSectionNodesComponent (roadmap nodes of a Courses section)', () => {
  type Fixture = ComponentFixture<RoadmapSectionNodesComponent>;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRoadmapEditorTesting(),
        {
          provide: ChallengesService,
          useValue: {
            getChallengeVersions: (): Observable<{ retries: number }[]> => of([{ retries: 2 }]),
            getOwnChallenges: (): Observable<{ content: never[] }> => of({ content: [] }),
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

  /** First unit of the seed that matches, with its nodes mounted. */
  function unitWhere(match: (section: Section) => boolean): { fixture: Fixture; section: Section } {
    const section = store().sections().find(match);
    if (!section) throw new Error('the seed has no unit to test against');
    return { fixture: mount(section.name), section };
  }

  function firstNodeWhere(match: (activity: Activity) => boolean): {
    fixture: Fixture;
    section: Section;
    node: Activity;
  } {
    const { fixture, section } = unitWhere(s => s.activities.some(match));
    const node = section.activities.find(match);
    if (!node) throw new Error('the seed has no node to test against');
    return { fixture, section, node };
  }

  function text(fixture: Fixture): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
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

    component.addChallenge();
    expect(component.editing()?.sectionId).toBe(section.id);
    component.onSave({ title: 'Parcial', description: '', nodeType: 'boss' });
    fixture.detectChanges();

    const node = store().sectionById(section.id)?.activities.at(-1);
    expect(node?.name).toBe('Parcial');
    expect(node?.type).toBe('boss');
    expect(component.detailsOf({ kind: 'node', node: node! })).toContain('Examen final');
    expect(component.editing()).toBeNull();
  });

  it('shows «Obligatorio» / «Opcional» for challenge and exam nodes as well', () => {
    const { fixture } = unitWhere(() => true);
    const component = fixture.componentInstance;

    const mandatoryChallenge: Activity = {
      id: 'ch-1',
      name: 'Desafío teórico',
      type: 'theoretical-challenge',
      isMandatory: true,
      allowedRetries: 1,
      positionX: 0,
      positionY: 0,
    };
    const optionalChallenge: Activity = {
      id: 'ch-2',
      name: 'Desafío práctico',
      type: 'practical-challenge',
      isMandatory: false,
      allowedRetries: 1,
      positionX: 0,
      positionY: 0,
    };
    const examNode: Activity = {
      id: 'ex-1',
      name: 'Examen final',
      type: 'boss',
      isMandatory: true,
      allowedRetries: 1,
      positionX: 0,
      positionY: 0,
    };
    const milestoneNode: Activity = {
      id: 'm-1',
      name: 'Hito',
      type: 'milestone',
      isMandatory: true,
      allowedRetries: 0,
      positionX: 0,
      positionY: 0,
    };

    expect(component.detailsOf({ kind: 'node', node: mandatoryChallenge })).toContain(
      'Obligatorio',
    );
    expect(component.detailsOf({ kind: 'node', node: optionalChallenge })).toContain('Opcional');
    expect(component.detailsOf({ kind: 'node', node: examNode })).toContain('Obligatorio');
    expect(component.detailsOf({ kind: 'node', node: milestoneNode })).not.toContain('Obligatorio');
    expect(component.detailsOf({ kind: 'node', node: milestoneNode })).not.toContain('Opcional');
  });

  it('opens the full node dialog for a new challenge of the unit («Añadir contenido → Desafío»)', () => {
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;

    expect(() => buttonByText(fixture, '+ Nodo')).toThrow();
    // The assistant button moved out of the units (sections workspace of the course).
    expect(() => buttonByText(fixture, 'Asistente')).toThrow();

    component.addChallenge();
    fixture.detectChanges();

    expect(component.editing()).toMatchObject({
      isNew: true,
      sectionId: section.id,
      nodeType: 'theoretical-challenge',
      heading: 'roadmapNodes.newChallengeHeading',
    });
    expect(document.body.textContent).toContain('Nuevo desafío');
  });

  it('shows its dialogs at the end of the body, out of the section card, and removes them on close', () => {
    const { fixture } = unitWhere(() => true);
    const host = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance;

    component.addChallenge();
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

  it('does nothing on «Desafío» while the section is not a unit of the roadmap', () => {
    const fixture = mount('Sección nueva que todavía no se sincronizó');

    fixture.componentInstance.addChallenge();

    expect(fixture.componentInstance.editing()).toBeNull();
  });

  it('changes only the biome of the unit, keeping the name and XP threshold of Courses', () => {
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    const save = vi.spyOn(store(), 'editSection');
    const other = section.biome === 'Snow' ? 'Desert' : 'Snow';

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Bioma de la unidad');
    expect(component.biomeOptions().map(o => o.value)).toContain('pirate');

    component.changeBiome(section.biome ?? 'Forest');
    expect(save).not.toHaveBeenCalled();

    component.changeBiome(other);
    expect(save).toHaveBeenCalledWith(section.id, {
      name: section.name,
      xpThreshold: section.xpThreshold,
      biome: other,
    });
    expect(store().sectionById(section.id)?.biome).toBe(other);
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
    const { fixture, section, node } = firstNodeWhere(() => true);
    const component = fixture.componentInstance;

    component.editNode(section.id, node);
    component.onSave({ title: 'Nuevo nombre', description: 'Otra', nodeType: node.type });

    const saved = store()
      .sectionById(section.id)
      ?.activities.find(a => a.id === node.id);
    expect(saved?.name).toBe('Nuevo nombre');
    expect(saved?.description).toBe('Otra');
    expect(saved?.isMandatory).toBe(node.isMandatory);
    expect(saved?.allowedRetries).toBe(node.allowedRetries);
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

  it('moves a node down and disables moving the first up and the last down', () => {
    const { fixture, section } = unitWhere(s => s.activities.length >= 2);
    const root = fixture.nativeElement as HTMLElement;
    const up = root.querySelectorAll<HTMLButtonElement>('[aria-label="Subir nodo"]');
    const down = root.querySelectorAll<HTMLButtonElement>('[aria-label="Bajar nodo"]');
    const [first, second] = section.activities;

    expect(up[0].disabled).toBe(true);
    expect(down[down.length - 1].disabled).toBe(true);

    down[0].click();
    fixture.detectChanges();

    expect(nodeIds(section.id).slice(0, 2)).toEqual([second.id, first.id]);
  });

  it('removes a node from its row button, named in its accessible label, once confirmed', () => {
    const { fixture, section, node } = firstNodeWhere(() => true);
    const remove = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      `[aria-label="Quitar el nodo ${node.name}"]`,
    );

    remove?.click();
    fixture.detectChanges();
    // Removing is destructive: the row button only asks, the node is still there.
    expect(fixture.componentInstance.pendingRemoval()).toMatchObject({ kind: 'node', node });
    expect(nodeIds(section.id)).toContain(node.id);

    fixture.componentInstance.confirmRemoval();
    fixture.detectChanges();

    expect(nodeIds(section.id)).not.toContain(node.id);
  });

  it('marks a unit hidden in Courses, which keeps its nodes, and leaves a visible one unmarked', () => {
    const [hidden, shown] = store().sections();
    hidden.visible = false;

    expect(text(mount(hidden.name))).toContain('Oculta para estudiantes');
    expect(text(mount(shown.name))).not.toContain('Oculta para estudiantes');
  });

  it('keeps the node when the removal is cancelled', () => {
    const { fixture, section, node } = firstNodeWhere(() => true);
    const component = fixture.componentInstance;

    component.removeRow({ kind: 'node', node });
    component.cancelRemoval();

    expect(component.pendingRemoval()).toBeNull();
    expect(nodeIds(section.id)).toContain(node.id);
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
    expect(fixture.componentInstance.detailsOf({ kind: 'node', node: destNode! })).toContain(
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

    expect(text(fixture)).toContain('Unidad abierta desde el inicio');
    expect(component.unitCandidates(second.id).map(c => c.id)).toEqual([first.id]);

    component.openUnitRules();
    fixture.detectChanges();
    expect(document.body.textContent).toContain(`Reglas de la unidad «${second.name}»`);

    component.onUnitRulesSave(second.id, { mode: 'AND', prerequisiteIds: [first.id] });
    fixture.detectChanges();

    expect(store().sectionById(second.id)?.prerequisiteSectionIds).toEqual([first.id]);
    expect(component.unitRulesOpen()).toBe(false);
    expect(text(fixture)).toContain(`Se abre al completar: ${first.name}`);
  });

  it('makes a new node require the last node of its unit', () => {
    const { fixture, section } = unitWhere(s => s.activities.length > 0);
    const component = fixture.componentInstance;
    const previous = section.activities.at(-1);

    component.addChallenge();
    component.onSave({ title: 'Nodo encadenado', description: '', nodeType: 'theory' });
    fixture.detectChanges();

    const created = store().sectionById(section.id)?.activities.at(-1);
    expect(created?.name).toBe('Nodo encadenado');
    expect(
      store()
        .connections()
        .filter(c => c.nodeDestinationId === created?.id)
        .map(c => c.nodeOriginId),
    ).toEqual([previous?.id]);
    expect(component.detailsOf({ kind: 'node', node: created! })).toContain(
      `Requiere: ${previous?.name}`,
    );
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

    expect(component.editing()).not.toBeNull();
    expect(availability).not.toHaveBeenCalled();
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
      expect(fixture.componentInstance.detailsOf({ kind: 'node', node })).toContain(
        'Desafío dado de baja: elegí otro',
      );
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelectorAll('.node-flag')).toHaveLength(1);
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
    vi.spyOn(challenges, 'getChallengeVersions').mockReturnValue(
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
      expect(fixture.componentInstance.detailsOf({ kind: 'node', node: saved! })).toContain(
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
      expect(fixture.componentInstance.detailsOf({ kind: 'node', node: updated! })).toContain(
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
      expect(fixture.componentInstance.detailsOf(linkRow!)).toContain('Lectura sin configurar');
      expect(rowOf(fixture, LINK.title).querySelector('a')?.getAttribute('href')).toBe(LINK.url);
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
      expect(removed).toEqual([]);
      // The material is deleted from the course, not unlinked: the confirmation says so.
      expect(component.removalTexts(row).lead).toBe('roadmapNodes.removeResourceConfirmLead');

      component.confirmRemoval();

      expect(removed).toEqual([FILE.id]);
      expect(component.pendingRemoval()).toBeNull();
    });

    it('offers every node action on a resource; move moves it in the section', () => {
      const { fixture } = mountWith([FILE]);
      const row = rowOf(fixture, FILE.title);
      const labels = Array.from(row.querySelectorAll('generic-button')).map(
        b => b.textContent?.trim() ?? '',
      );

      expect(labels.some(l => l.includes('Editar'))).toBe(true);
      // Rules are edited inside the node dialog now: no separate button on the row.
      expect(labels.some(l => l.includes('Reglas'))).toBe(false);
      expect(labels).toContain('✕');
      expect(row.querySelector<HTMLButtonElement>('[aria-label="Subir nodo"]')?.disabled).toBe(
        false,
      );
      expect(row.querySelector<HTMLButtonElement>('[aria-label="Bajar nodo"]')?.disabled).toBe(
        true,
      );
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

    it('asks the page to open a file through Courses', () => {
      const { fixture } = mountWith([FILE]);
      let opened = '';
      fixture.componentInstance.openResource.subscribe(id => (opened = id));

      rowOf(fixture, FILE.title).querySelector<HTMLElement>('.node-title-link')?.click();

      expect(opened).toBe(FILE.id);
    });

    it('moves a pending resource up above a node and converts it to a reading node', () => {
      const { fixture, section } = mountWith([FILE]);
      const component = fixture.componentInstance;
      const resourceRow = component.rows().find(r => r.kind === 'resource');
      if (!resourceRow) throw new Error('no resource row');

      expect(component.canMoveUp(resourceRow)).toBe(true);

      component.moveRow(section.id, resourceRow, 'up');
      fixture.detectChanges();

      const created = store()
        .sectionById(section.id)
        ?.activities.find(a => a.contentId === FILE.id);
      expect(created).toBeDefined();
      expect(created?.name).toBe(FILE.title);
      expect(created?.type).toBe('theory');
    });

    it('sets dataTransfer payload on row dragstart', () => {
      const { fixture } = mountWith([FILE]);
      const component = fixture.componentInstance;
      const row = component.rows()[0];
      const dataStore: Record<string, string> = {};
      const fakeEvent = {
        preventDefault: vi.fn(),
        dataTransfer: {
          setData: (type: string, val: string) => {
            dataStore[type] = val;
          },
          effectAllowed: '',
        },
      } as unknown as DragEvent;

      component.onRowDragStart(fakeEvent, row);

      expect(component.dragRow()).toBe(row);
      expect(dataStore['text/plain']).toBe(component.rowKey(row));
      expect(fakeEvent.dataTransfer?.effectAllowed).toBe('move');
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

      const row = rowOf(fixture, challengeNode.name);
      row.querySelector<HTMLElement>('generic-button.node-title-link')?.click();

      expect(clickedNode).toEqual(challengeNode);
    });

    it('presents biomeOptions without emojis', () => {
      const { fixture } = unitWhere(() => true);
      const options = fixture.componentInstance.biomeOptions();

      expect(options.length).toBeGreaterThan(0);
      for (const opt of options) {
        expect(opt.label).not.toMatch(/[\uD800-\uDBFF][\uDC00-\uDFFF]/);
      }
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
      const icon = fixture.componentInstance.iconOf({ kind: 'node', node: { type } as Activity });
      // GenericIcon hides decorative names (trophy, medal…) in the sober appearance.
      expect(DECORATIVE_ICON_NAMES.has(icon)).toBe(false);
    }
  });

  it('opens the challenge creation filled with the node editor choices', () => {
    const { fixture, section } = unitWhere(() => true);
    const component = fixture.componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    component.addChallenge();
    component.onCreateChallenge(section.id, {
      title: 'Bucles',
      description: 'Practicar for',
      nodeType: 'practical-challenge',
      difficulty: 'ADVANCED',
    });

    expect(component.editing()).toBeNull();
    expect(navigate.mock.calls[0]?.[0]).toEqual(['/challenges', 'new']);
    const queryParams = navigate.mock.calls[0]?.[1]?.queryParams;
    // The modality is chosen in the creation form, not fixed by the node editor.
    expect(queryParams).not.toHaveProperty('type');
    expect(queryParams).toMatchObject({
      nodeChallengeType: 'PRACTICAL',
      title: 'Bucles',
      description: 'Practicar for',
      difficulty: 'ADVANCED',
      origin: 'course',
      nodeUnitId: section.id,
    });
  });

  /**
   * Leaves the id of a challenge authored from the first unit's editor in the history state, and
   * has the Motor answer it with that status.
   */
  function handBack(status: 'DRAFT' | 'PUBLISHED'): Section {
    const section = store().sections()[0];
    vi.spyOn(TestBed.inject(ChallengesService), 'getOwnChallenges').mockReturnValue(
      of({
        content: [
          {
            id: 'motor-new-1',
            title: 'Bucles',
            description: 'Practicar for',
            type: 'THEORETICAL',
            difficulty: 'BASIC',
            status,
          },
        ],
      }) as unknown as ReturnType<ChallengesService['getOwnChallenges']>,
    );
    TestBed.inject(Location).replaceState('/courses/x', '', {
      createdChallengeForNode: { nodeUnitId: section.id, challengeId: 'motor-new-1' },
    });
    return section;
  }

  it('creates the node of a challenge authored from its editor, only once', () => {
    const location = TestBed.inject(Location);
    const section = handBack('PUBLISHED');
    const add = vi.spyOn(store(), 'addActivityAfterPrevious');

    const fixture = mount(section.name);
    mount(section.name);
    fixture.detectChanges();

    // The in-memory roadmap invents its own challenge ids, so the request is what is checked.
    expect(add).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledWith(
      section.id,
      expect.objectContaining({
        name: 'Bucles',
        type: 'theoretical-challenge',
        difficulty: 'BASIC',
        challengeId: 'motor-new-1',
        description: 'Practicar for',
        available: true,
      }),
    );
    expect(location.getState()).not.toHaveProperty('createdChallengeForNode');
  });

  it('creates the node of a draft challenge unavailable, for the professor to turn on', () => {
    const section = handBack('DRAFT');
    const add = vi.spyOn(store(), 'addActivityAfterPrevious');

    mount(section.name);

    expect(add).toHaveBeenCalledWith(
      section.id,
      expect.objectContaining({ challengeId: 'motor-new-1', available: false }),
    );
  });

  it('reopens the node editor as it was when the challenge creation is cancelled', () => {
    const section = store().sections()[0];
    TestBed.inject(Location).replaceState('/courses/x', '', {
      reopenNodeEditor: {
        nodeUnitId: section.id,
        title: 'Bucles',
        description: 'Practicar for',
        type: 'PRACTICAL',
      },
    });

    const fixture = mount(section.name);

    expect(fixture.componentInstance.editing()).toEqual(
      expect.objectContaining({
        isNew: true,
        sectionId: section.id,
        title: 'Bucles',
        description: 'Practicar for',
        nodeType: 'practical-challenge',
      }),
    );
    expect(TestBed.inject(Location).getState()).not.toHaveProperty('reopenNodeEditor');
  });

  it("offers only the teacher's own published challenges in the node editor", () => {
    const own = (id: string, status: string, type: string): Record<string, string> => ({
      id,
      status,
      type,
      title: id,
      difficulty: 'BASIC',
      authorId: 'me',
    });
    const service = TestBed.inject(ChallengesService);
    const read = vi.spyOn(service, 'getOwnChallenges').mockReturnValue(
      of({
        content: [
          own('pub', 'PUBLISHED', 'THEORETICAL'),
          own('draft', 'DRAFT', 'PRACTICAL'),
          own('old', 'ARCHIVED', 'PRACTICAL'),
        ],
      }) as unknown as ReturnType<ChallengesService['getOwnChallenges']>,
    );
    const { fixture } = unitWhere(() => true);

    fixture.componentInstance.addChallenge();
    const catalog = fixture.componentInstance.ownChallenges();

    expect(read).toHaveBeenCalledWith(expect.objectContaining({ status: 'PUBLISHED' }));
    expect(catalog.THEORETICAL.challenges.map(c => c.challengeId)).toEqual(['pub']);
    expect(catalog.PRACTICAL.status).toBe('empty');
  });
});
