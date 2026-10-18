import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MarketplacePreview } from '../../types/challenge-marketplace';
import {
  ChallengeMarketplacePreviewComponent,
  previewOptions,
} from './challenge-marketplace-preview.component';

const preview: MarketplacePreview = {
  id: 'challenge-1',
  title: 'Recursión básica',
  difficulty: 'MEDIUM',
  type: 'THEORETICAL',
  authorId: 'teacher-1',
  sourceVersion: 3,
  sharingId: 'sharing-1',
  sharedAt: '2026-10-11T15:00:00Z',
  revisionCurrent: true,
  totalPoints: 10,
  correction: 'IMMEDIATE',
  gradeScale: 10,
  quizMode: 'STANDARD',
  presentationMode: 'CLASSIC',
  navigation: 'FREE',
  levelKind: 'WALKWAY',
  questions: [
    {
      order: 1,
      points: 10,
      type: 'MULTIPLE_CHOICE',
      statement: '¿Qué es la recursión?',
      payload: { options: ['Una función que se llama a sí misma', 'Una variable global'] },
    },
    {
      order: 2,
      points: null,
      type: 'UNRECOGNIZED_TYPE',
      statement: '<img src=x onerror=alert(1)>',
      payload: { options: ['Opción segura', 7], criterion: { answer: 'secreto' } },
    },
  ],
};

describe('ChallengeMarketplacePreviewComponent', () => {
  let fixture: ComponentFixture<ChallengeMarketplacePreviewComponent>;
  let root: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeMarketplacePreviewComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeMarketplacePreviewComponent);
    fixture.componentRef.setInput('preview', preview);
    fixture.componentRef.setInput('difficultyLabel', 'Medio');
    fixture.componentRef.setInput('sharedAtText', '11/10/2026');
    fixture.componentRef.setInput('authorName', 'Ana Paz');
    fixture.detectChanges();
    root = fixture.nativeElement as HTMLElement;
  });

  it('shows publication data, settings and student-visible question content', () => {
    expect(root.textContent).toContain('Ana Paz');
    expect(root.textContent).toContain('Corrección inmediata');
    expect(root.textContent).toContain('Opción múltiple');
    expect(root.textContent).toContain('¿Qué es la recursión?');
    expect(root.textContent).toContain('Una función que se llama a sí misma');
    expect(root.textContent).toContain('10 puntos');
  });

  it('shows the author name in the publication data instead of the raw id', () => {
    const author = root.querySelector('.publication-meta dd.author')!;
    expect(author.previousElementSibling?.textContent?.trim()).toBe('Autor');
    expect(author.textContent?.trim()).toBe('Ana Paz');
    expect(root.textContent).not.toContain('teacher-1');
  });

  it('shows the unidentified text the page resolved for an unknown author', () => {
    fixture.componentRef.setInput('authorName', 'Profesor no identificado');
    fixture.detectChanges();

    expect(root.querySelector('dd.author')?.textContent?.trim()).toBe('Profesor no identificado');
  });

  it('places the contextual help button beside the questions title and never inside the heading', () => {
    const trigger = root.querySelector<HTMLButtonElement>(
      '.questions .title-row app-help-hint button',
    );
    expect(trigger).not.toBeNull();
    expect(trigger?.getAttribute('aria-label')).toBe('Ayuda: Preguntas');
    expect(trigger?.closest('h1, h2, h3, h4, generic-title')).toBeNull();
  });

  it('warns when the current descriptor revision differs from the publication', () => {
    fixture.componentRef.setInput('preview', { ...preview, revisionCurrent: false });
    fixture.detectChanges();

    expect(root.querySelector('generic-callout')?.textContent).toContain(
      'No mostramos las preguntas actuales porque todavía no están compartidas.',
    );
    expect(root.querySelector('generic-disclosure')).toBeNull();
    expect(root.querySelector('.questions')).toBeNull();
    expect(root.textContent).not.toContain('Puntaje total');
    expect(root.textContent).not.toContain('¿Qué es la recursión?');
  });

  it('does not show the stale revision warning when the revision is current', () => {
    expect(root.querySelector('generic-callout')).toBeNull();
  });

  it('shows the empty message for both empty and null question lists', () => {
    for (const questions of [[], null]) {
      fixture.componentRef.setInput('preview', { ...preview, questions });
      fixture.detectChanges();

      expect(root.querySelector('generic-empty-state')?.textContent).toContain(
        'Este desafío no tiene preguntas para mostrar',
      );
    }
  });

  it('renders arbitrary statement text as text and does not show correction data', () => {
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(root.textContent).not.toContain('secreto');
  });

  it('formats points by the active locale and degrades unknown enum values safely', () => {
    expect(fixture.componentInstance.formatPoints(10.5)).toBe('10,5');
    expect(fixture.componentInstance.questionType('MULTIPLE_CHOICE')).toBe('Opción múltiple');
    // SINGLE_CHOICE is a known engine type whose myQuiz label was removed:
    // the preview degrades instead of rendering the raw key.
    expect(fixture.componentInstance.questionType('SINGLE_CHOICE')).toBe(
      'Tipo de pregunta no disponible',
    );
    expect(fixture.componentInstance.previewEnum('correction', 'UNEXPECTED')).toBe('No disponible');
    expect(fixture.componentInstance.questionType('UNRECOGNIZED_TYPE')).toBe(
      'Tipo de pregunta no disponible',
    );
  });
});

describe('previewOptions', () => {
  it('accepts only string options from a free-form payload', () => {
    expect(previewOptions({ options: ['A', 1, 'B', null] })).toEqual(['A', 'B']);
  });

  it('returns an empty list for null and unknown payload shapes', () => {
    expect(previewOptions(null)).toEqual([]);
    expect(previewOptions(undefined)).toEqual([]);
    expect(previewOptions({})).toEqual([]);
    expect(previewOptions({ options: 'not-an-array' })).toEqual([]);
  });
});
