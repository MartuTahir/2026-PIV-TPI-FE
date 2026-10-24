import { ComponentFixture, TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { WellbeingPetComponent } from './wellbeing-pet.component';

describe('WellbeingPetComponent', () => {
  let fixture: ComponentFixture<WellbeingPetComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WellbeingPetComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(WellbeingPetComponent);
  });

  function render(pet: { kind: 'CHICKEN'; color: 'B' } | { kind: 'DRONE' }): HTMLElement {
    fixture.componentRef.setInput('pet', pet);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('draws the pet sprite and labels it with its roadmap name', () => {
    const element = render({ kind: 'CHICKEN', color: 'B' });
    const pet = element.querySelector<HTMLElement>('[role="img"]');

    expect(pet?.style.backgroundImage).toContain('chicken_b-idle.png');
    expect(pet?.getAttribute('aria-label')).toBe('Mascota: Gallina');
  });

  it('draws the default drone sprite', () => {
    const element = render({ kind: 'DRONE' });
    const pet = element.querySelector<HTMLElement>('[role="img"]');

    expect(pet?.style.backgroundImage).toContain('drone-idle.png');
    expect(pet?.getAttribute('aria-label')).toBe('Mascota: Dron');
  });
});
