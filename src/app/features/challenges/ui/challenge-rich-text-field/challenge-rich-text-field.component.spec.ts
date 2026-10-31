import { OverlayContainer } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { vi } from 'vitest';
import { ChallengeRichTextFieldComponent } from './challenge-rich-text-field.component';

describe('ChallengeRichTextFieldComponent', () => {
  let fixture: ComponentFixture<ChallengeRichTextFieldComponent>;
  let host: HTMLElement;
  let box: HTMLTextAreaElement;
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeRichTextFieldComponent],
      providers: [
        provideSpanishI18n({
          'challengeCreate.richText.titleLabel': 'Título',
          'challengeCreate.richText.challengeTitleHint': 'Título del catálogo.',
          'challengeForm.inheritedTitleHint': 'Viene del nodo y se puede cambiar.',
          'challengeCreate.richText.descriptionLabel': 'Descripción',
          'challengeCreate.richText.preview': 'Vista previa',
        }),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeRichTextFieldComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    box = host.querySelector<HTMLTextAreaElement>('#rtEditor')!;
  });

  const component = (): ChallengeRichTextFieldComponent => fixture.componentInstance;
  function titleInput(): HTMLInputElement {
    return host.querySelector<HTMLInputElement>('#tm')!;
  }
  /** Types HTML source into the code box. */
  function typeSource(source: string): void {
    box.value = source;
    box.dispatchEvent(new Event('input'));
  }
  function typeTitle(value: string): void {
    titleInput().value = value;
    titleInput().dispatchEvent(new Event('input'));
  }
  function selectText(start: number, end: number): void {
    box.focus();
    box.setSelectionRange(start, end);
  }
  function paste(html: string, plain = ''): Event {
    const event = new Event('paste', { cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: { getData: (type: string) => (type === 'text/html' ? html : plain) },
    });
    box.dispatchEvent(event);
    return event;
  }
  function click(command: string): void {
    host.querySelector<HTMLButtonElement>(`[data-cmd=${command}]`)!.click();
  }

  it('places challenge-title help beside the field, outside its label', () => {
    const help = host.querySelector('.rt-title-help-row app-help-hint');
    const button = help?.querySelector('button');
    expect(button?.getAttribute('aria-label')).toBe('Ayuda: Título del desafío');
    expect(button?.closest('label, legend, h1, h2, h3')).toBeNull();
  });

  it('gives every toolbar button a hover tooltip instead of a native title', () => {
    const buttons = Array.from(host.querySelectorAll<HTMLButtonElement>('.rt-bar button'));
    expect(buttons.length).toBe(6);
    for (const button of buttons) {
      expect(button.closest('generic-tooltip')).not.toBeNull();
      expect(button.hasAttribute('title')).toBe(false);
    }
  });

  it('has a title input and a code box for the description, both empty', () => {
    expect(titleInput().maxLength).toBe(100);
    expect(box.tagName).toBe('TEXTAREA');
    expect(box.value).toBe('');
    expect(host.querySelector('[contenteditable]')).toBeNull();
    expect(component().title()).toBe('');
    expect(component().description()).toBe('');
  });

  it('keeps the title in its input, as plain text', () => {
    typeTitle('Árboles binarios');
    expect(component().title()).toBe('Árboles binarios');
    expect(component().description()).toBe('');
  });

  it('shows the inherited hint without locking a prefilled node title', () => {
    fixture.componentRef.setInput('title', 'Nombre del nodo');
    fixture.componentRef.setInput('titleFromNode', true);
    fixture.detectChanges();
    expect(titleInput().disabled).toBe(false);
    expect(host.textContent).toContain('Viene del nodo y se puede cambiar.');
    typeTitle('Título final');
    expect(component().title()).toBe('Título final');
  });

  it('keeps the HTML as written in the box and stores it as the description', () => {
    typeTitle('Mi título');
    typeSource('<p>Implementá un <strong>ABB</strong>.</p>\n<ul><li>Insertar</li></ul>');
    expect(box.value).toBe(
      '<p>Implementá un <strong>ABB</strong>.</p>\n<ul><li>Insertar</li></ul>',
    );
    expect(component().title()).toBe('Mi título');
    expect(component().description()).toBe(
      '<p>Implementá un <strong>ABB</strong>.</p>\n<ul><li>Insertar</li></ul>',
    );
  });

  it('keeps the whole page pasted as source in the box and stores its safe HTML', () => {
    const source =
      '<!DOCTYPE html><html><body style="background:#0f172a;color:#e2e8f0"><header style="display:flex;padding:20px"><h2 style="color:#38bdf8">CodeQuest</h2></header></body></html>';
    typeSource(source);
    expect(box.value).toBe(source);
    const stored = component().description();
    expect(stored.startsWith('<div style="background:#0f172a;color:#e2e8f0">')).toBe(true);
    expect(stored).toContain('<header style="display:flex;padding:20px">');
    expect(stored).not.toContain('DOCTYPE');
  });

  it('stores the sanitized HTML but does not rewrite what the author typed', () => {
    typeSource('<p onclick="bad()">hola</p><script>bad()</script><style>p{color:red}</style>');
    expect(box.value).toContain('<script>');
    expect(component().description()).toBe('<p>hola</p>');
  });

  it('stores an empty description for an empty box or only whitespace', () => {
    typeSource('   \n  ');
    expect(component().description()).toBe('');
    typeSource('<p><br></p>');
    expect(component().description()).toBe('');
  });

  it('counts the stored HTML, which is what the backend limits', () => {
    typeSource('<p>hola</p>');
    expect(host.querySelector('.rt-count')?.textContent).toContain('11/20000');
  });

  it('shows the title error under the title input and the description error under the box', () => {
    fixture.componentRef.setInput('titleError', 'Escribí un título.');
    fixture.componentRef.setInput('descriptionError', 'Es demasiado larga.');
    fixture.detectChanges();
    expect(titleInput().getAttribute('aria-invalid')).toBe('true');
    expect(host.querySelector('.rt-title .tpi-err, #challenge-title-error')?.textContent).toContain(
      'Escribí un título',
    );
    expect(host.querySelector('#challenge-editor-errors')?.textContent).toContain(
      'demasiado larga',
    );
    expect(box.getAttribute('aria-invalid')).toBe('true');
  });

  describe('toolbar', () => {
    it('wraps the selection in the tag', () => {
      typeSource('hola mundo');
      selectText(5, 10);
      click('bold');
      expect(box.value).toBe('hola <strong>mundo</strong>');
      expect(component().description()).toBe('hola <strong>mundo</strong>');
    });

    it('italic and code wrap with their own tags', () => {
      typeSource('uno dos');
      selectText(0, 3);
      click('italic');
      expect(box.value).toBe('<em>uno</em> dos');
      selectText(box.value.length - 3, box.value.length);
      click('code');
      expect(box.value).toBe('<em>uno</em> <code>dos</code>');
    });

    it('leaves the caret between the tags when nothing is selected', () => {
      typeSource('');
      selectText(0, 0);
      click('bold');
      expect(box.value).toBe('<strong></strong>');
      expect(box.selectionStart).toBe('<strong>'.length);
    });

    it('turns the selected lines into a list', () => {
      typeSource('Insertar\nBuscar\n\nRecorrer');
      selectText(0, box.value.length);
      click('list');
      expect(box.value).toBe('<ul>\n<li>Insertar</li>\n<li>Buscar</li>\n<li>Recorrer</li>\n</ul>');
    });

    it('inserts a link around the selection only with an https address', () => {
      typeSource('ver la guía');
      selectText(7, 11);
      click('link');
      const input = host.querySelector<HTMLInputElement>('.rt-link input')!;
      input.value = 'http://inseguro.test';
      component().addLink();
      expect(host.querySelector<HTMLElement>('.rt-link-err')?.hidden).toBe(false);
      expect(box.value).toBe('ver la guía');
      input.value = 'https://ejemplo.test/guia';
      component().addLink();
      expect(box.value).toBe('ver la <a href="https://ejemplo.test/guia">guía</a>');
    });

    it('has a shortcut for bold', () => {
      typeSource('hola');
      selectText(0, 4);
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true }));
      expect(box.value).toBe('<strong>hola</strong>');
    });

    it('is not available while the field is read only', () => {
      fixture.componentRef.setInput('readOnly', true);
      fixture.detectChanges();
      expect(
        host.querySelector<HTMLButtonElement>('[data-cmd=bold] button, button[data-cmd=bold]')!
          .disabled,
      ).toBe(true);
      expect(box.readOnly).toBe(true);
    });
  });

  describe('pasting', () => {
    it('pastes HTML source typed as text without touching it', () => {
      const event = paste('', '<div style="color:red">hola</div>');
      expect(event.defaultPrevented).toBe(false);
    });

    it('pastes plain text without touching it', () => {
      const event = paste('', 'texto simple');
      expect(event.defaultPrevented).toBe(false);
    });

    it('pastes formatted content as HTML source, sanitized', () => {
      typeSource('');
      const event = paste(
        '<p onclick="bad()"><strong>negrita</strong></p><script>bad()</script>',
        'negrita',
      );
      expect(event.defaultPrevented).toBe(true);
      expect(box.value).toBe('<p><strong>negrita</strong></p>');
      expect(component().description()).toBe('<p><strong>negrita</strong></p>');
    });

    it('pastes the formatted content at the caret', () => {
      typeSource('antes  después');
      selectText(6, 6);
      paste('<em>medio</em>', 'medio');
      expect(box.value).toBe('antes <em>medio</em> después');
    });
  });

  describe('loading a stored challenge', () => {
    it('puts the title in the input and the HTML in the box', () => {
      component().title.set('Guardado');
      component().description.set('<p>Texto</p>');
      fixture.detectChanges();
      expect(titleInput().value).toBe('Guardado');
      expect(box.value).toBe('<p>Texto</p>');
    });

    it('turns a legacy plain description into HTML paragraphs', () => {
      component().description.set('línea uno\n\nlínea dos');
      fixture.detectChanges();
      expect(box.value).toBe('<p>línea uno</p><p>línea dos</p>');
    });
  });

  describe('manual mode', () => {
    it('keeps the same title input and shows the description as plain text', () => {
      typeTitle('Mi título');
      typeSource('<p><strong>Negrita</strong></p>');
      component().setMode('manual');
      expect(titleInput().value).toBe('Mi título');
      expect(host.querySelector<HTMLTextAreaElement>('#dm')!.value).toBe('Negrita');
    });

    it('restores the HTML when the plain text was not changed', () => {
      typeSource('<p><strong>Negrita</strong></p>');
      component().setMode('manual');
      expect(component().formatHidden()).toBe(true);
      component().setMode('rich');
      expect(box.value).toBe('<p><strong>Negrita</strong></p>');
      expect(component().description()).toBe('<p><strong>Negrita</strong></p>');
    });

    it('stores the changed manual text as HTML paragraphs', () => {
      component().setMode('manual');
      const manual = host.querySelector<HTMLTextAreaElement>('#dm')!;
      manual.value = 'uno\n\ndos <b>';
      manual.dispatchEvent(new Event('input'));
      expect(component().description()).toBe('<p>uno</p><p>dos &lt;b&gt;</p>');
    });
  });

  describe('preview', () => {
    /** The popover renders its panel in the overlay container, outside the host. */
    const overlay = (): HTMLElement => TestBed.inject(OverlayContainer).getContainerElement();
    const previewPanel = (): HTMLElement | null =>
      overlay().querySelector<HTMLElement>('.rt-preview-panel');

    async function openPreview(): Promise<HTMLIFrameElement> {
      component().togglePreview();
      fixture.detectChanges();
      await fixture.whenStable();
      return overlay().querySelector<HTMLIFrameElement>('iframe.rt-preview-frame')!;
    }

    it('renders the title and the description as a page in a sandboxed iframe', async () => {
      typeTitle('Mi título');
      typeSource('<div style="color:red"><p>Cuerpo</p></div>');
      const frame = await openPreview();
      expect(frame.getAttribute('sandbox')).toBe('');
      expect(frame.srcdoc).toContain('<h1 class="challenge-title">Mi título</h1>');
      expect(frame.srcdoc).toContain('<div style="color:red"><p>Cuerpo</p></div>');
    });

    it('follows the text while it is typed', async () => {
      const frame = await openPreview();
      typeSource('<p>Primero</p>');
      await fixture.whenStable();
      expect(frame.srcdoc).toContain('Primero');
      typeSource('<p>Segundo</p>');
      await fixture.whenStable();
      expect(frame.srcdoc).toContain('Segundo');
      expect(frame.srcdoc).not.toContain('Primero');
    });

    it('never gives the preview scripts', async () => {
      typeSource('<p>x</p><script>bad()</script>');
      const frame = await openPreview();
      expect(frame.srcdoc).not.toContain('bad()');
    });

    it('keeps the content when it is closed and opened again without editing', async () => {
      typeTitle('Mi título');
      await openPreview();
      component().togglePreview();
      fixture.detectChanges();
      expect(previewPanel()).toBeNull();
      const frame = await openPreview();
      expect(frame.srcdoc).toContain('Mi título');
    });

    it('closes with Escape, hands the focus back to the eye and stays open through mode changes', async () => {
      document.body.appendChild(host);
      try {
        const eye = host.querySelector<HTMLButtonElement>('.rt-preview-toggle button')!;
        eye.focus();
        await openPreview();
        component().setMode('manual');
        expect(component().previewOpen()).toBe(true);
        component().setMode('rich');
        fixture.detectChanges();
        expect(component().previewOpen()).toBe(true);
        previewPanel()!.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
        );
        fixture.detectChanges();
        await fixture.whenStable();
        expect(component().previewOpen()).toBe(false);
        expect(previewPanel()).toBeNull();
        expect(document.activeElement?.closest('.rt-preview-toggle')).not.toBeNull();
      } finally {
        host.remove();
      }
    });

    it('closes from its own close button', async () => {
      await openPreview();
      previewPanel()!.querySelector<HTMLButtonElement>('.rt-preview-head button')!.click();
      fixture.detectChanges();
      expect(component().previewOpen()).toBe(false);
      expect(previewPanel()).toBeNull();
    });

    describe('side', () => {
      afterEach(() => vi.restoreAllMocks());

      /** Puts the eye's right edge at `right` in a window `width` wide, then presses it. */
      function pressEyeAt(right: number, width: number): void {
        const eye = host.querySelector<HTMLButtonElement>('.rt-preview-toggle button')!;
        vi.spyOn(eye, 'getBoundingClientRect').mockReturnValue({ right } as DOMRect);
        vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(width);
        eye.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        fixture.detectChanges();
      }

      it('opens beside the eye when the panel fits to its right', () => {
        pressEyeAt(700, 1440);
        expect(component().previewPlacement()).toBe('right');
        expect(component().previewGap()).toBe(8);
      });

      it('opens under the eye, with no gap, when a narrow or zoomed window has no room', () => {
        pressEyeAt(585, 640);
        expect(component().previewPlacement()).toBe('bottom');
        expect(component().previewGap()).toBe(0);
      });
    });

    it('opens from the eye as a labelled dialog that the eye controls', async () => {
      const eye = host.querySelector<HTMLButtonElement>('.rt-preview-toggle button')!;
      expect(eye.getAttribute('aria-expanded')).toBe('false');
      eye.click();
      fixture.detectChanges();
      await fixture.whenStable();
      const dialog = previewPanel()!.closest<HTMLElement>('[role="dialog"]')!;
      expect(eye.getAttribute('aria-expanded')).toBe('true');
      expect(eye.getAttribute('aria-controls')).toBe(dialog.id);
      expect(dialog.getAttribute('aria-label')).toBe('Vista previa');
    });

    describe('interactions outside it', () => {
      let outside: HTMLButtonElement;
      beforeEach(() => {
        outside = document.createElement('button');
        document.body.appendChild(outside);
      });
      afterEach(() => outside.remove());

      it('stays open while the author clicks and types in the field it previews', async () => {
        await openPreview();
        box.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        box.focus();
        typeSource('<p>Sigue abierta</p>');
        fixture.detectChanges();
        expect(component().previewOpen()).toBe(true);
        expect(previewPanel()).not.toBeNull();
      });

      it('stays open when its own panel is clicked', async () => {
        await openPreview();
        previewPanel()!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        fixture.detectChanges();
        expect(component().previewOpen()).toBe(true);
      });

      it('closes on a click elsewhere on the page and leaves the focus where it went', async () => {
        await openPreview();
        // A click focuses its target right after pointerdown, before the next render.
        outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        outside.focus();
        fixture.detectChanges();
        await fixture.whenStable();
        expect(component().previewOpen()).toBe(false);
        expect(previewPanel()).toBeNull();
        expect(document.activeElement).toBe(outside);
      });

      it('closes when the focus moves elsewhere on the page', async () => {
        await openPreview();
        outside.focus();
        fixture.detectChanges();
        expect(component().previewOpen()).toBe(false);
        expect(document.activeElement).toBe(outside);
      });
    });

    describe('when its button scrolls out of sight', () => {
      type Callback = (entries: { isIntersecting: boolean }[]) => void;
      let callbacks: Callback[];

      beforeEach(() => {
        callbacks = [];
        vi.stubGlobal(
          'IntersectionObserver',
          class {
            constructor(callback: Callback) {
              callbacks.push(callback);
            }
            observe = vi.fn();
            disconnect = vi.fn();
          },
        );
      });
      afterEach(() => vi.unstubAllGlobals());

      it('closes the popover instead of leaving it floating', async () => {
        await openPreview();
        callbacks.at(-1)!([{ isIntersecting: false }]);
        fixture.detectChanges();
        expect(component().previewOpen()).toBe(false);
        expect(previewPanel()).toBeNull();
      });

      it('keeps it open while the button is still visible', async () => {
        await openPreview();
        callbacks.at(-1)!([{ isIntersecting: true }]);
        fixture.detectChanges();
        expect(component().previewOpen()).toBe(true);
        expect(previewPanel()).not.toBeNull();
      });
    });
  });
});
