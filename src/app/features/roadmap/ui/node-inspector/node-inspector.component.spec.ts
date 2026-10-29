import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { RequirementCandidateRow } from '../requirement-popover/requirement-popover.component';
import {
  NodeInspectorComponent,
  type FooterStatus,
  type GroupXpChange,
  type RequirementRow,
  type UnlockStateView,
} from './node-inspector.component';

/** E's rule: «A and (B or C) · ≥ 200 XP», with a stale requirement X the policy now refuses. */
const LOCKED: UnlockStateView = {
  locked: true,
  text: '3 requisitos · Todos · ≥ 200 XP',
  full: 'Introducción y (Práctica guiada o Cuestionario) · ≥ 200 XP',
};

const CLEAN: FooterStatus = { tone: 'clean', text: 'Guardado' };

/** Rows of the root group: two prerequisites (one invalid), the subgroup, one more prerequisite. */
const ROWS: RequirementRow[] = [
  { kind: 'leaf', key: 'leaf-A', id: 'A', groupId: -1, name: 'Introducción', note: '' },
  {
    kind: 'leaf',
    key: 'leaf-X',
    id: 'X',
    groupId: -1,
    name: 'Tema retirado',
    note: 'No válido: es opcional',
  },
  {
    kind: 'group',
    key: 'group-1',
    id: '',
    groupId: 1,
    name: 'Subgrupo 1',
    note: 'Cualquiera · 2 elementos',
  },
  { kind: 'leaf', key: 'leaf-F', id: 'F', groupId: -1, name: 'Validación final', note: '' },
];

const CANDIDATES: RequirementCandidateRow[] = [
  {
    id: 'D',
    name: 'Lectura extra',
    meta: 'Teoría · Fundamentos',
    added: false,
    allowed: true,
    reason: '',
  },
];

/** Inputs every test starts from: E on «Desbloqueo» with requirements. */
const BASE: Record<string, unknown> = {
  name: 'Entrega final',
  typeLabel: 'Desafío práctico',
  unitName: 'Proyecto',
  unlockState: LOCKED,
  tabs: [
    { id: 'data', label: 'Datos' },
    { id: 'rule', label: 'Desbloqueo' },
  ],
  tab: 'rule',
  dataName: 'Entrega final',
  nameMax: 80,
  unlockOptions: [
    { value: 'auto', label: 'Automático' },
    { value: 'rules', label: 'Con requisitos' },
  ],
  unlockChoice: 'rules',
  group: { id: 0, op: 'AND', minXpText: '200' },
  matchOptions: [
    { value: 'AND', label: 'Todos' },
    { value: 'OR', label: 'Cualquiera' },
  ],
  requirementRows: ROWS,
  visibleRequirementRows: ROWS.slice(0, 3),
  hiddenRequirementCount: 1,
  unitRulesLink: '/roadmap/teacher/course/course-1/requirements',
  unitRulesQuery: {
    owner: 'section',
    id: 'u3',
    returnUrl: '/roadmap/teacher/course/course-1/graph',
  },
  unitOptions: [{ value: 'all', label: 'Todas las unidades' }],
  unitFilter: 'all',
  pickerResults: CANDIDATES,
  pickerTotal: 1,
  footerStatus: CLEAN,
};

/** Every output of the inspector, in the order it was emitted, with its value. */
type Emitted = readonly [string, unknown];

interface Mounted {
  fixture: ComponentFixture<NodeInspectorComponent>;
  host: HTMLElement;
  events: Emitted[];
}

