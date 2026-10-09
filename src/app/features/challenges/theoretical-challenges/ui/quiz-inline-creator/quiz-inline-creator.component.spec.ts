import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { QuizInlineCreatorComponent } from './quiz-inline-creator.component';

describe('QuizInlineCreatorComponent', () => {
  let fixture: ComponentFixture<QuizInlineCreatorComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(QuizInlineCreatorComponent);
    fixture.componentRef.setInput('typeOptions', [{ value: 'MULTIPLE_CHOICE', label: 'Opción' }]);
    host = fixture.nativeElement as HTMLElement;
  });

  it('keeps the add action disabled until the container says it can add', () => {
    fixture.detectChanges();
    const add = host.querySelector<HTMLButtonElement>('generic-button button')!;
    expect(add.disabled).toBe(true);

    fixture.componentRef.setInput('canAdd', true);
    fixture.detectChanges();
    expect(host.querySelector<HTMLButtonElement>('generic-button button')!.disabled).toBe(false);
  });

  it('emits add when the button is pressed', () => {
    let adds = 0;
    fixture.componentInstance.add.subscribe(() => adds++);
    fixture.componentRef.setInput('canAdd', true);
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('generic-button button')!.click();
    expect(adds).toBe(1);
  });
});
