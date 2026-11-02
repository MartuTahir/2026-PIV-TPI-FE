import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type {
  Activity,
  Connection,
  EditableActivity,
  Roadmap,
  RoadmapRelation,
  Section,
} from '../../data-access/roadmap/roadmap.models';
import { isEditableActivity } from '../../data-access/roadmap/roadmap.models';
import { CourseRoadmapsService } from '../../data-access/course-roadmaps/course-roadmaps.service';
import { CohortGroupsService } from '../../../courses/data-access/cohort-groups.service';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { editedNodeWith } from '../../ui/entity-editor-dialog/editor-mappers';
import { GraphEditorPageComponent } from './graph-editor-page.component';

/** The six-node scene of docs/roadmap/graph-editor-handoff.md, with fixture ids A–F. */
function fixture(): {
  sections: Section[];
  connections: Connection[];
  relations: RoadmapRelation[];
} {
  const node = (id: string, name: string, extra: Partial<Activity> = {}): Activity => ({
    id,
    name,
    type: 'theoretical-challenge',
    isMandatory: true,
    positionX: 0,
    positionY: 0,
    ...extra,
  });
  const sections: Section[] = [
    {
      id: 'u1',
      name: 'Fundamentos',
      order: 0,
      xpThreshold: 0,
      activities: [
        node('A', 'Introducción'),
        node('D', 'Lectura extra', { type: 'theory', isMandatory: false }),
      ],
    },
    {
      id: 'u2',
      name: 'Práctica',
      order: 1,
      xpThreshold: 0,
      activities: [
        node('B', 'Práctica guiada', { type: 'practical-challenge' }),
        node('C', 'Cuestionario'),
      ],
    },
    {
      id: 'u3',
      name: 'Proyecto',
      order: 2,
      xpThreshold: 0,
      activities: [
        node('E', 'Entrega final', {
          type: 'practical-challenge',
          rule: {
            op: 'AND',
            minXp: 200,
            operands: [
              { elementId: 'A' },
              { op: 'OR', minXp: 0, operands: [{ elementId: 'B' }, { elementId: 'C' }] },
            ],
          },
        }),
        node('F', 'Validación final'),
      ],
    },
  ];
  const connections: Connection[] = [
    { id: 'ae', nodeOriginId: 'A', nodeDestinationId: 'E' },
    { id: 'be', nodeOriginId: 'B', nodeDestinationId: 'E' },
    { id: 'ce', nodeOriginId: 'C', nodeDestinationId: 'E' },
    { id: 'ef', nodeOriginId: 'E', nodeDestinationId: 'F' },
  ];
  const relations: RoadmapRelation[] = [
    {
      id: 'r1',
      sourceId: 'A',
      targetId: 'B',
      relationType: 'RECOMMENDS',
      visible: true,
      affectsUnlock: false,
    },
    {
      id: 'r2',
      sourceId: 'D',
      targetId: 'C',
      relationType: 'RELATED_TO',
      label: 'Lectura de apoyo',
      visible: false,
      affectsUnlock: false,
    },
  ];
  return { sections, connections, relations };
}

interface Mounted {
  page: GraphEditorPageComponent;
  view: ComponentFixture<GraphEditorPageComponent>;
  saveRules: ReturnType<typeof vi.fn>;
  addRelation: ReturnType<typeof vi.fn>;
  editActivity: ReturnType<typeof vi.fn>;
  updateRelation: ReturnType<typeof vi.fn>;
  removeRelation: ReturnType<typeof vi.fn>;
  sectionsSignal: ReturnType<typeof signal<Section[]>>;
}

function mount(query: Record<string, string> = { node: 'E' }): Mounted {
  const { sections, connections, relations } = fixture();
  const roadmap: Roadmap = {
    courseCohortId: 'course-1',
    name: 'Programación',
    sections,
    connections,
    relations,
  };
  const params = new BehaviorSubject(convertToParamMap({ id: 'course-1' }));
  const queryParams = new BehaviorSubject(convertToParamMap(query));
  const saveRules = vi.fn();
  const addRelation = vi.fn();
  const editActivity = vi.fn();
  const updateRelation = vi.fn();
  const removeRelation = vi.fn();
  const sectionsSignal = signal(sections);
  TestBed.configureTestingModule({
    imports: [GraphEditorPageComponent],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideSpanishI18n(),
      {
        provide: CourseRoadmapsService,
        useValue: {
          listResource: () => ({
            value: signal([]),
            error: signal(null),
            isLoading: signal(false),
          }),
        },
      },
      {
        provide: CohortGroupsService,
        useValue: { listGroups: () => ({ value: signal([]), error: signal(null) }) },
      },
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: params,
          queryParamMap: queryParams,
          snapshot: { paramMap: params.value, queryParamMap: queryParams.value },
          parent: { paramMap: params, snapshot: { paramMap: params.value } },
        },
      },
      {
        provide: RoadmapStore,
        useValue: {
          roadmap: signal(roadmap),
          roadmapStatus: signal('ready'),
          sections: sectionsSignal,
          connections: signal(connections),
          courseCohortId: signal('course-1'),
          roadmapId: signal(null),
          selectedGroupId: signal(null),
          availableGroups: signal([]),
          loadMaterials: vi.fn(),
          materialChoicesOf: vi.fn(() => ({ status: 'unmatched', materials: [] })),
          sectionById: (id: string): Section | undefined =>
            sectionsSignal().find(section => section.id === id),
          ensureOpen: vi.fn(),
          reload: vi.fn(),
          saveRules,
          addRelation,
          editActivity,
          updateRelation,
          removeRelation,
          // The real store words the error from its code; here the screen's own text is enough.
          failureMessage: (_err: unknown, fallback: string): string => fallback,
        },
      },
    ],
  });
  const view = TestBed.createComponent(GraphEditorPageComponent);
  view.detectChanges();
  return {
    page: view.componentInstance,
    view,
    saveRules,
    addRelation,
    editActivity,
    updateRelation,
    removeRelation,
    sectionsSignal,
  };
}

/** The relation of the list that goes from `source` to `target`. */
function relationOf(
  page: GraphEditorPageComponent,
  source: string,
  target: string,
): ReturnType<GraphEditorPageComponent['relations']>[number] {
  const relation = page
    .relations()
    .find(item => item.sourceId === source && item.targetId === target);
  if (!relation) throw new Error(`No relation ${source} → ${target}`);
  return relation;
}

/** A callback the first call of a store command received (`index` is its argument position). */
function callbackOf(command: ReturnType<typeof vi.fn>, index: number): () => void {
  const callback: unknown = command.mock.calls[0]?.[index];
  if (typeof callback !== 'function') throw new Error(`No callback at argument ${index}`);
  return callback as () => void;
}

/** A node of the fixture exactly as the store holds it, for payloads built from it. */
function savedActivity(id: string): EditableActivity {
  const activity = fixture()
    .sections.flatMap(section => section.activities)
    .find(candidate => candidate.id === id);
  if (!activity || !isEditableActivity(activity)) throw new Error(`No editable node ${id}`);
  return activity;
}

/** The scene plus a fourth unit with `count` addable nodes, to push the search past its cap. */
function withExerciseUnit(sections: readonly Section[], count: number): Section[] {
  const activities: Activity[] = Array.from({ length: count }, (_, index) => ({
    id: `X${index + 1}`,
    name: `Ejercicio ${index + 1}`,
    type: 'theoretical-challenge',
    isMandatory: true,
    positionX: 0,
    positionY: 0,
  }));
  return [...sections, { id: 'u4', name: 'Ejercicios', order: 3, xpThreshold: 0, activities }];
}

/** Ids of the rows the «Agregar requisito» popover shows, in display order. */
function resultIds(page: GraphEditorPageComponent): string[] {
  return page.pickerResults().map(row => row.id);
}