function mount(inputs: Record<string, unknown> = {}): Mounted {
  TestBed.configureTestingModule({
    imports: [NodeInspectorComponent],
    providers: [provideRouter([]), provideSpanishI18n()],
  });
  const fixture = TestBed.createComponent(NodeInspectorComponent);
  Object.entries({ ...BASE, ...inputs }).forEach(([name, value]) =>
    fixture.componentRef.setInput(name, value),
  );
  const events: Emitted[] = [];
  const view = fixture.componentInstance;
  const record =
    (name: string) =>
    (value?: unknown): void => {
      events.push([name, value]);
    };
  view.tabChange.subscribe(record('tab'));
  view.moveUp.subscribe(record('moveUp'));
  view.moveDown.subscribe(record('moveDown'));
  view.connectRequested.subscribe(record('connect'));
  view.dataNameChange.subscribe(record('name'));
  view.dataMandatoryChange.subscribe(record('mandatory'));
  view.unlockChoiceChange.subscribe(record('unlock'));
  view.activeGroupChange.subscribe(record('group'));
  view.matchChange.subscribe(record('match'));
  view.xpChange.subscribe((change: GroupXpChange) => events.push(['xp', change]));
  view.removeLeaf.subscribe(record('removeLeaf'));
  view.removeGroup.subscribe(record('removeGroup'));
  view.openGroup.subscribe(record('openGroup'));
  view.showAllRequirementsChange.subscribe(record('showAll'));
  view.pickerOpenChange.subscribe(record('pickerOpen'));
  view.pickerQueryChange.subscribe(record('pickerQuery'));
  view.unitFilterChange.subscribe(record('unitFilter'));
  view.addRequirement.subscribe(record('add'));
  view.createGroup.subscribe(record('createGroup'));
  view.pickerDone.subscribe(record('pickerDone'));
  view.save.subscribe(record('save'));
  view.discard.subscribe(record('discard'));
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement, events };
}

/** Text of an element with its whitespace collapsed, as the teacher reads it. */
function textOf(element: Element | null | undefined): string {
  return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** A button by its visible text (the inner button of a kit button). */
function buttonByText(scope: ParentNode, text: string): HTMLButtonElement {
  const button = [...scope.querySelectorAll('button')].find(
    candidate => textOf(candidate) === text,
  );
  if (!button) throw new Error(`button "${text}" not found`);
  return button;
}

/** A button by its accessible name. */
function buttonByLabel(scope: ParentNode, label: string): HTMLButtonElement {
  const button = scope.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!button) throw new Error(`button [aria-label="${label}"] not found`);
  return button;
}

