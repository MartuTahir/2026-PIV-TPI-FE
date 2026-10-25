import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { GradingPlanItem } from '../../data-access/grading-plan.models';
import { GradingPlanItemPanelComponent } from './grading-plan-item-panel.component';

describe('GradingPlanItemPanelComponent', () => {
  const styleItem = (params: Readonly<Record<string, unknown>>): GradingPlanItem => ({
    itemId: 'style',
    source: 'DETERMINISTIC',
    refType: 'DIMENSION',
    refId: 'STYLE',
    weight: 10,
    priority: 1,
    minimum: null,
    configuration: { label: 'Estilo', description: '', params },
  });

  const render = (item: GradingPlanItem): ComponentFixture<GradingPlanItemPanelComponent> => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const fixture = TestBed.createComponent(GradingPlanItemPanelComponent);
    fixture.componentRef.setInput('item', item);
    fixture.componentRef.setInput('styleAvailable', ['NAMING', 'LONG_METHOD']);
    fixture.componentRef.setInput('styleDefaults', ['NAMING', 'LONG_METHOD']);
    fixture.detectChanges();
    return fixture;
  };

  const checkboxes = (fixture: ComponentFixture<GradingPlanItemPanelComponent>): boolean[] =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"]',
      ),
      box => box.checked,
    );

  it('uses language defaults only when styleChecks is omitted', () => {
    expect(checkboxes(render(styleItem({})))).toEqual([true, true]);
  });

  it('keeps an explicitly empty styleChecks selection empty', () => {
    expect(checkboxes(render(styleItem({ styleChecks: [] })))).toEqual([false, false]);
  });
});
