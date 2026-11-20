import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { TrucoScoreboardComponent } from './truco-scoreboard.component';

describe('TrucoScoreboardComponent', () => {
  function mount(
    usScore: number,
    themScore: number,
    targetPoints = 30,
  ): ComponentFixture<TrucoScoreboardComponent> {
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
    });
    const fixture = TestBed.createComponent(TrucoScoreboardComponent);
    fixture.componentRef.setInput('usScore', usScore);
    fixture.componentRef.setInput('themScore', themScore);
    fixture.componentRef.setInput('targetPoints', targetPoints);
    fixture.detectChanges();
    return fixture;
  }

  it('draws matchstick squares, shows malas/buenas for 30 points, and exposes screen-reader totals', () => {
    const fixture = mount(18, 9, 30);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Nosotros');
    expect(host.textContent).toContain('Ellos');
    expect(host.textContent).toContain('Malas');
    expect(host.textContent).toContain('Buenas');

    const sr = host.querySelector('.sr-only')?.textContent?.trim();
    expect(sr).toContain('Nosotros 18');
    expect(sr).toContain('Ellos 9');

    // 18 = 3 squares in malas (15) + 1 square in buenas (3) = 4 squares; 9 = 2 squares => 6 total SVGs
    expect(host.querySelectorAll('svg.stick-square')).toHaveLength(6);
    // 18 + 9 = 27 matchstick lines
    expect(host.querySelectorAll('svg.stick-square line.stick')).toHaveLength(27);
  });

  it('omits the malas/buenas divider when playing to 15 points', () => {
    const fixture = mount(7, 4, 15);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('.malas-buenas-divider')).toBeNull();
    expect(host.querySelectorAll('svg.stick-square line.stick')).toHaveLength(11);
  });
});
