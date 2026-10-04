import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StudentRowView } from '../../data-access/teacher-panel.view';
import { NOT_AVAILABLE_YET, TeacherPanelStudentDetailComponent } from './student-detail.component';

const student = (overrides: Partial<StudentRowView> = {}): StudentRowView => ({
  studentId: '3f2b1c00-7d4e-4b8a-9c1d-0e5f6a7b8c00',
  name: 'Ana Pérez',
  email: 'ana@alumnos.frc.utn.edu.ar',
  hasAccount: true,
  legajo: '100001',
  riskLabel: '🔴 Riesgo alto',
  riskWords: 'Riesgo alto',
  riskTone: 'red',
  progressTone: 'red',
  factors: 'Más de 10 días sin actividad • Se quedó sin vidas',
  factorList: ['Más de 10 días sin actividad', 'Se quedó sin vidas'],
  evolution: {
    trend: 'WORSENED',
    words: 'Empeoró',
    symbol: '▼',
    from: '🟡 Riesgo medio',
    to: '🔴 Riesgo alto',
  },
  computedAt: '02/10/2026 10:00',
  lastActivity: '01/10/2026 10:00',
  attempts: 10,
  passed: 4,
  passedText: '4 aprobados',
  progressMax: 10,
  failed: 6,
  failedText: '6 fallidos',
  livesExhausted: 3,
  livesExhaustedText: '3 veces',
  livesRemaining: null,
  livesMax: null,
  xpText: null,
  level: null,
  ...overrides,
});

describe('TeacherPanelStudentDetailComponent', () => {
  let fixture: ComponentFixture<TeacherPanelStudentDetailComponent>;
  let closedTimes: number;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeacherPanelStudentDetailComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(TeacherPanelStudentDetailComponent);
    closedTimes = 0;
    fixture.componentInstance.closed.subscribe(() => (closedTimes += 1));
  });

  function show(row: StudentRowView | null): void {
    fixture.componentRef.setInput('row', row);
    fixture.detectChanges();
  }

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  const dialog = (): HTMLElement | null => element().querySelector('[role="dialog"]');
  const text = (): string => dialog()?.textContent ?? '';

  it('should stay closed while there is no student', () => {
    show(null);

    expect(dialog()).toBeNull();
  });

  it('should open as a named dialog with the name and the email of the student', () => {
    show(student());

    expect(dialog()?.getAttribute('aria-label')).toBe('Ana Pérez');
    expect(dialog()?.getAttribute('aria-modal')).toBe('true');
    expect(text()).toContain('ana@alumnos.frc.utn.edu.ar');
  });

  it('should show the legajo and the last activity', () => {
    show(student());

    expect(text()).toContain('100001');
    expect(text()).toContain('01/10/2026 10:00');
  });

  it('should not show the internal id of a student whose account is known', () => {
    show(student());

    expect(text()).not.toContain('3f2b1c00-7d4e-4b8a-9c1d-0e5f6a7b8c00');
    expect(text()).not.toContain('Identificador');
  });

  it('should show the id, and say why, when the account is not in the directory', () => {
    show(student({ hasAccount: false, name: 'Alumno sin datos de cuenta' }));

    expect(text()).toContain('No se encontró la cuenta de este alumno');
    expect(text()).toContain('3f2b1c00-7d4e-4b8a-9c1d-0e5f6a7b8c00');
  });

  it('should use the widest dialog of the kit so the data does not need scrolling', () => {
    show(student());

    expect(dialog()?.className).toContain('size-xl');
  });

  it('should lay the blocks out in two columns, with the risk block across both', () => {
    show(student());

    expect(dialog()?.querySelector('.detail')).not.toBeNull();
    expect(dialog()?.querySelector('section.wide')?.textContent).toContain('Riesgo y evolución');
  });

  it('should show how many challenges were passed and failed, and the attempts', () => {
    show(student());

    expect(text()).toContain('4 aprobados');
    expect(text()).toContain('6 fallidos');
    expect(text()).toContain('10 intentos en total');
    const bar = dialog()?.querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('4');
    expect(bar?.getAttribute('aria-valuemax')).toBe('10');
  });

  it('should say lives are not available yet, and still say how often they ran out', () => {
    show(student());

    expect(text()).toContain(NOT_AVAILABLE_YET);
    expect(text()).toContain('Se quedó sin vidas 3 veces.');
    expect(dialog()?.querySelector('[role="meter"]')).toBeNull();
  });

  it('should show the hearts when the backend sends the lives', () => {
    show(student({ livesRemaining: 2, livesMax: 3 }));

    const meter = dialog()?.querySelector('[role="meter"]');
    expect(meter?.getAttribute('aria-valuenow')).toBe('2');
    expect(meter?.getAttribute('aria-valuemax')).toBe('3');
    expect(meter?.querySelectorAll('generic-icon').length).toBe(3);
  });

  it('should say XP is not available yet when the backend does not send it', () => {
    show(student());

    const sections = Array.from(dialog()?.querySelectorAll('section') ?? []);
    const experience = sections.find(section => section.textContent?.includes('Experiencia'));
    expect(experience?.textContent).toContain(NOT_AVAILABLE_YET);
  });

  it('should show the XP and the level when the backend sends them', () => {
    show(student({ xpText: '8.900 XP', level: 4 }));

    expect(text()).toContain('8.900 XP');
    expect(dialog()?.querySelector('generic-level-badge')?.textContent).toContain('4');
  });

  it('should show the XP without a level badge when the level is missing', () => {
    show(student({ xpText: '100 XP', level: null }));

    expect(text()).toContain('100 XP');
    expect(dialog()?.querySelector('generic-level-badge')).toBeNull();
  });

  it('should show the evolution from where to where, and when it was computed', () => {
    show(student());

    expect(text()).toContain('Empeoró');
    expect(text()).toContain('🟡 Riesgo medio');
    expect(text()).toContain('🔴 Riesgo alto');
    expect(text()).toContain('Calculado el 02/10/2026 10:00');
    expect(dialog()?.querySelector('.trend')?.getAttribute('data-trend')).toBe('WORSENED');
  });

  it('should say it is the first measurement when there is no earlier one', () => {
    show(
      student({
        evolution: {
          trend: 'UNKNOWN',
          words: 'Primera medición',
          symbol: '•',
          from: null,
          to: '🟢 Riesgo bajo',
        },
      }),
    );

    expect(text()).toContain('Primera medición');
    expect(text()).not.toContain('pasó a');
  });

  it('should list the reasons of the status one by one', () => {
    show(student());

    const reasons = Array.from(dialog()?.querySelectorAll('.factors li') ?? []).map(item =>
      item.textContent?.trim(),
    );
    expect(reasons).toEqual(['Más de 10 días sin actividad', 'Se quedó sin vidas']);
  });

  it('should say there are no reasons when the student has none', () => {
    show(student({ factorList: [], factors: '' }));

    expect(text()).toContain('Sin motivos registrados.');
    expect(dialog()?.querySelector('.factors')).toBeNull();
  });

  it('should tell the parent when the user closes it', () => {
    show(student());

    dialog()?.querySelector<HTMLButtonElement>('button.x')?.click();

    expect(closedTimes).toBe(1);
  });

  it('should disappear when the student is taken away', () => {
    show(student());

    show(null);

    expect(dialog()).toBeNull();
  });
});
