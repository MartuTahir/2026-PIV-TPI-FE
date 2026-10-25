import { signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type {
  Activity,
  Connection,
  Roadmap,
  RoadmapRelation,
  Section,
} from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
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

function mount(): {
  page: GraphEditorPageComponent;
  view: ComponentFixture<GraphEditorPageComponent>;
  saveRules: ReturnType<typeof vi.fn>;
  addRelation: ReturnType<typeof vi.fn>;
} {
  const { sections, connections, relations } = fixture();
  const roadmap: Roadmap = {
    courseCohortId: 'course-1',
    name: 'Programación',
    sections,
    connections,
    relations,
  };
  const params = new BehaviorSubject(convertToParamMap({ id: 'course-1' }));
  const saveRules = vi.fn();
  const addRelation = vi.fn();
  TestBed.configureTestingModule({
    imports: [GraphEditorPageComponent],
    providers: [
      provideRouter([]),
      provideSpanishI18n(),
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: params,
          snapshot: { paramMap: params.value },
          parent: { paramMap: params, snapshot: { paramMap: params.value } },
        },
      },
      {
        provide: RoadmapStore,
        useValue: {
          roadmap: signal(roadmap),
          roadmapStatus: signal('ready'),
          sections: signal(sections),
          connections: signal(connections),
          courseCohortId: signal('course-1'),
          ensureOpen: vi.fn(),
          reload: vi.fn(),
          saveRules,
          addRelation,
        },
      },
    ],
  });
  const view = TestBed.createComponent(GraphEditorPageComponent);
  view.detectChanges();
  return { page: view.componentInstance, view, saveRules, addRelation };
}

const INITIAL = 'Introducción y (Práctica guiada o Cuestionario) · ≥ 200 XP';

describe('GraphEditorPageComponent (six-node fixture)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('opens on E with its nested rule and draws every relation of the scene', () => {
    const { page, view } = mount();

    expect(page.selectedId()).toBe('E');
    expect(page.summary()).toBe(INITIAL);
    expect(page.groupViews().map(group => [group.id, group.op, group.minXpText])).toEqual([
      [0, 'AND', '200'],
      [1, 'OR', '0'],
    ]);
    expect(page.graphEdges()).toEqual([
      { from: 'A', to: 'E' },
      { from: 'B', to: 'E' },
      { from: 'C', to: 'E' },
      { from: 'E', to: 'F' },
      { from: 'A', to: 'B' },
      { from: 'D', to: 'C' },
    ]);
    const texts = page.relationRows().map(row => row.text);
    expect(texts).toContain('«Entrega final» requiere «Introducción»');
    expect(texts).toContain('«Lectura extra» y «Cuestionario»: Lectura de apoyo (oculta)');
    expect((view.nativeElement as HTMLElement).textContent).toContain('Guardar regla');
  });

  it('changes OR to AND in the draft without touching the confirmed arrows, and discards it', () => {
    const { page } = mount();

    page.setOp(1, 'AND');

    expect(page.summary()).toBe('Introducción y (Práctica guiada y Cuestionario) · ≥ 200 XP');
    expect(page.dirty()).toBe(true);
    expect(page.graphEdges().filter(edge => edge.to === 'E')).toHaveLength(3);
    page.discard();
    expect(page.summary()).toBe(INITIAL);
    expect(page.dirty()).toBe(false);
  });

  it('keeps each owner draft while the selection moves', () => {
    const { page } = mount();
    page.setOp(1, 'AND');

    page.onSelectNode({ id: 'F', label: 'Validación final', x: 0, y: 0 });
    expect(page.dirty()).toBe(false);
    page.onSelectNode({ id: 'E', label: 'Entrega final', x: 0, y: 0 });

    expect(page.dirty()).toBe(true);
    expect(page.summary()).toContain('Práctica guiada y Cuestionario');
  });

  it('refuses D because it is optional and F because it closes a cycle', () => {
    const { page } = mount();
    const items = page.candidateUnits().flatMap(unit => unit.items);

    expect(items.find(item => item.id === 'D')?.reasons).toEqual(['optional']);
    expect(items.find(item => item.id === 'F')?.reasons).toEqual(['cycle']);
    expect(items.find(item => item.id === 'E')?.self).toBe(true);
  });

  it('rejects F → E as a prerequisite in the bar and adds nothing', () => {
    const { page } = mount();

    page.onConnect({ from: 'F', to: 'E' });
    page.confirmPending();

    expect(page.pending()).not.toBeNull();
    expect(page.pendingError()).toContain('ciclo');
    expect(page.dirty()).toBe(false);
  });

  it('drafts a valid REQUIRES connection on the target and saves only on «Guardar regla»', () => {
    const { page, saveRules } = mount();

    page.onConnect({ from: 'A', to: 'F' });
    page.confirmPending();

    expect(page.pending()).toBeNull();
    expect(page.selectedId()).toBe('F');
    expect(page.leafIds()).toEqual(['E', 'A']);
    expect(saveRules).not.toHaveBeenCalled();

    page.save();
    expect(saveRules).toHaveBeenCalledWith(
      'F',
      { mode: 'AND', prerequisiteIds: ['A', 'E'] },
      expect.any(Function),
      expect.any(Function),
    );
    const onOk = saveRules.mock.calls[0][2] as () => void;
    onOk();
    expect(page.dirty()).toBe(false);
    expect(page.saveState()).toBe('saved');
  });

  it('keeps the draft when the save fails', () => {
    const { page, saveRules } = mount();
    page.setOp(1, 'AND');

    page.save();
    expect(saveRules.mock.calls[0][1]).toMatchObject({
      prerequisiteIds: ['A', 'B', 'C'],
      rule: {
        op: 'AND',
        minXp: 200,
        operands: [{ elementId: 'A' }, { op: 'AND', minXp: 0 }],
      },
    });
    const onError = saveRules.mock.calls[0][3] as () => void;
    onError();

    expect(page.dirty()).toBe(true);
    expect(page.saveState()).toBe('error');
  });

  it('applies a batch to a new subgroup and filters relations without editing them', () => {
    const { page } = mount();
    page.addSubgroup();
    expect(page.activeGroup()).toBe(2);

    page.setFilter('info');
    expect(page.graphEdges()).toHaveLength(2);
    page.showHidden.set(false);
    expect(page.graphEdges()).toEqual([{ from: 'A', to: 'B' }]);
    expect(page.relations()).toHaveLength(6);
  });

  it('saves an informational relation with its own command', () => {
    const { page, addRelation } = mount();

    page.onConnect({ from: 'B', to: 'F' });
    page.setPendingType('RECOMMENDS');
    page.confirmPending();

    expect(addRelation).toHaveBeenCalledWith(
      'B',
      'F',
      'RECOMMENDS',
      expect.any(Function),
      expect.any(Function),
    );
    expect(page.dirty()).toBe(false);
  });
});
