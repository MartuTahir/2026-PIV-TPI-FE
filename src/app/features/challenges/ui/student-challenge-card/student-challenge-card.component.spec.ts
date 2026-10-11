import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { StudentChallengeItem } from '../../types/student-challenges.models';
import { StudentChallengeCardComponent } from './student-challenge-card.component';

describe('StudentChallengeCardComponent', () => {
  let component: StudentChallengeCardComponent;
  let fixture: ComponentFixture<StudentChallengeCardComponent>;

  const mockChallenge: StudentChallengeItem = {
    id: 'ch-1',
    cohortId: 'cohort-1',
    cohortName: 'Programación IV',
    title: 'Desafío de Recursión',
    description: 'Implementar algoritmos recursivos',
    type: 'PRACTICAL',
    difficulty: 'BASIC',
    mandatory: true,
    dueDate: '2026-11-20T23:59:59',
    status: 'IN_PROGRESS',
    score: null,
    approvalThreshold: 60,
    retries: 3,
    retriesUsed: 1,
    coinsReward: 50,
    xpReward: 100,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentChallengeCardComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(StudentChallengeCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('challenge', mockChallenge);
    fixture.detectChanges();
  });

  it('renders the challenge title and cohort name', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Desafío de Recursión');
    expect(el.textContent).toContain('Programación IV');
  });

  it('emits action event when the button is clicked', () => {
    let emitted: StudentChallengeItem | undefined;
    component.action.subscribe(item => {
      emitted = item;
    });

    const root = fixture.nativeElement as HTMLElement;
    const button = root.querySelector('button');
    expect(button).not.toBeNull();
    button?.click();

    expect(emitted?.id).toBe('ch-1');
  });

  it('renders correctly the row layout', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.row-layout')).not.toBeNull();
  });
});
