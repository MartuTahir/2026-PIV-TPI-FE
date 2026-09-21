import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PracticalChallengesService } from '../../data-access/practical-challenges.service';
import { ViewportService } from '../../data-access/viewport.service';
import { AttemptWorkspacePageComponent } from './attempt-workspace-page.component';

describe('AttemptWorkspacePageComponent', () => {
  const serviceStub = {
    attempt: {
      isLoading: () => false,
      error: () => undefined,
      hasValue: () => false,
      value: () => undefined,
      reload: () => undefined,
    },
    challenge: {
      isLoading: () => false,
      error: () => undefined,
      hasValue: () => false,
      value: () => undefined,
      reload: () => undefined,
    },
    select: () => undefined,
    reload: () => undefined,
  };

  const isDesktop = signal(true);
  let fixture: ComponentFixture<AttemptWorkspacePageComponent>;

  beforeEach(() => {
    isDesktop.set(true);
    TestBed.configureTestingModule({
      imports: [AttemptWorkspacePageComponent],
      providers: [
        { provide: PracticalChallengesService, useValue: serviceStub },
        { provide: ViewportService, useValue: { isDesktop } },
      ],
    });
    fixture = TestBed.createComponent(AttemptWorkspacePageComponent);
  });

  it('reports an invalid notice when the identifiers are missing', () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Aviso de apertura inválido');
  });

  it('shows the desktop-only notice on mobile and never the workspace', () => {
    isDesktop.set(false);
    fixture.componentRef.setInput('intentoId', 'intento-1');
    fixture.componentRef.setInput('desafioId', 'desafio-1');
    fixture.componentRef.setInput('alumnoId', 'alumno-1');
    fixture.detectChanges();

    const content = fixture.nativeElement.textContent;
    expect(content).toContain('computadora');
    expect(content).not.toContain('Espacio de resolución');
  });
});
