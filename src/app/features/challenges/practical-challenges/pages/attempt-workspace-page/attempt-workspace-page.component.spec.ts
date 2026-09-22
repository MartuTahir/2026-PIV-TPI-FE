import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { PracticalChallengesService } from '../../data-access/practical-challenges.service';
import { ViewportService } from '../../data-access/viewport.service';
import { AttemptWorkspacePageComponent } from './attempt-workspace-page.component';

describe('AttemptWorkspacePageComponent', () => {
  const serviceStub = {
    attempt: {
      isLoading: (): boolean => false,
      error: (): undefined => undefined,
      hasValue: (): boolean => false,
      value: (): undefined => undefined,
      reload: (): void => undefined,
    },
    challenge: {
      isLoading: (): boolean => false,
      error: (): undefined => undefined,
      hasValue: (): boolean => false,
      value: (): undefined => undefined,
      reload: (): void => undefined,
    },
    select: vi.fn(),
    reload: vi.fn(),
    ensureContext: vi.fn((): { subscribe: () => void } => ({
      subscribe: (): void => undefined,
    })),
  };

  const isDesktop = signal(true);
  let fixture: ComponentFixture<AttemptWorkspacePageComponent>;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    vi.clearAllMocks();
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

    expect(nativeText()).toContain('Aviso de apertura inválido');
  });

  it('shows the desktop-only notice on mobile and never the workspace', () => {
    isDesktop.set(false);
    fixture.componentRef.setInput('intentoId', 'intento-1');
    fixture.componentRef.setInput('desafioId', 'desafio-1');
    fixture.componentRef.setInput('alumnoId', 'alumno-1');
    fixture.detectChanges();

    const content = nativeText();
    expect(content).toContain('computadora');
    expect(content).not.toContain('Espacio de resolución');
  });

  it('does not consult the backend on mobile even with well-formed identifiers', () => {
    isDesktop.set(false);
    fixture.componentRef.setInput('intentoId', 'intento-1');
    fixture.componentRef.setInput('desafioId', 'desafio-1');
    fixture.componentRef.setInput('alumnoId', 'alumno-1');
    fixture.detectChanges();

    expect(serviceStub.select).not.toHaveBeenCalled();
    expect(serviceStub.ensureContext).not.toHaveBeenCalled();
  });

  it('requests the attempt context on desktop with well-formed identifiers', () => {
    fixture.componentRef.setInput('intentoId', 'intento-1');
    fixture.componentRef.setInput('desafioId', 'desafio-1');
    fixture.componentRef.setInput('alumnoId', 'alumno-1');
    fixture.detectChanges();

    expect(serviceStub.select).toHaveBeenCalledWith({
      intentoId: 'intento-1',
      desafioId: 'desafio-1',
      alumnoId: 'alumno-1',
    });
    expect(serviceStub.ensureContext).not.toHaveBeenCalled();
  });
});
