import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChestGameComponent } from './chest-game.component';

const scope = {
  organization: 'org-a',
  studentId: 'student-a',
  courseId: 'course-a',
  islandId: 'island-a',
};
describe('ChestGameComponent', () => {
  let fixture: ComponentFixture<ChestGameComponent>;
  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(ChestGameComponent);
    fixture.componentRef.setInput('scope', scope);
    await fixture.whenStable();
    fixture.detectChanges();
  });
  it('shows 28 cards for inspection and identifies the simulated reward', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.chest-card')).toHaveLength(28);
    expect(root.textContent).toContain('Monedas de prueba');
    expect(root.querySelector('[data-action="begin"]')).not.toBeNull();
  });
  it('covers every symbol after gathering, shuffling and dealing, with no hidden names announced', async () => {
    vi.useFakeTimers();
    try {
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-action="begin"]')!
        .click();
      await vi.runAllTimersAsync();
      fixture.detectChanges();
      const cards = [
        ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
          '.chest-card',
        ),
      ];
      expect(cards).toHaveLength(28);
      expect(cards.every(card => !card.disabled)).toBe(true);
      expect(cards[0].getAttribute('aria-label')).toBe('Carta 1, boca abajo');
      expect(cards[0].querySelector('.chest-card-front')?.getAttribute('aria-hidden')).toBe('true');
    } finally {
      vi.useRealTimers();
    }
  });
});
