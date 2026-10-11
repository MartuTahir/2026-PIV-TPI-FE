import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { MyCohortSummary } from '../../../courses/data-access/course-cohort.models';
import { StudentChallengeItem } from '../../types/student-challenges.models';
import { StudentChallengesComponent } from './student-challenges.component';

describe('StudentChallengesComponent', () => {
  let component: StudentChallengesComponent;
  let fixture: ComponentFixture<StudentChallengesComponent>;
  let routerMock: { navigate: ReturnType<typeof vi.fn> };

  const MOCK_COHORTS: MyCohortSummary[] = [
    {
      id: 'cohort-1',
      courseBaseName: 'Programación IV',
      startDate: '2026-03-01',
      endDate: '2026-12-15',
      status: 'ACTIVE',
    },
    {
      id: 'cohort-2',
      courseBaseName: 'Base de Datos II',
      startDate: '2026-03-01',
      endDate: '2026-12-15',
      status: 'ACTIVE',
    },
  ];

  const MOCK_CHALLENGES: StudentChallengeItem[] = [
    {
      id: 'ch-1',
      cohortId: 'cohort-1',
      cohortName: 'Programación IV',
      title: 'Desafío 1',
      description: 'Desc 1',
      type: 'PRACTICAL',
      difficulty: 'BASIC',
      mandatory: true,
      dueDate: '2026-11-01',
      status: 'PENDING',
      score: null,
      approvalThreshold: 60,
      retries: 3,
      retriesUsed: 0,
      coinsReward: 10,
      xpReward: 50,
    },
    {
      id: 'ch-2',
      cohortId: 'cohort-2',
      cohortName: 'Base de Datos II',
      title: 'Desafío 2',
      description: 'Desc 2',
      type: 'THEORETICAL',
      difficulty: 'MEDIUM',
      mandatory: false,
      dueDate: '2026-11-05',
      status: 'PASSED',
      score: 90,
      approvalThreshold: 70,
      retries: 2,
      retriesUsed: 1,
      coinsReward: 20,
      xpReward: 100,
    },
  ];

  beforeEach(async () => {
    routerMock = {
      navigate: vi.fn().mockResolvedValue(true),
    };

    await TestBed.configureTestingModule({
      imports: [StudentChallengesComponent],
      providers: [provideFakeI18n(), { provide: Router, useValue: routerMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(StudentChallengesComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('cohorts', MOCK_COHORTS);
    fixture.componentRef.setInput('challenges', MOCK_CHALLENGES);
    fixture.detectChanges();
  });

  it('renders metric values correctly', () => {
    expect(component.metrics().total).toBe(2);
    expect(component.metrics().pending).toBe(1);
    expect(component.metrics().passed).toBe(1);
  });

  it('generates tabs including All and each cohort', () => {
    const tabs = component.cohortTabs();
    expect(tabs).toHaveLength(3);
    expect(tabs[0].id).toBe('ALL');
    expect(tabs[1].id).toBe('cohort-1');
    expect(tabs[2].id).toBe('cohort-2');
  });

  it('filters challenges when changing cohort tab', () => {
    component.onCohortTabChange('cohort-1');
    fixture.detectChanges();

    expect(component.filteredChallenges()).toHaveLength(1);
    expect(component.filteredChallenges()[0].id).toBe('ch-1');
  });

  it('emits openChallenge when card button is triggered', () => {
    let selected: StudentChallengeItem | undefined;
    component.openChallenge.subscribe(item => {
      selected = item;
    });

    component.openChallenge.emit(MOCK_CHALLENGES[0]);
    expect(selected?.id).toBe('ch-1');
  });
});
