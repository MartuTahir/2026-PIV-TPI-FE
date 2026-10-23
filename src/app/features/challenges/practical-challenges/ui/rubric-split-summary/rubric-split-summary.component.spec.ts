import { TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { RubricSplitSummaryComponent } from './rubric-split-summary.component';

describe('RubricSplitSummaryComponent', () => {
  it('names every share with its number and only draws the ones that weigh something', () => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const fixture = TestBed.createComponent(RubricSplitSummaryComponent);
    fixture.componentRef.setInput('parts', [
      { key: 'correctness', label: 'Corrección', value: 80 },
      { key: 'performance', label: 'Rendimiento', value: 0 },
      { key: 'style', label: 'Estilo', value: 20 },
    ]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('.split-segment').length).toBe(2);
    expect(root.querySelectorAll('.split-legend li').length).toBe(3);
    expect(root.textContent).toContain('Corrección');
    expect(root.textContent).toContain('80%');
    expect(root.textContent).toContain('0%');
  });
});
