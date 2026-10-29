import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { EditorRelation } from '../../domain/graph-editor-projection';
import { NodeConnectionsComponent, type NodeConnectionRow } from './node-connections.component';

/** A relation of the scene, REQUIRES unless said otherwise. */
function relation(key: string, extra: Partial<EditorRelation> = {}): EditorRelation {
  return {
    key,
    kind: 'requires',
    type: 'REQUIRES',
    sourceId: 'A',
    targetId: 'E',
    visible: true,
    ...extra,
  };
}

/** What E needs: A as a requirement, and a hidden informational relation from D. */
const INCOMING: NodeConnectionRow[] = [
  {
    relation: relation('req:A>E'),
    name: 'Introducción',
    type: 'Requiere',
    text: 'Entrega final requiere Introducción',
  },
  {
    relation: relation('rel:r2', {
      kind: 'info',
      type: 'RELATED_TO',
      sourceId: 'D',
      visible: false,
      relationId: 'r2',
    }),
    name: 'Lectura extra',
    type: 'Lectura de apoyo',
    text: 'Oculta: Lectura extra se relaciona con Entrega final',
  },
];

/** What E unlocks: F. */
const OUTGOING: NodeConnectionRow[] = [
  {
    relation: relation('req:E>F', { sourceId: 'E', targetId: 'F' }),
    name: 'Validación final',
    type: 'Requiere',
    text: 'Validación final requiere Entrega final',
  },
];

interface Mounted {
  fixture: ComponentFixture<NodeConnectionsComponent>;
  host: HTMLElement;
  events: { open: boolean[]; relation: EditorRelation[] };
}

function mount(inputs: Record<string, unknown> = {}): Mounted {
  TestBed.configureTestingModule({
    imports: [NodeConnectionsComponent],
    providers: [provideSpanishI18n()],
  });
  const fixture = TestBed.createComponent(NodeConnectionsComponent);
  fixture.componentRef.setInput('incoming', INCOMING);
  fixture.componentRef.setInput('outgoing', OUTGOING);
  Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
  const events: Mounted['events'] = { open: [], relation: [] };
  fixture.componentInstance.openChange.subscribe(open => events.open.push(open));
  fixture.componentInstance.openRelation.subscribe(item => events.relation.push(item));
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement, events };
}

