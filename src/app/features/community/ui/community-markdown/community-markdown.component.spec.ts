import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { GenericCodeBlock } from '@2026-p4-fe/ui';
import { describe, expect, it } from 'vitest';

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
});
