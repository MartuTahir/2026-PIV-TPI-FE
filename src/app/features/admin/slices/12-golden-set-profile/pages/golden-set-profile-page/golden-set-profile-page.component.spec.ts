import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { CalibrationProfileService } from '../../data-access/calibration-profile.service';
import { GoldenSetProfilePageComponent } from './golden-set-profile-page.component';

interface ResourceState {
  value?: unknown;
  isLoading?: boolean;
  error?: unknown;
}

interface FakeResource {
  value: () => unknown;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  reloadCalls: number;
}

function stubResource(state: ResourceState): FakeResource {
  const fake: FakeResource = {
    value: () => state.value,
    isLoading: () => state.isLoading ?? false,
    error: () => state.error,
    reload: () => {
      fake.reloadCalls++;
      return true;
    },
    reloadCalls: 0,
  };
  return fake;
}

const PROFILE = {
  goldenSetVersionId: '9b1e2c3a-0000-4000-8000-000000000020',
  rubricVersionId: '9b1e2c3a-0000-4000-8000-000000000010',
  configuredAt: '2026-10-04T12:00:00Z',
  extra: { kept: true },
};

interface SetupResult {
  fixture: ComponentFixture<GoldenSetProfilePageComponent>;
  profileResource: FakeResource;
}

function setup(state: ResourceState = { value: PROFILE }): SetupResult {
  const profileResource = stubResource(state);

  TestBed.configureTestingModule({
    imports: [GoldenSetProfilePageComponent],
    providers: [
      provideRouter([]),
      {
        provide: CalibrationProfileService,
        useValue: {
          profileResource: (): HttpResourceRef<unknown> =>
            profileResource as unknown as HttpResourceRef<unknown>,
        },
      },
    ],
  });

  const fixture = TestBed.createComponent(GoldenSetProfilePageComponent);
  fixture.detectChanges();
  return { fixture, profileResource };
}

function host(fixture: ComponentFixture<GoldenSetProfilePageComponent>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function retryButton(
  fixture: ComponentFixture<GoldenSetProfilePageComponent>,
): HTMLButtonElement | undefined {
  return Array.from(host(fixture).querySelectorAll('button')).find(button =>
    button.textContent?.includes('Reintentar'),
  );
}

describe('GoldenSetProfilePageComponent', () => {
  it('lists the profile as definitions: the golden set and the rubric first, then the rest', () => {
    const { fixture } = setup();

    const terms = Array.from(host(fixture).querySelectorAll('dt')).map(dt =>
      dt.textContent?.trim(),
    );
    const details = Array.from(host(fixture).querySelectorAll('dd')).map(dd =>
      dd.textContent?.trim(),
    );

    expect(terms).toEqual([
      'Versión del golden set',
      'Versión de la rúbrica',
      'configuredAt',
      'extra.kept',
    ]);
    expect(details).toEqual([
      '9b1e2c3a-0000-4000-8000-000000000020',
      '9b1e2c3a-0000-4000-8000-000000000010',
      '2026-10-04T12:00:00Z',
      'true',
    ]);
  });

  it('shows a spinner and no profile while it loads', () => {
    const { fixture } = setup({ isLoading: true });

    expect(host(fixture).querySelector('generic-spinner')).not.toBeNull();
    expect(host(fixture).querySelector('dl')).toBeNull();
  });

  it('says there is no profile yet when T07 has none (204)', () => {
    const { fixture } = setup({ value: undefined });

    expect(host(fixture).textContent).toContain('Sin perfil de calibración');
    expect(host(fixture).querySelector('dl')).toBeNull();
    expect(host(fixture).querySelector('generic-callout')).toBeNull();
  });

  it('also says there is no profile for an object with no fields', () => {
    const { fixture } = setup({ value: {} });

    expect(host(fixture).textContent).toContain('Sin perfil de calibración');
  });

  it('tells the ADMIN that T07 is unavailable (503) and offers a retry', () => {
    const { fixture, profileResource } = setup({
      error: new HttpErrorResponse({ status: 503 }),
    });

    expect(host(fixture).textContent).toContain(
      'El servicio de evaluación (T07) no está disponible',
    );
    expect(host(fixture).querySelector('dl')).toBeNull();
    retryButton(fixture)!.click();
    expect(profileResource.reloadCalls).toBe(1);
  });

  it('tells the ADMIN that T07 rejected the Backoffice credentials (502)', () => {
    const { fixture } = setup({ error: new HttpErrorResponse({ status: 502 }) });

    expect(host(fixture).textContent).toContain('T07 rechazó las credenciales del Backoffice');
  });

  it('shows the message of the ErrorApi for any other failure', () => {
    const { fixture } = setup({
      error: new HttpErrorResponse({
        status: 500,
        error: { message: 'Algo falló en el servidor' },
      }),
    });

    expect(host(fixture).textContent).toContain('Algo falló en el servidor');
  });

  it('falls back to the status when the failure carries no message', () => {
    const { fixture } = setup({ error: new HttpErrorResponse({ status: 500 }) });

    expect(host(fixture).textContent).toContain('La solicitud falló (500).');
  });

  it('links to the calibration runs', () => {
    const { fixture } = setup();

    const link = host(fixture).querySelector('a[href="/admin/llm/golden-set/runs"]');

    expect(link).not.toBeNull();
  });
});
