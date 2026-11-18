import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericDropdown, GenericMenuItem } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { NotebookSource } from '../../../data-access/notebook.models';
import {
  NotebookSourceAction,
  NotebookSourceItemComponent,
} from './notebook-source-item.component';

function source(overrides: Partial<NotebookSource> = {}): NotebookSource {
  return {
    id: 's1',
    name: 'resumen.docx',
    origin: 'own',
    kind: 'file',
    unit: null,
    state: 'ready',
    labels: ['parcial'],
    failure: null,
    ...overrides,
  };
}

describe('NotebookSourceItemComponent', () => {
  let fixture: ComponentFixture<NotebookSourceItemComponent>;
  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  function render(value: NotebookSource, checked = true): void {
    fixture = TestBed.createComponent(NotebookSourceItemComponent);
    fixture.componentRef.setInput('source', value);
    fixture.componentRef.setInput('checked', checked);
    fixture.detectChanges();
  }

  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [NotebookSourceItemComponent],
      providers: [provideSpanishI18n()],
    }),
  );

  it('says a ready own source is ready, with its label and kind, in words', () => {
    render(source());
    expect(text()).toContain('Lista');
    expect(text()).toContain('parcial');
    expect(text()).toContain('Archivo');
  });

  it('cannot tick a source that is being read and says why', () => {
    render(source({ state: 'running' }), false);
    expect(text()).toContain('Procesando');
    expect(text()).toContain('Cuando esté lista podrás tildarla.');
    const box = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'input[type="checkbox"]',
    )!;
    expect(box.disabled).toBe(true);
  });

  it('shows why a source failed and retries only when it can help', () => {
    render(
      source({
        state: 'failed',
        failure: { message: 'No pudimos leer el archivo.', retryable: true },
      }),
      false,
    );
    expect(text()).toContain('Falló');
    expect(text()).toContain('No pudimos leer el archivo.');
    const actions: string[] = [];
    fixture.componentInstance.action.subscribe(action => actions.push(action));
    const retry = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'),
    ).find(button => button.textContent?.includes('Reintentar'))!;
    (retry as HTMLElement).click();
    expect(actions).toEqual(['retry']);

    render(
      source({ state: 'failed', failure: { message: 'Sin contraseña.', retryable: false } }),
      false,
    );
    expect(text()).not.toContain('Reintentar');
  });

  it('offers no menu on a course source', () => {
    render(source({ origin: 'course', labels: [] }));
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-dropdown')).toBeNull();
    expect(text()).toContain('Curso');
  });

  it('offers to open the real material of a course source that says where it is in Cursos', () => {
    render(source({ origin: 'course', labels: [], contentId: 'content-1' }));
    const dropdown = fixture.debugElement.query(By.directive(GenericDropdown));
    const items: readonly GenericMenuItem[] = (
      dropdown.componentInstance as GenericDropdown
    ).items();
    expect(items.map(item => item.label)).toEqual(['Ver material']);
    const picked: NotebookSourceAction[] = [];
    fixture.componentInstance.action.subscribe(action => picked.push(action));
    dropdown.triggerEventHandler('itemSelect', items[0]);
    expect(picked).toEqual(['view']);
  });
});
