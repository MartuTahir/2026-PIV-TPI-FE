// @vitest-environment jsdom
import '@angular/compiler';
import { HttpClient } from '@angular/common/http';
import { Injector, runInInjectionContext } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ParameterEditModalComponent } from './parameter-edit-modal.component';
import { AuthService } from '../../../../../../core/auth/auth.service';
import { GlobalParameter } from '../../../01-parameters-catalog/data-access/global-parameter.model';

describe('ParameterEditModalComponent', () => {
  let component: ParameterEditModalComponent;
  let mockHttpClient: { put: ReturnType<typeof vi.fn> };
  let mockAuthService: { currentUser: ReturnType<typeof vi.fn> };

  const sampleParam: GlobalParameter = {
    key: 'PAR-13',
    name: 'Máximo de reintentos',
    description: 'Límite de reintentos',
    value: 3,
    version: 1,
    status: 'CONFIRMED',
  };

  beforeEach(() => {
    mockHttpClient = {
      put: vi.fn(),
    };
    mockAuthService = {
      currentUser: vi.fn().mockReturnValue({ email: 'admin@utn.edu.ar' }),
    };

    const injector = Injector.create({
      providers: [
        { provide: HttpClient, useValue: mockHttpClient },
        { provide: AuthService, useValue: mockAuthService },
      ],
    });

    component = runInInjectionContext(injector, () => new ParameterEditModalComponent());
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize form fields with parameter data and generate new idempotencyKey', () => {
    component.initForm(sampleParam);

    expect(component.newValue()).toBe('3');
    expect(component.reason()).toBe('');
    expect(component.errorMessage()).toBeNull();
    expect(component.idempotencyKey()).toBeTruthy();
  });

  it('should validate reason minimum length >= 10 characters', () => {
    component.reason.set('Corto');
    expect(component.isReasonValid()).toBe(false);

    component.reason.set('Ajuste valido mayor a 10');
    expect(component.isReasonValid()).toBe(true);
  });

  it('should emit closed event on closeModal()', () => {
    const closedSpy = vi.fn();
    component.closed.subscribe(closedSpy);

    component.closeModal();
    expect(closedSpy).toHaveBeenCalled();
  });
});
