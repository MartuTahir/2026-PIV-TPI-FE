import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { QuizBankItemComponent } from './quiz-bank-item.component';

@Component({
  imports: [QuizBankItemComponent],
  template: `
    <ul>
      <li
        app-quiz-bank-item
        [statement]="statement()"
        typeLabel="Opción múltiple"
        modalityLabel="Teórico"
        [added]="added()"
        (add)="adds = adds + 1"
      >
        <p class="projected">Vista previa</p>
      </li>
    </ul>
  `,
})
class HostComponent {
  readonly statement = signal('¿Qué es un signal?');
  readonly added = signal(false);
  adds = 0;
}

describe('QuizBankItemComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    host = fixture.nativeElement as HTMLElement;
  });

  it('renders the question and projects the preview body', () => {
    expect(host.querySelector('h3')?.textContent).toContain('¿Qué es un signal?');
    expect(host.textContent).toContain('Opción múltiple');
    expect(host.querySelector('.projected')).not.toBeNull();
  });

  it('titles the question with its text, leaving the code for the preview', () => {
    fixture.componentInstance.statement.set('¿Qué imprime?\n\n```java\nprint(1);\n```');
    fixture.detectChanges();

    expect(host.querySelector('h3')?.textContent?.trim()).toBe('¿Qué imprime?');
  });

  it('emits add until the question is already part of the quiz', () => {
    const add = host.querySelector<HTMLButtonElement>('.bank-item-main button')!;
    add.click();
    expect(fixture.componentInstance.adds).toBe(1);

    fixture.componentInstance.added.set(true);
    fixture.detectChanges();
    expect(host.querySelector<HTMLButtonElement>('.bank-item-main button')!.disabled).toBe(true);
  });
});
