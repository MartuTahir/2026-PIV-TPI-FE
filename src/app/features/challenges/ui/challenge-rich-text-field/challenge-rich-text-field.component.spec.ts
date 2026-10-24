import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChallengeRichTextFieldComponent } from './challenge-rich-text-field.component';

describe('ChallengeRichTextFieldComponent', () => {
  let fixture: ComponentFixture<ChallengeRichTextFieldComponent>;
  let host: HTMLElement;
  let editor: HTMLElement;
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeRichTextFieldComponent],
      providers: [
        provideSpanishI18n({
          'challengeCreate.richText.titleLabel': 'Título',
          'challengeCreate.richText.descriptionLabel': 'Descripción',
          'challengeCreate.richText.preview': 'Vista previa',
        }),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeRichTextFieldComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    editor = host.querySelector<HTMLElement>('#rtEditor')!;
  });
  function select(element: Element, offset = 0): void {
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(offset === 0);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }
  it('uses one contenteditable with an h1 first', () => {
    expect(host.querySelectorAll('[contenteditable=true]').length).toBe(1);
    expect(editor.firstElementChild?.tagName).toBe('H1');
  });
  it('stores the h1 as plain title and the body as HTML', () => {
    editor.innerHTML = '<h1>Mi título</h1><p><strong>Práctica</strong></p>';
    editor.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.title()).toBe('Mi título');
    expect(fixture.componentInstance.description()).toBe('<p><strong>Práctica</strong></p>');
  });
  it('keeps an empty body as an empty description', () => {
    editor.innerHTML = '<h1>Mi título</h1><p><br></p>';
    editor.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.description()).toBe('');
  });
  it('creates a missing h1 again', () => {
    editor.innerHTML = '<p>body</p>';
    editor.dispatchEvent(new Event('input'));
    expect(editor.firstElementChild?.tagName).toBe('H1');
  });
  it('moves Enter in the title to the first body block', () => {
    select(editor.querySelector('h1')!);
    editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(editor.querySelectorAll('h1').length).toBe(1);
    expect(editor.querySelector('p')).not.toBeNull();
  });

  it('truncates title paste to 100 visible characters', () => {
    select(editor.querySelector('h1')!);
    const event = new Event('paste', { cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: { getData: (type: string) => (type === 'text/plain' ? 'x'.repeat(105) : '') },
    });
    editor.dispatchEvent(event);
    expect(fixture.componentInstance.title()).toBe('x'.repeat(100));
  });

  it('sanitizes rich HTML pasted into the body', () => {
    select(editor.querySelector('p')!);
    const event = new Event('paste', { cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: {
        getData: (type: string) =>
          type === 'text/html'
            ? '<p onclick="bad()"><strong>safe</strong></p><script>bad()</script>'
            : '',
      },
    });
    editor.dispatchEvent(event);
    expect(fixture.componentInstance.description()).toContain('<strong>safe</strong>');
    expect(fixture.componentInstance.description()).not.toContain('script');
  });
  it('switches to manual plain text and restores unchanged HTML', () => {
    fixture.componentInstance.description.set('<p><strong>Important</strong></p>');
    fixture.detectChanges();
    fixture.componentInstance.setMode('manual');
    expect(host.querySelector<HTMLTextAreaElement>('#dm')?.value).toBe('Important');
    expect(fixture.componentInstance.formatHidden()).toBe(true);
    fixture.componentInstance.setMode('rich');
    expect(fixture.componentInstance.description()).toBe('<p><strong>Important</strong></p>');
  });
  it('serializes changed manual text to HTML', () => {
    fixture.componentInstance.setMode('manual');
    const textarea = host.querySelector<HTMLTextAreaElement>('#dm')!;
    textarea.value = 'one\ntwo';
    textarea.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.description()).toBe('<p>one<br>two</p>');
  });
  it('opens live preview and closes it with Escape', () => {
    host.querySelector<HTMLButtonElement>('.rt-preview-toggle')!.click();
    fixture.detectChanges();
    expect(host.querySelector('[role=region]')).not.toBeNull();
    host
      .querySelector<HTMLElement>('.rt-preview-panel')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(host.querySelector('[role=region]')).toBeNull();
  });
  it('keeps preview open through mode changes', () => {
    fixture.componentInstance.togglePreview();
    fixture.componentInstance.setMode('manual');
    expect(fixture.componentInstance.previewOpen()).toBe(true);
  });
  it('validates link URL before insertion', () => {
    editor.innerHTML = '<h1>x</h1><p>body</p>';
    select(editor.querySelector('p')!);
    fixture.componentInstance.runCommand('link');
    const input = host.querySelector<HTMLInputElement>('.rt-link input')!;
    input.value = 'http://unsafe.test';
    fixture.componentInstance.addLink();
    expect(host.querySelector<HTMLElement>('.rt-link-err')?.hidden).toBe(false);
  });
  it('prevents rich drops', () => {
    const event = new Event('drop', { cancelable: true });
    editor.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});
