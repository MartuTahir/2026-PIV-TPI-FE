import { HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';

import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import {
  DEFAULT_PET,
  type StudentPet,
} from '../../../../challenges/theoretical-challenges/data-access/student-pet';
import { CohortContextFacade } from '../../../../courses/data-access/cohort-context.facade';

import {
  WELLBEING_COURSE_ID,
  WELLBEING_CURRENT,
  WELLBEING_FIGMA,
  WELLBEING_NO_DATA,
  wellbeingForbiddenError,
  wellbeingServerError,
} from '../../data-access/wellbeing.fixtures';
import type { Wellbeing } from '../../data-access/wellbeing.models';
import { WellbeingPetService } from '../../data-access/wellbeing-pet.service';
import { WellbeingService } from '../../data-access/wellbeing.service';
import { WellbeingPageComponent } from './wellbeing-page.component';

class FakeWellbeingResource {
  readonly valueState = signal<Wellbeing | undefined>(undefined);
  readonly errorState = signal<unknown>(null);
  readonly loadingState = signal(false);
  readonly reload = vi.fn();

  hasValue(): boolean {
    return this.valueState() !== undefined;
  }

  value(): Wellbeing | undefined {
    return this.valueState();
  }

  error(): unknown {
    return this.errorState();
  }

  isLoading(): boolean {
    return this.loadingState();
  }
}

class WellbeingServiceStub {
  readonly resource = new FakeWellbeingResource();

  getMyWellbeing(): HttpResourceRef<Wellbeing | undefined> {
    return this.resource as unknown as HttpResourceRef<Wellbeing | undefined>;
  }
}

class FakePetResource {
  readonly valueState = signal<StudentPet | undefined>(DEFAULT_PET);
  readonly loadingState = signal(false);
  readonly reload = vi.fn();

  hasValue(): boolean {
    return this.valueState() !== undefined;
  }

  value(): StudentPet | undefined {
    return this.valueState();
  }

  isLoading(): boolean {
    return this.loadingState();
  }
}

class WellbeingPetServiceStub {
  readonly resource = new FakePetResource();

  getMyPet(): HttpResourceRef<StudentPet | undefined> {
    return this.resource as unknown as HttpResourceRef<StudentPet | undefined>;
  }
}

class CohortContextStub {
  readonly isArchived = signal(false);
}

describe('WellbeingPageComponent', () => {
  let fixture: ComponentFixture<WellbeingPageComponent>;
  let service: WellbeingServiceStub;
  let petService: WellbeingPetServiceStub;
  let context: CohortContextStub;

  beforeEach(async () => {
    service = new WellbeingServiceStub();
    petService = new WellbeingPetServiceStub();
    context = new CohortContextStub();
    await TestBed.configureTestingModule({
      imports: [WellbeingPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: WellbeingService, useValue: service },
        { provide: WellbeingPetService, useValue: petService },
        { provide: CohortContextFacade, useValue: context },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(WellbeingPageComponent);
    fixture.componentRef.setInput('cohortId', WELLBEING_COURSE_ID);
    fixture.detectChanges();
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(): string {
    return host().textContent ?? '';
  }

  function show(wellbeing: Wellbeing): void {
    service.resource.valueState.set(wellbeing);
    service.resource.errorState.set(null);
    service.resource.loadingState.set(false);
    fixture.detectChanges();
  }

  it('renders the current backend payload', () => {
    show(WELLBEING_CURRENT);

    expect(text()).toContain('Estado de Salud del Alumno');
    expect(text()).toContain('64');
    expect(text()).toContain('Neutro');
    expect(text()).toContain('Avance');
    expect(text()).toContain('Experiencia / XP');
    expect(host().querySelector('a[href="/challenges"]')).toBeNull();
    expect(text()).toContain('El resumen semanal va a aparecer cuando esté disponible.');
    expect(text()).toContain('Todavía no hay historial suficiente.');
  });

  it('opens the calculation guide from the header', () => {
    show(WELLBEING_FIGMA);

    const button = host().querySelector<HTMLButtonElement>(
      'button[aria-label="Cómo se calcula tu estado"]',
    );
    expect(button).not.toBeNull();

    button?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.infoOpen()).toBe(true);
  });

  it('renders the student pet with the roadmap sprite', () => {
    show(WELLBEING_FIGMA);

    const pet = host().querySelector('app-wellbeing-pet [role="img"]');
    expect(pet).not.toBeNull();
    expect(pet?.getAttribute('aria-label')).toContain('Dron');
  });

  it('renders the full extended payload', () => {
    show(WELLBEING_FIGMA);

    expect(text()).toContain('84');
    expect(text()).toContain('En forma');
    expect(text()).toContain('Feliz');
    expect(text()).toContain('+6 esta semana');
    expect(text()).toContain('+340');
    expect(text()).toContain('92%');
    expect(text()).toContain('Tendencia de los últimos 7 días');
    expect(text()).toContain('3 de 4 pilares están por encima del objetivo.');
    expect(text()).toContain('Tu constancia está marcando la diferencia');
  });

  it('renders the no-data state', () => {
    show(WELLBEING_NO_DATA);

    expect(text()).toContain('Todavía no hay datos suficientes');
    expect(text()).toContain('Cuando tengas actividad en el curso');
  });

  it('renders the forbidden state with a way back', () => {
    service.resource.valueState.set(undefined);
    service.resource.errorState.set(wellbeingForbiddenError());
    service.resource.loadingState.set(false);
    fixture.detectChanges();

    expect(text()).toContain('No tenés acceso a este curso');
    expect(host().querySelector('a[href="/courses"]')).not.toBeNull();
  });

  it('renders the error state and retries', () => {
    service.resource.valueState.set(undefined);
    service.resource.errorState.set(wellbeingServerError());
    service.resource.loadingState.set(false);
    fixture.detectChanges();

    expect(text()).toContain('No pudimos cargar tu estado de salud');
    const button = host().querySelector<HTMLButtonElement>('generic-callout generic-button button');
    button?.click();
    expect(service.resource.reload).toHaveBeenCalled();
  });

  it('keeps the archived course read-only', () => {
    context.isArchived.set(true);
    show(WELLBEING_FIGMA);

    expect(host().querySelector('a[href="/ai-tutor"]')).toBeNull();
    expect(host().querySelector('a[href="/challenges"]')).toBeNull();
  });

  it('shows the loading skeleton before the first response', () => {
    service.resource.loadingState.set(true);
    fixture.detectChanges();

    expect(host().querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(text()).toContain('Cargando tu estado de salud');
  });
});