/** Text of an element with its whitespace collapsed, as the teacher reads it. */
function textOf(element: Element | null | undefined): string {
  return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function hostOf(view: ComponentFixture<GraphEditorPageComponent>): HTMLElement {
  return view.nativeElement as HTMLElement;
}

/** Summary of E's saved rule: A and (B or C), at least 200 XP. */
const INITIAL = 'Introducción y (Práctica guiada o Cuestionario) · ≥ 200 XP';
/** E's rule after its subgroup turns from OR into AND. */
const SUBGROUP_AND = 'Introducción y (Práctica guiada y Cuestionario) · ≥ 200 XP';

/*
 * Status line under the node name («Se desbloquea automáticamente» or «🔒 3 requisitos · Todos ·
 * ≥ 200 XP»). It is the teacher's one-glance answer to "can a student open this node?", so it
 * must count every requirement, show the mode and XP only when they mean something, and follow
 * the draft being edited rather than the saved rule (docs/roadmap/learning-map-inspector.md, Head).
 */
describe('Learning map inspector · status line', () => {
  afterEach(() => TestBed.resetTestingModule());

  /*
   * A node without a rule opens on its own; the line says so and carries no tooltip
   * (inspector doc, Node view · Head).
   * Given the scene, when the teacher selects A (no rule),
   * then the line is unlocked with the automatic text and an empty full rule.
   */
  it('reads «Se desbloquea automáticamente» for a node without a rule', () => {
    const { page } = mount();

    page.onSelectNode({ id: 'A' });

    expect(page.unlockState()).toEqual({
      locked: false,
      text: 'Se desbloquea automáticamente',
      full: '',
    });
  });

  /*
   * Every leaf counts, nested ones included; the root mode and a positive minimum XP follow, and
   * the whole rule in words goes to the tooltip (inspector doc, Head).
   * Given E with «A and (B or C) · ≥ 200 XP», when it is the selected node,
   * then the line reads «3 requisitos · Todos · ≥ 200 XP» and `full` is the summary.
   */
  it('counts every requirement of a nested rule, with the root mode and the minimum XP', () => {
    const { page } = mount();

    expect(page.selectedId()).toBe('E');
    expect(page.unlockState()).toEqual({
      locked: true,
      text: '3 requisitos · Todos · ≥ 200 XP',
      full: INITIAL,
    });
    expect(page.unlockState().full).toBe(page.summary());
  });

  /*
   * One requirement has nothing to combine, so the mode is left out and the count is singular
   * (design decision: «Todos / Cualquiera» only means something with two or more).
   * Given F, whose only requirement is E, when it is selected,
   * then the line reads «1 requisito» with no mode.
   */
  it('uses the singular and leaves the mode out with a single requirement', () => {
    const { page } = mount();

    page.onSelectNode({ id: 'F' });

    expect(page.unlockState()).toEqual({
      locked: true,
      text: '1 requisito',
      full: 'Entrega final',
    });
  });

  /*
   * The line follows the draft, and its mode is the root operator once there are two leaves
   * (inspector doc, Head).
   * Given F with E, when the teacher adds A and then switches the root to «Cualquiera»,
   * then the line reads «2 requisitos · Todos» and then «2 requisitos · Cualquiera».
   */
  it('shows the mode once the draft has two requirements, following the root operator', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'F' });

    page.addRequirement('A');
    expect(page.unlockState().text).toBe('2 requisitos · Todos');

    page.setMatch('OR');
    expect(page.unlockState().text).toBe('2 requisitos · Cualquiera');
    expect(page.unlockState().full).toBe('Entrega final o Introducción');
  });

  /*
   * A minimum of 0 XP asks for nothing, so only a positive one is mentioned (inspector doc,
   * «XP mínimo · Opcional»).
   * Given F, when the root minimum is typed as 0 and then as 150,
   * then the first leaves the line as «1 requisito» and the second adds «≥ 150 XP».
   */
  it('mentions the minimum XP only when it is positive', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'F' });

    page.setXp(0, '0');
    expect(page.unlockState().text).toBe('1 requisito');

    page.setXp(0, '150');
    expect(page.unlockState()).toEqual({
      locked: true,
      text: '1 requisito · ≥ 150 XP',
      full: 'Entrega final · ≥ 150 XP',
    });
  });

  /*
   * A rule that asks only for XP still locks the node (backend contract: a root `minXp` is a
   * condition on its own).
   * Given A without a rule, when the teacher types a root minimum of 100 XP,
   * then the line is locked and reads only «≥ 100 XP».
   */
  it('locks a node whose draft asks only for a minimum XP', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'A' });

    page.setXp(0, '100');

    expect(page.unlockState()).toEqual({ locked: true, text: '≥ 100 XP', full: '≥ 100 XP' });
  });

  /*
   * «Con requisitos» without requirements yet is not «automático»: the line tells the teacher the
   * rule is still empty (inspector doc, Unlock tab step 1).
   * Given A without a rule, when the teacher picks «Con requisitos»,
   * then the line stays unlocked and reads «Sin requisitos todavía».
   */
  it('reads «Sin requisitos todavía» while «Con requisitos» has nothing yet', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'A' });

    page.setUnlockChoice('rules');

    expect(page.unlockState()).toEqual({
      locked: false,
      text: 'Sin requisitos todavía',
      full: '',
    });
  });

  /*
   * The rendered line: lock state as a class, the whole rule as its tooltip (inspector doc, Head).
   * Given E rendered, then the line is locked with the rule in `title`;
   * when A is selected, then the lock and the tooltip go away.
   */
  it('renders the lock and puts the whole rule in the tooltip', () => {
    const { page, view } = mount();
    const line = (): HTMLElement | null => hostOf(view).querySelector('.unlock-state');

    expect(line()?.classList.contains('is-locked')).toBe(true);
    expect(line()?.getAttribute('title')).toBe(INITIAL);
    expect(textOf(line()?.querySelector('.unlock-text'))).toBe('3 requisitos · Todos · ≥ 200 XP');

    page.onSelectNode({ id: 'A' });
    view.detectChanges();

    expect(line()?.classList.contains('is-locked')).toBe(false);
    expect(line()?.hasAttribute('title')).toBe(false);
  });
});

/*
 * «¿Cómo se desbloquea?»: Automático or Con requisitos. The choice is inferred from the draft, and
 * switching to Automático must never lose work: it empties the draft as an unsaved, discardable
 * change and keeps what it had so Con requisitos brings it back (inspector doc, Unlock tab).
 */
describe('Learning map inspector · unlock choice', () => {
  afterEach(() => TestBed.resetTestingModule());

  /*
   * A draft that requires something always reads «Con requisitos» (`unlockChoice`, inspector
   * doc, Unlock tab).
   * Given the scene, when E (with a rule) and A (without) are selected,
   * then E reads 'rules' and A reads 'auto'.
   */
  it('infers «Con requisitos» from a rule and «Automático» from an open node', () => {
    const { page } = mount();

    expect(page.unlockChoice()).toBe('rules');
    page.onSelectNode({ id: 'A' });
    expect(page.unlockChoice()).toBe('auto');
  });

  /*
   * «Automático» empties the draft as an unsaved change; nothing reaches the backend and the saved
   * arrows stay until «Guardar» (inspector doc, Unlock tab; Drafts and saving).
   * Given E with its saved rule, when the teacher picks «Automático»,
   * then E has an empty dirty draft, no requirements, and no store call was made.
   */
  it('empties the draft as an unsaved change when «Automático» is picked', () => {
    const { page, saveRules } = mount();

    page.setUnlockChoice('auto');

    expect(page.unlockChoice()).toBe('auto');
    expect(page.dirty()).toBe(true);
    expect(page.leafIds()).toEqual([]);
    expect(page.drafts().get('E')).toEqual({ op: 'AND', minXpText: '', operands: [] });
    expect(page.unlockState().text).toBe('Se desbloquea automáticamente');
    expect(saveRules).not.toHaveBeenCalled();
    // The map keeps drawing what is saved: A → E is still a confirmed arrow.
    expect(page.graphEdges()).toContainEqual({ from: 'A', to: 'E' });
  });

  /*
   * Going back to «Con requisitos» before saving restores what «Automático» set aside
   * (`stashedDraft`, inspector doc, Unlock tab).
   * Given E emptied with «Automático», when the teacher picks «Con requisitos» again,
   * then the saved rule is back exactly, groups included, and nothing reads as unsaved.
   */
  it('restores the exact saved rule when «Con requisitos» is picked again', () => {
    const { page } = mount();
    page.setUnlockChoice('auto');

    page.setUnlockChoice('rules');

    expect(page.dirty()).toBe(false);
    expect(page.summary()).toBe(INITIAL);
    expect(page.groupViews().map(group => [group.id, group.op, group.minXpText])).toEqual([
      [0, 'AND', '200'],
      [1, 'OR', '0'],
    ]);
  });

  /*
   * The stash keeps an unsaved draft too, not only the saved rule (inspector doc, Unlock tab).
   * Given E with its subgroup changed to AND (unsaved), when the teacher picks «Automático» and
   * then «Con requisitos»,
   * then the edited draft comes back and is still unsaved.
   */
  it('restores an unsaved draft, not the saved rule, after a round trip through «Automático»', () => {
    const { page } = mount();
    page.setOp(1, 'AND');

    page.setUnlockChoice('auto');
    expect(page.summary()).toBe('');
    page.setUnlockChoice('rules');

    expect(page.dirty()).toBe(true);
    expect(page.summary()).toBe(SUBGROUP_AND);
  });

  /*
   * «Automático» shows nothing else, so the add popover closes and editing goes back to the root
   * (inspector doc, Unlock tab step 1).
   * Given E editing «Subgrupo 1» with the popover open, when «Automático» is picked,
   * then the popover is closed and the active group is the root.
   */
  it('closes the add popover and returns to the root group on «Automático»', () => {
    const { page } = mount();
    page.setActiveGroupValue('1');
    page.setPickerOpen(true);

    page.setUnlockChoice('auto');

    expect(page.pickerOpen()).toBe(false);
    expect(page.activeGroup()).toBe(0);
  });

  /*
   * Removing the last requirement keeps «Con requisitos» (inspector doc, Casos borde: `edit` sets
   * the intent), so the teacher is not thrown back to «Automático» mid-edit.
   * Given F with only E, when E is removed,
   * then the choice stays 'rules', the line reads «Sin requisitos todavía» and the draft is dirty.
   */
  it('keeps «Con requisitos» when the last requirement is removed', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'F' });

    page.removeLeaf('E');

    expect(page.unlockChoice()).toBe('rules');
    expect(page.leafIds()).toEqual([]);
    expect(page.dirty()).toBe(true);
    expect(page.unlockState().text).toBe('Sin requisitos todavía');
  });

  /*
   * On a node without a rule, «Con requisitos» only opens the editor; an empty rule equals the
   * saved one, so no draft is created yet (inspector doc, Unlock tab).
   * Given A, when the teacher picks «Con requisitos» and the page renders,
   * then the rules UI shows the empty root and its hint, and nothing is dirty.
   */
  it('opens an empty rules editor on a node without a rule, with nothing unsaved', () => {
    const { page, view } = mount();
    page.onSelectNode({ id: 'A' });

    page.setUnlockChoice('rules');
    view.detectChanges();

    expect(page.unlockChoice()).toBe('rules');
    expect(page.dirty()).toBe(false);
    expect(page.drafts().size).toBe(0);
    expect(page.activeGroupView()).toMatchObject({ id: 0, leaves: [], subgroups: [] });
    expect(page.requirementRows()).toEqual([]);
    expect(textOf(hostOf(view))).toContain('Todavía no hay requisitos. Usá «+ Agregar».');
  });

  /*
   * The intent belongs to the node being edited and resets with the owner (`unlockIntent` is
   * linked to the selection).
   * Given A switched to «Con requisitos» with nothing added, when the teacher visits F and comes
   * back to A,
   * then A reads «Automático» again.
   */
  it('resets an empty «Con requisitos» intent when the owner changes', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'A' });
    page.setUnlockChoice('rules');

    page.onSelectNode({ id: 'F' });
    page.onSelectNode({ id: 'A' });

    expect(page.unlockChoice()).toBe('auto');
  });

  /*
   * «Descartar» after «Automático» brings back the saved rule (inspector doc: the emptied draft
   * is discardable).
   * Given E emptied with «Automático», when the teacher discards,
   * then the saved rule shows again with «Con requisitos» and nothing unsaved.
   */
  it('lets «Descartar» undo «Automático»', () => {
    const { page } = mount();
    page.setUnlockChoice('auto');

    page.discard();

    expect(page.dirty()).toBe(false);
    expect(page.unlockChoice()).toBe('rules');
    expect(page.summary()).toBe(INITIAL);
  });

  /*
   * Drafts are kept per node while selecting others (inspector doc, Drafts and saving), and so is
   * what «Automático» set aside (`stashes`, one entry per node).
   * Given E emptied with «Automático»
   * When the teacher visits F, comes back to E and picks «Con requisitos»
   * Then E's saved rule is back and nothing is pending
   */
  it('keeps what «Automático» set aside after visiting another node, so «Con requisitos» restores it', () => {
    const { page } = mount();
    page.setUnlockChoice('auto');
    expect(page.leafIds()).toEqual([]);

    page.onSelectNode({ id: 'F' });
    page.onSelectNode({ id: 'E' });
    // Back on E the draft is still the emptied one, so the choice still reads «Automático».
    expect(page.unlockChoice()).toBe('auto');
    page.setUnlockChoice('rules');

    expect(page.leafIds()).toEqual(['A', 'B', 'C']);
    expect(page.dirty()).toBe(false);
  });
});