/** Types into a native input as the teacher would. */
function typeInto(input: HTMLInputElement | null, value: string): void {
  if (!input) throw new Error('input missing');
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

/** Projects «Conexiones» into the inspector head, as the page does. */
@Component({
  standalone: true,
  imports: [NodeInspectorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-node-inspector
      name="Entrega final"
      tab="rule"
      unlockChoice="auto"
      [unlockState]="state"
      [tabs]="[]"
      [nameMax]="80"
      [footerStatus]="status"
    >
      <p class="projected">Conexiones</p>
    </app-node-inspector>
  `,
})
class ProjectingHostComponent {
  readonly state: UnlockStateView = {
    locked: false,
    text: 'Se desbloquea automáticamente',
    full: '',
  };
  readonly status = CLEAN;
}

describe('NodeInspectorComponent · head and tabs', () => {
  afterEach(() => TestBed.resetTestingModule());

  /*
   * Rule: the head names the node, says its type and unit, and answers «can a student open it?»
   * in one line: the lock in words for screen readers, the whole rule in its tooltip.
   * Source: docs/roadmap/learning-map-inspector.md, Node view (Head).
   * Given E, a practical challenge of «Proyecto», locked by «3 requisitos · Todos · ≥ 200 XP»
   * When the inspector renders
   * Then the heading is the focusable `#graph-panel-title`, the meta reads «Desafío práctico ·
   *   Proyecto» and the line is locked, with the rule in `title` and in hidden text
   */
  it('renders the name, the type and unit, and the locked status line', () => {
    const { host } = mount();
    const heading = host.querySelector('h3');
    const line = host.querySelector('.unlock-state');

    expect(heading?.id).toBe('graph-panel-title');
    expect(heading?.getAttribute('tabindex')).toBe('-1');
    expect(textOf(heading)).toBe('Entrega final');
    expect(textOf(host.querySelector('.panel-meta'))).toBe('Desafío práctico · Proyecto');
    expect(line?.classList.contains('is-locked')).toBe(true);
    expect(line?.getAttribute('title')).toBe(LOCKED.full);
    expect(textOf(line?.querySelector('.unlock-text'))).toBe('3 requisitos · Todos · ≥ 200 XP');
    expect([...(line?.querySelectorAll('.visually-hidden') ?? [])].map(textOf)).toEqual([
      'Estado:',
      LOCKED.full,
    ]);
  });

  /*
   * Rule: a node without a type shows only its unit, and an open node shows the unlocked line
   * without a tooltip.
   * Source: docs/roadmap/learning-map-inspector.md, Node view (Head).
   * Given a node without a type that unlocks on its own
   * When the inspector renders
   * Then the meta reads only the unit and the line has no lock class, no title, no hidden rule
   */
  it('leaves the type out when there is none and drops the tooltip of an open node', () => {
    const { host } = mount({
      typeLabel: '',
      unlockState: { locked: false, text: 'Se desbloquea automáticamente', full: '' },
    });
    const line = host.querySelector('.unlock-state');

    expect(textOf(host.querySelector('.panel-meta'))).toBe('Proyecto');
    expect(line?.classList.contains('is-locked')).toBe(false);
    expect(line?.hasAttribute('title')).toBe(false);
    expect(line?.querySelectorAll('.visually-hidden')).toHaveLength(1);
  });

  /*
   * Rule: the page projects «Conexiones» into the head, under the status line.
   * Source: NodeInspectorComponent (the head's content slot); the page's `app-node-connections`.
   * Given a host that projects a paragraph into the inspector
   * When it renders
   * Then the paragraph sits inside `.inspector-head`, after the status line
   */
  it('projects the page content into the head, after the status line', () => {
    TestBed.configureTestingModule({
      imports: [ProjectingHostComponent],
      providers: [provideRouter([]), provideSpanishI18n()],
    });
    const fixture = TestBed.createComponent(ProjectingHostComponent);
    fixture.detectChanges();
    const head = (fixture.nativeElement as HTMLElement).querySelector('.inspector-head');

    expect(head?.lastElementChild?.classList.contains('projected')).toBe(true);
    expect(head?.lastElementChild?.previousElementSibling?.classList.contains('unlock-state')).toBe(
      true,
    );
  });

  /*
   * Rule: «Datos» and «Desbloqueo» stay above the body; the page owns which one is open.
   * Source: docs/roadmap/learning-map-inspector.md, Node view.
   * Given the inspector on «Desbloqueo»
   * When the teacher presses «Datos»
   * Then «Desbloqueo» is the selected tab, its panel is labelled by it, and `tabChange` emits
   *   `data`
   */
  it('renders the tabs with the open one selected and reports the one pressed', () => {
    const { host, events } = mount();
    const tabs = [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')];

    expect(tabs.map(tab => [textOf(tab), tab.getAttribute('aria-selected')])).toEqual([
      ['Datos', 'false'],
      ['Desbloqueo', 'true'],
    ]);
    expect(host.querySelector('[role="tabpanel"]')?.getAttribute('aria-labelledby')).toBe(
      'graph-panel-tab-rule',
    );

    tabs[0].click();

    expect(events).toContainEqual(['tab', 'data']);
  });
});

describe('NodeInspectorComponent · tab coordination', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('keeps parent-owned data and accessible status when switching between both views', () => {
    const { fixture, host, events } = mount({ tab: 'data', footerDirty: true });
    typeInto(host.querySelector<HTMLInputElement>('input[type="text"]'), 'Draft name');
    expect(events).toContainEqual(['name', 'Draft name']);
    fixture.componentRef.setInput('dataName', 'Draft name');
    fixture.componentRef.setInput('tab', 'rule');
    fixture.componentRef.setInput('footerStatus', { tone: 'busy', text: 'Guardando…' });
    fixture.detectChanges();

    expect(host.querySelector('[role="tabpanel"]')?.id).toBe('graph-panel-panel-rule');
    expect(host.querySelector('.foot-status')?.getAttribute('aria-live')).toBe('polite');
    expect(textOf(host.querySelector('.foot-status'))).toBe('Guardando…');
    fixture.componentRef.setInput('tab', 'data');
    fixture.detectChanges();
    expect(host.querySelector<HTMLInputElement>('input[type="text"]')?.value).toBe('Draft name');
    expect(host.querySelector('[role="tabpanel"]')?.getAttribute('aria-labelledby')).toBe(
      'graph-panel-tab-data',
    );
  });
});

describe('NodeInspectorComponent · «Datos»', () => {
  afterEach(() => TestBed.resetTestingModule());

  /*
   * Rule: «Datos» edits the name (3 to 80 characters, its error once a save was tried) and
   * «Obligatorio para completar la unidad»; the page owns what is typed.
   * Source: docs/roadmap/learning-map-inspector.md, Node view (Datos).
   * Given the «Datos» tab with a name error
   * When the teacher types a name and unticks the checkbox
   * Then the name shows with its limit and error, and both changes are emitted
   */
  it('offers visible connect and reorder actions and disables unavailable moves', () => {
    const { fixture, host, events } = mount({ tab: 'data', canMoveUp: false, canMoveDown: true });
    expect(buttonByText(host, 'Subir').disabled).toBe(true);
    buttonByText(host, 'Bajar').click();
    buttonByText(host, 'Conectar').click();
    expect(events).toEqual([
      ['moveDown', undefined],
      ['connect', undefined],
    ]);
    fixture.componentRef.setInput('canMoveUp', true);
    fixture.componentRef.setInput('moveSectionBusy', true);
    fixture.detectChanges();
    expect(buttonByText(host, 'Subir').disabled).toBe(true);
    expect(buttonByText(host, 'Bajar').disabled).toBe(true);
  });

  it('renders the name and the mandatory choice and reports both changes', () => {
    const { host, events } = mount({
      tab: 'data',
      nameError: 'El nombre necesita al menos 3 caracteres.',
      mandatoryEditable: true,
    });
    const name = host.querySelector<HTMLInputElement>('input[type="text"]');
    const mandatory = host.querySelector<HTMLInputElement>('input[type="checkbox"]');

    expect(host.querySelector('[role="tabpanel"]')?.id).toBe('graph-panel-panel-data');
    expect(name?.value).toBe('Entrega final');
    expect(name?.getAttribute('maxlength')).toBe('80');
    expect(textOf(host.querySelector('generic-input'))).toContain(
      'El nombre necesita al menos 3 caracteres.',
    );
    expect(mandatory?.checked).toBe(true);
    expect(mandatory?.disabled).toBe(false);
    expect(buttonByLabel(host, 'Más información')).toBeTruthy();

    typeInto(name, 'Entrega integradora');
    mandatory?.click();

    expect(events).toEqual([
      ['name', 'Entrega integradora'],
      ['mandatory', false],
    ]);
  });

  /*
   * Rule: a node type without a mandatory choice keeps what is saved, and a save in flight
   * disables both fields; a failure is an alert under them.
   * Source: docs/roadmap/learning-map-inspector.md, Node view (Datos).
   * Given a type without a mandatory choice, then a save in flight that failed
   * When the tab renders
   * Then the checkbox is disabled; then both fields are disabled and the failure is an alert
   */
  it('locks the mandatory choice when fixed and the fields while saving', () => {
    const { fixture, host } = mount({ tab: 'data', mandatoryEditable: false });
    const mandatory = (): HTMLInputElement | null =>
      host.querySelector<HTMLInputElement>('input[type="checkbox"]');

    expect(mandatory()?.disabled).toBe(true);
    expect(host.querySelector('[role="alert"]')).toBeNull();

    fixture.componentRef.setInput('mandatoryEditable', true);
    fixture.componentRef.setInput('dataSaving', true);
    fixture.componentRef.setInput('dataError', 'Los datos no se guardaron.');
    fixture.detectChanges();

    expect(host.querySelector<HTMLInputElement>('input[type="text"]')?.disabled).toBe(true);
    expect(mandatory()?.disabled).toBe(true);
    expect(textOf(host.querySelector('.tab-body [role="alert"]'))).toBe(
      'Los datos no se guardaron.',
    );
  });
});

describe('NodeInspectorComponent · «Desbloqueo»', () => {
  afterEach(() => {
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
    TestBed.resetTestingModule();
  });

  /*
   * Rule: «Automático» shows nothing else but the unit's own rules; the page decides the choice.
   * Source: docs/roadmap/learning-map-inspector.md, Unlock tab (step 1 and step 5).
   * Given an open node on «Automático»
   * When the teacher picks «Con requisitos»
   * Then no requirement control shows, «Configurar prerrequisitos» links to the unit's rule, and
   *   `unlockChoiceChange` emits `rules`
   */
  it('shows only the unit rules link on «Automático» and reports the choice', () => {
    const { host, events } = mount({ unlockChoice: 'auto' });
    const radios = [...host.querySelectorAll<HTMLInputElement>('input[type="radio"]')];

    expect(textOf(host.querySelector('legend'))).toBe('¿Cómo se desbloquea?');
    expect(radios.map(radio => [radio.value, radio.checked])).toEqual([
      ['auto', true],
      ['rules', false],
    ]);
    expect(host.querySelector('.rows')).toBeNull();
    expect(host.querySelector('.requirements')).toBeNull();
    const link = host.querySelector<HTMLAnchorElement>('.unit-rules a');
    expect(textOf(link)).toBe('⚙ Configurar prerrequisitos');
    expect(link?.getAttribute('href')).toBe(
      '/roadmap/teacher/course/course-1/requirements?owner=section&id=u3&returnUrl=%2Froadmap%2Fteacher%2Fcourse%2Fcourse-1%2Fgraph',
    );
    expect(textOf(host.querySelector('.unit-rules .hint'))).toBe('Unidad: Proyecto');

    radios[1].click();

    expect(events).toEqual([['unlock', 'rules']]);
  });

  /*
   * Rule: without the page's query params the unit rules link is hidden.
   * Source: the page's `unitRulesQuery` (`null` without a node).
   * Given no query params
   * When the tab renders
   * Then «Configurar prerrequisitos» is not shown
   */
  it('hides the unit rules link without query params', () => {
    const { host } = mount({ unitRulesQuery: null });

    expect(host.querySelector('.unit-rules')).toBeNull();
  });

  /*
   * Rule: with requirements, the group select appears only once there are subgroups, then
   * «Cumplimiento» (Todos / Cualquiera) and «XP mínimo · Opcional», each change reported for the
   * active group.
   * Source: docs/roadmap/learning-map-inspector.md, Unlock tab (steps 2 and 3).
   * Given the root group (AND, 200 XP) and two groups
   * When the teacher picks «Subgrupo 1», «Cualquiera» and types 150 XP
   * Then the controls show the root's values, and the group, the mode and the XP are emitted
   */
  it('renders the group, mode and XP controls of the active group and reports changes', () => {
    const { host, events } = mount({
      groupOptions: [
        { value: '0', label: 'Principal' },
        { value: '1', label: 'Subgrupo 1' },
      ],
    });
    const select = host.querySelector<HTMLSelectElement>('.rows select');
    const modes = [...host.querySelectorAll<HTMLButtonElement>('generic-segmented button')];
    const xp = host.querySelector<HTMLInputElement>('input[type="number"]');

    expect([...(select?.options ?? [])].map(option => option.text.trim())).toEqual([
      'Principal',
      'Subgrupo 1',
    ]);
    expect(modes.map(mode => [textOf(mode), mode.getAttribute('aria-pressed')])).toEqual([
      ['Todos', 'true'],
      ['Cualquiera', 'false'],
    ]);
    expect(xp?.value).toBe('200');
    expect(xp?.getAttribute('placeholder')).toBe('Sin mínimo');

    if (!select) throw new Error('group select missing');
    select.value = '1';
    select.dispatchEvent(new Event('change'));
    modes[1].click();
    typeInto(xp, '150');

    expect(events).toEqual([
      ['group', '1'],
      ['match', 'OR'],
      ['xp', { groupId: 0, text: '150' }],
    ]);
  });

  /*
   * Rule: a single group needs no group select; the XP help shows only while its field has focus,
   * and the XP error marks the group whose minimum blocked the save; refused saved requirements
   * are counted above the rows.
   * Source: docs/roadmap/learning-map-inspector.md, Unlock tab (step 3) and Drafts and saving.
   * Given the root group only, its XP marked invalid and one refused requirement
   * When the XP field gains and loses focus
   * Then there is no group select, the error and the note show, and the help comes and goes
   */
  it('shows the XP help only while focused and marks the XP and refused requirements', () => {
    const { fixture, host } = mount({
      groupOptions: [{ value: '0', label: 'Principal' }],
      invalidXpGroup: 0,
      invalidCount: 1,
    });
    const control = host.querySelector<HTMLElement>('.row-control');
    const help = 'Además de los requisitos, el alumno necesita al menos este XP.';

    expect(host.querySelector('.rows select')).toBeNull();
    expect(textOf(control)).toContain('Escribí un número entero de 0 o más');
    expect(textOf(control)).not.toContain(help);
    expect(textOf(host.querySelector('.tab-body > .hint.is-error'))).toContain(
      '1 elementos de la regla guardada ya no se pueden pedir.',
    );

    control?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();
    expect(textOf(control)).toContain(help);

    control?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    fixture.detectChanges();
    expect(textOf(control)).not.toContain(help);
  });

  /*
   * Rule: «REQUISITOS» lists the active group's prerequisites and subgroups, three before
   * «+ N más»; a refused one keeps its reason, a subgroup row opens that group, and every × says
   * what it removes.
   * Source: docs/roadmap/learning-map-inspector.md, Unlock tab (step 4).
   * Given four rows, three visible
   * When the teacher removes A, opens and removes «Subgrupo 1», and presses «+ 1 más»
   * Then the count is 4, the rows read as listed, and each intent is emitted with its id
   */
  it('lists three requirement rows and reports removals, a subgroup opened and «+ N más»', () => {
    const { host, events } = mount();
    const rows = [...host.querySelectorAll('.requirement')];

    expect(textOf(host.querySelector('#graph-requirements-title'))).toBe('Requisitos 4');
    expect(
      rows.map(row => [
        textOf(row.querySelector('.requirement-name')),
        textOf(row.querySelector('.requirement-note')),
      ]),
    ).toEqual([
      ['Introducción', ''],
      ['Tema retirado', 'No válido: es opcional'],
      ['▦ Subgrupo 1', 'Cualquiera · 2 elementos'],
    ]);
    expect(
      rows.map(row => row.className.split(' ').filter(name => name.startsWith('is-'))),
    ).toEqual([[], ['is-invalid'], ['is-group']]);

    buttonByLabel(host, 'Quitar requisito Introducción').click();
    host.querySelector<HTMLButtonElement>('.requirement.is-group .requirement-open')?.click();
    buttonByLabel(host, 'Quitar Subgrupo 1 y dejar sus elementos').click();
    buttonByText(host, '+ 1 más').click();

    expect(events).toEqual([
      ['removeLeaf', 'A'],
      ['openGroup', 1],
      ['removeGroup', 1],
      ['showAll', true],
    ]);
  });

  /*
   * Rule: once every row shows, «Mostrar menos» folds them back while there are more than three;
   * without rows the list says how to add one.
   * Source: docs/roadmap/learning-map-inspector.md, Unlock tab (step 4).
   * Given all four rows shown, and then no rows
   * When the teacher presses «Mostrar menos»
   * Then `showAllRequirementsChange` emits `false`; without rows the hint replaces the list
   */
  it('folds the rows back with «Mostrar menos» and explains an empty list', () => {
    const { fixture, host, events } = mount({
      visibleRequirementRows: ROWS,
      hiddenRequirementCount: 0,
      showAllRequirements: true,
    });

    buttonByText(host, 'Mostrar menos').click();
    expect(events).toEqual([['showAll', false]]);

    fixture.componentRef.setInput('requirementRows', []);
    fixture.componentRef.setInput('visibleRequirementRows', []);
    fixture.componentRef.setInput('showAllRequirements', false);
    fixture.detectChanges();

    expect(host.querySelector('.requirement-list')).toBeNull();
    expect(textOf(host.querySelector('#graph-requirements-title'))).toBe('Requisitos');
    expect(textOf(host.querySelector('.requirements > .hint'))).toBe(
      'Todavía no hay requisitos. Usá «+ Agregar».',
    );
  });

  /*
   * Rule: «+ Agregar» sits in the requirements head and hands every popover intent to the page.
   * Source: docs/roadmap/learning-map-inspector.md, Add requirement popover.
   * Given the popover open with one addable candidate
   * When the teacher presses the trigger, the candidate, «+ Crear grupo» and «Listo»
   * Then the open state, the id, the new group and «Listo» are emitted in that order
   */
  it('passes the «+ Agregar» popover intents through', async () => {
    const { fixture, host, events } = mount({ pickerOpen: true });
    await fixture.whenStable();
    fixture.detectChanges();
    const dialog = document.querySelector<HTMLElement>('.cdk-overlay-container [role="dialog"]');
    if (!dialog) throw new Error('popover panel not open');

    expect(host.querySelector('.requirements-head generic-popover')).not.toBeNull();
    dialog.querySelector<HTMLButtonElement>('.picker-row')?.click();
    buttonByText(dialog, '+ Crear grupo').click();
    buttonByText(dialog, 'Listo').click();

    expect(events).toEqual([
      ['add', 'D'],
      ['createGroup', undefined],
      ['pickerDone', undefined],
    ]);
  });
});

describe('NodeInspectorComponent · footer', () => {
  afterEach(() => TestBed.resetTestingModule());

  /*
   * Rule: the footer saves or discards the open tab only: «Guardado» with «Guardar» disabled
   * while clean; «Sin guardar» with a dot, «Descartar» and «Guardar» once dirty.
   * Source: docs/roadmap/learning-map-inspector.md, Node view (Footer).
   * Given a clean footer, and then a dirty one
   * When the teacher presses «Descartar» and «Guardar»
   * Then the status, the dot and the buttons follow, and `discard` and `save` are emitted
   */
  it('shows the status of the open tab and reports «Descartar» and «Guardar»', () => {
    const { fixture, host, events } = mount();
    const status = (): Element | null => host.querySelector('.foot-status');

    expect(status()?.getAttribute('data-tone')).toBe('clean');
    expect(status()?.getAttribute('aria-live')).toBe('polite');
    expect(textOf(status())).toBe('Guardado');
    expect(status()?.querySelector('.foot-dot')).toBeNull();
    expect([...host.querySelectorAll('.inspector-foot button')].map(textOf)).toEqual(['Guardar']);
    expect(buttonByText(host, 'Guardar').disabled).toBe(true);

    fixture.componentRef.setInput('footerStatus', { tone: 'dirty', text: 'Sin guardar' });
    fixture.componentRef.setInput('footerDirty', true);
    fixture.detectChanges();

    expect(textOf(status())).toBe('● Sin guardar');
    buttonByText(host, 'Descartar').click();
    buttonByText(host, 'Guardar').click();
    expect(events).toEqual([
      ['discard', undefined],
      ['save', undefined],
    ]);
  });

  /*
   * Rule: a save in flight disables both buttons, a draft that cannot be saved disables
   * «Guardar», and the status lists the other nodes with drafts in its tooltip.
   * Source: docs/roadmap/learning-map-inspector.md, Casos borde (other nodes with drafts).
   * Given a dirty footer that is busy, then blocked with an error, with drafts on two nodes
   * When it renders each time
   * Then both buttons are disabled; then only «Guardar» is, the error tone shows, and the
   *   tooltip names both nodes
   */
  it('disables the buttons while busy or blocked and names the other drafts', () => {
    const { fixture, host } = mount({
      footerStatus: { tone: 'busy', text: 'Guardando…' },
      footerDirty: true,
      footerBusy: true,
      dirtyNames: ['Entrega final', 'Cuestionario'],
    });

    expect(buttonByText(host, 'Descartar').disabled).toBe(true);
    expect(buttonByText(host, 'Guardar').disabled).toBe(true);
    expect(host.querySelector('.foot-status')?.getAttribute('title')).toBe(
      'Cambios sin guardar en: Entrega final, Cuestionario.',
    );

    fixture.componentRef.setInput('footerStatus', { tone: 'error', text: 'Regla no válida' });
    fixture.componentRef.setInput('footerBusy', false);
    fixture.componentRef.setInput('footerBlocked', true);
    fixture.componentRef.setInput('dirtyNames', ['Entrega final']);
    fixture.detectChanges();

    expect(host.querySelector('.foot-status')?.getAttribute('data-tone')).toBe('error');
    expect(host.querySelector('.foot-status')?.hasAttribute('title')).toBe(false);
    expect(buttonByText(host, 'Descartar').disabled).toBe(false);
    expect(buttonByText(host, 'Guardar').disabled).toBe(true);
  });
});

describe('NodeInspectorComponent · connection list', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('requests pick mode and renders typed prerequisites and dependents', () => {
    const connection = {
      ownerId: 'a',
      ownerKind: 'node' as const,
      leafId: 'b',
      leafKind: 'section' as const,
      name: 'Unit B',
    };
    const { fixture, host } = mount({
      prerequisites: [connection],
      dependents: [connection],
      pickMode: true,
    });
    expect(textOf(host)).toContain('Unit B');
    expect(host.querySelectorAll('.requirement-list').length).toBeGreaterThan(1);
    expect(textOf(host)).toContain('Enter');
    fixture.componentRef.setInput('pickMode', false);
    fixture.detectChanges();
    let requested = false;
    fixture.componentInstance.pickModeRequested.subscribe(() => (requested = true));
    buttonByText(host, 'Elegir requisitos en el mapa').click();
    expect(requested).toBe(true);
  });

  it('confirms a connection removal and emits both typed endpoints', () => {
    const connection = {
      ownerId: 'a',
      ownerKind: 'node' as const,
      leafId: 'b',
      leafKind: 'section' as const,
      name: 'Unit B',
    };
    const { fixture, host } = mount({ prerequisites: [connection] });
    let removed: unknown;
    fixture.componentInstance.removeConnectionLeaf.subscribe(value => (removed = value));
    buttonByLabel(host, 'Quitar conexión con Unit B').click();
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('[data-confirm-removal]')?.click();
    expect(removed).toEqual({ ownerId: 'a', ownerKind: 'node', leafId: 'b', leafKind: 'section' });
  });

  it('moves focus into confirmation and returns it on cancel without removing', async () => {
    const connection = {
      ownerId: 'a',
      ownerKind: 'node' as const,
      leafId: 'b',
      leafKind: 'section' as const,
      name: 'Unit B',
    };
    const { fixture, host } = mount({ prerequisites: [connection] });
    let removed = false;
    fixture.componentInstance.removeConnectionLeaf.subscribe(() => (removed = true));
    const trigger = buttonByLabel(host, 'Quitar conexión con Unit B');
    trigger.click();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve));
    expect(document.activeElement).toBe(host.querySelector('[data-confirm-removal]'));
    buttonByText(host, 'Cancelar').click();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve));
    expect(document.activeElement).toBe(trigger);
    expect(removed).toBe(false);
  });
});
