import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it, vi } from 'vitest';

import {
  GenericButton,
  GenericInput,
  GenericOptionCards,
  GenericSectionCard,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { IconKey } from '../../data-access/roadmap/roadmap.models';
import {
  ChallengeBasicsCardComponent,
  type ChallengeBasicsType,
} from './challenge-basics-card.component';

@Component({
  imports: [ChallengeBasicsCardComponent],
  template: `
    <app-challenge-basics-card
      [headingLevel]="headingLevel()"
      [(title)]="title"
      [titleError]="titleError()"
      [(type)]="type"
      [typeError]="typeError()"
      [typeLocked]="typeLocked()"
      [(description)]="description"
      [descriptionError]="descriptionError()"
      [iconKey]="iconKey()"
      [iconLabel]="iconLabel()"
      [isDefaultIcon]="isDefaultIcon()"
      [disabled]="disabled()"
      (useExisting)="useExistingCount = useExistingCount + 1"
      (changeIcon)="changeIconCount = changeIconCount + 1"
    />
  `,
})
class TestHostComponent {
  readonly headingLevel = signal<2 | 3 | 4 | 5 | 6>(3);
  readonly title = signal('');
  readonly titleError = signal('');
  readonly type = signal<ChallengeBasicsType>('');
  readonly typeError = signal('');
  readonly typeLocked = signal(false);
  readonly description = signal('');
  readonly descriptionError = signal('');
  readonly iconKey = signal<IconKey>('generic_sword');
  readonly iconLabel = signal('Espada');
  readonly isDefaultIcon = signal(true);
  readonly disabled = signal(false);

  useExistingCount = 0;
  changeIconCount = 0;
}

describe('ChallengeBasicsCardComponent', () => {
  async function create(
    overrides: Partial<{
      headingLevel: 2 | 3 | 4 | 5 | 6;
      title: string;
      titleError: string;
      type: ChallengeBasicsType;
      typeError: string;
      typeLocked: boolean;
      description: string;
      descriptionError: string;
      iconKey: IconKey;
      iconLabel: string;
      isDefaultIcon: boolean;
      disabled: boolean;
    }> = {},
  ): Promise<{
    fixture: ComponentFixture<TestHostComponent>;
    host: HTMLElement;
    hostComponent: TestHostComponent;
    card: ChallengeBasicsCardComponent;
  }> {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestHostComponent);
    const hostComponent = fixture.componentInstance;

    if (overrides.headingLevel !== undefined)
      hostComponent.headingLevel.set(overrides.headingLevel);
    if (overrides.title !== undefined) hostComponent.title.set(overrides.title);
    if (overrides.titleError !== undefined) hostComponent.titleError.set(overrides.titleError);
    if (overrides.type !== undefined) hostComponent.type.set(overrides.type);
    if (overrides.typeError !== undefined) hostComponent.typeError.set(overrides.typeError);
    if (overrides.typeLocked !== undefined) hostComponent.typeLocked.set(overrides.typeLocked);
    if (overrides.description !== undefined) hostComponent.description.set(overrides.description);
    if (overrides.descriptionError !== undefined) {
      hostComponent.descriptionError.set(overrides.descriptionError);
    }
    if (overrides.iconKey !== undefined) hostComponent.iconKey.set(overrides.iconKey);
    if (overrides.iconLabel !== undefined) hostComponent.iconLabel.set(overrides.iconLabel);
    if (overrides.isDefaultIcon !== undefined) {
      hostComponent.isDefaultIcon.set(overrides.isDefaultIcon);
    }
    if (overrides.disabled !== undefined) hostComponent.disabled.set(overrides.disabled);

    fixture.detectChanges();

    const card = fixture.debugElement.query(By.directive(ChallengeBasicsCardComponent))
      .componentInstance as ChallengeBasicsCardComponent;

    return {
      fixture,
      host: fixture.nativeElement as HTMLElement,
      hostComponent,
      card,
    };
  }

  it('renders the five blocks with their translated texts and heading level', async () => {
    const { fixture, host, hostComponent } = await create({ headingLevel: 2 });

    const sectionCard = fixture.debugElement.query(By.directive(GenericSectionCard))
      .componentInstance as GenericSectionCard;
    expect(sectionCard.headingLevel()).toBe(2);
    expect(host.querySelector('h2')?.textContent?.trim()).toBe('¿Qué desafío vas a crear?');
    expect(host.textContent).toContain('Usar uno existente');

    // Title block
    const titleLabel = host.querySelector('label[for*="generic-input"]');
    expect(titleLabel?.textContent).toContain('Título');
    expect(titleLabel?.querySelector('.tpi-sr-only')?.textContent?.trim()).toBe('obligatorio');
    const titleInput = host.querySelector<HTMLInputElement>('generic-input input');
    expect(titleInput?.placeholder).toBe('Ej.: Consultas con JOIN');

    // Type block
    expect(host.textContent).toContain('Tipo');
    expect(host.textContent).toContain('Teórico');
    expect(host.textContent).toContain(
      'Preguntas. Las cerradas se corrigen solas; las abiertas las corregís vos o la IA.',
    );
    expect(host.textContent).toContain('Práctico');
    expect(host.textContent).toContain(
      'El alumno escribe código. Lo corrigen las pruebas que definas.',
    );

    // Description block
    const descLabel = host.querySelector('label[for*="generic-textarea"]');
    expect(descLabel?.textContent).toContain('Consigna');
    expect(descLabel?.textContent).toContain('opcional');
    const textarea = host.querySelector<HTMLTextAreaElement>('generic-textarea textarea');
    expect(textarea?.placeholder).toBe(
      'Escribí qué tiene que hacer el alumno. Podés usar negrita, listas y enlaces.',
    );

    // Icon block (default vs custom)
    expect(host.textContent).toContain('Ícono');
    expect(host.textContent).toContain('Espada · por defecto');
    expect(host.textContent).toContain('Cambiar ícono');
    expect(host.querySelector('app-icon-3d')).not.toBeNull();

    hostComponent.isDefaultIcon.set(false);
    hostComponent.iconLabel.set('Estrella');
    fixture.detectChanges();
    expect(host.textContent).toContain('Estrella');
    expect(host.textContent).not.toContain('por defecto');
  });

  it('supports two-way binding for title, type, and description', async () => {
    const { fixture, host, hostComponent } = await create();

    // Title two-way binding
    const inputEl = host.querySelector<HTMLInputElement>('generic-input input')!;
    inputEl.value = 'Consultas SQL';
    inputEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(hostComponent.title()).toBe('Consultas SQL');

    hostComponent.title.set('Subconsultas');
    fixture.detectChanges();
    expect(inputEl.value).toBe('Subconsultas');

    // Type two-way binding
    const practicalRadio = host.querySelector<HTMLInputElement>(
      'generic-option-cards input[value="PRACTICAL"]',
    )!;
    practicalRadio.click();
    fixture.detectChanges();
    expect(hostComponent.type()).toBe('PRACTICAL');

    hostComponent.type.set('THEORETICAL');
    fixture.detectChanges();
    const theoreticalRadio = host.querySelector<HTMLInputElement>(
      'generic-option-cards input[value="THEORETICAL"]',
    )!;
    expect(theoreticalRadio.checked).toBe(true);

    // Description two-way binding
    const textareaEl = host.querySelector<HTMLTextAreaElement>('generic-textarea textarea')!;
    textareaEl.value = '<p>Escribí una consulta.</p>';
    textareaEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(hostComponent.description()).toBe('<p>Escribí una consulta.</p>');

    hostComponent.description.set('<p>Nueva consigna</p>');
    fixture.detectChanges();
    expect(textareaEl.value).toBe('<p>Nueva consigna</p>');
  });

  it('renders error messages with role and aria-describedby wiring', async () => {
    const { fixture, host, hostComponent } = await create();

    hostComponent.titleError.set('Poné un título para el desafío.');
    hostComponent.typeError.set('Elegí si es teórico o práctico.');
    hostComponent.descriptionError.set('La consigna es inválida.');
    fixture.detectChanges();

    // Title error wired to input via aria-describedby and aria-invalid
    const titleInputEl = host.querySelector<HTMLInputElement>('generic-input input')!;
    const titleErrorId = titleInputEl.getAttribute('aria-describedby') ?? '';
    expect(titleErrorId).not.toBe('');
    expect(titleInputEl.getAttribute('aria-invalid')).toBe('true');
    const titleErrorEl = host.querySelector<HTMLElement>(`#${titleErrorId.split(' ')[0]}`);
    expect(titleErrorEl?.textContent?.trim()).toBe('Poné un título para el desafío.');
    expect(titleErrorEl?.closest('[aria-live="polite"]')).not.toBeNull();

    // Type error wired via role="alert" and group aria-describedby
    const typeErrorEl = host.querySelector<HTMLElement>('[role="alert"]');
    expect(typeErrorEl?.textContent?.trim()).toBe('Elegí si es teórico o práctico.');
    const typeGroup = typeErrorEl?.closest('[role="group"]');
    expect(typeGroup?.getAttribute('aria-describedby')).toBe(typeErrorEl?.id);

    // Description error wired to textarea via aria-describedby and aria-invalid
    const textareaEl = host.querySelector<HTMLTextAreaElement>('generic-textarea textarea')!;
    const descErrorId = textareaEl.getAttribute('aria-describedby') ?? '';
    expect(descErrorId).not.toBe('');
    expect(textareaEl.getAttribute('aria-invalid')).toBe('true');
    const descErrorEl = host.querySelector<HTMLElement>(`#${descErrorId.split(' ')[0]}`);
    expect(descErrorEl?.textContent?.trim()).toBe('La consigna es inválida.');
    expect(descErrorEl?.closest('[aria-live="polite"]')).not.toBeNull();
  });

  it('emits useExisting and changeIcon events', async () => {
    const { fixture, host, hostComponent } = await create();

    const buttons = fixture.debugElement.queryAll(By.directive(GenericButton));
    expect(buttons.length).toBe(2);

    (buttons[0].nativeElement as HTMLElement).querySelector('button')?.click();
    expect(hostComponent.useExistingCount).toBe(1);

    (buttons[1].nativeElement as HTMLElement).querySelector('button')?.click();
    expect(hostComponent.changeIconCount).toBe(1);
    expect(host.querySelectorAll('generic-button').length).toBe(2);
  });

  it('disables type options when typeLocked is true and disables all controls when disabled is true', async () => {
    const { fixture, host, hostComponent } = await create({
      type: 'THEORETICAL',
      typeLocked: true,
    });

    const optionCards = fixture.debugElement.query(By.directive(GenericOptionCards))
      .componentInstance as GenericOptionCards;
    expect(optionCards.disabled()).toBe(true);

    const radios = Array.from(
      host.querySelectorAll<HTMLInputElement>('generic-option-cards input[type="radio"]'),
    );
    expect(radios.length).toBe(2);
    expect(radios.every(radio => radio.getAttribute('aria-disabled') === 'true')).toBe(true);

    // Clicking locked option does not change type
    radios[1].click();
    fixture.detectChanges();
    expect(hostComponent.type()).toBe('THEORETICAL');

    // Other controls stay enabled when only typeLocked is true
    const inputInstance = fixture.debugElement.query(By.directive(GenericInput))
      .componentInstance as GenericInput;
    const textareaInstance = fixture.debugElement.query(By.directive(GenericTextarea))
      .componentInstance as GenericTextarea;
    expect(inputInstance.disabled()).toBe(false);
    expect(textareaInstance.disabled()).toBe(false);

    // When disabled is true, every control is disabled
    hostComponent.typeLocked.set(false);
    hostComponent.disabled.set(true);
    fixture.detectChanges();

    const buttons = fixture.debugElement.queryAll(By.directive(GenericButton));
    expect((buttons[0].componentInstance as GenericButton).disabled()).toBe(true);
    expect((buttons[1].componentInstance as GenericButton).disabled()).toBe(true);
    expect(inputInstance.disabled()).toBe(true);
    expect(optionCards.disabled()).toBe(true);
    expect(textareaInstance.disabled()).toBe(true);
  });

  it('focusFirstInvalid focuses title input when titleError is set, else first option card when typeError is set', async () => {
    const { fixture, host, hostComponent, card } = await create();
    document.body.appendChild(host);
    try {
      const titleInputEl = host.querySelector<HTMLInputElement>('generic-input input')!;
      const firstTypeRadioEl = host.querySelector<HTMLInputElement>(
        'generic-option-cards input[type="radio"]',
      )!;

      // Both errors present -> title takes priority
      hostComponent.titleError.set('Poné un título para el desafío.');
      hostComponent.typeError.set('Elegí si es teórico o práctico.');
      fixture.detectChanges();

      card.focusFirstInvalid();
      expect(document.activeElement).toBe(titleInputEl);

      // Only type error -> focuses first option card radio
      hostComponent.titleError.set('');
      fixture.detectChanges();

      card.focusFirstInvalid();
      expect(document.activeElement).toBe(firstTypeRadioEl);

      // No errors -> does not move focus away
      const spyTitle = vi.spyOn(titleInputEl, 'focus');
      const spyRadio = vi.spyOn(firstTypeRadioEl, 'focus');
      hostComponent.typeError.set('');
      fixture.detectChanges();

      card.focusFirstInvalid();
      expect(spyTitle).not.toHaveBeenCalled();
      expect(spyRadio).not.toHaveBeenCalled();
    } finally {
      host.remove();
    }
  });
});
