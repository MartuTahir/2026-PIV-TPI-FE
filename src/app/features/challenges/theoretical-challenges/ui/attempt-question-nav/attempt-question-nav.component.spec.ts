import { ComponentFixture, TestBed } from '@angular/core/testing';
import { expect, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { AttemptNavItem, AttemptQuestionNavComponent } from './attempt-question-nav.component';

describe('AttemptQuestionNavComponent', () => {
  let fixture: ComponentFixture<AttemptQuestionNavComponent>;
  let element: HTMLElement;

  const items: AttemptNavItem[] = [
    { answered: true, fixed: false },
    { answered: false, fixed: false },
    { answered: true, fixed: false },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AttemptQuestionNavComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(AttemptQuestionNavComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('current', 1);
    fixture.detectChanges();
  });

  it('heads the grid with how many questions are answered, and a legend under it', () => {
    expect(element.querySelector('.nav-title')?.textContent).toContain('Preguntas');
    expect(element.querySelector('.nav-count')?.textContent).toContain('2 de 3 respondidas');
    expect(element.querySelector('.legend')?.textContent).toContain('Sin responder');
  });

  it('marks the question on screen and the answered ones, and jumps to a question', () => {
    const go = vi.fn();
    fixture.componentInstance.go.subscribe(go);
    const cells = [...element.querySelectorAll<HTMLButtonElement>('button.cell')];

    expect(cells[1].getAttribute('aria-current')).toBe('step');
    expect(cells[0].classList).toContain('is-answered');

    cells[2].click();
    expect(go).toHaveBeenCalledWith(2);
  });
});
