import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import type {
  CourseContent,
  CourseContentDraft,
  SectionContentPublishRequest,
} from '../../../courses/data-access/course-content.models';
import {
  NodeCreationWizardComponent,
  type NodeWizardResult,
  type SectionWizardResult,
} from './node-creation-wizard.component';
import es from '../../../../../assets/i18n/es.json';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { ChallengePoolCatalog } from '../../data-access/challenge-pool/challenge-pool.models';
import type { NodeWizardDraft } from '../../data-access/node-draft/node-draft.storage';
import type { Section } from '../../data-access/roadmap/roadmap.models';
import { dateTimeFieldValue } from '../entity-editor-dialog/editor-mappers';

const UNITS: Section[] = [
  { id: 'u1', name: 'Unidad 1', xpThreshold: 0, order: 1, activities: [] },
  { id: 'u2', name: 'Unidad 2', xpThreshold: 0, order: 2, activities: [] },
];

const POOL: ChallengePoolCatalog = {
  PRACTICAL: {
    status: 'ready',
    challenges: [
      {
        challengeId: '11111111-1111-1111-1111-111111111111',
        type: 'PRACTICAL',
        title: 'Práctica de punteros',
        difficulty: 'MEDIUM',
        authorId: 'author-1',
      },
    ],
  },
  THEORETICAL: {
    status: 'ready',
    challenges: [
      {
        challengeId: '22222222-2222-2222-2222-222222222222',
        type: 'THEORETICAL',
        title: 'Quiz de memoria',
        difficulty: 'BASIC',
        authorId: 'author-1',
      },
    ],
  },
};

