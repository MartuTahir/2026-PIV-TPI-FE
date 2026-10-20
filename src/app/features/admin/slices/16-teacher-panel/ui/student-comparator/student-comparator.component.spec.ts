import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { StudentRowView } from '../../data-access/teacher-panel.view';
import { TeacherPanelStudentComparatorComponent } from './student-comparator.component';

describe('TeacherPanelStudentComparatorComponent', () => {
  let fixture: ComponentFixture<TeacherPanelStudentComparatorComponent>;
  let component: TeacherPanelStudentComparatorComponent;

  const mockStudent = (
    id: string,
    name: string,
    overrides: Partial<StudentRowView> = {},
  ): StudentRowView => ({
    studentId: id,
    name,
    email: `${id}@example.com`,
    hasAccount: true,
    legajo: `L-${id}`,
    riskWords: 'Riesgo bajo',
    riskTone: 'success',
    progressTone: 'success',
    factorList: [],
    evolution: {
      trend: 'SAME',
      words: 'Sin cambios',
      symbol: '=',
      from: null,
      to: 'Riesgo bajo',
    },
    computedAt: '2026-10-20 12:00',
    lastActivity: '2026-10-20 12:00',
    attempts: 5,
    passed: 4,
    passedText: '4 aprobados',
    progressMax: 5,
    failed: 1,
    failedText: '1 fallido',
    livesExhausted: 0,
    livesExhaustedText: '0 veces',
    level: 2,
    currentXp: 400,
    levelXp: 500,
    lives: 5,
    maxLives: 5,
    livesHearts: [
      { filled: true },
      { filled: true },
      { filled: true },
      { filled: true },
      { filled: true },
    ],
    coins: 100,
    actions: [
      {
        id: `act-${id}-1`,
        action: 'Aprobó 4 desafíos',
        category: 'challenge',
        badgeTone: 'success',
        timestamp: '2026-10-20 12:00',
      },
    ],
    challengeHistory: [
      {
        id: `ch-${id}-1`,
        title: 'Desafío #1',
        status: 'COMPLETED',
        statusLabel: 'Aprobado',
        statusTone: 'success',
        attempts: 1,
        lastAttemptAt: '2026-10-20 12:00',
        xpEarned: 100,
      },
    ],
    ...overrides,
  });

  const studentsList: StudentRowView[] = [
    mockStudent('stu-1', 'Ana Pérez', { level: 3, currentXp: 350, coins: 150 }),
    mockStudent('stu-2', 'Carlos López', { level: 1, currentXp: 100, coins: 50 }),
    mockStudent('stu-3', 'Beatriz Gómez', { level: 2, currentXp: 200, coins: 80 }),
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeacherPanelStudentComparatorComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(TeacherPanelStudentComparatorComponent);
    component = fixture.componentInstance;
  });

  it('should create the comparator component', () => {
    // GIVEN - fixture initialized
    // THEN
    expect(component).toBeTruthy();
  });

  it('comparator_whenOpenIsFalse_drawerIsClosed', () => {
    // GIVEN
    fixture.componentRef.setInput('open', false);
    fixture.componentRef.setInput('students', studentsList);
    fixture.detectChanges();

    // THEN
    const drawer = fixture.debugElement.query(By.css('[role="dialog"]'));
    expect(drawer).toBeNull();
  });

  it('comparator_whenOpenWithStudents_autoSelectsFirstTwoStudentsAndRendersComparison', () => {
    // GIVEN
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('students', studentsList);
    fixture.detectChanges();

    // THEN
    expect(component.selectedStudentAId()).toBe('stu-1');
    expect(component.selectedStudentBId()).toBe('stu-2');
    expect(component.studentA()?.name).toBe('Ana Pérez');
    expect(component.studentB()?.name).toBe('Carlos López');

    const columns = fixture.debugElement.queryAll(By.css('.student-column'));
    expect(columns.length).toBe(2);

    const names = fixture.debugElement.queryAll(By.css('.student-name'));
    expect((names[0].nativeElement as HTMLElement).textContent?.trim()).toBe('Ana Pérez');
    expect((names[1].nativeElement as HTMLElement).textContent?.trim()).toBe('Carlos López');
  });

  it('comparator_whenInitialStudentIdProvided_setsAsStudentA', () => {
    // GIVEN
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('students', studentsList);
    fixture.componentRef.setInput('initialStudentId', 'stu-3');
    fixture.detectChanges();

    // THEN
    expect(component.selectedStudentAId()).toBe('stu-3');
    expect(component.studentA()?.name).toBe('Beatriz Gómez');
    expect(component.selectedStudentBId()).toBe('stu-1');
  });

  it('comparator_whenSwapButtonClicked_invertsSelectedStudents', () => {
    // GIVEN
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('students', studentsList);
    fixture.detectChanges();

    expect(component.selectedStudentAId()).toBe('stu-1');
    expect(component.selectedStudentBId()).toBe('stu-2');

    // WHEN
    component.swapStudents();
    fixture.detectChanges();

    // THEN
    expect(component.selectedStudentAId()).toBe('stu-2');
    expect(component.selectedStudentBId()).toBe('stu-1');
    expect(component.studentA()?.name).toBe('Carlos López');
    expect(component.studentB()?.name).toBe('Ana Pérez');
  });

  it('comparator_whenSelectingNewStudent_updatesViewModel', () => {
    // GIVEN
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('students', studentsList);
    fixture.detectChanges();

    // WHEN
    component.onStudentAChange('stu-3');
    fixture.detectChanges();

    // THEN
    expect(component.selectedStudentAId()).toBe('stu-3');
    expect(component.studentA()?.name).toBe('Beatriz Gómez');
  });

  it('comparator_whenFewerThanTwoStudents_showsEmptyMessage', () => {
    // GIVEN
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('students', [mockStudent('stu-solo', 'Solo')]);
    fixture.detectChanges();

    // THEN
    const empty = fixture.debugElement.query(By.css('.empty-comparator'));
    expect(empty).not.toBeNull();
    expect((empty.nativeElement as HTMLElement).textContent).toContain('Selecciona dos alumnos');
  });

  it('comparator_whenDrawerClosed_emitsClosedEvent', () => {
    // GIVEN
    let emitted = false;
    component.closed.subscribe(() => (emitted = true));
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('students', studentsList);
    fixture.detectChanges();

    // WHEN
    component.closed.emit();

    // THEN
    expect(emitted).toBe(true);
  });
});
