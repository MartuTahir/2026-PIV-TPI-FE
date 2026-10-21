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
});
