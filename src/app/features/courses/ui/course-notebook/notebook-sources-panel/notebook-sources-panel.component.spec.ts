import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { NotebookSource } from '../../../data-access/notebook.models';
import { NotebookSourcesPanelComponent } from './notebook-sources-panel.component';

function source(id: string, overrides: Partial<NotebookSource> = {}): NotebookSource {
  return {
    id,
    name: `${id}.pdf`,
    origin: 'course',
    kind: 'file',
    unit: 'Unidad 1',
    state: 'ready',
    labels: [],
    failure: null,
    ...overrides,
  };
}

describe('NotebookSourcesPanelComponent', () => {
  let fixture: ComponentFixture<NotebookSourcesPanelComponent>;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  function render(inputs: Record<string, unknown>): void {
    fixture = TestBed.createComponent(NotebookSourcesPanelComponent);
    const defaults = {
      courseSources: [],
      ownSources: [],
      labels: [],
      unselected: new Set<string>(),
      maxOwnSources: 10,
    };
    for (const [name, value] of Object.entries({ ...defaults, ...inputs })) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [NotebookSourcesPanelComponent],
      providers: [provideSpanishI18n()],
    }),
  );

  it('groups the course sources by unit, one fieldset each, and counts the own ones', () => {
    render({
      courseSources: [
        source('a'),
        source('b', { unit: 'Unidad 2' }),
        source('c', { unit: 'Unidad 1' }),
      ],
      ownSources: [source('o1', { origin: 'own' })],
    });
    const legends = Array.from(host().querySelectorAll('fieldset legend')).map(l =>
      l.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(legends[0]).toContain('Unidad 1');
    expect(legends[1]).toContain('Unidad 2');
    expect(legends[2]).toContain('Mis fuentes');
    expect(legends[2]).toContain('1/10');
    expect(host().querySelectorAll('app-notebook-source-item').length).toBe(4);
  });

  it('explains an empty "Mis fuentes" and asks the page to add one', () => {
    render({});
    expect(host().textContent).toContain('Todavía no sumaste fuentes propias');
    let added = 0;
    fixture.componentInstance.add.subscribe(() => added++);
    host().querySelector<HTMLElement>('.panel-head generic-button')!.click();
    expect(added).toBe(1);
  });

  it('warns at the limit and blocks adding', () => {
    render({ canAdd: false, maxOwnSources: 2, ownSources: [source('o1', { origin: 'own' })] });
    expect(host().textContent).toContain('máximo de 2 fuentes propias');
    expect(host().querySelector('.panel-head button')!.hasAttribute('disabled')).toBe(true);
  });
  it('never shows ticked an own source that is being read or failed', () => {
    render({
      ownSources: [
        source('ready', { origin: 'own', unit: null }),
        source('running', { origin: 'own', unit: null, state: 'running' }),
        source('failed', { origin: 'own', unit: null, state: 'failed' }),
      ],
    });
    const boxes = Array.from(
      host().querySelectorAll<HTMLInputElement>('app-notebook-source-item input[type="checkbox"]'),
    ).map(box => box.checked);
    expect(boxes).toEqual([true, false, false]);
  });
});