/*
 * Draft identity: a draft equal to the saved rule is dropped (`commit` compares `draftKey`), so
 * undoing an edit by hand never leaves a false «Sin guardar» dot or a leave confirmation behind
 * (inspector doc, Drafts and saving).
 */
describe('Learning map inspector · draft identity', () => {
  afterEach(() => TestBed.resetTestingModule());

  /*
   * Changing a mode and changing it back is no change (inspector doc, Drafts and saving).
   * Given E, when «Subgrupo 1» goes OR → AND → OR,
   * then there is no draft and the unlock tab has no dot.
   */
  it('drops a draft whose mode is changed and changed back', () => {
    const { page } = mount();

    page.setOp(1, 'AND');
    expect(page.dirty()).toBe(true);
    page.setOp(1, 'OR');

    expect(page.dirty()).toBe(false);
    expect(page.drafts().size).toBe(0);
    expect(page.tabs()[1].label).toBe('Desbloqueo');
  });

  /*
   * The order inside a group does not matter to the rule (`draftKey` sorts operands; the backend
   * receives leaves in course order anyway).
   * Given E, when A is removed and added again (it lands after the subgroup),
   * then the draft equals the saved rule and is dropped.
   */
  it('ignores the order of requirements inside a group', () => {
    const { page } = mount();

    page.removeLeaf('A');
    page.addRequirement('A');

    expect(page.leafIds()).toEqual(['A', 'B', 'C']);
    expect(page.dirty()).toBe(false);
  });

  /*
   * A single requirement has no mode to change: the backend receives AND for it either way
   * (`draftToRule` and `draftKey` both fold a one-operand group to AND).
   * Given F with only E, when the root is switched to «Cualquiera»,
   * then nothing reads as unsaved.
   */
  it('treats the mode of a one-requirement rule as no change', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'F' });

    page.setMatch('OR');

    expect(page.dirty()).toBe(false);
  });

  /*
   * The root minimum is compared as a number, so retyping the saved value with spaces is no
   * change (`draftKey`).
   * Given E saved with 200 XP, when the teacher types « 200 »,
   * then there is no draft.
   */
  it('compares the root minimum XP as a number', () => {
    const { page } = mount();

    page.setXp(0, ' 200 ');

    expect(page.dirty()).toBe(false);
  });
});

/*
 * «Conexiones» in the head: every arrow touching the node, split into what it needs (Entrantes)
 * and what it unlocks or points to (Salientes). It is the keyboard way to each arrow, folded by
 * default so the head stays short (inspector doc, Node view · Conexiones).
 */
describe('Learning map inspector · connections', () => {
  afterEach(() => TestBed.resetTestingModule());

  /*
   * Folded by default (inspector doc, Conexiones).
   * Given the scene rendered on E, then `connectionsOpen` is false, the toggle says so and no row
   * list is in the DOM.
   */
  it('starts folded', () => {
    const { page, view } = mount();
    const toggle = hostOf(view).querySelector('.connections-toggle');

    expect(page.connectionsOpen()).toBe(false);
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(textOf(toggle?.querySelector('.connections-title'))).toBe('Conexiones');
    expect(textOf(toggle?.querySelector('.connections-count'))).toBe('4');
    expect(hostOf(view).querySelector('#graph-connections')).toBeNull();
  });

  /*
   * Entrantes are the arrows that end on the node: for E, the three prerequisites of its rule,
   * each with the other node's name, the type label and the full sentence for screen readers.
   * Given E, when its incoming rows are read, then they are A, B and C as «Requiere».
   */
  it('lists the prerequisites of E as incoming rows', () => {
    const { page } = mount();

    expect(page.incomingRows().map(({ name, type, text }) => ({ name, type, text }))).toEqual([
      {
        name: 'Introducción',
        type: 'Requiere',
        text: '«Entrega final» requiere «Introducción»',
      },
      {
        name: 'Práctica guiada',
        type: 'Requiere',
        text: '«Entrega final» requiere «Práctica guiada»',
      },
      { name: 'Cuestionario', type: 'Requiere', text: '«Entrega final» requiere «Cuestionario»' },
    ]);
  });

  /*
   * Salientes are the arrows that leave the node: E unlocks F (F requires E).
   * Given E, when its outgoing rows are read, then F is the only one, as «Requiere».
   */
  it('lists what E unlocks as outgoing rows', () => {
    const { page } = mount();

    expect(page.outgoingRows().map(({ name, type, text }) => ({ name, type, text }))).toEqual([
      {
        name: 'Validación final',
        type: 'Requiere',
        text: '«Validación final» requiere «Entrega final»',
      },
    ]);
  });

  /*
   * An informational relation shows its own label instead of the type name, and a hidden one is
   * still listed for the teacher (inspector doc, Conexiones; DEC-018 relation labels).
   * Given C, which D relates to with the hidden «Lectura de apoyo», when its rows are read,
   * then D is incoming with that label and E is outgoing.
   */
  it('labels an informational row with its own label and keeps a hidden one', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'C' });

    expect(page.incomingRows().map(({ name, type, text }) => ({ name, type, text }))).toEqual([
      {
        name: 'Lectura extra',
        type: 'Lectura de apoyo',
        text: '«Lectura extra» y «Cuestionario»: Lectura de apoyo (oculta)',
      },
    ]);
    expect(page.outgoingRows().map(row => row.name)).toEqual(['Entrega final']);
  });

  /*
   * The toolbar's «Mostrar relaciones ocultas» also applies to the rows: the inspector never lists
   * an arrow the map hides.
   * Given C, when hidden relations are turned off, then its incoming row from D disappears.
   */
  it('follows the toolbar when hidden relations are turned off', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'C' });

    page.showHidden.set(false);

    expect(page.incomingRows()).toEqual([]);
    expect(page.outgoingRows().map(row => row.name)).toEqual(['Entrega final']);
  });

  /*
   * The teacher's fold choice stays while moving between nodes (design decision, `connectionsOpen`
   * is not linked to the selection).
   * Given «Conexiones» opened on E, when F is selected, then it is still open.
   */
  it('keeps the teacher’s fold choice while moving between nodes', () => {
    const { page } = mount();
    page.connectionsOpen.set(true);

    page.onSelectNode({ id: 'F' });

    expect(page.connectionsOpen()).toBe(true);
    expect(page.incomingRows().map(row => row.name)).toEqual(['Entrega final']);
  });
});

/*
 * Tabs and the fixed footer: one «Guardar» and one «Descartar» for the open tab, always in view,
 * and a dot on any tab with unsaved changes so a change is never forgotten behind the other tab
 * (inspector doc, Node view · Footer). Saving goes to two different backend commands, so the
 * footer must route to the right one.
 */
