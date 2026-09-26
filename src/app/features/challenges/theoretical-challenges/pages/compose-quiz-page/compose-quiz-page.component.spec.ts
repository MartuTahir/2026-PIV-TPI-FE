import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { HttpGenericService } from '../../../../../core/http';
import { ContentCatalogService } from '../../data-access/content-catalog.service';
import { TheoryItem } from '../../data-access/theory-bank.models';
import { ComposeQuizPageComponent } from './compose-quiz-page.component';

describe('ComposeQuizPageComponent', () => {
  const bankValue = signal<TheoryItem[] | undefined>(undefined);
  const bankLoading = signal(false);
  const bankError = signal<Error | undefined>(undefined);

  const httpStub = {
    resource: vi.fn(() => ({
      value: bankValue,
      isLoading: bankLoading,
      error: bankError,
    })),
  };

  const catalogCompose = vi.fn();
  const catalogReload = vi.fn();
  const catalogStub = {
    compose: catalogCompose,
    reload: catalogReload,
  };

  const routerNavigate = vi.fn();
  const routerStub = { navigate: routerNavigate };

  const CHALLENGE = '8f14e45f-ceea-467a-9a36-dedd4b3b7e11';

  const render = (challengeId: string | null = CHALLENGE): ComposeQuizPageComponent => {
    const fixture = TestBed.createComponent(ComposeQuizPageComponent);
    fixture.componentRef.setInput('challengeId', challengeId ?? undefined);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  beforeEach(() => {
    bankValue.set([
      { itemVersionId: 10, type: 'MULTIPLE_CHOICE', statement: 'Pregunta 1' } as TheoryItem,
      { itemVersionId: 20, type: 'TRUE_FALSE', statement: 'Pregunta 2' } as TheoryItem,
    ]);
    bankLoading.set(false);
    bankError.set(undefined);

    httpStub.resource.mockClear();
    catalogCompose.mockClear();
    catalogReload.mockClear();
    routerNavigate.mockClear();

    TestBed.configureTestingModule({
      providers: [
        { provide: HttpGenericService, useValue: httpStub },
        { provide: ContentCatalogService, useValue: catalogStub },
        { provide: Router, useValue: routerStub },
      ],
    });
  });

  it('updates total cents and enables save button when sum is exactly 100', () => {
    const page = render();

    // Agregamos dos preguntas al contenido
    page.addItem(bankValue()![0]);
    page.addItem(bankValue()![1]);

    expect(page.totalCents()).toBe(0);
    expect(page.canSave()).toBe(false);

    // Seteamos los puntos parciales
    page.setPoints(0, '60');
    expect(page.totalCents()).toBe(6000);
    expect(page.canSave()).toBe(false);

    // Sumamos exactamente 100 (HU60 CA2)
    page.setPoints(1, '40.00');
    expect(page.totalCents()).toBe(10000); // 100 * 100
    expect(page.canSave()).toBe(true);

    expect(page.sumLabel()).toBe('100,00');
    expect(page.sumTone()).toBe('green');
  });

  it('saves the composed quiz and navigates away on success', () => {
    const page = render();
    catalogCompose.mockReturnValue(of({})); // Simulamos exito

    page.addItem(bankValue()![0]);
    page.setPoints(0, '100');

    page.save();

    expect(catalogCompose).toHaveBeenCalledWith(CHALLENGE, [
      { itemVersionId: 10, orden: 1, puntaje: 100 },
    ]);
    expect(catalogReload).toHaveBeenCalled();
    expect(routerNavigate).toHaveBeenCalledWith(['/challenges/theoretical/quizzes']);
  });

  it('requires a valid challengeId from the route and explains why saving is disabled (HU69, HU70)', () => {
    // 1. Without challengeId from route
    const pageWithoutId = render(null);
    expect(pageWithoutId.canSave()).toBe(false);
    expect(pageWithoutId.disabledReason()).toContain('Falta el identificador del desafío (UUID)');

    // 2. With challengeId but no questions selected
    const page = render(CHALLENGE);
    expect(page.canSave()).toBe(false);
    expect(page.disabledReason()).toBe(
      'Agregá al menos una pregunta de tu banco para componer el cuestionario.',
    );

    // 3. Question added with 0 points
    page.addItem(bankValue()![0]);
    expect(page.canSave()).toBe(false);
    expect(page.disabledReason()).toBe(
      'Todas las preguntas seleccionadas deben tener un puntaje mayor a 0.',
    );

    // 4. Points sum < 100
    page.setPoints(0, '70');
    expect(page.canSave()).toBe(false);
    expect(page.disabledReason()).toBe('Faltan 30,00 puntos para llegar a 100,00.');

    // 5. Points sum > 100
    page.setPoints(0, '120');
    expect(page.canSave()).toBe(false);
    expect(page.disabledReason()).toBe(
      'El puntaje supera el total por 20,00 puntos (debe ser exactamente 100,00).',
    );

    // 6. Exactly 100
    page.setPoints(0, '100');
    expect(page.canSave()).toBe(true);
    expect(page.disabledReason()).toBeNull();
  });

  it('shows an error if saving fails', () => {
    const page = render();
    catalogCompose.mockReturnValue(
      throwError(() => new HttpErrorResponse({ error: { message: 'Fallo al componer' } })),
    );

    page.addItem(bankValue()![0]);
    page.setPoints(0, '100');

    page.save();

    expect(page.submitting()).toBe(false);
    expect(page.submitError()).toBe('Fallo al componer');
    expect(routerNavigate).not.toHaveBeenCalled();
  });
});
