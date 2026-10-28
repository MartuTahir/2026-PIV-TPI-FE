import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import {
  CorrectionGroupCard,
  CorrectionGroupCardComponent,
} from './correction-group-card.component';

const CARD: CorrectionGroupCard = {
  contentId: 'content-1',
  title: 'Parcial de APIs',
  pending: 8,
  graded: 0,
  total: 8,
  period: 'Se tomó del 20/10 al 22/10',
  teacherDue: 'Tu plazo vence en 47 h (29/10, 18:00)',
  closes: 'La corrección cierra en 2 días (30/10, 18:00)',
  teacherDueShort: 'en 47 h (29/10, 18:00)',
  closesShort: 'en 2 días (30/10, 18:00)',
  urgentIn: null,
};

describe('CorrectionGroupCardComponent', () => {
  let fixture: ComponentFixture<CorrectionGroupCardComponent>;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const render = (card: CorrectionGroupCard): void => {
    fixture.componentRef.setInput('card', card);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n(), provideRouter([])] });
    fixture = TestBed.createComponent(CorrectionGroupCardComponent);
  });

  it('shows the title, what is pending, both deadlines and one way in', () => {
    render(CARD);

    const text = host().textContent ?? '';
    expect(text).toContain('Parcial de APIs');
    expect(text).toContain('8 por corregir');
    expect(text).toContain('Tu plazo vence en 47 h');
    expect(text).toContain('La corrección cierra en 2 días');
    expect(host().querySelector('a')?.getAttribute('href')).toContain('content=content-1');
    expect(host().querySelector('a')?.getAttribute('aria-label')).toBe('Corregir: Parcial de APIs');
  });

  it('marks the closest deadline in words when it is under a day', () => {
    render(CARD);
    expect(host().textContent).not.toContain('Vence en');

    render({ ...CARD, urgentIn: 'en 5 h' });
    expect(host().querySelector('.group-foot > generic-badge')?.textContent).toContain(
      'Vence en 5 h',
    );
  });

  it('drops the urgency once everything is graded', () => {
    render({ ...CARD, pending: 0, graded: 8, urgentIn: 'en 5 h' });

    expect(host().textContent).toContain('Todo corregido');
    expect(host().textContent).not.toContain('Vence en 5 h');
  });
});