describe('Learning map inspector · tabs and footer', () => {
  afterEach(() => TestBed.resetTestingModule());

  /*
   * A dot marks the tab with unsaved changes, even when it is not the open one (inspector doc,
   * Node view).
   * Given E on the data tab, when the rule draft changes,
   * then «Desbloqueo •» carries the dot and «Datos» does not.
   */
  it('puts a dot on the unlock tab when the rule has unsaved changes', () => {
    const { page } = mount();
    page.setTab('data');
    expect(page.tabs()).toEqual([
      { id: 'data', label: 'Datos' },
      { id: 'rule', label: 'Desbloqueo' },
    ]);

    page.setOp(1, 'AND');

    expect(page.tabs()).toEqual([
      { id: 'data', label: 'Datos' },
      { id: 'rule', label: 'Desbloqueo •' },
    ]);
  });

  /*
   * The data tab gets its own dot; a name that only differs by surrounding spaces is not a
   * change, since it is saved trimmed (inspector doc, Datos).
   * Given E, when the name is retyped with spaces and then changed,
   * then only the real change puts a dot on «Datos».
   */
  it('puts a dot on the data tab only for a real change of the name', () => {
    const { page } = mount();

    page.dataName.set('  Entrega final ');
    expect(page.tabs()[0].label).toBe('Datos');

    page.dataName.set('Entrega integradora');
    expect(page.tabs()[0].label).toBe('Datos •');
    expect(page.tabs()[1].label).toBe('Desbloqueo');
  });

  /*
   * Footer of the unlock tab: «Guardado», then «Sin guardar» once the draft changes (inspector doc,
   * Footer).
   * Given E on the unlock tab, then the footer is clean; when the rule changes, it is dirty, and
   * the rendered status carries the tone and the dot.
   */
  it('shows «Guardado» and then «Sin guardar» for the rule', () => {
    const { page, view } = mount();
    expect(page.footerDirty()).toBe(false);
    expect(page.footerStatus()).toEqual({ tone: 'clean', text: 'Guardado' });

    page.setOp(1, 'AND');
    view.detectChanges();

    expect(page.footerDirty()).toBe(true);
    expect(page.footerStatus()).toEqual({ tone: 'dirty', text: 'Sin guardar' });
    const status = hostOf(view).querySelector('.foot-status');
    expect(status?.getAttribute('data-tone')).toBe('dirty');
    expect(status?.querySelector('.foot-dot')).not.toBeNull();
  });

  /*
   * While the rule is being saved the footer is busy; a failure shows the error and keeps the
   * draft; a confirmed save reads «Guardado» (inspector doc, Drafts and saving).
   * Given a dirty E, when «Guardar» runs, then the footer is busy; when the store fails, it shows
   * the error; when a retry succeeds, it is clean.
   */
  it('goes busy while the rule saves, shows a failure, and is clean after a confirmed save', () => {
    const { page, saveRules } = mount();
    page.setOp(1, 'AND');

    page.saveCurrent();
    expect(page.footerBusy()).toBe(true);
    expect(page.footerStatus()).toEqual({ tone: 'busy', text: 'Guardando…' });

    callbackOf(saveRules, 3)();
    expect(page.footerBusy()).toBe(false);
    expect(page.footerStatus()).toEqual({
      tone: 'error',
      text: 'La regla no se guardó. Volvé a intentar; tus cambios siguen acá.',
    });
    expect(page.dirty()).toBe(true);

    saveRules.mockClear();
    page.saveCurrent();
    callbackOf(saveRules, 2)();
    expect(page.footerStatus()).toEqual({ tone: 'clean', text: 'Guardado' });
  });

  /*
   * Footer of the data tab: the same four states, driven by the node edit instead of the rule
   * (inspector doc, Footer «Guardar for the open tab»).
   * Given E on the data tab, when the name changes, the save starts and the store fails,
   * then the footer goes clean → dirty → busy → error.
   */
  it('runs the same states for the data tab', () => {
    const { page, editActivity } = mount();
    page.setTab('data');
    expect(page.footerStatus()).toEqual({ tone: 'clean', text: 'Guardado' });

    page.dataName.set('Entrega integradora');
    expect(page.footerStatus()).toEqual({ tone: 'dirty', text: 'Sin guardar' });

    page.saveCurrent();
    expect(page.footerBusy()).toBe(true);
    expect(page.footerStatus().tone).toBe('busy');

    callbackOf(editActivity, 4)();
    expect(page.footerStatus()).toEqual({
      tone: 'error',
      text: 'Los datos no se guardaron. Volvé a intentar; lo que escribiste sigue acá.',
    });
  });

  /*
   * The footer is contextual: each tab shows only its own changes and errors (inspector doc,
   * Footer).
   * Given a failed rule save on E, when the teacher opens «Datos», then the footer is clean;
   * when the name changes there and they go back to «Desbloqueo», the rule error shows again.
   */
  it('shows only the open tab’s changes and errors', () => {
    const { page, saveRules } = mount();
    page.setOp(1, 'AND');
    page.saveCurrent();
    callbackOf(saveRules, 3)();

    page.setTab('data');
    expect(page.footerDirty()).toBe(false);
    expect(page.footerStatus().tone).toBe('clean');

    page.dataName.set('Entrega integradora');
    page.setTab('rule');
    expect(page.footerStatus().tone).toBe('error');
  });

  /*
   * «Guardar» on the unlock tab sends the draft through the rule command; a flat rule goes as
   * mode + ids in course order, without a tree (backend contract of `saveRules`).
   * Given F with B added, when «Guardar» is pressed,
   * then `saveRules('F', { mode: 'AND', prerequisiteIds: ['B', 'E'] })` runs and the node edit does not.
   */
  it('saves the unlock tab through the rule command, flat rules as mode and ids', () => {
    const { page, saveRules, editActivity } = mount();
    page.onSelectNode({ id: 'F' });
    page.addRequirement('B');

    page.saveCurrent();

    expect(saveRules).toHaveBeenCalledExactlyOnceWith(
      'F',
      { mode: 'AND', prerequisiteIds: ['B', 'E'] },
      expect.any(Function),
      expect.any(Function),
      // The screen words the failure itself: the store adds no toast.
      { inlineError: true },
    );
    expect(editActivity).not.toHaveBeenCalled();
  });

  /*
   * A rule with a group needs the tree form, so the payload carries `rule` too (backend contract:
   * `needsRuleTree`); an untyped group minimum is left out, not sent as 0.
   * Given F with a new «Cualquiera» subgroup holding A and B, when «Guardar» is pressed,
   * then the payload is the mode, every leaf, and the nested rule.
   */
  it('sends the rule tree when the draft has a subgroup', () => {
    const { page, saveRules } = mount();
    page.onSelectNode({ id: 'F' });
    page.createGroup();
    page.addRequirement('A');
    page.addRequirement('B');

    page.saveCurrent();

    expect(saveRules).toHaveBeenCalledExactlyOnceWith(
      'F',
      {
        mode: 'AND',
        prerequisiteIds: ['E', 'A', 'B'],
        rule: {
          op: 'AND',
          operands: [
            { elementId: 'E' },
            { op: 'OR', operands: [{ elementId: 'A' }, { elementId: 'B' }] },
          ],
        },
      },
      expect.any(Function),
      expect.any(Function),
      // The screen words the failure itself: the store adds no toast.
      { inlineError: true },
    );
  });

  /*
   * «Automático» saved is an empty rule: the node then opens on its own (backend contract: an
   * empty prerequisite list clears the rule).
   * Given E switched to «Automático», when «Guardar» is pressed,
   * then `saveRules('E', { mode: 'AND', prerequisiteIds: [] })` runs.
   */
  it('saves «Automático» as an empty rule', () => {
    const { page, saveRules } = mount();
    page.setUnlockChoice('auto');

    page.saveCurrent();

    expect(saveRules).toHaveBeenCalledExactlyOnceWith(
      'E',
      { mode: 'AND', prerequisiteIds: [] },
      expect.any(Function),
      expect.any(Function),
      // The screen words the failure itself: the store adds no toast.
      { inlineError: true },
    );
  });

  /*
   * «Guardar» on the data tab goes through the node edit with the owner's unit and the node built
   * from what is saved plus the typed name (backend contract: the entity editor's PUT).
   * Given E on the data tab with a new name, when «Guardar» is pressed,
   * then `editActivity('u3', 'E', node)` runs with exactly that node, and the rule command does not.
   */
  it('saves the data tab through the node edit with the full node payload', () => {
    const { page, saveRules, editActivity } = mount();
    page.setTab('data');
    page.dataName.set('  Entrega integradora ');

    page.saveCurrent();

    expect(editActivity).toHaveBeenCalledExactlyOnceWith(
      'u3',
      'E',
      editedNodeWith(savedActivity('E'), { name: 'Entrega integradora', isMandatory: true }),
      expect.any(Function),
      expect.any(Function),
      // The screen words the failure itself: the store adds no toast.
      { inlineError: true },
    );
    expect(saveRules).not.toHaveBeenCalled();
  });

  /*
   * «Descartar» on the unlock tab drops only the rule draft; what was typed in «Datos» stays
   * (inspector doc, Footer: «Descartar» for the open tab).
   * Given E with a rule draft and a new name, when «Descartar» runs on the unlock tab,
   * then the saved rule is back and the typed name is kept.
   */
  it('discards only the rule draft on the unlock tab', () => {
    const { page } = mount();
    page.setOp(1, 'AND');
    page.dataName.set('Entrega integradora');

    page.discardCurrent();

    expect(page.dirty()).toBe(false);
    expect(page.summary()).toBe(INITIAL);
    expect(page.dataName()).toBe('Entrega integradora');
    expect(page.liveStatus()).toBe('Cambios descartados.');
  });

  /*
   * «Descartar» on the data tab restores the saved name and mandatory flag and leaves the rule
   * draft alone (inspector doc, Footer).
   * Given E with a rule draft and edited data, when «Descartar» runs on the data tab,
   * then the data is the saved one and the rule draft is still unsaved.
   */
  it('restores the saved data on the data tab and keeps the rule draft', () => {
    const { page } = mount();
    page.setOp(1, 'AND');
    page.setTab('data');
    page.dataName.set('Entrega integradora');
    page.dataMandatory.set(false);

    page.discardCurrent();

    expect(page.dataName()).toBe('Entrega final');
    expect(page.dataMandatory()).toBe(true);
    expect(page.dataDirty()).toBe(false);
    expect(page.dirty()).toBe(true);
    expect(page.summary()).toBe(SUBGROUP_AND);
  });

  /*
   * Discarding after a failed data save also clears its error and the name check (`discardData`).
   * Given a name too short that was submitted, when «Descartar» runs,
   * then the name, the inline error and the footer error are all gone.
   */
  it('clears the data errors when the data is discarded', () => {
    const { page } = mount();
    page.setTab('data');
    page.dataName.set('ab');
    page.saveData();
    expect(page.nameError()).toBe('El nombre necesita al menos 3 caracteres.');

    page.discardData();

    expect(page.dataName()).toBe('Entrega final');
    expect(page.nameError()).toBe('');
    expect(page.dataError()).toBe('');
    expect(page.footerStatus().tone).toBe('clean');
  });

  /*
   * The footer is about the open node (inspector doc, Footer): the rule save state is kept per
   * node (`saveStates`), so a save that fails after the teacher moved on stays with its own node.
   * Given a save of E in flight
   * When the teacher selects F and E's save then fails
   * Then F's footer stays clean, and E's footer shows the failure when E is selected again
   */
  it('keeps a failed save of another node out of the selected node’s footer', () => {
    const { page, saveRules } = mount();
    page.setOp(1, 'AND');
    page.save();

    page.onSelectNode({ id: 'F' });
    // E's save answers with a failure while F is open.
    callbackOf(saveRules, 3)();

    expect(page.footerStatus().tone).toBe('clean');
    page.onSelectNode({ id: 'E' });
    expect(page.footerStatus().tone).toBe('error');
    expect(page.dirty()).toBe(true);
  });

  /*
   * A rule the backend would refuse never leaves the screen (PR review: two nested empty groups
   * reached `PATCH /nodes/{id}/rules` and came back 400). `draftToRule` only drops empty groups at
   * the root, so the page validates the rule and blocks «Guardar» with the reason.
   * Given E with «Crear grupo» pressed twice, so an empty group sits inside another empty group
   * When the teacher looks at the footer and presses «Guardar» anyway
   * Then «Guardar» is blocked, the footer gives the reason, and nothing is sent
   */
  it('blocks the save of a rule with an empty nested group and says why', () => {
    const { page, saveRules } = mount();
    page.addSubgroup();
    // The new group is active, so the second one is created inside it.
    page.addSubgroup();

    expect(page.footerBlocked()).toBe(true);
    expect(page.footerStatus().tone).toBe('error');
    // The inner group is both empty and nested past the limit: either reason blocks the save.
    expect(page.footerStatus().text).toMatch(/grupo vacío|anida grupos más de lo permitido/);
    page.save();
    expect(saveRules).not.toHaveBeenCalled();
  });
});