/** Text of an element with its whitespace collapsed, as the teacher reads it. */
function textOf(element: Element | null | undefined): string {
  return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** The toggle of «Conexiones». */
function toggleOf(host: HTMLElement): HTMLButtonElement {
  const toggle = host.querySelector<HTMLButtonElement>('.connections-toggle');
  if (!toggle) throw new Error('toggle not rendered');
  return toggle;
}

/** The row button of one relation. */
function rowOf(host: HTMLElement, key: string): HTMLButtonElement {
  const row = host.querySelector<HTMLButtonElement>(`[data-relation-key="${CSS.escape(key)}"]`);
  if (!row) throw new Error(`row ${key} not rendered`);
  return row;
}

describe('NodeConnectionsComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  /*
   * Rule: «Conexiones» is folded by default and its toggle counts every arrow of the node, each
   * once, so the head stays short.
   * Source: docs/roadmap/learning-map-inspector.md, Node view (Conexiones).
   * Given two incoming rows and one outgoing row
   * When the component renders folded
   * Then the toggle reads «Conexiones 3», says it is collapsed, and no list is in the DOM
   */
  it('renders a folded toggle that counts incoming and outgoing arrows', () => {
    const { host } = mount();
    const toggle = toggleOf(host);

    expect(textOf(toggle.querySelector('.connections-title'))).toBe('Conexiones');
    expect(textOf(toggle.querySelector('.connections-count'))).toBe('3');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe('graph-connections');
    expect(host.querySelector('#graph-connections')).toBeNull();
  });

  /*
   * Rule: the page owns the folded state, so the toggle only asks for the opposite one.
   * Source: NodeConnectionsComponent `openChange` (the page keeps it across the relation view).
   * Given the component folded, and then unfolded
   * When the toggle is pressed each time
   * Then it emits `true` and then `false`, and changes nothing by itself
   */
  it('asks the page to unfold and to fold through openChange', () => {
    const { fixture, host, events } = mount();

    toggleOf(host).click();
    expect(events.open).toEqual([true]);
    expect(host.querySelector('#graph-connections')).toBeNull();

    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    toggleOf(host).click();

    expect(events.open).toEqual([true, false]);
  });

  /*
   * Rule: unfolded, «Entrantes» and «Salientes» list one-line rows (arrow, other node, type) whose
   * accessible name is the full sentence; a hidden relation is marked, and an empty group is left
   * out.
   * Source: docs/roadmap/learning-map-inspector.md, Node view (Conexiones).
   * Given two incoming rows (one hidden) and one outgoing row
   * When the component renders unfolded
   * Then both groups show their rows in order, with ← / →, the type, the sentence and the kind
   */
  it('lists incoming and outgoing rows with their sentence, kind and hidden state', () => {
    const { host } = mount({ open: true });

    const groups = [...host.querySelectorAll('.connection-group')];
    expect(groups.map(group => textOf(group.querySelector('.section-label')))).toEqual([
      'Entrantes',
      'Salientes',
    ]);
    expect(groups[0].getAttribute('aria-labelledby')).toBe('connections-in');
    const rows = [...host.querySelectorAll<HTMLButtonElement>('button.connection')].map(row => ({
      dir: textOf(row.querySelector('.connection-dir')),
      name: textOf(row.querySelector('.connection-name')),
      type: textOf(row.querySelector('.connection-type')),
      label: row.getAttribute('aria-label'),
      kind: row.getAttribute('data-kind'),
      hidden: row.classList.contains('is-hidden'),
    }));
    expect(rows).toEqual([
      {
        dir: '←',
        name: 'Introducción',
        type: 'Requiere',
        label: 'Entrega final requiere Introducción',
        kind: 'requires',
        hidden: false,
      },
      {
        dir: '←',
        name: 'Lectura extra',
        type: 'Lectura de apoyo',
        label: 'Oculta: Lectura extra se relaciona con Entrega final',
        kind: 'info',
        hidden: true,
      },
      {
        dir: '→',
        name: 'Validación final',
        type: 'Requiere',
        label: 'Validación final requiere Entrega final',
        kind: 'requires',
        hidden: false,
      },
    ]);
  });

  /*
   * Rule: a group without rows is not rendered, so a node that unlocks nothing shows no empty
   * «Salientes» heading.
   * Source: docs/roadmap/learning-map-inspector.md, Node view (Conexiones).
   * Given two incoming rows and no outgoing row
   * When the list renders unfolded
   * Then only «Entrantes» is listed and the toggle counts 2
   */
  it('leaves a group without rows out', () => {
    const { host } = mount({ open: true, outgoing: [] });

    const groups = [...host.querySelectorAll('.connection-group')];
    expect(groups.map(group => textOf(group.querySelector('.section-label')))).toEqual([
      'Entrantes',
    ]);
    expect(textOf(host.querySelector('.connections-count'))).toBe('2');
  });

  /*
   * Rule: the row of the relation open in the relation view is pressed, the others are not, so
   * the state is told in words and not only by colour.
   * Source: docs/roadmap/learning-map-inspector.md, Views (Relation).
   * Given the requirement A → E open in the relation view
   * When the list renders unfolded
   * Then only its row has `aria-pressed="true"`
   */
  it('presses the row of the selected relation only', () => {
    const { host } = mount({ open: true, selectedKey: 'req:A>E' });

    expect(rowOf(host, 'req:A>E').getAttribute('aria-pressed')).toBe('true');
    expect(rowOf(host, 'rel:r2').getAttribute('aria-pressed')).toBe('false');
    expect(rowOf(host, 'req:E>F').getAttribute('aria-pressed')).toBe('false');
  });

  /*
   * Rule: a row is the keyboard way to its arrow: pressing it hands the relation to the page,
   * which opens the relation view (or closes it for the selected row).
   * Source: docs/roadmap/learning-map-inspector.md, Views (Relation).
   * Given the list unfolded
   * When the teacher presses the hidden D – E row and then the E → F row
   * Then `openRelation` emits exactly those two relations, in that order
   */
  it('emits the relation of a pressed row', () => {
    const { host, events } = mount({ open: true });

    rowOf(host, 'rel:r2').click();
    rowOf(host, 'req:E>F').click();

    expect(events.relation.map(item => item.key)).toEqual(['rel:r2', 'req:E>F']);
    expect(events.relation[0]).toBe(INCOMING[1].relation);
  });
});
