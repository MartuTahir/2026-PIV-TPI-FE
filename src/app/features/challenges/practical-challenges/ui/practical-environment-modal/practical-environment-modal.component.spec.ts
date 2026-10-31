import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { PracticalEnvironmentService } from '../../data-access/practical-environment.service';
import { PracticalEnvironmentModalComponent } from './practical-environment-modal.component';

describe('PracticalEnvironmentModalComponent', () => {
  const pinnedImage = `ghcr.io/2026-p4-be/tpi-desktop@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef`;

  let fixture: ComponentFixture<PracticalEnvironmentModalComponent>;
  let value: ReturnType<typeof signal<{ imageRef: string | null } | undefined>>;
  let error: ReturnType<typeof signal<unknown>>;
  let stub: Record<string, unknown>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const render = (): void => {
    fixture = TestBed.createComponent(PracticalEnvironmentModalComponent);
    fixture.detectChanges();
  };

  beforeEach(() => {
    value = signal<{ imageRef: string | null } | undefined>({ imageRef: pinnedImage });
    error = signal<unknown>(undefined);
    stub = {
      environment: {
        value,
        hasValue: () => value() !== undefined,
        isLoading: signal(false),
        error,
        reload: vi.fn<() => void>(),
      },
      reload: vi.fn<() => void>(),
    };
    TestBed.configureTestingModule({
      imports: [PracticalEnvironmentModalComponent],
      providers: [provideSpanishI18n(), { provide: PracticalEnvironmentService, useValue: stub }],
    });
  });

  it('offers the docker pull of the pinned image, with its version and the Docker prerequisite', () => {
    render();

    expect(host().textContent).toContain('docker pull');
    expect(host().textContent).toContain(pinnedImage);
    expect(host().textContent).toContain('Docker Desktop');
    expect(host().textContent).toContain('sha256:0123456789ab…');
    expect(host().querySelector('generic-code-block')).not.toBeNull();
  });

  it('explains each system with its own prerequisites', () => {
    render();

    const macos = Array.from(host().querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
      tab => tab.textContent?.trim() === 'macOS',
    );
    macos?.click();
    fixture.detectChanges();

    expect(host().textContent).toContain('Apple Silicon');
    expect(host().textContent).toContain('docker pull');
    expect(host().textContent).toContain(pinnedImage);
  });

  it('says the image is not published yet and offers no command', () => {
    value.set({ imageRef: null });
    render();

    expect(host().textContent).toContain('todavía no está publicada');
    expect(host().textContent).not.toContain('docker pull');
  });

  it('shows a skeleton while the environment is being read', () => {
    value.set(undefined);
    render();

    expect(host().querySelector('generic-skeleton')).not.toBeNull();
    expect(host().textContent).not.toContain('docker pull');
  });

  it('does not offer a command for an image that is already on this computer', () => {
    value.set({ imageRef: `sha256:${'0123456789abcdef'.repeat(4)}` });
    render();

    expect(host().textContent).toContain('ya está en esta computadora');
    expect(host().textContent).not.toContain('docker pull');
  });

  it('reads an environment the service does not expose yet as "not published"', () => {
    value.set(undefined);
    error.set(new HttpErrorResponse({ status: 404 }));
    render();

    expect(host().textContent).toContain('todavía no está publicada');
    expect(host().textContent).not.toContain('No pudimos leer el entorno');
  });

  it('explains a failed read and retries it', () => {
    value.set(undefined);
    error.set(new HttpErrorResponse({ status: 503 }));
    render();

    expect(host().textContent).toContain('No pudimos leer el entorno');
    host().querySelector<HTMLButtonElement>('generic-button button')?.click();

    expect(stub['reload'] as ReturnType<typeof vi.fn>).toHaveBeenCalled();
  });
});
