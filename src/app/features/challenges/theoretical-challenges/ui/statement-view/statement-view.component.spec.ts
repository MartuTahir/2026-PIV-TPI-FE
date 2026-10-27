import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { GenericCodeBlock } from '@2026-p4-fe/ui';
import { describe, expect, it } from 'vitest';

import { StatementTextPipe, StatementViewComponent } from './statement-view.component';

describe('StatementViewComponent', () => {
  const render = (
    statement: string,
  ): ReturnType<typeof TestBed.createComponent<StatementViewComponent>> => {
    const fixture = TestBed.createComponent(StatementViewComponent);
    fixture.componentRef.setInput('statement', statement);
    fixture.detectChanges();
    return fixture;
  };

  it('shows the text and the code as a code block, without the fence', () => {
    const fixture = render('¿Qué imprime?\n\n```java\nSystem.out.println(6);\n```');
    const el = fixture.nativeElement as HTMLElement;
    const block = fixture.debugElement.query(By.directive(GenericCodeBlock))
      .componentInstance as GenericCodeBlock;

    expect(el.querySelector('.statement-text')?.textContent?.trim()).toBe('¿Qué imprime?');
    expect(block.code()).toBe('System.out.println(6);');
    expect(block.language()).toBe('java');
    expect(el.textContent).not.toContain('```');
  });

  it('shows a statement without code as text only', () => {
    const el = render('¿Qué es HTTP?').nativeElement as HTMLElement;

    expect(el.querySelector('.statement-text')?.textContent?.trim()).toBe('¿Qué es HTTP?');
    expect(el.querySelector('generic-code-block')).toBeNull();
  });
});

describe('StatementViewComponent numbering', () => {
  it('puts the number of the question before the text, not before the code', () => {
    const fixture = TestBed.createComponent(StatementViewComponent);
    fixture.componentRef.setInput('statement', '¿Qué imprime?\n\n```\nx\n```');
    fixture.componentRef.setInput('prefix', '3. ');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('.statement-text')?.textContent?.trim()).toBe('3. ¿Qué imprime?');
  });
});

describe('StatementViewComponent without text', () => {
  it('shows only the code where a heading already holds the text', () => {
    const fixture = TestBed.createComponent(StatementViewComponent);
    fixture.componentRef.setInput('statement', '¿Qué imprime?\n\n```\nx\n```');
    fixture.componentRef.setInput('showText', false);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('.statement-text')).toBeNull();
    expect(el.querySelector('generic-code-block')).not.toBeNull();
  });
});

describe('StatementTextPipe', () => {
  it('leaves the code out of a one-line summary', () => {
    expect(new StatementTextPipe().transform('Leé\n\n```\nx\n```')).toBe('Leé');
  });
});

describe('StatementViewComponent with blocks in any position (O-3)', () => {
  it('shows the text before and after a block, in the order it is written', () => {
    const fixture = TestBed.createComponent(StatementViewComponent);
    fixture.componentRef.setInput('statement', 'Antes\n\n```java\nint a = 1;\n```\n\nDespués');
    fixture.componentRef.setInput('prefix', '2. ');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const texts = Array.from(el.querySelectorAll('.statement-text')).map(p =>
      p.textContent?.trim(),
    );

    expect(texts).toEqual(['2. Antes', 'Después']);
    expect(el.querySelector('generic-code-block')).not.toBeNull();
    expect(el.textContent).not.toContain('```');
  });

  it('shows the code as text, not as HTML, when the code holds markup', () => {
    const fixture = TestBed.createComponent(StatementViewComponent);
    fixture.componentRef.setInput(
      'statement',
      '¿Qué hace?\n```html\n<img src=x onerror=alert(1)>\n```',
    );
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});
