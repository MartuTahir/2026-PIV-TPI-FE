import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { ReviewChallengeAuthoringService } from '../../data-access/review-challenge-authoring.service';
import { ReviewAuthoringWorkbenchComponent } from './review-authoring-workbench.component';

const localStorageMock = {
  getItem: vi.fn(() => null),
  setItem: vi.fn(),
  removeItem: vi.fn(),
};

beforeEach(() => {
  Object.defineProperty(window, 'localStorage', { value: localStorageMock, writable: true });
});

function resourceOf<T>(value: T | undefined): unknown {
  return {
    hasValue: () => value !== undefined,
    value: () => value,
    isLoading: () => false,
    error: () => undefined,
    reload: vi.fn(),
  };
}

describe('ReviewAuthoringWorkbenchComponent', () => {
  let fixture: ComponentFixture<ReviewAuthoringWorkbenchComponent>;
  let component: ReviewAuthoringWorkbenchComponent;
  let service: {
    getAuthoring: ReturnType<typeof vi.fn>;
    contentStatus: ReturnType<typeof vi.fn>;
    saveDraft: ReturnType<typeof vi.fn>;
    preview: ReturnType<typeof vi.fn>;
    markReady: ReturnType<typeof vi.fn>;
    anchorPreview: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    localStorageMock.getItem.mockReturnValue(null);
    service = {
      getAuthoring: vi.fn(() => resourceOf(undefined)),
      contentStatus: vi.fn(() => resourceOf(undefined)),
      saveDraft: vi.fn(() =>
        of({ status: 'DRAFT', lockVersion: 4, versionNumber: 1, language: 'JAVA' }),
      ),
      preview: vi.fn(() => of({ files: [], warnings: [], diffHash: 'd' })),
      markReady: vi.fn(() =>
        of({ status: 'READY', lockVersion: 5, versionNumber: 1, language: 'JAVA' }),
      ),
      anchorPreview: vi.fn(() =>
        of({ diffHash: 'd', fingerprint: 'f', valid: true, problems: [] }),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [ReviewAuthoringWorkbenchComponent],
      providers: [
        provideFakeI18n(),
        { provide: ReviewChallengeAuthoringService, useValue: service },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReviewAuthoringWorkbenchComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.detectChanges();
  });

  it('receives the challenge id via input', () => {
    expect(component.challengeId()).toBe('challenge-1');
  });

  it('loads the example into the form', () => {
    component.loadExample();
    expect(component.title()).toBe('Revisión de código: descuentos');
    expect(component.prTitle()).toBe('Aplicar descuentos a los totales');
    expect(component.files()).toHaveLength(3);
    expect(component.findings()).toHaveLength(2);
  });
});
