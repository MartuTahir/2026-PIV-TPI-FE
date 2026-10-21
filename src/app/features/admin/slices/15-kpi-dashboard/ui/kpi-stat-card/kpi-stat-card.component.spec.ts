import { ComponentFixture, TestBed } from '@angular/core/testing';

import { KpiStatCardComponent } from './kpi-stat-card.component';

describe('KpiStatCardComponent', () => {
  let fixture: ComponentFixture<KpiStatCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [KpiStatCardComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(KpiStatCardComponent);
    fixture.componentRef.setInput('label', 'Satisfacción');
    fixture.componentRef.setInput('value', '76.7 %');
    fixture.detectChanges();
  });

  it('renders the label and the value', () => {
    const text = host().textContent ?? '';
    expect(text).toContain('Satisfacción');
    expect(text).toContain('76.7 %');
  });

  it('renders the hint when provided', () => {
    fixture.componentRef.setInput('hint', 'Sobre respuestas emitidas');
    fixture.detectChanges();

    expect(host().textContent).toContain('Sobre respuestas emitidas');
  });

  it('omits the hint when empty', () => {
    expect(host().querySelector('.kpi-hint')).toBeNull();
  });

  it('stretches the box of the kit to the height of its cell, so a row of cards is even', () => {
    expect(getComputedStyle(host()).display).toBe('grid');
    expect(getComputedStyle(host().querySelector('generic-stat')!).display).toBe('grid');
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }
});
