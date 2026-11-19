import { ComponentFixture, TestBed } from '@angular/core/testing';
import { expect, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { QuizAddPanelComponent } from './quiz-add-panel.component';

describe('QuizAddPanelComponent', () => {
  let fixture: ComponentFixture<QuizAddPanelComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [QuizAddPanelComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(QuizAddPanelComponent);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  const set = (name: string, value: unknown): void => {
    fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  };
  const text = (): string => document.body.textContent ?? '';
  const button = (label: string): HTMLButtonElement | undefined =>
    [...document.body.querySelectorAll<HTMLButtonElement>('button')].find(candidate =>
      candidate.textContent?.trim().startsWith(label),
    );

  it('starts with nothing picked and «Añadir al desafío (0)» disabled (Figma 2.11g)', () => {
    expect(text()).toContain('Elegidas (0)');
    expect(text()).toContain('Ninguna todavía');
    expect(button('Añadir al desafío (0)')?.disabled).toBe(true);
  });

  it('offers the IA tab only when the course allows it', () => {
    expect(button('IA')).toBeUndefined();
    set('aiAvailable', true);
    expect(button('IA')).toBeDefined();
  });

  it('lists the picked questions with their origin and removes one with its ✕ (Figma 2.11e)', () => {
    const removed = vi.fn();
    fixture.componentInstance.remove.subscribe(removed);
    set('picked', [
      { key: 'draft-1', statement: '¿Qué es un JOIN?', origin: 'write' },
      { key: 'bank-10', statement: 'Una clave foránea puede ser nula.', origin: 'bank' },
    ]);

    expect(text()).toContain('Elegidas (2)');
    expect(button('Añadir al desafío (2)')?.disabled).toBe(false);
    document.body
      .querySelector<HTMLButtonElement>('[aria-label="Quitar «¿Qué es un JOIN?» de las elegidas"]')
      ?.click();
    expect(removed).toHaveBeenCalledWith('draft-1');
  });
});
