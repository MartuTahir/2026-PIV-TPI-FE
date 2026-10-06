import { HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge, ChallengeVersion } from '../../types/challenge-response';
import { ChallengeHistoryModalComponent } from './challenge-history-modal.component';

const mockChallenge: Challenge = {
  id: 'chal-001',
  authorId: 'author-001',
  type: 'PRACTICAL',
  status: 'PUBLISHED',
  incomplete: false,
  currentVersion: 2,
  title: 'Test Challenge',
  description: 'A test challenge description',
  difficulty: 'MEDIUM',
  mandatory: true,
  retries: 2,
  approvalThreshold: 70,
  createdAt: '2026-09-27T12:00:00Z',
};

const mockVersions: ChallengeVersion[] = [
  {
    id: 'version-2',
    versionNumber: 2,
    title: 'Test Challenge v2',
    description: 'Second version',
    difficulty: 'ADVANCED',
    mandatory: true,
    retries: 2,
    approvalThreshold: 90,
    changedFields: ['APPROVAL_THRESHOLD', 'DIFFICULTY'],
    createdBy: 'author-001',
    createdAt: '2026-09-28T00:00:00Z',
  },
  {
    id: 'version-1',
    versionNumber: 1,
    title: 'Test Challenge',
    description: 'First version',
    difficulty: 'MEDIUM',
    mandatory: true,
    retries: 2,
    approvalThreshold: 70,
    changedFields: [],
    createdBy: 'author-001',
    createdAt: '2026-09-27T00:00:00Z',
  },
];

class ChallengesServiceStub {
  readonly versions = signal<ChallengeVersion[] | undefined>(mockVersions);
  readonly loading = signal(false);
  readonly loadError = signal<unknown>(undefined);
  reloadCalls = 0;

  getChallengeVersionsResource(): HttpResourceRef<ChallengeVersion[] | undefined> {
    return {
      value: this.versions,
      isLoading: this.loading,
      error: this.loadError,
      reload: () => {
        this.reloadCalls += 1;
      },
    } as unknown as HttpResourceRef<ChallengeVersion[] | undefined>;
  }
}

describe('ChallengeHistoryModalComponent', () => {
  let fixture: ComponentFixture<ChallengeHistoryModalComponent>;
  let serviceStub: ChallengesServiceStub;

  beforeEach(async () => {
    serviceStub = new ChallengesServiceStub();

    await TestBed.configureTestingModule({
      imports: [ChallengeHistoryModalComponent],
      providers: [{ provide: ChallengesService, useValue: serviceStub }],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengeHistoryModalComponent);
    fixture.componentRef.setInput('challenge', mockChallenge);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  it('resolves the latest version as current data', () => {
    const component = fixture.componentInstance;
    expect(component.latestVersion()?.versionNumber).toBe(2);
    expect(component.versions().length).toBe(2);
  });

  it('renders current detail and version list', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Test Challenge v2');
    expect(root.textContent).toContain('90%');
    expect(root.textContent).toContain('Vigente');
  });

  it('shows an error state with retry when the resource fails', () => {
    serviceStub.versions.set(undefined);
    serviceStub.loadError.set({ message: 'Network error' });
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.hasError()).toBe(true);

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Error al cargar historial');

    component.onRetry();
    expect(serviceStub.reloadCalls).toBeGreaterThan(0);
  });

  it('closes the modal and emits closed', () => {
    const component = fixture.componentInstance;
    let closedEmitted = false;
    component.closed.subscribe(() => {
      closedEmitted = true;
    });

    component.onClose();

    expect(component.open()).toBe(false);
    expect(closedEmitted).toBe(true);
  });
});