/*
 * «+ Agregar»: a popover that searches first and filters by unit, so a teacher with hundreds of
 * nodes never scrolls every unit. It must explain every refusal with the shared policy's reason
 * and add with one click to the active group (inspector doc, Add requirement popover).
 */
describe('Learning map inspector · add requirement popover', () => {
  afterEach(() => TestBed.resetTestingModule());

  /*
   * Search is case and accent insensitive (inspector doc, Search).
   * Given F's popover, when the teacher types «INTRODUCCION» or « cuestionario »,
   * then «Introducción» and «Cuestionario» are found.
   */
  it('searches names ignoring case, accents and surrounding spaces', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'F' });

    page.pickerQuery.set('INTRODUCCION');
    expect(resultIds(page)).toEqual(['A']);

    page.pickerQuery.set('  cuestionario ');
    expect(resultIds(page)).toEqual(['C']);
  });

  /*
   * Search covers the type and the unit, not only the name (inspector doc, Search).
   * Given F's popover, when the teacher types a type («desafio teorico»), a unit («fundamentos»)
   * or a word that is both a name and a unit («Práctica»),
   * then every node matching any of them is listed.
   */
  it('searches the node type and the unit too', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'F' });

    page.pickerQuery.set('desafio teorico');
    expect(resultIds(page)).toEqual(['A', 'C']);

    page.pickerQuery.set('fundamentos');
    expect(resultIds(page)).toEqual(['A', 'D']);

    // «Práctica guiada» by its name, «Cuestionario» by its unit «Práctica».
    page.pickerQuery.set('Práctica');
    expect(resultIds(page)).toEqual(['B', 'C']);
  });

  /*
   * «Unidad» narrows the results and combines with the search (inspector doc, Unidad).
   * Given F's popover, when «Práctica» is chosen, then only its nodes show; with «guiada» typed,
   * only B; with «Fundamentos» and «cuestionario», nothing.
   */
  it('narrows the results by unit, together with the search', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'F' });
    expect(page.unitOptions()).toEqual([
      { value: 'all', label: 'Todas las unidades' },
      { value: 'u1', label: 'Fundamentos' },
      { value: 'u2', label: 'Práctica' },
      { value: 'u3', label: 'Proyecto' },
    ]);

    page.setUnitFilter('u2');
    expect(resultIds(page)).toEqual(['B', 'C']);

    page.pickerQuery.set('guiada');
    expect(resultIds(page)).toEqual(['B']);

    page.setUnitFilter('u1');
    page.pickerQuery.set('cuestionario');
    expect(resultIds(page)).toEqual([]);
    expect(page.pickerTotal()).toBe(0);
  });

  /*
   * Rows read «name / Tipo · Unidad»; addable first, then «Ya está en la regla», then refused ones
   * with the policy's reason; the owner never shows (inspector doc, Results).
   * Given F's popover with nothing typed, then A, B, C are addable, E is already in the rule and D
   * is refused because it is optional.
   */
  it('ranks addable rows first, then rows already in the rule, then refused ones', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'F' });

    expect(page.pickerResults()).toEqual([
      {
        id: 'A',
        name: 'Introducción',
        meta: 'Desafío teórico · Fundamentos',
        added: false,
        allowed: true,
        reason: '',
      },
      {
        id: 'B',
        name: 'Práctica guiada',
        meta: 'Desafío práctico · Práctica',
        added: false,
        allowed: true,
        reason: '',
      },
      {
        id: 'C',
        name: 'Cuestionario',
        meta: 'Desafío teórico · Práctica',
        added: false,
        allowed: true,
        reason: '',
      },
      {
        id: 'E',
        name: 'Entrega final',
        meta: 'Desafío práctico · Proyecto',
        added: true,
        allowed: false,
        reason: '',
      },
      {
        id: 'D',
        name: 'Lectura extra',
        meta: 'Contenido · Fundamentos',
        added: false,
        allowed: false,
        reason: 'es opcional y el alumno puede saltearlo',
      },
    ]);
  });

  /*
   * Every refused row says why, with the shared policy's reason (inspector doc, Results;
   * prerequisite-gate policy: cycles and optional nodes refuse).
   * Given E's popover, then A, B, C are already in the rule, D is refused as optional and F as a
   * cycle (F already requires E).
   */
  it('gives each refused row the policy’s reason', () => {
    const { page } = mount();

    expect(
      page.pickerResults().map(({ id, added, allowed, reason }) => [id, added, allowed, reason]),
    ).toEqual([
      ['A', true, false, ''],
      ['B', true, false, ''],
      ['C', true, false, ''],
      ['D', false, false, 'es opcional y el alumno puede saltearlo'],
      ['F', false, false, 'formaría un ciclo de prerrequisitos'],
    ]);
  });

  /*
   * At most 30 rows; past that the teacher refines the search (inspector doc, Results: «30 at
   * most with refiná la búsqueda»).
   * Given 35 more addable nodes, when E's popover lists everything, then 30 rows of 40 show, all
   * addable; when the search narrows to 11, all 11 show.
   */
  it('caps the results at 30 and reports the total', () => {
    const { page, sectionsSignal } = mount();
    sectionsSignal.set(withExerciseUnit(sectionsSignal(), 35));

    expect(page.pickerResults()).toHaveLength(30);
    expect(page.pickerTotal()).toBe(40);
    expect(page.pickerResults().every(row => row.allowed)).toBe(true);

    // «Ejercicio 2» and «Ejercicio 20» to «Ejercicio 29».
    page.pickerQuery.set('ejercicio 2');
    expect(page.pickerTotal()).toBe(11);
    expect(page.pickerResults()).toHaveLength(11);
  });

  /*
   * One click adds the node to the active group at once and the popover stays open to add more
   * (inspector doc, Click on a row).
   * Given F's popover open, when A is clicked, then A joins the root after E, the popover is
   * still open, the row now reads «Ya está en la regla» and the rule is unsaved.
   */
  it('adds a clicked row to the active group and keeps the popover open', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'F' });
    page.setPickerOpen(true);

    page.addRequirement('A');

    expect(page.leafIds()).toEqual(['E', 'A']);
    expect(page.pickerOpen()).toBe(true);
    expect(page.pickerResults().find(row => row.id === 'A')).toMatchObject({
      added: true,
      allowed: false,
    });
    expect(page.dirty()).toBe(true);
    expect(page.liveStatus()).toBe('Se agregó Introducción a Principal.');
  });

  /*
   * The active group receives the click, not always the root (inspector doc, Click on a row).
   * Given F with a new subgroup active, when A and B are clicked,
   * then both land in «Subgrupo 1» and the rule reads «E y (A o B)».
   */
  it('adds to the active subgroup', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'F' });
    page.createGroup();
    page.setPickerOpen(true);

    page.addRequirement('A');
    page.addRequirement('B');

    expect(page.groupViews().map(group => [group.id, group.leaves.map(leaf => leaf.id)])).toEqual([
      [0, ['E']],
      [1, ['A', 'B']],
    ]);
    expect(page.summary()).toBe('Entrega final y (Introducción o Práctica guiada)');
    expect(page.pickerOpen()).toBe(true);
    expect(page.liveStatus()).toBe('Se agregó Práctica guiada a Subgrupo 1.');
  });

  /*
   * A refused id is never added, whatever calls it: the policy is rechecked at the click
   * (`applyCandidateBatch` is all or nothing).
   * Given E, when D (optional), F (cycle) or an unknown id is added,
   * then the rule does not change and an alert says nothing was added.
   */
  it('refuses ids the policy rejects and adds nothing', () => {
    const { page } = mount();

    for (const id of ['D', 'F', 'ghost']) page.addRequirement(id);

    expect(page.leafIds()).toEqual(['A', 'B', 'C']);
    expect(page.dirty()).toBe(false);
    expect(page.liveAlert()).toBe('No se agregó nada: hay elementos que no se pueden pedir.');
  });

  /*
   * A row already in the rule adds nothing and raises no alert (`applyCandidateBatch` skips
   * present leaves).
   * Given E, when A is added again, then nothing changes and no alert is raised.
   */
  it('ignores a click on a requirement already in the rule', () => {
    const { page } = mount();

    page.addRequirement('A');

    expect(page.dirty()).toBe(false);
    expect(page.liveAlert()).toBe('');
  });

  /*
   * «+ Crear grupo» closes the popover and creates an empty «Cualquiera» subgroup, which becomes
   * the active one (inspector doc, Footer of the popover).
   * Given E's popover open, when «+ Crear grupo» is pressed, then «Subgrupo 2» is active, empty
   * and OR, and the rule is unsaved.
   */
  it('creates an active empty subgroup and closes the popover', () => {
    const { page } = mount();
    page.setPickerOpen(true);

    page.createGroup();

    expect(page.pickerOpen()).toBe(false);
    expect(page.activeGroup()).toBe(2);
    expect(page.activeGroupView()).toMatchObject({ id: 2, op: 'OR', leaves: [], subgroups: [] });
    expect(page.dirty()).toBe(true);
    expect(page.liveStatus()).toBe('Subgrupo 2 creado y activo.');
  });

  /*
   * Creating a group on an open node switches it to «Con requisitos» (`createGroup` sets the
   * intent).
   * Given A without a rule, when «+ Crear grupo» is pressed, then the choice is 'rules' and
   * «Subgrupo 1» is active.
   */
  it('switches an open node to «Con requisitos» when a group is created', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'A' });

    page.createGroup();

    expect(page.unlockChoice()).toBe('rules');
    expect(page.activeGroup()).toBe(1);
  });

  /*
   * The search and the unit filter belong to the node being edited and reset with it
   * (`pickerQuery` and `unitFilter` are linked to the selection).
   * Given a search and a unit on E, when F is selected, then both are back to their defaults.
   */
  it('resets the search and the unit filter when the owner changes', () => {
    const { page } = mount();
    page.pickerQuery.set('intro');
    page.setUnitFilter('u1');

    page.onSelectNode({ id: 'F' });

    expect(page.pickerQuery()).toBe('');
    expect(page.unitFilter()).toBe('all');
  });

  /*
   * The rows of the active group: its requirements, then its subgroups with mode and size
   * (inspector doc, Unlock tab step 4).
   * Given E on its root, then the rows are A and «Subgrupo 1 · Cualquiera · 2 elementos».
   */
  it('lists the active group’s requirements and then its subgroups', () => {
    const { page } = mount();

    expect(page.requirementRows()).toEqual([
      { kind: 'leaf', key: 'leaf-A', id: 'A', groupId: -1, name: 'Introducción', note: '' },
      {
        kind: 'group',
        key: 'group-1',
        id: '',
        groupId: 1,
        name: 'Subgrupo 1',
        note: 'Cualquiera · 2 elementos',
      },
    ]);
  });

  /*
   * Three rows are visible, then «+ N más» (inspector doc, Unlock tab step 4).
   * Given F with E, A, B and C, then three rows show and one is hidden behind «+ 1 más»;
   * when the teacher asks for all, then four show and «Mostrar menos» appears.
   */
  it('shows three requirements and «+ N más» until all are asked for', () => {
    const { page, view } = mount();
    page.onSelectNode({ id: 'F' });
    for (const id of ['A', 'B', 'C']) page.addRequirement(id);
    view.detectChanges();

    expect(page.requirementRows()).toHaveLength(4);
    expect(page.visibleRequirementRows().map(row => row.name)).toEqual([
      'Entrega final',
      'Introducción',
      'Práctica guiada',
    ]);
    expect(page.hiddenRequirementCount()).toBe(1);
    expect(textOf(hostOf(view))).toContain('+ 1 más');

    page.showAllRequirements.set(true);
    view.detectChanges();

    expect(page.visibleRequirementRows()).toHaveLength(4);
    expect(page.hiddenRequirementCount()).toBe(0);
    expect(textOf(hostOf(view))).toContain('Mostrar menos');
  });

  /*
   * «Ver todos» is per node: another node starts folded again (`showAllRequirements` is linked
   * to the selection).
   * Given all rows shown on F, when E is selected, then the list is folded again.
   */
  it('folds the requirement list again for another node', () => {
    const { page } = mount();
    page.onSelectNode({ id: 'F' });
    page.showAllRequirements.set(true);

    page.onSelectNode({ id: 'E' });

    expect(page.showAllRequirements()).toBe(false);
  });
});

