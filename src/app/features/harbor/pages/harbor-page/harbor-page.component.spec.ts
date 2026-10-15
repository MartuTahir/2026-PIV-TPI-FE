import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter, RouterLink } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericCallout } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AtmosphereMode, Harbor3dService } from '../../data-access/harbor-3d.service';
import { HarborPageComponent } from './harbor-page.component';

interface Harbor3dMock {
  init: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  setAtmosphere: ReturnType<typeof vi.fn>;
}

function harbor3dMock(shouldFail = false): Harbor3dMock {
  return {
    init: shouldFail
      ? vi.fn().mockRejectedValue(new Error('WebGL not supported'))
      : vi.fn().mockResolvedValue(undefined),
    destroy: vi.fn(),
    setAtmosphere: vi.fn(),
  };
}

describe('HarborPageComponent', () => {
  let fixture: ComponentFixture<HarborPageComponent>;
  let harbor3d: Harbor3dMock;
  let root: HTMLElement;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  async function setup(shouldFail = false): Promise<void> {
    harbor3d = harbor3dMock(shouldFail);
    await TestBed.configureTestingModule({
      imports: [HarborPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: Harbor3dService, useValue: harbor3d },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: (): string => 'cohort-1' },
              queryParamMap: { get: (): null => null },
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(HarborPageComponent);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.resolve();
    fixture.detectChanges();
    root = fixture.nativeElement as HTMLElement;
  }

  it('announces the harbor title to assistive tech', async () => {
    await setup();
    expect(root.querySelector('.harbor')?.getAttribute('aria-label')).toContain(
      'Muelle del archipiélago',
    );
  });

  it('renders the sky and scene canvases with accessible role and label', async () => {
    await setup();
    expect(root.querySelector('canvas.harbor-sky')).not.toBeNull();
    const scene = root.querySelector('canvas.harbor-scene');
    expect(scene).not.toBeNull();
    expect(scene?.getAttribute('role')).toBe('img');
    expect(scene?.getAttribute('aria-label')).toBe('Escenario 3D interactivo del muelle');
  });

  it('boots the 3D dock, hides spinner, and applies the time of day', async () => {
    await setup();
    expect(harbor3d.init).toHaveBeenCalledOnce();
    const [scene, , sky] = harbor3d.init.mock.calls[0] as unknown[];
    expect(scene).toBe(root.querySelector('canvas.harbor-scene'));
    expect(sky).toBe(root.querySelector('canvas.harbor-sky'));
    expect(harbor3d.setAtmosphere).toHaveBeenCalledWith(fixture.componentInstance.dayMoment());
    expect(fixture.componentInstance.loading3d()).toBe(false);
  });

  it('switches the atmosphere from the GenericSegmented control', async () => {
    await setup();
    const buttons = root.querySelectorAll<HTMLButtonElement>('generic-segmented button');
    expect(buttons.length).toBe(3);

    const initial = fixture.componentInstance.dayMoment();
    const target: AtmosphereMode = initial === 'night' ? 'day' : 'night';
    const targetIndex = target === 'day' ? 0 : 2;

    buttons[targetIndex].click();
    fixture.detectChanges();

    expect(fixture.componentInstance.dayMoment()).toBe(target);
    expect(harbor3d.setAtmosphere).toHaveBeenCalledWith(target);
    expect(localStorage.getItem('harbor_tod_preference')).toBe(target);
  });

  it('links back to the course detail', async () => {
    await setup();
    expect(root.querySelector('generic-button')?.textContent).toContain('Volver al curso');

    const routerLink = fixture.debugElement
      .query(By.directive(RouterLink))
      ?.injector.get(RouterLink);
    expect(routerLink?.urlTree?.toString()).toBe('/courses/cohort-1');
  });

  it('destroys the 3D dock with the component', async () => {
    await setup();
    fixture.destroy();
    expect(harbor3d.destroy).toHaveBeenCalledOnce();
  });

  it('renders an error callout and provides retry when WebGL init fails', async () => {
    await setup(true);
    fixture.detectChanges();

    expect(fixture.componentInstance.error3d()).not.toBeNull();
    const callout = fixture.debugElement.query(By.directive(GenericCallout));
    expect(callout).toBeDefined();
    expect(root.textContent).toContain('No pudimos iniciar el muelle 3D');

    // Test retry
    harbor3d.init.mockResolvedValueOnce(undefined);
    const retryBtn = root.querySelector<HTMLButtonElement>('generic-callout button');
    retryBtn?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.resolve();
    fixture.detectChanges();

    expect(fixture.componentInstance.error3d()).toBeNull();
  });
});
