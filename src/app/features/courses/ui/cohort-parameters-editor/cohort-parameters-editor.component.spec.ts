import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortParametersConfiguration } from '../../data-access/cohort-parameters.models';
import { CohortParametersEditorComponent } from './cohort-parameters-editor.component';

describe('CohortParametersEditorComponent', () => {
  let fixture: ComponentFixture<CohortParametersEditorComponent>;
  let component: CohortParametersEditorComponent;

  const configuration: CohortParametersConfiguration = {
    courseCohortId: 'cohort-1',
    revision: 3,
    parameters: {
      'PAR-01': {
        value: { easy: 80, medium: 202, hard: 500 },
        globalVersion: 1,
        mode: 'DEFAULT',
        overridden: false,
        basedOnGlobalVersion: 1,
        updatedBy: null,
        updatedAt: null,
      },
      'PAR-03': {
        value: { optional: 60, mandatory: 100 },
        globalVersion: 2,
        mode: 'OVERRIDDEN',
        overridden: true,
        basedOnGlobalVersion: 1,
        updatedBy: 'professor-1',
        updatedAt: '2026-10-18T12:00:00Z',
      },
    },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortParametersEditorComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortParametersEditorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('configuration', configuration);
    fixture.detectChanges();
  });

  it('keeps canonical parameter keys and exposes their default/custom status', () => {
    const rows = component.rows(configuration);

    expect(rows.some(row => row['key'] === 'PAR-01' && row['overridden'] === false)).toBe(true);
    expect(rows.some(row => row['key'] === 'PAR-03' && row['overridden'] === true)).toBe(true);

    const rendered = fixture.nativeElement as HTMLElement;
    expect(rendered.textContent).toContain('Default global');
    expect(rendered.textContent).toContain('Personalizado');
    expect(rendered.textContent).toContain('PAR-03');
  });

  it('opens the generic drawer when a parameter edit action is selected', () => {
    component.runRowAction('PAR-03', 'edit');
    fixture.detectChanges();

    const drawer = (fixture.nativeElement as HTMLElement).querySelector('generic-drawer');
    expect(drawer).toBeTruthy();
    expect(component.selectedKey()).toBe('PAR-03');
    expect(component.selectedParameter()?.overridden).toBe(true);
  });
});