/*
 * Requirement groups: «Grupo de requisitos» picks which group is edited, and «Cumplimiento» sets
 * that group's Todos / Cualquiera. Editing the wrong group would silently change what students
 * must complete, so the active group must be explicit and follow the draft (inspector doc,
 * Unlock tab).
 */
describe('Learning map inspector · requirement groups', () => {
  afterEach(() => TestBed.resetTestingModule());

  /*
   * The group select lists the root and every subgroup; the template shows it only with more
   * than one (inspector doc, «Grupo de requisitos»).
   * Given E (root + «Subgrupo 1») and F (root only), then their options are two and one.
   */
  it('lists the root and every subgroup as group options', () => {
    const { page } = mount();

    expect(page.groupOptions()).toEqual([
      { value: '0', label: 'Principal' },
      { value: '1', label: 'Subgrupo 1' },
    ]);
    page.onSelectNode({ id: 'F' });
    expect(page.groupOptions()).toEqual([{ value: '0', label: 'Principal' }]);
  });

  /*
   * Choosing a group in the select makes it active and announces it; a value that is not a group
   * id is ignored (`setActiveGroupValue`).
   * Given E, when «1» is chosen, then «Subgrupo 1» with B and C is the active view;
   * when a non-numeric value arrives, the active group does not move.
   */
  it('activates the group chosen in the select', () => {
    const { page } = mount();

    page.setActiveGroupValue('1');

    expect(page.activeGroup()).toBe(1);
    expect(page.activeGroupView()).toMatchObject({ id: 1, op: 'OR', minXpText: '0' });
    expect(page.requirementRows().map(row => row.name)).toEqual([
      'Práctica guiada',
      'Cuestionario',
    ]);
    expect(page.liveStatus()).toBe('«Subgrupo 1» es ahora el grupo activo.');

    page.setActiveGroupValue('abc');
    expect(page.activeGroup()).toBe(1);
  });

  /*
   * Each subgroup of the active group shows its mode and how many things it holds (inspector
   * doc, Unlock tab: rows include the subgroups).
   * Given E's root, then «Subgrupo 1» is «Cualquiera» with 2 items; when it becomes AND, it reads
   * «Todos».
   */
  it('describes each subgroup with its mode and its size', () => {
    const { page } = mount();

    expect(page.activeGroupView()?.subgroups).toEqual([
      { id: 1, title: 'Subgrupo 1', mode: 'Cualquiera', count: 2 },
    ]);

    page.setOp(1, 'AND');

    expect(page.activeGroupView()?.subgroups).toEqual([
      { id: 1, title: 'Subgrupo 1', mode: 'Todos', count: 2 },
    ]);
  });

  /*
   * «Cumplimiento» changes only the active group's operator (inspector doc, Unlock tab step 2).
   * Given E with «Subgrupo 1» active, when «Todos» is chosen, then only the subgroup turns AND;
   * with the root active, «Cualquiera» turns only the root OR.
   */
  it('sets the operator of the active group only', () => {
    const { page } = mount();

    page.setActiveGroupValue('1');
    page.setMatch('AND');
    expect(page.groupViews().map(group => [group.id, group.op])).toEqual([
      [0, 'AND'],
      [1, 'AND'],
    ]);
    expect(page.summary()).toBe(SUBGROUP_AND);

    page.setActiveGroupValue('0');
    page.setMatch('OR');
    expect(page.groupViews().map(group => [group.id, group.op])).toEqual([
      [0, 'OR'],
      [1, 'AND'],
    ]);
    expect(page.summary()).toBe('Introducción o (Práctica guiada y Cuestionario) · ≥ 200 XP');
  });

  /*
   * Removing the active subgroup keeps its requirements and moves editing back to the root, so
   * the next click never targets a group that is gone (`commit` resets the active group).
   * Given E with «Subgrupo 1» active, when it is removed,
   * then the root is active and A, B, C are all in the root.
   */
  it('returns to the root when the active subgroup is removed', () => {
    const { page } = mount();
    page.setActiveGroupValue('1');

    page.removeGroup(1);

    expect(page.activeGroup()).toBe(0);
    expect(page.groupViews()).toHaveLength(1);
    expect(page.leafIds()).toEqual(['A', 'B', 'C']);
    expect(page.summary()).toBe('Introducción y Práctica guiada y Cuestionario · ≥ 200 XP');
  });
});

/*
 * Relation view: a selected arrow drawn as ORIGEN, the type and DESTINO. For REQUIRES the origin
 * is the node that owns the rule, and removing it is only a draft change until the rule is saved;
 * informational relations are saved at once with their own commands (inspector doc, Relation view).
 */
