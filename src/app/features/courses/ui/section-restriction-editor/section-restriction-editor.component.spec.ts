import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { SectionRestrictionConfiguration } from '../../data-access/course-section.models';
import { SectionRestrictionEditorComponent } from './section-restriction-editor.component';

describe('SectionRestrictionEditorComponent', () => {
  let fixture: ComponentFixture<SectionRestrictionEditorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SectionRestrictionEditorComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(SectionRestrictionEditorComponent);
    fixture.componentRef.setInput('sectionTitle', 'Unidad 1');
    fixture.componentRef.setInput('configuration', {
      operator: 'ALL',
      onUnmet: 'LOCKED',
      conditions: [],
    } satisfies SectionRestrictionConfiguration);
    fixture.detectChanges();
  });

  it('validates that a date condition has at least one boundary', () => {
    const component = fixture.componentInstance;
    component.addCondition('DATE');
    component.submit();

    expect(component.validationError()).toContain('apertura, cierre o ambos');
  });

  it('uses clear combination labels without boolean terminology', () => {
    const component = fixture.componentInstance;
    const compiled = fixture.nativeElement as HTMLElement;

    expect(component.operatorOptions.map(option => option.label)).toEqual(['Todas', 'Alguna']);
    expect(compiled.textContent).not.toContain('Cómo se evalúa');
    expect(compiled.textContent).not.toContain('(AND)');
    expect(compiled.textContent).not.toContain('(OR)');
  });

  it('emits the exact backend contract with an explicit UTC offset', () => {
    const component = fixture.componentInstance;
    const saved = vi.fn<(configuration: SectionRestrictionConfiguration) => void>();
    component.saved.subscribe(saved);
    component.addCondition('DATE');
    const condition = component.conditions()[0];
    component.updateDate(condition.clientId, 'from', '2026-10-01T09:00');
    component.setOperator('ANY');
    component.setOnUnmet('HIDDEN');
    component.submit();

    expect(saved).toHaveBeenCalledTimes(1);
    const payload = saved.mock.calls[0][0];
    expect(payload.operator).toBe('ANY');
    expect(payload.onUnmet).toBe('HIDDEN');
    expect(payload.conditions[0].from).toMatch(/2026-10-01T09:00:00[+-]\d{2}:\d{2}/);
    expect('clientId' in payload.conditions[0]).toBe(false);
  });

  it('rejects malformed group identifiers', () => {
    const component = fixture.componentInstance;
    component.addCondition('GROUP');
    component.updateGroup(component.conditions()[0].clientId, 'not-a-uuid');
    component.submit();

    expect(component.validationError()).toContain('UUID válido');
  });
});
