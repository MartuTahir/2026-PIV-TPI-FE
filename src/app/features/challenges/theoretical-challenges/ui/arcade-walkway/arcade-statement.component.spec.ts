import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { ArcadeStatementComponent } from './arcade-statement.component';

describe('ArcadeStatementComponent', () => {
  let fixture: ComponentFixture<ArcadeStatementComponent>;

  it('renders a trailing fenced code block as formatted code', () => {
    fixture = TestBed.createComponent(ArcadeStatementComponent);
    fixture.componentRef.setInput('number', 2);
    fixture.componentRef.setInput(
      'statement',
      '¿Qué imprime este programa?\n```java\nSystem.out.println("hola");\n```',
    );
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.arcade-statement__text')?.textContent).toContain(
      '2. ¿Qué imprime este programa?',
    );
    expect(host.querySelector('generic-code-block')).not.toBeNull();
    expect(host.querySelector('generic-code-block .tpi-code-lang')?.textContent).toBe('java');
    expect(host.querySelector('generic-code-block code')?.textContent).toBe(
      'System.out.println("hola");',
    );
    expect(host.textContent).not.toContain('```');
  });
});
