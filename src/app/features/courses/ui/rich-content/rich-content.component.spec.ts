import { ComponentFixture, TestBed } from '@angular/core/testing';

import { cleanRichHtml, RichContentComponent } from './rich-content.component';

describe('RichContentComponent', () => {
  let fixture: ComponentFixture<RichContentComponent>;

  const render = (html: string): HTMLElement => {
    fixture.componentRef.setInput('html', html);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(RichContentComponent);
  });

  it('renders buttons, tables and code samples as markup', () => {
    const host = render(
      '<button type="button">Ir</button><table><tr><td>A</td></tr></table><pre><code>x = 1</code></pre>',
    );

    expect(host.querySelector('button')?.textContent).toBe('Ir');
    expect(host.querySelector('table td')?.textContent).toBe('A');
    expect(host.querySelector('pre code')?.textContent).toBe('x = 1');
  });

  it('keeps style attributes and links', () => {
    const host = render('<p style="color: red"><a href="https://example.org">link</a></p>');

    expect(host.querySelector('p')?.getAttribute('style')).toContain('color');
    expect(host.querySelector('a')?.getAttribute('href')).toBe('https://example.org');
  });

  it('strips scripts, inline handlers and javascript urls', () => {
    const cleaned = cleanRichHtml(
      '<script>alert(1)</script><button onclick="alert(1)">x</button><a href="javascript:alert(1)">y</a>',
    );

    expect(cleaned).not.toContain('script');
    expect(cleaned).not.toContain('onclick');
    expect(cleaned).not.toContain('javascript:');
    expect(cleaned).toContain('<button>x</button>');
  });

  it('blocks obfuscated javascript: urls with control characters and whitespace', () => {
    const cleaned = cleanRichHtml(
      '<a href="java\tscript:alert(1)">tab</a><a href="java\nscript:alert(2)">newline</a><a href="jav&#x09;ascript:alert(3)">entity</a>',
    );

    expect(cleaned).not.toContain('href');
  });

  it('blocks vbscript: and data: urls', () => {
    const cleaned = cleanRichHtml(
      '<a href="vbscript:msgbox(1)">vb</a><a href="data:text/html,<script>alert(1)</script>">data</a>',
    );

    expect(cleaned).not.toContain('vbscript:');
    expect(cleaned).not.toContain('data:text/html');
    expect(cleaned).not.toContain('href');
  });

  it('blocks xlink:href and srcdoc with code execution vectors', () => {
    const cleaned = cleanRichHtml(
      '<svg><a xlink:href="javascript:alert(1)">svg-link</a></svg><div srcdoc="<h1>hi</h1>">content</div>',
    );

    expect(cleaned).not.toContain('xlink:href');
    expect(cleaned).not.toContain('srcdoc');
  });

  it('blocks <style> and <form> tags', () => {
    const cleaned = cleanRichHtml(
      '<style>body { background: red; }</style><form action="/evil"><input name="bad"></form>',
    );

    expect(cleaned).not.toContain('<style');
    expect(cleaned).not.toContain('background: red');
    expect(cleaned).not.toContain('<form');
    expect(cleaned).not.toContain('action="/evil"');
  });

  it('blocks iframe and other embed tags', () => {
    const cleaned = cleanRichHtml(
      '<iframe src="https://evil.com"></iframe><embed src="test.swf"><object data="test.pdf"></object>',
    );

    expect(cleaned).not.toContain('<iframe');
    expect(cleaned).not.toContain('<embed');
    expect(cleaned).not.toContain('<object');
  });

  it('enforces rel="noopener noreferrer" on target="_blank" links to prevent tabnabbing', () => {
    const cleaned = cleanRichHtml(
      '<a href="https://example.org" target="_blank">external link</a>',
    );

    expect(cleaned).toContain('rel="noopener noreferrer"');
    expect(cleaned).toContain('target="_blank"');
  });

  it('allows safe data:image/ urls on img elements while blocking data: on links and other tags', () => {
    const cleaned = cleanRichHtml(
      '<img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=" alt="dot"><a href="data:text/html,<script>alert(1)</script>">bad link</a>',
    );

    expect(cleaned).toContain('<img');
    expect(cleaned).toContain('src="data:image/png;base64,');
    expect(cleaned).not.toContain('href="data:text/html');
  });
});
