import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { describe, expect, it, vi, beforeEach } from 'vitest';

import { TheoryItem, TheoryItemType } from '../../data-access/theory-bank.models';
import { TheoryBankService } from '../../data-access/theory-bank.service';

import { ALL_TYPES, TheoryBankPageComponent } from './theory-bank-page.component';

describe('TheoryBankPageComponent', () => {
  const selectedType = signal<TheoryItemType | undefined>(undefined);
  const value = signal<TheoryItem[] | undefined>([]);
  const loading = signal(false);
  const error = signal<Error | undefined>(undefined);
  const filterByType = vi.fn((type: TheoryItemType | undefined) => selectedType.set(type));
  const reload = vi.fn();

  const serviceStub = {
    selectedType,
    filterByType,
    items: {
      value,
      hasValue: (): boolean => value() !== undefined,
      isLoading: loading,
      error,
      reload,
    },
  };

  const render = (): TheoryBankPageComponent => {
    const fixture = TestBed.createComponent(TheoryBankPageComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  beforeEach(() => {
    selectedType.set(undefined);
    value.set([]);
    loading.set(false);
    error.set(undefined);
    filterByType.mockClear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: TheoryBankService, useValue: serviceStub }],
    });
  });

  it('offers "every type" first and one option per question type', () => {
    const page = render();

    expect(page.typeOptions[0]).toEqual({ value: ALL_TYPES, label: 'Todos los tipos' });
    expect(page.typeOptions.length).toBe(9);
    expect(page.selectedTypeValue()).toBe(ALL_TYPES);
  });

  it('filters by the chosen type and clears the filter with "every type"', () => {
    const page = render();

    page.onTypeChange('ORDERING');
    expect(filterByType).toHaveBeenCalledWith('ORDERING');
    expect(page.selectedTypeValue()).toBe('ORDERING');

    page.onTypeChange(ALL_TYPES);
    expect(filterByType).toHaveBeenCalledWith(undefined);
  });

  it('explains an empty result differently when a filter is applied', () => {
    const page = render();
    expect(page.emptyTitle()).toBe('Todavía no cargaste ninguna pregunta');

    page.onTypeChange('NUMERIC');
    expect(page.emptyTitle()).toBe('No tenés preguntas de tipo numérica');
  });

  it('navigates to create question and edit question routes', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi
      .spyOn(router, 'navigate')
      .mockImplementation(() => Promise.resolve(true));
    const page = render();

    page.goToCreateQuestion();
    expect(navigateSpy).toHaveBeenCalledWith(['/challenges/theoretical/questions/new']);

    page.onRowClick({ itemId: 42 });
    expect(navigateSpy).toHaveBeenCalledWith(['/challenges/theoretical/questions', 42, 'edit']);
  });
});