describe('NodeCreationWizardComponent (node assistant in steps)', () => {
  async function create(
    sections: Section[] = UNITS,
    initialSectionId = '',
    pool: ChallengePoolCatalog = POOL,
  ): Promise<ComponentFixture<NodeCreationWizardComponent>> {
    await TestBed.configureTestingModule({
      imports: [NodeCreationWizardComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(NodeCreationWizardComponent);
    fixture.componentRef.setInput('sections', sections);
    fixture.componentRef.setInput('challengePool', pool);
    if (initialSectionId) fixture.componentRef.setInput('initialSectionId', initialSectionId);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<NodeCreationWizardComponent>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('accepts a nested section as the creation destination', async () => {
    const sections: Section[] = [{ ...UNITS[0], subsections: [UNITS[1]] }];
    const fixture = await create(sections, 'u2');
    expect(fixture.componentInstance.sectionOptions()).toEqual(
      expect.arrayContaining([expect.objectContaining({ value: 'u2' })]),
    );
    expect(fixture.componentInstance.sectionName()).toBe('Unidad 2');
    expect(fixture.componentInstance.prerequisiteCanvas()).not.toBeNull();
  });

  it('preloads a section prerequisite as a typed rule and allows removing it', async () => {
    const fixture = await create(UNITS, 'u2');
    fixture.componentRef.setInput('initialPrerequisiteId', 'u1');
    fixture.componentRef.setInput('initialPrerequisiteKind', 'section');
    fixture.detectChanges();
    expect(fixture.componentInstance.prerequisiteRule().operands).toContainEqual({
      elementId: 'u1',
      elementType: 'SECTION',
    });
    fixture.componentInstance.initialSectionRequired.set(false);
    expect(fixture.componentInstance.prerequisiteRule().operands).not.toContainEqual({
      elementId: 'u1',
      elementType: 'SECTION',
    });
  });

  it('requires a Courses section identity for direct upload when requested', async () => {
    const fixture = await create(
      [{ ...UNITS[0], courseSectionId: 'courses-section' }, UNITS[1]],
      'u1',
    );
    fixture.componentRef.setInput('courseCohortId', 'cohort');
    fixture.componentRef.setInput('requireLinkedCourseSection', true);
    fixture.detectChanges();
    expect(fixture.componentInstance.effectiveCourseSectionId()).toBe('courses-section');
    expect(fixture.componentInstance.canUploadDirectly()).toBe(true);
    fixture.componentInstance.sectionId.set('u2');
    expect(fixture.componentInstance.canUploadDirectly()).toBe(false);
  });

  it('renders inline without a drawer when requested and emits cancellation', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('presentation', 'inline');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-drawer')).toBeNull();
    expect(host.querySelector('.inline-wizard')).not.toBeNull();
    const cancelled = vi.spyOn(fixture.componentInstance.cancelled, 'emit');
    fixture.componentInstance.cancelled.emit();
    expect(cancelled).toHaveBeenCalledOnce();
  });

  it('keeps drawer presentation by default', async () => {
    const fixture = await create();
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-drawer')).not.toBeNull();
  });

  it('switches challenge source without creating anything and keeps the existing choice', async () => {
    const fixture = await create(UNITS, 'u1');
    const component = fixture.componentInstance;
    component.nodeType.set('theoretical-challenge');
    component.name.set('Prueba');
    component.challengeId.set(POOL.THEORETICAL.challenges[0].challengeId);
    component.goToStep('detail');
    let emissions = 0;
    component.completed.subscribe(() => emissions++);
    component.createChallenge.subscribe(() => emissions++);
    component.setChallengeTab('new');
    fixture.detectChanges();
    expect(text(fixture)).toContain(es.entityEditor.newChallengeTitle);
    expect(component.canCreate()).toBe(false);
    component.create();
    expect(emissions).toBe(0);
    component.setChallengeTab('existing');
    expect(component.canCreate()).toBe(true);
    expect(component.challengeId()).toBe(POOL.THEORETICAL.challenges[0].challengeId);
  });

  it('preserves and restores a contextual node prerequisite through challenge authoring', async () => {
    const setup = await create();
    setup.destroy();
    const fixture = TestBed.createComponent(NodeCreationWizardComponent);
    fixture.componentRef.setInput('sections', UNITS);
    fixture.componentRef.setInput('initialSectionId', 'u2');
    fixture.componentRef.setInput('initialPrerequisiteId', 'node-a');
    fixture.componentRef.setInput('canCreateChallenge', true);
    fixture.detectChanges();
    fixture.componentInstance.nodeType.set('practical-challenge');
    let draft: NodeWizardDraft | undefined;
    fixture.componentInstance.createChallenge.subscribe(value => (draft = value));
    fixture.componentInstance.requestNewChallenge();
    expect(draft).toMatchObject({ prerequisiteId: 'node-a', prerequisiteKind: 'node' });
    fixture.destroy();
    const restored = TestBed.createComponent(NodeCreationWizardComponent);
    restored.componentRef.setInput('sections', UNITS);
    restored.componentRef.setInput('initialDraft', draft);
    restored.detectChanges();
    expect(restored.componentInstance.prerequisiteRule().operands).toContainEqual({
      elementId: 'node-a',
    });
  });

  it('preserves and restores a contextual section prerequisite through authoring', async () => {
    const fixture = await create(UNITS, 'u2');
    fixture.componentRef.setInput('initialPrerequisiteId', 'u1');
    fixture.componentRef.setInput('initialPrerequisiteKind', 'section');
    fixture.componentRef.setInput('canCreateChallenge', true);
    fixture.componentInstance.nodeType.set('practical-challenge');
    fixture.detectChanges();
    let draft: NodeWizardDraft | undefined;
    fixture.componentInstance.createChallenge.subscribe(value => (draft = value));
    fixture.componentInstance.requestNewChallenge();
    expect(draft).toMatchObject({ prerequisiteId: 'u1', prerequisiteKind: 'section' });
    fixture.destroy();
    const restored = TestBed.createComponent(NodeCreationWizardComponent);
    restored.componentRef.setInput('sections', UNITS);
    restored.componentRef.setInput('initialDraft', draft);
    restored.detectChanges();
    expect(restored.componentInstance.prerequisiteRule().operands).toContainEqual({
      elementId: 'u1',
      elementType: 'SECTION',
    });
  });

  it('hands off the complete assistant draft without requiring a name or valid limit first', async () => {
    const fixture = await create(UNITS, 'u1');
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('canCreateChallenge', true);
    component.nodeType.set('practical-challenge');
    component.position.set('__start');
    component.description.set('Enunciado independiente');
    component.allowedRetriesField.set('valor pendiente');
    component.availableFromField.set('2026-10-24T10:30');
    component.timeLimitField.set('30');
    component.ruleIds.set(['u2']);
    component.ruleMode.set('OR');
    component.livesPolicy.set('RECOVERY');
    component.usesAi.set(true);
    let draft: NodeWizardDraft | undefined;
    component.createChallenge.subscribe(value => (draft = value));
    component.requestNewChallenge();
    expect(draft).toMatchObject({
      sectionId: 'u1',
      nodeType: 'practical-challenge',
      name: '',
      description: 'Enunciado independiente',
      position: '__start',
      allowedRetriesField: 'valor pendiente',
      timeLimitField: '30',
      availableFromField: '2026-10-24T10:30',
      ruleIds: ['u2'],
      ruleMode: 'OR',
      livesPolicy: 'RECOVERY',
      usesAi: true,
    });
    fixture.destroy();
    const restored = TestBed.createComponent(NodeCreationWizardComponent);
    restored.componentRef.setInput('sections', UNITS);
    restored.componentRef.setInput('initialDraft', draft);
    restored.detectChanges();
    expect(restored.componentInstance.activeStepId()).toBe('detail');
    expect(restored.componentInstance.allowedRetriesField()).toBe('valor pendiente');
    expect(restored.componentInstance.ruleIds()).toEqual(['u2']);
    expect(restored.componentInstance.position()).toBe('__start');
    expect(restored.componentInstance.name()).toBe('');
  });

  it('does not author without permission, while saving or during pending navigation', async () => {
    const fixture = await create(UNITS, 'u1');
    const component = fixture.componentInstance;
    component.nodeType.set('practical-challenge');
    let emissions = 0;
    component.createChallenge.subscribe(() => emissions++);
    component.requestNewChallenge();
    fixture.componentRef.setInput('canCreateChallenge', true);
    fixture.componentRef.setInput('saving', true);
    component.requestNewChallenge();
    fixture.componentRef.setInput('saving', false);
    fixture.componentRef.setInput('challengeAuthoring', true);
    component.requestNewChallenge();
    expect(emissions).toBe(0);
  });

  it('updates the returned challenge without renaming the node and keeps draft challenges unavailable', async () => {
    const fixture = await create(UNITS, 'u1');
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('canCreateChallenge', true);
    component.nodeType.set('theoretical-challenge');
    component.name.set('Prueba');
    let draft: NodeWizardDraft | undefined;
    component.createChallenge.subscribe(value => (draft = value));
    component.requestNewChallenge();
    fixture.componentRef.setInput('initialDraft', {
      ...draft,
      challengeId: 'new-challenge',
      available: false,
    });
    fixture.detectChanges();
    let result: NodeWizardResult | undefined;
    component.completed.subscribe(value => (result = value));
    component.create();
    expect(result?.node).toMatchObject({
      name: 'Prueba',
      challengeId: 'new-challenge',
      available: false,
    });
  });

  it('starts on the kind step and shows the node steps', async () => {
    const fixture = await create();
    const body = text(fixture);

    expect(fixture.componentInstance.activeStepId()).toBe('kind');
    expect(body).toContain('1. Qué crear');
    expect(body).toContain('2. Unidad');
    expect(body).toContain('3. Tipo');
    expect(body).toContain('4. Detalle');
    expect(body).toContain('5. Prerrequisitos');
    expect(body).toContain('6. Revisión');
    expect(body).toContain('¿Qué querés crear?');
  });

  it('creates a unit when the kind is section', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    let emitted: SectionWizardResult | undefined;
    component.sectionCompleted.subscribe(s => (emitted = s));

    component.kindValue = 'section';
    component.goToStep('sectionForm');
    component.newSectionName.set('Unidad nueva');
    fixture.detectChanges();

    expect(text(fixture)).toContain('Datos de la unidad');
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('input[type=number]')
        ?.getAttribute('inputmode'),
    ).toBe('numeric');
    component.createSection();

    expect(emitted?.section.name).toBe('Unidad nueva');
    expect(emitted?.section.biome).toBe('Forest');
    expect(emitted?.position).toBe('__end');
  });

  it('warns when there are no sections to choose from', async () => {
    const fixture = await create([]);
    fixture.componentInstance.goToStep('section');
    fixture.detectChanges();

    expect(text(fixture)).toContain('Sin unidades');
  });

  it('does not advance to detail without a section', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;

    component.goToStep('detail');
    expect(component.activeStepId()).toBe('kind');
  });

  it('shows the challenge fields and the XP preview for challenge types', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    component.sectionId.set('u1');
    component.goToStep('type');
    component.nodeTypeValue = 'practical-challenge';
    component.goToStep('detail');
    fixture.detectChanges();

    expect(text(fixture)).toContain('Desafío');
    expect(text(fixture)).not.toMatch(/Motor/i);
    expect(text(fixture)).toContain('250 XP');
  });

  it('never mentions Motor in challenge type hints and callouts', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    component.sectionId.set('u1');
    component.goToStep('type');
    component.nodeTypeValue = 'practical-challenge';
    fixture.detectChanges();

    expect(text(fixture)).not.toMatch(/Motor/i);

    component.nodeTypeValue = 'theoretical-challenge';
    fixture.detectChanges();

    expect(text(fixture)).not.toMatch(/Motor/i);
  });

  it('offers the challenges of the selected modality', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    component.sectionId.set('u1');
    component.goToStep('type');
    component.nodeTypeValue = 'theoretical-challenge';
    component.goToStep('detail');
    fixture.detectChanges();

    expect(component.challengeOptions().map(option => option.value)).toEqual([
      '22222222-2222-2222-2222-222222222222',
    ]);
    expect(text(fixture)).toContain('Quiz de memoria');
  });

  it('preloads the challenge title when chosen, keeps the name input enabled, and shows the hint', async () => {
    const fixture = await create(UNITS, 'u1');
    const component = fixture.componentInstance;
    component.nodeTypeValue = 'theoretical-challenge';
    component.goToStep('detail');
    component.challengeId.set('22222222-2222-2222-2222-222222222222');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.name()).toBe('Quiz de memoria');
    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '.name-help-row generic-input input',
    );
    expect(input?.disabled).toBe(false);
    expect(text(fixture)).toContain(es.entityEditor.linkedChallengeNameHint);
  });

  it('preserves the user edited name after choosing a challenge', async () => {
    const fixture = await create(UNITS, 'u1');
    const component = fixture.componentInstance;
    component.nodeTypeValue = 'theoretical-challenge';
    component.goToStep('detail');
    component.challengeId.set('22222222-2222-2222-2222-222222222222');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.name()).toBe('Quiz de memoria');

    component.name.set('Mi nombre personalizado');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.name()).toBe('Mi nombre personalizado');
    expect(component.canLeaveDetail()).toBe(true);
  });

  it('preloads again when a different challenge is chosen', async () => {
    const twoChallengePool: ChallengePoolCatalog = {
      ...POOL,
      THEORETICAL: {
        status: 'ready',
        challenges: [
          ...POOL.THEORETICAL.challenges,
          {
            challengeId: '33333333-3333-3333-3333-333333333333',
            type: 'THEORETICAL',
            title: 'Preguntas de recursión',
            difficulty: 'ADVANCED',
            authorId: 'author-1',
          },
        ],
      },
    };
    const fixture = await create(UNITS, 'u1', twoChallengePool);
    const component = fixture.componentInstance;
    component.nodeTypeValue = 'theoretical-challenge';
    component.goToStep('detail');
    component.challengeId.set('22222222-2222-2222-2222-222222222222');
    fixture.detectChanges();
    await fixture.whenStable();

    component.name.set('Mi nombre personalizado');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.name()).toBe('Mi nombre personalizado');

    component.challengeId.set('33333333-3333-3333-3333-333333333333');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.name()).toBe('Preguntas de recursión');
  });

  it('preserves a restored draft node name even if it differs from the challenge title', async () => {
    const fixture = await create(UNITS, 'u1');
    fixture.componentRef.setInput('initialDraft', {
      sectionId: 'u1',
      nodeType: 'theoretical-challenge',
      position: '__end',
      name: 'Nombre restaurado personalizado',
      description: '',
      contentId: '',
      challengeId: '22222222-2222-2222-2222-222222222222',
      difficulty: 'BASIC',
      isMandatory: true,
      livesPolicy: 'STANDARD',
      usesAi: false,
      available: true,
      availableFromField: '',
      availableUntilField: '',
      allowedRetriesField: '',
      timeLimitField: '',
      ruleIds: [],
      ruleMode: 'AND',
    });
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.name()).toBe('Nombre restaurado personalizado');
  });

  it('preserves a restored draft node name when the challenge catalog arrives after restoration', async () => {
    const fixture = await create(UNITS, 'u1', {
      ...POOL,
      THEORETICAL: { status: 'loading', challenges: [] },
    });
    fixture.componentRef.setInput('initialDraft', {
      sectionId: 'u1',
      nodeType: 'theoretical-challenge',
      position: '__end',
      name: 'Nombre restaurado personalizado',
      description: '',
      contentId: '',
      challengeId: '22222222-2222-2222-2222-222222222222',
      difficulty: 'BASIC',
      isMandatory: true,
      livesPolicy: 'STANDARD',
      usesAi: false,
      available: true,
      availableFromField: '',
      availableUntilField: '',
      allowedRetriesField: '',
      timeLimitField: '',
      ruleIds: [],
      ruleMode: 'AND',
    });
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.name()).toBe('Nombre restaurado personalizado');
    fixture.componentRef.setInput('challengePool', POOL);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.name()).toBe('Nombre restaurado personalizado');
  });

  it('preserves a custom typed name when the challenge catalog arrives after the user edited the name', async () => {
    const fixture = await create(UNITS, 'u1', {
      ...POOL,
      THEORETICAL: { status: 'loading', challenges: [] },
    });
    const component = fixture.componentInstance;
    component.sectionId.set('u1');
    component.nodeTypeValue = 'theoretical-challenge';
    component.challengeId.set('22222222-2222-2222-2222-222222222222');
    component.onNameInput('Nombre escrito a mano');
    fixture.detectChanges();
    await fixture.whenStable();

    fixture.componentRef.setInput('challengePool', POOL);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.name()).toBe('Nombre escrito a mano');
  });

  it('drops the chosen challenge when the modality changes', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    component.sectionId.set('u1');
    component.nodeTypeValue = 'practical-challenge';
    component.challengeId.set('11111111-1111-1111-1111-111111111111');

    component.nodeTypeValue = 'theoretical-challenge';

    expect(component.challengeId()).toBe('');
    expect(component.challengeOptions().map(option => option.value)).toEqual([
      '22222222-2222-2222-2222-222222222222',
    ]);
    expect(component.challengeError()).toBe(es.challengePool.required);
  });

  it('shows the title of the chosen challenge in the review, not its id', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    component.nodeTypeValue = 'theoretical-challenge';
    component.challengeId.set('22222222-2222-2222-2222-222222222222');

    expect(component.challengeTitle()).toBe('Quiz de memoria');
  });

  it('never shows the id of a challenge that is not in the pool', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    component.nodeTypeValue = 'theoretical-challenge';
    component.challengeId.set('99999999-9999-9999-9999-999999999999');

    expect(component.challengeTitle()).toBe(es.challengePool.currentMissing);
    expect(component.challengeTitle()).not.toContain('9999');
  });

  it('labels a challenge without title with a neutral text, in the selector and in the review', async () => {
    const id = '33333333-3333-3333-3333-333333333333';
    const fixture = await create(UNITS, '', {
      ...POOL,
      THEORETICAL: {
        status: 'ready',
        challenges: [{ ...POOL.THEORETICAL.challenges[0], challengeId: id, title: '' }],
      },
    });
    const component = fixture.componentInstance;
    component.nodeTypeValue = 'theoretical-challenge';
    component.challengeId.set(id);

    expect(component.challengeOptions().map(option => option.label)).toEqual([
      es.challengePool.untitled,
    ]);
    expect(component.challengeTitle()).toBe(es.challengePool.untitled);
  });

  it('announces the loading, empty and error states with aria-live', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    component.sectionId.set('u1');
    component.goToStep('type');
    component.nodeTypeValue = 'practical-challenge';
    component.goToStep('detail');

    fixture.componentRef.setInput('challengePool', {
      PRACTICAL: { status: 'loading', challenges: [] },
      THEORETICAL: { status: 'empty', challenges: [] },
    });
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[aria-live="polite"]'),
    ).toBeTruthy();

    // The live line exists before the notice, so the notice is read when it appears.
    const live = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'p.tpi-sr-only[aria-live="polite"]',
    );
    expect(live?.textContent?.trim()).toBe('');

    fixture.componentRef.setInput('challengePool', {
      PRACTICAL: { status: 'empty', challenges: [] },
      THEORETICAL: { status: 'empty', challenges: [] },
    });
    fixture.detectChanges();
    expect(text(fixture)).toContain('Sin desafíos disponibles');
    expect(live?.textContent).toContain('Sin desafíos disponibles');

    fixture.componentRef.setInput('challengePool', {
      PRACTICAL: { status: 'error', challenges: [] },
      THEORETICAL: { status: 'empty', challenges: [] },
    });
    fixture.detectChanges();
    expect(text(fixture)).toContain('No se pudieron cargar los desafíos');
    expect(text(fixture)).toContain('El servicio de desafíos no respondió');
    expect(text(fixture)).not.toMatch(/Motor|backend/i);
    expect(live?.textContent).toContain('No se pudieron cargar los desafíos');
  });

  it('asks to read the challenge pool again from the error message', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    component.sectionId.set('u1');
    component.goToStep('type');
    component.nodeTypeValue = 'practical-challenge';
    component.goToStep('detail');
    fixture.componentRef.setInput('challengePool', {
      PRACTICAL: { status: 'error', challenges: [] },
      THEORETICAL: { status: 'empty', challenges: [] },
    });
    fixture.detectChanges();

    let retries = 0;
    component.retryChallengePool.subscribe(() => retries++);
    const retry = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find(button => button.textContent?.includes('Reintentar'));
    retry?.click();

    expect(retries).toBe(1);
  });

  /** Wizard on the detail step of a reading of `u1`, whose unit has one file in Courses. */
  async function readingOfU1(
    sections: Section[] = UNITS,
  ): Promise<ComponentFixture<NodeCreationWizardComponent>> {
    const fixture = await create(sections);
    fixture.componentRef.setInput('materialsOf', () => ({
      status: 'ready',
      materials: [{ contentId: 'm1', title: 'Video de punteros' }],
    }));
    const component = fixture.componentInstance;
    component.sectionId.set('u1');
    component.goToStep('type');
    component.goToStep('detail');
    fixture.detectChanges();
    return fixture;
  }

  it('keeps the review locked until the name has at least 2 characters', async () => {
    const fixture = await readingOfU1();
    const component = fixture.componentInstance;
    component.contentId.set('m1');
    component.name.set('A');
    fixture.detectChanges();

    expect(text(fixture)).toContain('Entre 2 y 80 caracteres.');
    component.goToStep('review');
    expect(component.activeStepId()).toBe('detail');

    component.name.set('AB');
    fixture.detectChanges();
    expect(text(fixture)).not.toContain('Entre 2 y 80 caracteres.');
    component.goToStep('review');
    expect(component.activeStepId()).toBe('review');
  });

  it('marks the description as optional and lets the node go on without it', async () => {
    const fixture = await readingOfU1();
    const component = fixture.componentInstance;

    expect(text(fixture)).toContain('Descripción (opcional)');
    component.name.set('Lectura');
    component.contentId.set('m1');
    component.goToStep('review');
    expect(component.activeStepId()).toBe('review');
  });

  it('does not create a reading without material: no "no material" option, review locked', async () => {
    const fixture = await readingOfU1();
    const component = fixture.componentInstance;
    component.name.set('Lectura');
    fixture.detectChanges();

    expect(component.materialOptions().map(o => o.value)).toEqual(['m1']);
    expect(text(fixture)).toContain(es.entityEditor.materialRequired);
    component.goToStep('review');
    expect(component.activeStepId()).toBe('detail');
  });

  it('words the material load failure for a new node, without Materias nor "modify" (audit ERR-318)', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('materialsOf', () => ({ status: 'error', materials: [] }));
    const component = fixture.componentInstance;
    component.sectionId.set('u1');
    component.goToStep('type');
    component.goToStep('detail');
    fixture.detectChanges();

    expect(text(fixture)).toContain('No pudimos cargar los materiales disponibles');
    expect(text(fixture)).toContain('Intentá nuevamente para poder asociar un recurso');
    expect(text(fixture)).not.toMatch(/Materias|se modifica|Motor/i);
  });

  it('does not create a reading when the unit materials could not be listed', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('materialsOf', () => ({ status: 'unmatched', materials: [] }));
    const component = fixture.componentInstance;
    component.sectionId.set('u1');
    component.name.set('Lectura');

    expect(component.canLeaveDetail()).toBe(false);
  });

  it('emits a theory node with its material and mandatory flag', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('materialsOf', () => ({
      status: 'ready',
      materials: [{ contentId: 'm1', title: 'Video de punteros' }],
    }));
    const component = fixture.componentInstance;
    let emitted: NodeWizardResult | undefined;
    component.completed.subscribe(r => {
      emitted = r;
    });

    component.sectionId.set('u1');
    component.goToStep('type');
    component.goToStep('detail');
    component.name.set('Lectura inicial');
    component.description.set('Conceptos base');
    component.contentId.set('m1');
    component.isMandatory.set(false);
    component.goToStep('review');
    fixture.detectChanges();

    expect(text(fixture)).toContain('Lectura inicial');
    component.create();

    expect(emitted?.sectionId).toBe('u1');
    expect(emitted?.node.name).toBe('Lectura inicial');
    expect(emitted?.node.contentId).toBe('m1');
  });

  it('preselects the section that opened the assistant', async () => {
    await TestBed.configureTestingModule({
      imports: [NodeCreationWizardComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(NodeCreationWizardComponent);
    fixture.componentRef.setInput('sections', UNITS);
    fixture.componentRef.setInput('initialSectionId', 'u2');
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.name.set('Desafío 1');
    component.nodeTypeValue = 'theoretical-challenge';
    component.challengeId.set('11111111-1111-1111-1111-111111111111');

    let sectionId = '';
    component.completed.subscribe(r => {
      sectionId = r.sectionId;
    });
    component.create();

    expect(sectionId).toBe('u2');
  });

  it('emits a challenge node with difficulty and challenge id, without link', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    let result: NodeWizardResult | undefined;
    component.completed.subscribe(r => {
      result = r;
    });

    component.sectionId.set('u1');
    component.goToStep('type');
    component.nodeTypeValue = 'theoretical-challenge';
    component.goToStep('detail');
    component.name.set('Quiz de punteros');
    component.challengeId.set('11111111-1111-1111-1111-111111111111');
    component.difficultyValue = 'ADVANCED';
    component.create();

    expect(result?.node.type).toBe('theoretical-challenge');
    expect(result?.node.challengeId).toBe('11111111-1111-1111-1111-111111111111');
    expect(result?.node.difficulty).toBe('ADVANCED');
    expect(result?.node.resourceUrl).toBeUndefined();
    expect(result?.node.isMandatory).toBe(true);
  });

  it('lets the teacher make a new challenge optional', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    let result: NodeWizardResult | undefined;
    component.completed.subscribe(r => {
      result = r;
    });

    component.sectionId.set('u1');
    component.goToStep('type');
    component.nodeTypeValue = 'practical-challenge';
    component.goToStep('detail');
    fixture.detectChanges();
    expect(text(fixture)).toContain('Desafío obligatorio');

    component.name.set('Práctica');
    component.challengeId.set('11111111-1111-1111-1111-111111111111');
    component.isMandatory.set(false);
    component.goToStep('review');
    fixture.detectChanges();
    expect(text(fixture)).toContain('Obligatoria');
    component.create();

    expect(result?.node.isMandatory).toBe(false);
  });

  it('does not emit again while a save is in flight (double click on create)', async () => {
    const fixture = await readingOfU1();
    const component = fixture.componentInstance;
    let count = 0;
    component.completed.subscribe(() => (count += 1));

    component.name.set('Lectura');
    component.contentId.set('m1');
    expect(component.canCreate()).toBe(true);

    // The parent reports the first save is running; a second click must not emit again.
    fixture.componentRef.setInput('saving', true);
    component.create();

    expect(count).toBe(0);
  });

  it('starts a new node available now and closes it a week later', async () => {
    const fixture = await create();

    expect(fixture.componentInstance.availableFromField()).toBe(dateTimeFieldValue());
    expect(fixture.componentInstance.availableUntilField()).toBe(dateTimeFieldValue(undefined, 7));
  });

  it('explains on the detail step that the changes apply only to this node', async () => {
    const fixture = await readingOfU1();

    expect(text(fixture)).toContain(es.entityEditor.scopeBody);
  });

  it('sends the retries and the time limit absent when the teacher leaves them empty', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    let result: NodeWizardResult | undefined;
    component.completed.subscribe(r => {
      result = r;
    });

    component.sectionId.set('u1');
    component.goToStep('type');
    component.nodeTypeValue = 'theoretical-challenge';
    component.goToStep('detail');
    component.name.set('Quiz de punteros');
    component.challengeId.set('11111111-1111-1111-1111-111111111111');
    component.create();

    // Absent leaves the Motor deciding; null would read as «sin cambio» on the wire.
    expect(result?.node.allowedRetries).toBeUndefined();
    expect(result?.node.timeLimitMinutes).toBeUndefined();
  });

  /** Unit 1 with two nodes, so the review asks where the new one goes. */
  const UNIT_WITH_NODES: Section[] = [
    {
      id: 'u1',
      name: 'Unidad 1',
      xpThreshold: 0,
      order: 1,
      activities: [
        {
          id: 'u1-a1',
          name: 'Lectura A',
          type: 'theory',
          isMandatory: true,
          allowedRetries: 0,
          positionX: 0,
          positionY: 0,
        },
        {
          id: 'u1-a2',
          name: 'Lectura B',
          type: 'theory',
          isMandatory: true,
          allowedRetries: 0,
          positionX: 0,
          positionY: 0,
        },
      ],
    },
  ];

  /** Wizard on the unit step, before choosing a unit. */
  async function onUnitStep(
    sections: Section[] = UNITS,
  ): Promise<ComponentFixture<NodeCreationWizardComponent>> {
    const fixture = await create(sections);
    fixture.componentInstance.goToStep('section');
    fixture.detectChanges();
    return fixture;
  }

  it('asks where the node goes on the unit step, once the unit is chosen', async () => {
    const fixture = await onUnitStep(UNIT_WITH_NODES);
    expect(text(fixture)).not.toContain('¿Dónde va el nodo dentro');

    fixture.componentInstance.sectionId.set('u1');
    fixture.detectChanges();

    expect(text(fixture)).toContain('¿Dónde va el nodo dentro de «Unidad 1»?');
    expect(text(fixture)).toContain(es.nodeWizard.positionHint);
  });

  it('says the node will be the first one when its unit is empty, without a selector', async () => {
    const fixture = await onUnitStep();
    fixture.componentInstance.sectionId.set('u1');
    fixture.detectChanges();

    expect(text(fixture)).toContain('Va a ser el primer nodo de «Unidad 1».');
    expect(text(fixture)).not.toContain('¿Dónde va el nodo dentro');
  });

  it('shows the chosen place in the review summary', async () => {
    const fixture = await readingOfU1(UNIT_WITH_NODES);
    const component = fixture.componentInstance;
    component.name.set('Lectura');
    component.contentId.set('m1');
    component.position.set('__start');
    component.goToStep('review');
    fixture.detectChanges();

    expect(text(fixture)).toContain('Ubicación');
    expect(text(fixture)).toContain('Primero de la unidad');
  });

  it('puts the node last when the chosen place belongs to another unit', async () => {
    const fixture = await readingOfU1([
      ...UNIT_WITH_NODES,
      { id: 'u2', name: 'Unidad 2', xpThreshold: 0, order: 2, activities: [] },
    ]);
    const component = fixture.componentInstance;
    let result: NodeWizardResult | undefined;
    component.completed.subscribe(r => {
      result = r;
    });

    component.position.set('u1-a1');
    component.sectionId.set('u2');
    component.name.set('Lectura');
    component.contentId.set('m1');
    component.create();

    expect(result?.position).toBe('__end');
  });

  it('emits the chosen position with the node', async () => {
    const fixture = await readingOfU1();
    const component = fixture.componentInstance;
    let result: NodeWizardResult | undefined;
    component.completed.subscribe(r => {
      result = r;
    });

    component.name.set('Lectura');
    component.contentId.set('m1');
    component.position.set('__start');
    component.create();

    expect(result?.position).toBe('__start');
  });

  it('offers each place once: first, after each node but the last, and last of the unit', async () => {
    const fixture = await create(UNIT_WITH_NODES);
    const component = fixture.componentInstance;
    component.sectionId.set('u1');

    expect(component.positionOptions()).toEqual([
      { value: '__start', label: 'Primero de la unidad' },
      { value: 'u1-a1', label: 'Después de «Lectura A»' },
      { value: '__end', label: 'Último de la unidad (después de «Lectura B»)' },
    ]);
  });

  it('offers each place of a new unit once, and skips the question in an empty course', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;

    expect(component.sectionPositionOptions()).toEqual([
      { value: '__start', label: 'Primera del curso' },
      { value: 'u1', label: 'Después de «Unidad 1»' },
      { value: '__end', label: 'Última del curso (después de «Unidad 2»)' },
    ]);

    fixture.componentRef.setInput('sections', []);
    component.kindValue = 'section';
    component.goToStep('sectionForm');
    fixture.detectChanges();
    expect(text(fixture)).not.toContain('¿Dónde va la unidad en el curso?');
  });

  it('offers consuming or recovering a life on a challenge, never the LLM', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    component.sectionId.set('u1');
    component.goToStep('type');
    component.nodeTypeValue = 'practical-challenge';
    component.goToStep('detail');
    fixture.detectChanges();

    expect(component.livesOptions().map(option => option.label)).toEqual([
      'Consume vida',
      'Recuperación de vida',
    ]);
    expect(text(fixture)).not.toContain('LLM');

    component.livesPolicyValue = 'RECOVERY';
    let result: NodeWizardResult | undefined;
    component.completed.subscribe(r => (result = r));
    component.name.set('Práctica');
    component.challengeId.set('11111111-1111-1111-1111-111111111111');
    component.create();

    expect(result?.node.livesPolicy).toBe('RECOVERY');
  });

  it('locks the AI switch off when the course has the AI disabled', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('materialsOf', () => ({
      status: 'ready',
      materials: [{ contentId: 'm1', title: 'Video de punteros' }],
    }));
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('aiEnabled', false);
    component.sectionId.set('u1');
    component.goToStep('type');
    component.goToStep('detail');
    fixture.detectChanges();

    expect(component.aiAllowed()).toBe(false);
    expect(text(fixture)).toContain(es.entityEditor.usesAiDisabledHint);

    component.usesAi.set(true);
    let result: NodeWizardResult | undefined;
    component.completed.subscribe(r => (result = r));
    component.name.set('Lectura');
    component.contentId.set('m1');
    component.create();

    expect(result?.node.usesAi).toBe(false);
  });
  describe('uploading material directly from the wizard (HU-69, #582)', () => {
    it('offers the segmented toggle between existing and upload when cohort and section are set', async () => {
      const fixture = await readingOfU1();
      fixture.componentRef.setInput('courseCohortId', 'cohort-1');
      fixture.componentRef.setInput('courseSectionId', 'section-1');
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('.theory-source-toggle generic-segmented')).not.toBeNull();
    });

    it('links the uploaded content directly, enables review and displays in review step', async () => {
      const fixture = await readingOfU1();
      fixture.componentRef.setInput('courseCohortId', 'cohort-1');
      fixture.componentRef.setInput('courseSectionId', 'section-1');
      fixture.detectChanges();

      const component = fixture.componentInstance;
      const uploaded: CourseContent = {
        id: 'new-uploaded-content-1',
        courseCohortId: 'cohort-1',
        courseSectionId: 'section-1',
        type: 'FILE',
        title: 'Teoría de grafos.pdf',
        externalUrl: null,
        fileName: 'grafos.pdf',
        contentType: 'application/pdf',
        size: 2048,
        status: 'READY',
        createdDatetime: '2026-10-24T10:00:00Z',
      };

      fixture.componentRef.setInput('uploadedContent', uploaded);
      fixture.detectChanges();

      expect(component.contentId()).toBe('new-uploaded-content-1');
      expect(component.name()).toBe('Teoría de grafos.pdf');
      expect(component.hasMaterial()).toBe(true);
      expect(component.materialTitle()).toBe('Teoría de grafos.pdf');

      component.goToStep('review');
      fixture.detectChanges();

      expect(component.activeStepId()).toBe('review');
      expect(text(fixture)).toContain('Teoría de grafos.pdf');

      let emitted: NodeWizardResult | undefined;
      component.completed.subscribe(r => {
        emitted = r;
      });
      component.create();

      expect(emitted?.node.contentId).toBe('new-uploaded-content-1');
      expect(emitted?.node.name).toBe('Teoría de grafos.pdf');
    });

    it('emits the upload request with the selected course section', async () => {
      const fixture = await readingOfU1();
      fixture.componentRef.setInput('courseCohortId', 'cohort-1');
      fixture.componentRef.setInput('courseSectionId', 'section-1');
      fixture.detectChanges();
      const component = fixture.componentInstance;
      const draft: CourseContentDraft = {
        type: 'LINK',
        title: 'Reference',
        url: 'https://example.com',
      };
      let emitted: SectionContentPublishRequest | undefined;
      component.contentUploadRequested.subscribe(request => (emitted = request));

      component.onContentUploadRequested(draft);

      expect(emitted).toEqual({ draft, courseSectionId: 'section-1' });
    });
  });

  it('shows challenge created notice when restored draft has challengeCreatedNotice flag', async () => {
    const fixture = await create(UNITS, 'u1');
    const component = fixture.componentInstance;
    component.nodeType.set('theoretical-challenge');
    fixture.componentRef.setInput('initialDraft', {
      sectionId: 'u1',
      nodeType: 'theoretical-challenge',
      position: '',
      name: 'Desafío Nuevo',
      description: '',
      contentId: '',
      challengeId: 'new-challenge',
      challengeCreatedNotice: true,
      difficulty: 'MEDIUM',
      isMandatory: true,
      livesPolicy: 'STANDARD',
      usesAi: false,
      available: false,
      availableFromField: '',
      availableUntilField: '',
      allowedRetriesField: '',
      timeLimitField: '',
      ruleIds: [],
      ruleMode: 'AND',
    } satisfies NodeWizardDraft);
    fixture.detectChanges();

    expect(component.challengeCreatedNotice()).toBe(true);
    expect(text(fixture)).toContain('Desafío creado correctamente');
    expect(component.poolNotice()).toContain('Desafío creado correctamente');

    component.onChallengeSelect('another-challenge');
    expect(component.challengeCreatedNotice()).toBe(false);
  });
});
