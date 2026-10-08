import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { meWithRole } from '../../../../../../testing/me-with-role.testing';
import { TokenStoreService } from '../../../../../../core/services/token-store.service';

import { EvidenceEntryLinkComponent } from './evidence-entry-link.component';

/**
 * The teacher entry point of DSH-001: only a caller with `viewAttemptEvidence`
 * sees the link. Hiding it is UX, not authorization — the backend enforces
 * TML-021 — but a student must never be offered an entry that would 403.
 */
describe('EvidenceEntryLinkComponent', () => {
  let fixture: ComponentFixture<EvidenceEntryLinkComponent>;

  const configure = (role: 'PROFESSOR' | 'STUDENT'): void => {
    TestBed.configureTestingModule({
      imports: [EvidenceEntryLinkComponent],
      providers: [provideRouter([])],
    });
    TestBed.inject(TokenStoreService).setFromMe(meWithRole(role));
    fixture = TestBed.createComponent(EvidenceEntryLinkComponent);
    fixture.componentRef.setInput('intentoId', 'intento-1');
    fixture.detectChanges();
  };

  afterEach(() => TestBed.resetTestingModule());

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('shows the link to a professor', () => {
    configure('PROFESSOR');

    expect(text()).toContain('Ver evidencia');
  });

  it('never shows the link to a student', () => {
    configure('STUDENT');

    expect(text()).not.toContain('Ver evidencia');
  });

  it('links to the evidence route of the attempt', () => {
    configure('PROFESSOR');

    const anchor = (fixture.nativeElement as HTMLElement).querySelector('a');
    expect(anchor?.getAttribute('href')).toBe('/challenges/practical/attempts/intento-1/evidence');
  });
});
