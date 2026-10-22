import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { AvatarModularConfig, MODULAR_CONFIG_KEY } from '../../engine/avatar-config';
import { AvatarEditorPageComponent } from './avatar-editor-page.component';

@Component({
  selector: 'app-routed-stub',
  standalone: true,
  imports: [],
  template: `
    stub
  `,
})
class RoutedStubComponent {}

describe('AvatarEditorPage (3D)', () => {
  let fixture: ComponentFixture<AvatarEditorPageComponent>;
  let el: HTMLElement;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [AvatarEditorPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([{ path: 'courses', component: RoutedStubComponent }]),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AvatarEditorPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.resolve();
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  });

  const selectByLabel = (label: string): HTMLSelectElement | undefined =>
    [...el.querySelectorAll('.field')]
      .find(f => f.textContent?.includes(label))
      ?.querySelector('select') ?? undefined;

  it('renders the modular 3D editor with controls and the live preview', () => {
    expect(el.textContent).toContain('Arquetipo');
    expect(el.textContent).toContain('Se guarda solo al cambiar');
  });

  it('applies an archetype and saves it to the modular config', () => {
    const archetype = selectByLabel('Arquetipo');
    expect(archetype, 'select de Arquetipo').toBeTruthy();
    archetype!.value = 'Barbarian';
    archetype!.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const saved = JSON.parse(
      localStorage.getItem(MODULAR_CONFIG_KEY) ?? '{}',
    ) as AvatarModularConfig;
    expect(saved.characterClass).toBe('Barbarian');
  });
});
