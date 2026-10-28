import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { GraphOverviewPanelComponent } from './graph-overview-panel.component';

describe('GraphOverviewPanelComponent', () => {
  function render(): ComponentFixture<GraphOverviewPanelComponent> {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const fixture = TestBed.createComponent(GraphOverviewPanelComponent);
    fixture.componentRef.setInput('counts', {
      units: 2,
      subsections: 3,
      nodesByType: [{ label: 'Contenido', count: 4 }],
      rules: 5,
    });
    fixture.componentRef.setInput('reviewItems', [
      { id: 's1', kind: 'section', name: 'Unidad vacía' },
      { id: 'n1', kind: 'node', name: 'Nodo inicial' },
    ]);
    fixture.detectChanges();
    return fixture;
  }

  it('renders counts, review items and keyboard shortcuts', () => {
    const text = (render().nativeElement as HTMLElement).textContent ?? '';
    for (const value of [
      '2',
      '3',
      'Contenido',
      '4',
      '5',
      'Unidad vacía',
      'Nodo inicial',
      'Esc',
      'Enter',
    ]) {
      expect(text).toContain(value);
    }
  });

  it('emits the identity and kind of the selected review item', () => {
    const fixture = render();
    const selected: unknown[] = [];
    fixture.componentInstance.reviewItemSelected.subscribe(item => selected.push(item));
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
      'generic-button button',
    );
    buttons[1].click();
    expect(selected).toEqual([{ id: 'n1', kind: 'node' }]);
  });

  it('shows the empty review state', () => {
    const fixture = render();
    fixture.componentRef.setInput('reviewItems', []);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'No hay elementos para revisar',
    );
  });
});
