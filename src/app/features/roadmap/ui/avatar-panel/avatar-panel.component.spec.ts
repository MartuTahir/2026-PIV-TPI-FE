// @vitest-environment jsdom
import '@angular/compiler';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { AvatarPanelComponent } from './avatar-panel.component';
import { MODULAR_CONFIG_KEY } from '../../engine/avatar-config';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

describe('AvatarPanel (guitar picker)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  async function create(): Promise<ComponentFixture<AvatarPanelComponent>> {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [AvatarPanelComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(AvatarPanelComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  function selectWithOption(html: HTMLElement, valueOption: string): HTMLSelectElement {
    const selects = [...html.querySelectorAll('select')];
    const found = selects.find(s => s.querySelector(`option[value="${valueOption}"]`));
    if (!found) throw new Error(`sin select con opción ${valueOption}`);
    return found;
  }

  function choose(select: HTMLSelectElement, value: string): void {
    select.value = value;
    select.dispatchEvent(new Event('change'));
  }

  it('choosing Guitar shows the GUITAR COLOR selector', async () => {
    const fixture = await create();
    const html = fixture.nativeElement as HTMLElement;
    expect(html.textContent).not.toContain('Color de guitarra');
    choose(selectWithOption(html, 'guitar'), 'guitar');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(html.textContent).toContain('Color de guitarra');
  });

  it('choosing Blue persists guitarColor B', async () => {
    const fixture = await create();
    const html = fixture.nativeElement as HTMLElement;
    choose(selectWithOption(html, 'guitar'), 'guitar');
    fixture.detectChanges();
    await fixture.whenStable();
    choose(selectWithOption(html, 'B'), 'B');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(
      (JSON.parse(localStorage.getItem(MODULAR_CONFIG_KEY)!) as { guitarColor: string })
        .guitarColor,
    ).toBe('B');
  });

  it('regression: the chosen guitar stays selected when the panel is reopened', async () => {
    const first = await create();
    const html1 = first.nativeElement as HTMLElement;
    choose(selectWithOption(html1, 'guitar'), 'guitar');
    first.detectChanges();
    await first.whenStable();
    first.destroy();

    const second = await create();
    const html2 = second.nativeElement as HTMLElement;
    const back = selectWithOption(html2, 'guitar');
    expect(back.value).toBe('guitar');
    expect(html2.textContent).toContain('Color de guitarra');
  });

  function saved(): Record<string, string> {
    return JSON.parse(localStorage.getItem(MODULAR_CONFIG_KEY) ?? '{}') as Record<string, string>;
  }

  function button(html: HTMLElement, label: string): HTMLElement {
    const found = [...html.querySelectorAll('generic-button')].find(b =>
      b.textContent?.includes(label),
    );
    if (!found) throw new Error(`sin botón ${label}`);
    return found as HTMLElement;
  }

  it('Restablecer goes back to the default character', async () => {
    const fixture = await create();
    const html = fixture.nativeElement as HTMLElement;
    const archetype = [...html.querySelectorAll('.field')]
      .find(f => f.textContent?.includes('Arquetipo'))
      ?.querySelector('select');
    choose(archetype!, 'Barbarian');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(saved()['characterClass']).toBe('Barbarian');
    button(html, 'Restablecer').click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(saved()['characterClass']).not.toBe('Barbarian');
  });

  it('Sorprendeme saves a config with options the editor offers', async () => {
    const fixture = await create();
    const html = fixture.nativeElement as HTMLElement;
    button(html, 'Sorprendeme').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const options = new Set(
      [...html.querySelectorAll('option')].map(o => o.getAttribute('value') ?? ''),
    );
    expect(options.has(saved()['characterClass'])).toBe(true);
    expect(options.has(saved()['pet'])).toBe(true);
  });

  it('shows the original hair and face colour as the black they paint, keeping the stored value', async () => {
    const fixture = await create();
    const html = fixture.nativeElement as HTMLElement;
    const dots = [...html.querySelectorAll<HTMLElement>('.extra .dot')];
    expect(dots.length).toBeGreaterThanOrEqual(2);
    // "Original" leaves the model texture untouched (it stores no tint) and that texture is black.
    expect(dots[0].style.background).toBe('rgb(30, 23, 38)');
    expect(dots[1].style.background).toBe('rgb(30, 23, 38)');

    const hair = selectWithOption(html, '#ffffff');
    choose(hair, '#1E1726');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(saved()['hairColor']).toBe('#1E1726');

    choose(hair, '#ffffff');
    fixture.detectChanges();
    await fixture.whenStable();
    // Back to "Original": the value that is saved is still the no-tint sentinel.
    expect(saved()['hairColor']).toBe('#ffffff');
  });

  it('canvas provides an accessible name and keyboard focusability', async () => {
    const fixture = await create();
    const html = fixture.nativeElement as HTMLElement;
    const canvas = html.querySelector<HTMLCanvasElement>('canvas.stage-canvas');
    expect(canvas).not.toBeNull();
    expect(canvas?.getAttribute('role')).toBe('img');
    expect(canvas?.getAttribute('tabindex')).toBe('0');
    expect(canvas?.getAttribute('aria-label')).toBe('Vista previa de tu personaje');
  });

  it('renders a fallback warning if WebGL context cannot be created', async () => {
    const fixture = await create();
    const html = fixture.nativeElement as HTMLElement;
    const comp = fixture.componentInstance as unknown as { webglAvailable: () => boolean };
    expect(comp.webglAvailable()).toBe(false);
    expect(html.textContent).toContain('La aceleración 3D no está disponible en este dispositivo.');
  });

  it('handles keyboard navigation with arrow keys without throwing', async () => {
    const fixture = await create();
    const html = fixture.nativeElement as HTMLElement;
    const canvas = html.querySelector<HTMLCanvasElement>('canvas.stage-canvas')!;
    expect(() => {
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    }).not.toThrow();
  });

  it('initializes camera oriented towards the character target point', async () => {
    const lookAtSpy = vi.spyOn(THREE.Object3D.prototype, 'lookAt');
    await create();
    expect(lookAtSpy).toHaveBeenCalledWith(expect.objectContaining({ x: -0.95, y: 1.15, z: 1.4 }));
    lookAtSpy.mockRestore();
  });
});
