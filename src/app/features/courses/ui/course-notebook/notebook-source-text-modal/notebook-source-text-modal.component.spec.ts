import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { NotebookSourceText } from '../../../data-access/notebook.models';
import { NotebookSourceTextModalComponent } from './notebook-source-text-modal.component';

function read(pages: NotebookSourceText['pages']): NotebookSourceText {
  return { id: 's1', name: 'pilas.pdf', kind: 'file', state: 'ready', pages };
}

describe('NotebookSourceTextModalComponent', () => {
  let fixture: ComponentFixture<NotebookSourceTextModalComponent>;
  const text = (): string => document.body.textContent ?? '';

  function render(inputs: {
    text?: NotebookSourceText | null;
    loading?: boolean;
    failed?: boolean;
  }): void {
    fixture = TestBed.createComponent(NotebookSourceTextModalComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('text', inputs.text ?? null);
    fixture.componentRef.setInput('loading', inputs.loading ?? false);
    fixture.componentRef.setInput('failed', inputs.failed ?? false);
    fixture.detectChanges();
  }

  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [NotebookSourceTextModalComponent],
      providers: [provideSpanishI18n()],
    }),
  );

  afterEach(() => fixture?.destroy());

  it('shows the text read page by page and says it is not the original', () => {
    render({
      text: read([
        { pageNumber: 1, text: 'Una pila es LIFO.' },
        { pageNumber: 2, text: 'Una cola es FIFO.' },
      ]),
    });
    expect(text()).toContain('pilas.pdf');
    expect(text()).toContain('Una pila es LIFO.');
    expect(text()).toContain('Página 2');
    expect(text()).toContain('no es el archivo original');
  });

  it('needs no page heading for a single page and never renders the text as HTML', () => {
    render({ text: read([{ pageNumber: 1, text: '<b>negrita</b>' }]) });
    expect(text()).not.toContain('Página 1');
    expect(document.body.querySelector('generic-modal b')).toBeNull();
    expect(text()).toContain('<b>negrita</b>');
  });

  it('says when it is loading, when there is no text and when it failed', () => {
    render({ loading: true });
    expect(text()).toContain('Cargando el texto');

    render({ text: read([]) });
    expect(text()).toContain('No hay texto');

    render({ failed: true });
    expect(text()).toContain('No pudimos abrir');
  });
});