describe('Learning map inspector · relation view', () => {
  afterEach(() => TestBed.resetTestingModule());

  /*
   * A REQUIRES relation reads «dependent ↓ Requiere prerequisite»: the owner of the rule on top,
   * although the map draws the arrow from the prerequisite (inspector doc, Relation view).
   * Given the A → E arrow selected, then E is the origin, A the destination, verb «Requiere», ↓.
   */
  it('puts the dependent on top and the prerequisite below for REQUIRES', () => {
    const { page, view } = mount();

    page.selectRelation(relationOf(page, 'A', 'E'));
    view.detectChanges();

    expect(page.edgeView()).toEqual({
      top: 'Entrega final',
      bottom: 'Introducción',
      verb: 'Requiere',
      arrow: '↓',
      hidden: false,
    });
    const ends = [...hostOf(view).querySelectorAll('.edge-end')].map(end => [
      textOf(end.querySelector('.edge-role')),
      textOf(end.querySelector('.edge-name')),
    ]);
    expect(ends).toEqual([
      ['Origen', 'Entrega final'],
      ['Destino', 'Introducción'],
    ]);
  });

  /*
   * An informational relation keeps the map's direction and its own label; a symmetric one uses
   * ↕ since it has no direction (inspector doc, Relation view).
   * Given A → B «Recomienda» and the hidden D – C «Lectura de apoyo»,
   * then the first reads A ↓ B and the second D ↕ C, hidden.
   */
  it('keeps the map direction for informational relations and uses ↕ for RELATED_TO', () => {
    const { page } = mount();

    page.selectRelation(relationOf(page, 'A', 'B'));
    expect(page.edgeView()).toEqual({
      top: 'Introducción',
      bottom: 'Práctica guiada',
      verb: 'Recomienda',
      arrow: '↓',
      hidden: false,
    });

    page.selectRelation(relationOf(page, 'D', 'C'));
    expect(page.edgeView()).toEqual({
      top: 'Lectura extra',
      bottom: 'Cuestionario',
      verb: 'Lectura de apoyo',
      arrow: '↕',
      hidden: true,
    });
  });

  /*
   * «Eliminar relación» on a REQUIRES arrow only takes the leaf out of the target's draft; the
   * view stays on the relation as «Pendiente de eliminación» and nothing is sent (inspector doc,
   * Relation view state diagram).
   * Given B → E selected, when it is removed, then E's draft lacks B, the relation is still
   * selected and pending, and no store command ran.
   */
  it('marks a REQUIRES relation for removal in the draft without calling the store', () => {
    const { page, view, saveRules, addRelation, updateRelation, removeRelation } = mount();
    const key = relationOf(page, 'B', 'E').key;
    page.selectRelation(relationOf(page, 'B', 'E'));

    page.removeRequiresFromDraft();
    view.detectChanges();

    expect(page.selectedRelation()?.key).toBe(key);
    expect(page.requiresInDraft()).toBe(false);
    expect(page.summary()).toBe('Introducción y Cuestionario · ≥ 200 XP');
    expect(textOf(hostOf(view).querySelector('.pending-removal'))).toContain(
      'Pendiente de eliminación',
    );
    for (const command of [saveRules, addRelation, updateRelation, removeRelation]) {
      expect(command).not.toHaveBeenCalled();
    }
  });

  /*
   * «Deshacer» puts back the exact draft from before the removal, subgroup included
   * (`beforeRemoval`, inspector doc, Relation view).
   * Given B removed from E's saved rule, when «Deshacer» runs,
   * then the groups are the saved ones again and nothing is unsaved.
   */
  it('undoes the removal back to the exact saved rule', () => {
    const { page } = mount();
    page.selectRelation(relationOf(page, 'B', 'E'));
    page.removeRequiresFromDraft();

    page.undoRemoveRequires();

    expect(page.requiresInDraft()).toBe(true);
    expect(page.dirty()).toBe(false);
    expect(page.groupViews().map(group => [group.id, group.leaves.map(leaf => leaf.id)])).toEqual([
      [0, ['A']],
      [1, ['B', 'C']],
    ]);
    expect(page.liveStatus()).toBe('Se restauró la relación.');
  });

  /*
   * Undo after more edits to the same rule restores the draft from before the removal and drops
   * the later edits (inspector doc, Casos borde).
   * Given E with an unsaved AND subgroup, B removed and the root XP retyped to 300,
   * when «Deshacer» runs, then the AND subgroup with B is back with 200 XP, still unsaved.
   */
  it('undoes to the draft before the removal, dropping later edits', () => {
    const { page } = mount();
    page.setOp(1, 'AND');
    page.selectRelation(relationOf(page, 'B', 'E'));
    page.removeRequiresFromDraft();
    page.setXp(0, '300');

    page.undoRemoveRequires();

    expect(page.summary()).toBe(SUBGROUP_AND);
    expect(page.dirty()).toBe(true);
  });

  /*
   * An informational relation saves its label and visibility at once through its own command; a
   * blank label goes as null so the type name is used (backend contract of `updateRelation`).
   * Given A → B selected, when it is hidden with a blank label and saved,
   * then `updateRelation('r1', { label: null, visible: false })` runs and success is announced.
   */
  it('saves an informational relation with a blank label as null', () => {
    const { page, updateRelation } = mount();
    page.selectRelation(relationOf(page, 'A', 'B'));
    page.edgeLabel.set('   ');
    page.edgeVisible.set(false);

    page.saveRelation();

    expect(updateRelation).toHaveBeenCalledExactlyOnceWith(
      'r1',
      { label: null, visible: false },
      expect.any(Function),
      expect.any(Function),
      // The screen words the failure itself: the store adds no toast.
      { inlineError: true },
    );
    expect(page.edgeSaving()).toBe(true);
    callbackOf(updateRelation, 2)();
    expect(page.edgeSaving()).toBe(false);
    expect(page.liveStatus()).toBe('Relación guardada.');
  });

  /*
   * Removing an informational relation asks first (destructive confirm) and removes exactly that
   * relation by id; a failure keeps it selected with the error (inspector doc, Relation view:
   * «Eliminar relación (confirm)»).
   * Given A → B selected, when removal is requested, then only the confirmation opens;
   * when it is confirmed, `removeRelation('r1')` runs; when the store fails, the error shows.
   */
  it('removes an informational relation by id only after the confirmation', () => {
    const { page, removeRelation } = mount();
    const key = relationOf(page, 'A', 'B').key;
    page.selectRelation(relationOf(page, 'A', 'B'));

    page.requestRemoveRelation();
    expect(page.confirmRemoveRelation()).toBe(true);
    expect(removeRelation).not.toHaveBeenCalled();

    // The confirm modal's «Quitar relación» calls this.
    page.removeRelation();
    expect(page.confirmRemoveRelation()).toBe(false);
    expect(removeRelation).toHaveBeenCalledExactlyOnceWith(
      'r1',
      expect.any(Function),
      expect.any(Function),
      // The screen words the failure itself: the store adds no toast.
      { inlineError: true },
    );

    callbackOf(removeRelation, 2)();
    expect(page.selectedRelation()?.key).toBe(key);
    expect(page.edgeError()).toBe('La relación no se quitó. Volvé a intentar.');
    expect(page.liveAlert()).toBe('La relación no se quitó. Volvé a intentar.');
  });

  /*
   * A REQUIRES relation is never saved or removed through the informational commands: it is part
   * of a rule (backend contract: requires arrows are projections of saved rules).
   * Given A → E selected, when save, remove request and remove run,
   * then no confirmation opens and neither command is called.
   */
  it('never sends a REQUIRES relation through the informational commands', () => {
    const { page, updateRelation, removeRelation } = mount();
    page.selectRelation(relationOf(page, 'A', 'E'));
    page.edgeLabel.set('Otra');

    page.saveRelation();
    page.requestRemoveRelation();
    page.removeRelation();

    expect(page.confirmRemoveRelation()).toBe(false);
    expect(updateRelation).not.toHaveBeenCalled();
    expect(removeRelation).not.toHaveBeenCalled();
  });
});

/*
 * Unit view: pressing a region's name shows the unit (name, order, node count) with the way to its
 * own prerequisites. It replaces the node view and must not trap the teacher there (inspector doc,
 * Views).
 */
describe('Learning map inspector · unit view', () => {
  afterEach(() => TestBed.resetTestingModule());

  /*
   * The unit view shows the region's name, its 1-based order and how many nodes it holds
   * (inspector doc, Views · Unit).
   * Given the scene, when «Práctica» is pressed, then the view shows it as order 2 with 2 nodes;
   * when it is pressed again, the view closes.
   */
  it('shows the selected unit and toggles it off on a second press', () => {
    const { page, view } = mount();

    page.onSelectUnit('u2');
    view.detectChanges();

    expect(page.selectedUnit()).toEqual({
      id: 'u2',
      name: 'Práctica',
      icon: '🗺️',
      biome: '',
      order: 2,
      nodeCount: 2,
    });
    expect(textOf(hostOf(view).querySelector('.panel-meta'))).toBe('Sin bioma · Orden 2 · 2 nodos');

    page.onSelectUnit('u2');
    expect(page.selectedUnit()).toBeNull();
  });

  /*
   * The panel shows one thing at a time: a unit closes the relation view, and a node closes the
   * unit view (inspector doc, Views: the order the panel picks its view).
   * Given a relation selected, when a unit is pressed, the relation closes; when a node is
   * selected, the unit closes.
   */
  it('replaces the relation view and gives way to a node', () => {
    const { page } = mount();
    page.selectRelation(relationOf(page, 'A', 'B'));

    page.onSelectUnit('u1');
    expect(page.selectedRelation()).toBeNull();
    expect(page.selectedUnit()?.name).toBe('Fundamentos');

    page.onSelectNode({ id: 'B' });
    expect(page.selectedUnit()).toBeNull();
    expect(page.selectedId()).toBe('B');
  });
});

/*
 * Pending relation: a connection drawn in «Relacionar» mode waits for its type in a quick picker
 * next to the drop, or in the inspector via «Más opciones…». Every refused type must say why, and
 * cancelling must leave nothing behind (docs/roadmap/learning-map-editor.md; inspector doc, Views).
 */
