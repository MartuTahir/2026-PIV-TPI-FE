import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericCodeBlock } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { provideSwitchableI18n } from '../../../../core/i18n/i18n-testing';

import { CommunityMarkdownComponent } from './community-markdown.component';

function render(
  source: string | null | undefined,
  topHeadingLevel?: 2 | 3 | 4 | 5 | 6,
): ComponentFixture<CommunityMarkdownComponent> {
  const fixture = TestBed.createComponent(CommunityMarkdownComponent);
  fixture.componentRef.setInput('source', source);
  if (topHeadingLevel) fixture.componentRef.setInput('topHeadingLevel', topHeadingLevel);
  fixture.detectChanges();
  return fixture;
}

function codeBlocks(fixture: ComponentFixture<CommunityMarkdownComponent>): GenericCodeBlock[] {
  return fixture.debugElement
    .queryAll(By.directive(GenericCodeBlock))
    .map(debug => debug.componentInstance as GenericCodeBlock);
}

const hostOf = (fixture: ComponentFixture<CommunityMarkdownComponent>): HTMLElement =>
  fixture.nativeElement as HTMLElement;

describe('CommunityMarkdownComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommunityMarkdownComponent],
      providers: [provideSwitchableI18n(), provideRouter([])],
    });
  });

  it('opens external links with protected navigation and an accessible warning', () => {
    const host = hostOf(render('[**guía**](https://other.example/guide "Documentación")'));
    const link = host.querySelector('a');

    expect(link?.getAttribute('href')).toBe('https://other.example/guide');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link?.textContent).toBe('guía (se abre en una pestaña nueva)');
    expect(link?.getAttribute('title')).toBe('Documentación');
    expect(link?.querySelector('strong')?.textContent).toBe('guía');
  });

  it('keeps internal navigation in the current tab', () => {
    const host = hostOf(render('[foro](/community) [respuesta](#answer)'));

    expect(Array.from(host.querySelectorAll('a')).map(link => link.textContent)).toEqual([
      'foro',
      'respuesta',
    ]);
    expect(host.querySelector('[target], [rel]')).toBeNull();
  });

  it('reacts to language changes without losing the source, headings or code block', async () => {
    const fixture = render('# Answer\n\n[guide](https://other.example)\n\n```java\nrun();\n```', 3);
    expect(hostOf(fixture).querySelector('a')?.textContent).toBe(
      'guide (se abre en una pestaña nueva)',
    );

    await TestBed.inject(I18nPort).setLang('en');
    fixture.detectChanges();

    const host = hostOf(fixture);
    expect(host.querySelector('a')?.textContent).toBe('guide (opens in a new tab)');
    expect(host.querySelector('a')?.getAttribute('href')).toBe('https://other.example');
    expect(host.querySelector('h3')?.textContent).toBe('Answer');
    expect(codeBlocks(fixture)[0]?.code()).toBe('run();');
    expect(codeBlocks(fixture)[0]?.showCopyButton()).toBe(true);
  });

  it('preserves one named outer destination for a linked image after Angular sanitization', () => {
    const host = hostOf(
      render('[![CI](https://example.com/status.svg)](https://example.com/build)'),
    );

    expect(host.querySelectorAll('a')).toHaveLength(1);
    expect(host.querySelector('a')?.getAttribute('href')).toBe('https://example.com/build');
    expect(host.querySelector('a')?.textContent).toContain('CI');
    expect(host.querySelector('img')).toBeNull();
  });

  it('renders the Markdown as HTML, with a # under the page title as h2', () => {
    const host = hostOf(render('# Hola\n\nUn **texto** con [enlace](https://example.com).'));

    expect(host.querySelector('h1')).toBeNull();
    expect(host.querySelector('h2')?.textContent).toBe('Hola');
    expect(host.querySelector('strong')?.textContent).toBe('texto');
    expect(host.querySelector('a')?.getAttribute('href')).toBe('https://example.com');
  });

  it('starts the headings at the level it is given', () => {
    const host = hostOf(render('# Respuesta', 3));

    expect(host.querySelector('h3')?.textContent).toBe('Respuesta');
  });

  it('shows a fenced block with the kit code block and its copy button, not as HTML', () => {
    const fixture = render('Mirá:\n\n```java\nint x = 1;\n```');
    const host = hostOf(fixture);
    const [block] = codeBlocks(fixture);

    expect(codeBlocks(fixture)).toHaveLength(1);
    expect(block?.code()).toBe('int x = 1;');
    expect(block?.language()).toBe('java');
    expect(block?.showCopyButton()).toBe(true);
    expect(host.querySelector('.markdown-html pre')).toBeNull();
    expect(host.textContent).not.toContain('```');
  });

  it('keeps the indentation of a Java block', () => {
    const java = [
      'public class Main {',
      '    public static void main(String[] args) {',
      '        System.out.println("Hola");',
      '    }',
      '}',
    ].join('\n');
    const [block] = codeBlocks(render('```java\n' + java + '\n```'));

    expect(block?.code()).toBe(java);
  });

  it('shows <script>alert(1)</script> as text', () => {
    const host = hostOf(render('<script>alert(1)</script>'));

    expect(host.querySelector('script')).toBeNull();
    expect(host.querySelector('.markdown-html')?.textContent).toBe('<script>alert(1)</script>');
  });

  it('neutralizes event handlers and javascript: links', () => {
    const host = hostOf(
      render(
        '<img src=x onerror=alert(1)>\n\n[x](javascript:alert(1))\n\n<p onclick="alert(1)">p</p>',
      ),
    );
    const handlers = Array.from(host.querySelectorAll('*')).flatMap(element =>
      element.getAttributeNames().filter(name => name.startsWith('on')),
    );

    expect(host.querySelector('img')).toBeNull();
    expect(handlers).toEqual([]);
    expect(Array.from(host.querySelectorAll('a')).map(a => a.getAttribute('href'))).toEqual([null]);
  });

  it('shows a body too deep to render as the text the author typed, line breaks included', () => {
    const source = '>'.repeat(5000) + ' hondo\n<b>segunda</b>';
    const host = hostOf(render(source));
    const plain = host.querySelector('.markdown-plain');

    expect(host.querySelector('blockquote, b, .markdown-html')).toBeNull();
    expect(plain?.textContent).toBe(source);
  });

  it.each([null, undefined, '', '   '])('shows nothing for %j', source => {
    expect(hostOf(render(source)).children).toHaveLength(0);
  });

  it('follows the source when it changes, as the editor preview does', () => {
    const fixture = render('```\nuno\n```');
    fixture.componentRef.setInput('source', 'solo texto');
    fixture.detectChanges();

    expect(codeBlocks(fixture)).toHaveLength(0);
    expect(hostOf(fixture).textContent?.trim()).toBe('solo texto');
  });

  describe('internal links', () => {
    function click(
      source: string,
      init: MouseEventInit = {},
    ): { event: MouseEvent; navigate: ReturnType<typeof vi.fn> } {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      const host = hostOf(render(source));
      const event = new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        button: 0,
        ...init,
      });
      host.querySelector('a')?.dispatchEvent(event);
      return { event, navigate };
    }

    it('navigates with the router, keeping query and fragment, instead of loading a document', () => {
      const { event, navigate } = click('[foro](/courses/c-1/community?foro=f-2#answer)');

      expect(navigate).toHaveBeenCalledWith('/courses/c-1/community?foro=f-2#answer');
      expect(event.defaultPrevented).toBe(true);
    });

    it('treats an absolute link to this origin as internal', () => {
      const { navigate } = click(`[foro](${location.origin}/community)`);

      expect(navigate).toHaveBeenCalledWith('/community');
    });

    it('scrolls to the element of a fragment-only link instead of loading the site root', () => {
      const target = document.createElement('div');
      target.id = 'answer';
      target.scrollIntoView = vi.fn();
      document.body.append(target);
      const { event, navigate } = click('[respuesta](#answer)');

      expect(target.scrollIntoView).toHaveBeenCalledTimes(1);
      expect(event.defaultPrevented).toBe(true);
      expect(navigate).not.toHaveBeenCalled();
      target.remove();
    });

    it.each([
      ['a modified click', '[foro](/community)', { ctrlKey: true }],
      ['a Cmd click', '[foro](/community)', { metaKey: true }],
      ['a Shift click', '[foro](/community)', { shiftKey: true }],
      ['a middle click', '[foro](/community)', { button: 1 }],
      ['an external link', '[guía](https://other.example/guide)', {}],
      ['a mailto link', '[mail](mailto:a@example.com)', {}],
    ])('leaves %s to the browser', (_name, source, init) => {
      const { event, navigate } = click(source, init);

      expect(navigate).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(false);
    });
  });
});
