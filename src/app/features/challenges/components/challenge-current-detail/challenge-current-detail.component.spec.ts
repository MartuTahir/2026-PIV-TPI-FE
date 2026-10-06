import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ChallengeVersion } from '../../types/challenge-response';
import { ChallengeCurrentDetailComponent } from './challenge-current-detail.component';

const mockVersion: ChallengeVersion = {
  id: 'version-2',
  versionNumber: 2,
  title: 'Desafío de Algoritmos',
  description: 'Implementar inserción',
  difficulty: 'MEDIUM',
  mandatory: true,
  retries: 2,
  approvalThreshold: 80,
  changedFields: ['APPROVAL_THRESHOLD'],
  createdBy: 'author-1',
  createdAt: '2026-09-27T00:00:00Z',
};

describe('ChallengeCurrentDetailComponent', () => {
  let fixture: ComponentFixture<ChallengeCurrentDetailComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeCurrentDetailComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengeCurrentDetailComponent);
    fixture.componentRef.setInput('version', mockVersion);
    fixture.detectChanges();
  });

  it('renders title, threshold and current version tag', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Desafío de Algoritmos');
    expect(root.textContent).toContain('80%');
    expect(root.textContent).toContain('v2');
  });

  it('maps difficulty tone and label like challenge-card', () => {
    const component = fixture.componentInstance;
    expect(component.difficultyTone()).toBe('gold');
    expect(component.difficultyLabel()).toBe('Intermedio');
  });

  it('reacts to input changes via signals', () => {
    fixture.componentRef.setInput('version', { ...mockVersion, difficulty: 'BASIC' });
    fixture.detectChanges();
    expect(fixture.componentInstance.difficultyLabel()).toBe('Básico');
  });
});