describe('Learning map inspector · pending relation', () => {
  afterEach(() => TestBed.resetTestingModule());

  /*
   * The drop preselects the first allowed type (design decision: one click on the highlighted
   * option creates the usual relation).
   * Given A → F (A can be a prerequisite of F), when it is dropped,
   * then the pending pair is set, the type is REQUIRES and nothing is in the inspector yet.
   */
  it('preselects REQUIRES when it is allowed', () => {
    const { page } = mount();

    page.onConnect({ from: 'A', to: 'F' });

    expect(page.pending()).toEqual({ from: 'A', to: 'F' });
    expect(page.pendingType()).toBe('REQUIRES');
    expect(page.pendingInInspector()).toBe(false);
    expect(page.liveStatus()).toBe(
      'Relación propuesta: «Introducción» → «Validación final». Elegí el tipo.',
    );
  });

  /*
   * The quick picker offers Requiere, Recomienda and Relacionado, each with its sentence; a
   * refused one carries the policy's reason and the first allowed type is preselected
   * (learning-map-editor.md, quick type picker).
   * Given F → E (E already unlocks F), when it is dropped,
   * then REQUIRES is refused as a cycle and RECOMMENDS is preselected.
   */
  it('offers three quick types with sentences and refuses a cycle with its reason', () => {
    const { page } = mount();

    page.onConnect({ from: 'F', to: 'E' });

    expect(page.pendingType()).toBe('RECOMMENDS');
    expect(page.quickOptions()).toEqual([
      {
        type: 'REQUIRES',
        label: 'Requiere',
        sentence: '«Entrega final» requiere «Validación final»',
        allowed: false,
        reason: 'formaría un ciclo de prerrequisitos',
      },
      {
        type: 'RECOMMENDS',
        label: 'Recomienda',
        sentence: '«Validación final» recomienda «Entrega final»',
        allowed: true,
        reason: '',
      },
      {
        type: 'RELATED_TO',
        label: 'Relacionado con',
        sentence: '«Validación final» y «Entrega final» se relacionan',
        allowed: true,
        reason: '',
      },
    ]);
  });

  /*
   * A relation that already exists is refused for that type only (learning-map-editor.md:
   * `optionsFor` refuses duplicates); a REQUIRES already in the target's rule counts.
   * Given A → E (A is in E's rule) and A → B (A already recommends B),
   * then REQUIRES and RECOMMENDS respectively are refused as duplicates.
   */
  it('refuses a type the pair already has', () => {
    const { page } = mount();

    page.onConnect({ from: 'A', to: 'E' });
    expect(page.quickOptions()[0]).toMatchObject({
      type: 'REQUIRES',
      allowed: false,
      reason: 'ya existe esta relación',
    });
    expect(page.pendingType()).toBe('RECOMMENDS');

    page.onConnect({ from: 'A', to: 'B' });
    expect(page.quickOptions()[1]).toMatchObject({
      type: 'RECOMMENDS',
      allowed: false,
      reason: 'ya existe esta relación',
    });
    expect(page.pendingType()).toBe('REQUIRES');
  });

  /*
   * The quick picker opens near the drop but always fully inside the map (design decision in
   * `onConnect`: 300 × 260 px picker, 8 px margin).
   * Given a drop well inside and one near the bottom-right corner,
   * then the first opens 12 px from the pointer and the second is pulled back inside.
   */
  it('anchors the quick picker near the drop and inside the map', () => {
    const { page } = mount();

    page.onConnect({ from: 'A', to: 'F', x: 100, y: 50, viewportWidth: 1000, viewportHeight: 800 });
    expect(page.pendingAnchor()).toEqual({ x: 112, y: 62 });
    expect(page.popoverAnchor()).toEqual({ x: 112, y: 62 });

    page.onConnect({
      from: 'A',
      to: 'F',
      x: 990,
      y: 790,
      viewportWidth: 1000,
      viewportHeight: 800,
    });
    expect(page.pendingAnchor()).toEqual({ x: 700, y: 540 });
  });

  /*
   * The rendered picker disables a refused type and shows its reason in place of the sentence
   * (learning-map-editor.md, quick type picker).
   * Given F → E dropped and rendered, then «Requiere» is disabled with the cycle reason and
   * «Recomienda» is enabled with its sentence.
   */
  it('renders a refused quick type disabled with its reason', () => {
    const { page, view } = mount();

    page.onConnect({ from: 'F', to: 'E' });
    view.detectChanges();

    const options = [...hostOf(view).querySelectorAll('.relation-popover .popover-option')];
    const rows = options.map(option => ({
      disabled: option.querySelector('button')?.disabled,
      text: textOf(option),
    }));
    expect(rows).toEqual([
      { disabled: true, text: 'Requiere formaría un ciclo de prerrequisitos' },
      { disabled: false, text: 'Recomienda «Validación final» recomienda «Entrega final»' },
      {
        disabled: false,
        text: 'Relacionado con «Validación final» y «Entrega final» se relacionan',
      },
    ]);
  });

  /*
   * «Más opciones…» moves the pending relation into the inspector, reopening it if the teacher had
   * folded it, with every type and the refused ones disabled (inspector doc, Views · New relation).
   * Given a folded inspector and F → E dropped, when «Más opciones…» is pressed,
   * then the quick picker hides, the inspector opens on both ends and REQUIRES is disabled.
   */
  it('moves the pending relation to the inspector with every type', () => {
    const { page } = mount();
    expect(page.inspectorOpen()).toBe(true);
    page.onConnect({ from: 'F', to: 'E' });

    page.openPendingInInspector();

    expect(page.pendingInInspector()).toBe(true);
    expect(page.popoverAnchor()).toBeNull();
    expect(page.inspectorOpen()).toBe(true);
    // «Recomienda» is preselected (REQUIRES would close a cycle): drawn source on top, as saved.
    expect(page.pendingEnds()).toEqual({
      top: 'Validación final',
      bottom: 'Entrega final',
      arrow: '↓',
    });
    expect(page.pendingTypeOptions()).toEqual([
      { value: 'REQUIRES', label: 'Requiere', disabled: true },
      { value: 'RECOMMENDS', label: 'Recomienda', disabled: false },
      { value: 'BELONGS_TO', label: 'Pertenece a', disabled: false },
      { value: 'PART_OF', label: 'Parte de', disabled: false },
      { value: 'RELATED_TO', label: 'Relacionado con', disabled: false },
    ]);
    expect(page.pendingChoice()?.type).toBe('RECOMMENDS');
  });

  /*
   * «Cancelar» drops the whole intent and creates nothing (inspector doc, Views · New relation).
   * Given F → E in the inspector after a refused REQUIRES confirm, when «Cancelar» is pressed,
   * then the pending pair, anchor, inspector view and error are cleared, and no draft or relation
   * was created.
   */
  it('clears everything and creates nothing on «Cancelar»', () => {
    const { page, addRelation } = mount();
    page.onConnect({ from: 'F', to: 'E' });
    page.openPendingInInspector();
    page.setPendingType('REQUIRES');
    page.confirmPending();
    expect(page.pendingError()).not.toBe('');

    page.cancelPending();

    expect(page.pending()).toBeNull();
    expect(page.pendingAnchor()).toBeNull();
    expect(page.pendingInInspector()).toBe(false);
    expect(page.pendingEnds()).toBeNull();
    expect(page.pendingError()).toBe('');
    expect(page.liveStatus()).toBe('Relación cancelada; no se creó nada.');
    expect(page.drafts().size).toBe(0);
    expect(addRelation).not.toHaveBeenCalled();
  });

  /*
   * Leaving «Relacionar» mode cancels a pending relation silently: the mode change is what gets
   * announced (`setMode` calls `cancelPending(false)`).
   * Given F → E pending in connect mode, when the teacher switches back to «Seleccionar»,
   * then nothing is pending and the announcement is the mode change.
   */
  it('cancels a pending relation silently when connect mode is left', () => {
    const { page } = mount();
    page.setMode('connect');
    page.onConnect({ from: 'F', to: 'E' });

    page.setMode('select');

    expect(page.pending()).toBeNull();
    expect(page.liveStatus()).toBe('Modo seleccionar.');
  });

  /*
   * Drag feedback: a target is valid when at least one type is possible (learning-map-editor.md,
   * `canConnect` asks `optionsFor`). Self and unknown targets are refused; a cycle refuses only
   * REQUIRES, so the target stays droppable for an informational type.
   * Given the scene, then A → A and A → ghost are refused, A → F and F → E are connectable,
   * and F → E offers no REQUIRES.
   */
  it('refuses self and unknown targets; a cycle refuses only REQUIRES', () => {
    const { page } = mount();

    expect(page.isConnectable('A', 'A')).toBe(false);
    expect(page.isConnectable('A', 'ghost')).toBe(false);
    expect(page.isConnectable('A', 'F')).toBe(true);
    expect(page.isConnectable('F', 'E')).toBe(true);
    expect(
      page
        .optionsFor('F', 'E')
        .filter(option => option.allowed)
        .map(o => o.type),
    ).toEqual(['RECOMMENDS', 'BELONGS_TO', 'PART_OF', 'RELATED_TO']);
    expect(
      page.optionsFor('A', 'A').every(option => option.reason === 'es este mismo elemento'),
    ).toBe(true);
  });

  /*
   * The «Nueva relación» view uses the same orientation as the saved relation view (`edgeView`):
   * a requirement reads «dependent ↓ Requiere prerequisite», an informational relation «source ↓
   * type target», and a relation without direction uses ↕.
   * Given F → E moved to the inspector with «Más opciones…»
   * When the type changes between «Recomienda», «Relacionado con» and «Requiere»
   * Then the ends and the arrow follow the type exactly as the saved view would draw them
   */
  it('draws a new informational relation in the same orientation as the saved relation view', () => {
    const { page } = mount();
    page.setMode('connect');
    page.onConnect({ from: 'F', to: 'E' });
    page.openPendingInInspector();

    page.setPendingType('RECOMMENDS');
    expect(page.pendingEnds()).toEqual({
      top: 'Validación final',
      bottom: 'Entrega final',
      arrow: '↓',
    });

    page.setPendingType('RELATED_TO');
    expect(page.pendingEnds()?.arrow).toBe('↕');

    // A requirement puts the node that owns the rule (the dependent) on top.
    page.setPendingType('REQUIRES');
    expect(page.pendingEnds()).toEqual({
      top: 'Entrega final',
      bottom: 'Validación final',
      arrow: '↓',
    });
  });
});
