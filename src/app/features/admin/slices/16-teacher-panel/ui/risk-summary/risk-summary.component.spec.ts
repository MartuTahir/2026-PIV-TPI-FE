import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericCard } from '@2026-p4-fe/ui';

import { RiskLevel } from '../../../../data-access/reports.models';
import { TeacherPanelRiskSummaryComponent } from './risk-summary.component';

describe('TeacherPanelRiskSummaryComponent', () => {
  let fixture: ComponentFixture<TeacherPanelRiskSummaryComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeacherPanelRiskSummaryComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(TeacherPanelRiskSummaryComponent);
  });

  interface SummaryInputs {
    distribution: Partial<Record<RiskLevel, number>>;
    total: number;
    approvalRate: number | null;
    worsened?: number;
    improved?: number;
  }

  /** Sets only the inputs given, so the optional ones keep their default when left out. */
  function show(inputs: Partial<SummaryInputs> = {}): void {
    const all: SummaryInputs = {
      distribution: { RED: 4, YELLOW: 8, GREEN: 20 },
      total: 32,
      approvalRate: 46.67,
      ...inputs,
    };
    for (const [name, value] of Object.entries(all)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  const cards = (): HTMLElement[] => Array.from(element().querySelectorAll<HTMLElement>('li'));

  const valueOf = (position: number): string =>
    cards()[position].querySelector('.value')?.textContent?.trim() ?? '';

  /** Every card as one line of text: its label (with the decoration) and its value. */
  const cardTexts = (): string[] =>
    cards().map((card, position) => {
      const label = (card.querySelector('.label')?.textContent ?? '').replace(/\s+/g, ' ').trim();
      return `${label} ${valueOf(position)}`;
    });

  /** Label of a card as a screen reader says it: without what is hidden from it. */
  function spokenLabelOf(position: number): string {
    const label = cards()[position].querySelector('.label')?.cloneNode(true) as HTMLElement;
    label.querySelectorAll('[aria-hidden="true"]').forEach(hidden => hidden.remove());
    return (label.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  /** Tone each card of the kit was given, in the order they are on screen. */
  const cardTones = (): string[] =>
    fixture.debugElement
      .queryAll(By.directive(GenericCard))
      .map(card => (card.componentInstance as GenericCard).tone());

  it('should be a named list, so a screen reader announces what the numbers are about', () => {
    show();

    const list = element().querySelector('ul');
    expect(list?.getAttribute('aria-label')).toBe('Resumen del curso');
    expect(cards().length).toBe(7);
  });

  it('should list the total, the levels from the most severe, the approval and the evolution', () => {
    show({ worsened: 3, improved: 5 });

    expect(cardTexts()).toEqual([
      'Alumnos 32',
      '🔴 Riesgo alto 4',
      '🟡 Riesgo medio 8',
      '🟢 Riesgo bajo 20',
      'Tasa de aprobación 46,67 %',
      '▼ Empeoraron 3',
      '▲ Mejoraron 5',
    ]);
  });

  it('should count as zero a level the backend aggregate does not carry', () => {
    show({ distribution: { YELLOW: 2 }, total: 2 });

    expect(valueOf(1)).toBe('0');
    expect(valueOf(2)).toBe('2');
    expect(valueOf(3)).toBe('0');
  });

  it('should show every level at zero for a course without students', () => {
    show({ distribution: {}, total: 0, approvalRate: null });

    expect(cardTexts().slice(0, 5)).toEqual([
      'Alumnos 0',
      '🔴 Riesgo alto 0',
      '🟡 Riesgo medio 0',
      '🟢 Riesgo bajo 0',
      'Tasa de aprobación Sin datos',
    ]);
  });

  it('should show the total it is given, not the sum of the levels', () => {
    // GIVEN: a student whose risk is not computed yet is in the course but in no level
    show({ distribution: { RED: 1, GREEN: 1 }, total: 3 });

    // THEN
    expect(valueOf(0)).toBe('3');
  });

  it('should name every level in words and hide the semaphore from screen readers', () => {
    show();

    expect([1, 2, 3].map(spokenLabelOf)).toEqual(['Riesgo alto', 'Riesgo medio', 'Riesgo bajo']);
    const semaphores = [1, 2, 3].map(
      position => cards()[position].querySelector('[aria-hidden="true"]')?.textContent,
    );
    expect(semaphores).toEqual(['🔴', '🟡', '🟢']);
  });

  it('should name the evolution cards in words and hide their arrows from screen readers', () => {
    show();

    expect([5, 6].map(spokenLabelOf)).toEqual(['Empeoraron', 'Mejoraron']);
    const arrows = [5, 6].map(
      position => cards()[position].querySelector('[aria-hidden="true"]')?.textContent,
    );
    expect(arrows).toEqual(['▼', '▲']);
  });

  it('should give each level the color of its semaphore, red to who got worse and green to who got better', () => {
    show();

    const tones = cardTones();
    expect(tones.slice(1, 4)).toEqual(['red', 'gold', 'green']);
    expect(tones.slice(5)).toEqual(['red', 'green']);
  });

  it('should count nobody as worse or better when it is not told', () => {
    show();

    expect(valueOf(5)).toBe('0');
    expect(valueOf(6)).toBe('0');
  });

  it('should say there is no approval data when the rate cannot be computed', () => {
    show({ approvalRate: null });

    expect(valueOf(4)).toBe('Sin datos');
  });

  it('should show an approval rate of zero as a rate, not as missing data', () => {
    show({ approvalRate: 0 });

    expect(valueOf(4)).toBe('0 %');
  });

  it('should follow the panel when it is read again', () => {
    show();

    show({ distribution: { RED: 9 }, total: 9, approvalRate: 100, worsened: 2, improved: 1 });

    expect(cardTexts()).toEqual([
      'Alumnos 9',
      '🔴 Riesgo alto 9',
      '🟡 Riesgo medio 0',
      '🟢 Riesgo bajo 0',
      'Tasa de aprobación 100 %',
      '▼ Empeoraron 2',
      '▲ Mejoraron 1',
    ]);
  });
});
