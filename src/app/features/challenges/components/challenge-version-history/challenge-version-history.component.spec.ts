import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ChallengeVersion } from '../../types/challenge-response';
import { ChallengeVersionHistoryComponent } from './challenge-version-history.component';

const mockVersions: ChallengeVersion[] = [
  {
    id: 'version-2',
    versionNumber: 2,
    title: 'Desafío v2',
    description: 'Segunda versión',
    difficulty: 'ADVANCED',
    mandatory: false,
    retries: 1,
    approvalThreshold: 90,
    changedFields: ['APPROVAL_THRESHOLD', 'TITLE'],
    createdBy: 'author-123456789',
    createdAt: '2026-09-28T00:00:00Z',
  },
  {
    id: 'version-1',
    versionNumber: 1,
    title: 'Desafío v1',
    description: 'Primera versión',
    difficulty: 'MEDIUM',
    mandatory: true,
    retries: 2,
    approvalThreshold: 70,
    changedFields: [],
    createdBy: 'author-1',
    createdAt: '2026-09-27T00:00:00Z',
  },
];

describe('ChallengeVersionHistoryComponent', () => {
  let fixture: ComponentFixture<ChallengeVersionHistoryComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeVersionHistoryComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengeVersionHistoryComponent);
    fixture.componentRef.setInput('versions', mockVersions);
    fixture.detectChanges();
  });

  it('sorts versions desc and expands the current one by default', () => {
    const component = fixture.componentInstance;
    expect(component.sortedVersions()[0].versionNumber).toBe(2);
    expect(component.isExpanded('version-2')).toBe(true);
    expect(component.isExpanded('version-1')).toBe(false);
  });

  it('renders author, threshold and changed field labels as a list', () => {
    const root = fixture.nativeElement as HTMLElement;
    const items = root.querySelectorAll('.version-item');
    expect(items.length).toBe(2);
    expect(root.textContent).toContain('90%');
    expect(root.textContent).toContain('Umbral');
    expect(root.textContent).toContain('Versión inicial');
  });

  it('toggles expanded rows on demand', () => {
    const component = fixture.componentInstance;
    component.toggle('version-1');
    expect(component.isExpanded('version-1')).toBe(true);
    component.toggle('version-1');
    expect(component.isExpanded('version-1')).toBe(false);
  });

  it('maps the seven backend enum keys to Spanish labels', () => {
    const component = fixture.componentInstance;
    expect(component.fieldLabel('TITLE')).toBe('Título');
    expect(component.fieldLabel('DESCRIPTION')).toBe('Descripción');
    expect(component.fieldLabel('DIFFICULTY')).toBe('Dificultad');
    expect(component.fieldLabel('MANDATORY')).toBe('Obligatoriedad');
    expect(component.fieldLabel('RETRIES')).toBe('Reintentos');
    expect(component.fieldLabel('APPROVAL_THRESHOLD')).toBe('Umbral');
    expect(component.fieldLabel('CONTENT_REFERENCE')).toBe('Contenido');
    expect(component.fieldLabel('UNKNOWN_ENUM')).toBe('UNKNOWN_ENUM');
  });
});
