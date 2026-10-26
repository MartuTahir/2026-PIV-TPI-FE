import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericDateTimeField } from '@2026-p4-fe/ui';

import es from '../../../../../assets/i18n/es.json';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { ChallengePoolCatalog } from '../../data-access/challenge-pool/challenge-pool.models';
import type { MaterialChoices, RuleGroup } from '../../data-access/roadmap/roadmap.models';
import type { PrerequisiteOptions } from '../../domain/prerequisite-options';
import type { CourseCatalogManageOffer } from '../../../marketplace/data-access/catalog-manage.models';
import { EntityEditorDialogComponent, type EditorResult } from './entity-editor-dialog.component';
import { isoToLocalDateTime, todayFieldValue } from './editor-mappers';

const READY: MaterialChoices = {
  status: 'ready',
  materials: [
    { contentId: 'mat-1', title: 'Guía de lectura' },
    { contentId: 'mat-2', title: 'Apunte teórico' },
  ],
};

const CHALLENGE_POOL: ChallengePoolCatalog = {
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

describe('EntityEditorDialogComponent — material of a reading node (T-04.3)', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  /** Renders the dialog for a reading node and waits for the initial values to be applied. */
  async function open(materials: MaterialChoices, initialContentId?: string): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('initialTitle', 'Lectura 1');
    fixture.componentRef.setInput('initialNodeType', 'theory');
    fixture.componentRef.setInput('materials', materials);
    fixture.componentRef.setInput('initialContentId', initialContentId);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('offers the files of the unit, without a "no material" option, with the linked one selected', async () => {
    await open(READY, 'mat-2');

    expect(component.materialOptions().map(option => option.label)).toEqual([
      'Guía de lectura',
      'Apunte teórico',
    ]);
    expect(component.contentId()).toBe('mat-2');
    expect(text()).toContain('Material de la unidad');
  });

  it('saves the chosen material', async () => {
    await open(READY);

    component.contentId.set('mat-1');

    expect(saved().contentId).toBe('mat-1');
  });

  it('does not save a reading left without material, and says why once the field is left', async () => {
    await open(READY, 'mat-1');

    component.contentId.set('');
    fixture.detectChanges();

    expect(component.canSave()).toBe(false);
    expect(text()).not.toContain(es.entityEditor.materialRequired);

    const select = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-select'),
    ).find(field => field.textContent?.includes(es.entityEditor.material));
    expect(select).toBeDefined();
    select?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await fixture.whenStable();

    expect(text()).toContain(es.entityEditor.materialRequired);
  });

  it('does not create a new reading while the unit files cannot be listed', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('initialTitle', 'Lectura nueva');
    fixture.componentRef.setInput('initialNodeType', 'theory');
    fixture.componentRef.setInput('materials', { status: 'unmatched', materials: [] });
    await fixture.whenStable();

    expect(component.canSave()).toBe(false);
  });

  it('accepts a new reading of a course link, which travels as its URL', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('initialTitle', 'Video del tema');
    fixture.componentRef.setInput('initialNodeType', 'theory');
    fixture.componentRef.setInput('initialUrl', 'https://example.com/video');
    fixture.componentRef.setInput('materials', READY);
    await fixture.whenStable();

    expect(component.canSave()).toBe(true);
  });

  it('keeps a linked material Courses no longer lists, flagged as unavailable', async () => {
    await open(READY, 'mat-gone');

    expect(component.materialOptions().at(-1)).toEqual({
      value: 'mat-gone',
      label: 'Material no disponible en Materias',
    });
    expect(saved().contentId).toBe('mat-gone');
  });

  it('explains that the unit has no files when Courses lists none', async () => {
    await open({ status: 'ready', materials: [] });

    expect(component.materialHint()).toContain('no tiene archivos en Materias');
  });

  it('does not touch the linked material while the list could not be loaded', async () => {
    await open({ status: 'error', materials: [] }, 'mat-1');

    expect(text()).toContain('No se pudieron cargar los materiales');
    expect(saved().contentId).toBeUndefined();
  });

  it('tells the material failure in user terms, without naming internal services (audit ERR-311)', async () => {
    await open({ status: 'error', materials: [] }, 'mat-1');

    expect(text()).toContain('El servicio de archivos no respondió');
    expect(text()).toContain('se mantiene sin cambios');
    expect(text()).not.toMatch(/Materias|Motor|backend/i);
  });

  it('asks to load the materials again from the error message', async () => {
    await open({ status: 'error', materials: [] });
    let retries = 0;
    component.retryMaterials.subscribe(() => retries++);

    const retry = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find(button => button.textContent?.includes('Reintentar'));
    retry?.click();

    expect(retries).toBe(1);
  });

  it('tells the teacher when the unit has no section in Courses', async () => {
    await open({ status: 'unmatched', materials: [] });

    expect(text()).toContain('Unidad sin sección en Materias');
    expect(saved().contentId).toBeUndefined();
  });

  it('does not offer a material for a challenge node', async () => {
    await open(READY);

    component.nodeType.set('practical-challenge');
    fixture.detectChanges();

    expect(text()).not.toContain('Material de la unidad');
  });

  it('offers writing HTML code for a new reading, and leaves carrying what was typed', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('canAddResource', true);
    fixture.componentRef.setInput('initialTitle', 'Lectura nueva');
    fixture.componentRef.setInput('initialNodeType', 'theory');
    fixture.componentRef.setInput('materials', READY);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.materialSourceOptions().map(option => option.title)).toEqual([
      'Material de la unidad',
      'Subir archivo',
      'Código HTML',
    ]);
    const group = (fixture.nativeElement as HTMLElement).querySelector('.material-source');
    const buttons = Array.from(group?.querySelectorAll('generic-button') ?? []);
    expect(buttons.map(button => button.textContent?.trim())).toEqual([
      'Material de la unidad',
      'Subir archivo',
      'Código HTML',
    ]);
    // The buttons carry their label; no hover card is layered over them.
    expect(group?.querySelectorAll('generic-tooltip').length).toBe(0);
    let left: EditorResult | undefined;
    let uploaded = false;
    component.addHtmlPage.subscribe(result => (left = result));
    component.addResource.subscribe(() => (uploaded = true));

    buttons[2].querySelector<HTMLButtonElement>('button')?.click();

    expect(left?.title).toBe('Lectura nueva');
    expect(uploaded).toBe(false);
  });
});

describe('EntityEditorDialogComponent — zombie biome of a section', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  async function openSection(initialBiome?: 'zombie'): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'section');
    fixture.componentRef.setInput('initialTitle', 'Unidad 1');
    if (initialBiome) fixture.componentRef.setInput('initialBiome', initialBiome);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('offers the zombie biome next to the others', async () => {
    await openSection();

    const zombie = component.biomeOptions().find(o => o.value === 'zombie');
    expect(zombie).toBeDefined();
    expect(zombie?.label).toContain('Zombie');
  });

  it('selects the zombie biome when the section already has it', async () => {
    await openSection('zombie');

    expect(component.biome()).toBe('zombie');
  });

  it('picks the zombie biome from the selector and saves it', async () => {
    await openSection();

    component.biomeValue = 'zombie';
    fixture.detectChanges();

    expect(component.biome()).toBe('zombie');
    expect(saved().biome).toBe('zombie');
  });

  it('falls back to meadow for an unknown value', async () => {
    await openSection();

    component.biomeValue = 'atlantis';

    expect(component.biome()).toBe('meadow');
  });
});

describe('EntityEditorDialogComponent — Motor challenge pool (HU-47)', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  /** Renders the dialog for a challenge node and waits for the initial values to be applied. */
  async function openChallenge(
    pool: ChallengePoolCatalog,
    nodeType: 'practical-challenge' | 'theoretical-challenge' = 'theoretical-challenge',
    initialChallengeId = '',
  ): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('initialTitle', 'Desafío 1');
    fixture.componentRef.setInput('initialNodeType', nodeType);
    fixture.componentRef.setInput('initialChallengeId', initialChallengeId);
    fixture.componentRef.setInput('challengePool', pool);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('never shows the id of a challenge without title: the list, the selector and the hint use a neutral text', async () => {
    const id = '33333333-3333-3333-3333-333333333333';
    await openChallenge(
      {
        ...CHALLENGE_POOL,
        THEORETICAL: {
          status: 'ready',
          challenges: [{ ...CHALLENGE_POOL.THEORETICAL.challenges[0], challengeId: id, title: '' }],
        },
      },
      'theoretical-challenge',
      id,
    );

    expect(component.challengeOptions().map(option => option.label)).not.toContain(id);
    expect(component.selectedChallengeLabel()).toBe(es.challengePool.untitled);
    expect(text()).toContain(es.challengePool.untitled);
    expect(text()).not.toContain(id);
  });

  it('never shows the id of the linked challenge when the catalog does not have it', async () => {
    const id = '44444444-4444-4444-4444-444444444444';
    await openChallenge(CHALLENGE_POOL, 'theoretical-challenge', id);

    expect(component.selectedChallengeLabel()).toBe(es.challengePool.currentMissing);
    expect(text()).not.toContain(id);
  });

  it('lists the challenges of both types, ordered by type, with their type', async () => {
    await openChallenge(CHALLENGE_POOL);

    expect(component.filteredChallenges().map(c => c.title)).toEqual([
      'Práctica de punteros',
      'Quiz de memoria',
    ]);
    expect(text()).toContain('Teórico');
    expect(text()).toContain('Práctico');
    expect(text()).not.toContain('Estado');
  });

  it('names an untitled challenge with a fixed label, never with its id', async () => {
    const id = '22222222-2222-2222-2222-222222222222';
    await openChallenge(
      {
        ...CHALLENGE_POOL,
        PRACTICAL: {
          status: 'ready',
          challenges: [
            { challengeId: id, type: 'PRACTICAL', title: '', difficulty: 'MEDIUM', authorId: 'a' },
          ],
        },
      },
      'practical-challenge',
      id,
    );

    expect(text()).toContain('Desafío sin título');
    expect(text()).not.toContain(id);
  });

  it('filters the list by type', async () => {
    await openChallenge(CHALLENGE_POOL);

    component.setChallengeTypeFilter('PRACTICAL');
    expect(component.filteredChallenges().map(c => c.title)).toEqual(['Práctica de punteros']);
    component.setChallengeTypeFilter('THEORETICAL');
    expect(component.filteredChallenges().map(c => c.title)).toEqual(['Quiz de memoria']);
  });

  it('filters the list by difficulty and titles its columns', async () => {
    await openChallenge(CHALLENGE_POOL);

    component.setChallengeDifficultyFilter('BASIC');
    expect(component.filteredChallenges().map(c => c.title)).toEqual(['Quiz de memoria']);
    component.setChallengeDifficultyFilter('ALL');
    expect(component.filteredChallenges().length).toBe(2);
    fixture.detectChanges();
    const columns = (fixture.nativeElement as HTMLElement).querySelector('.challenge-columns');
    expect(columns?.textContent).toContain('Título');
    expect(columns?.textContent).toContain('Tipo');
    expect(columns?.textContent).toContain('Dificultad');
  });

  it('turns the node into the type of the challenge picked from the list', async () => {
    await openChallenge(CHALLENGE_POOL);

    component.selectChallenge(CHALLENGE_POOL.PRACTICAL.challenges[0]);

    expect(component.nodeType()).toBe('practical-challenge');
    expect(component.challengeId()).toBe('11111111-1111-1111-1111-111111111111');
  });

  it('starts with the challenge difficulty, then allows editing it in configuration', async () => {
    await openChallenge(CHALLENGE_POOL, 'practical-challenge');
    component.activeTab.set('availability');
    fixture.detectChanges();

    // A challenge node is only saved with its challenge (canSave).
    component.selectChallenge(CHALLENGE_POOL.PRACTICAL.challenges[0]);
    component.activeTab.set('availability');
    fixture.detectChanges();

    expect(text()).toContain('250 XP');
    expect(component.difficultyXp()).toBe(250);
    const res = saved();
    expect(res.difficulty).toBe('MEDIUM');
    component.difficultyValue = 'ADVANCED';
    fixture.detectChanges();
    expect(saved().difficulty).toBe('ADVANCED');
    // Only what the backend stores leaves the dialog: no XP, coins, items, dates nor retries.
    for (const key of ['baseXp', 'rewardCoins', 'allowedItems', 'startDate', 'endDate', 'isExam']) {
      expect(key in res).toBe(false);
    }
  });

  it('offers making a challenge optional, mandatory by default', async () => {
    await openChallenge(CHALLENGE_POOL, 'practical-challenge');
    component.activeTab.set('availability');
    fixture.detectChanges();
    component.challengeId.set('11111111-1111-1111-1111-111111111111');

    expect(text()).toContain('Desafío obligatorio');
    expect(text()).toContain(es.entityEditor.challengeMandatoryHint);
    expect(component.isMandatory()).toBe(true);

    component.isMandatory.set(false);
    expect(saved().isMandatory).toBe(false);
  });

  it('filters the challenge list as the teacher types in the kit search field', async () => {
    await openChallenge(CHALLENGE_POOL);

    component.challengeSearch.set('memoria');
    fixture.detectChanges();

    expect(component.filteredChallenges().map(c => c.title)).toEqual(['Quiz de memoria']);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-search-field'),
    ).not.toBeNull();
  });

  it('saves the chosen challenge', async () => {
    await openChallenge(CHALLENGE_POOL);

    component.challengeId.set('22222222-2222-2222-2222-222222222222');

    expect(saved().challengeId).toBe('22222222-2222-2222-2222-222222222222');
  });

  it('keeps a linked challenge the catalog no longer lists', async () => {
    await openChallenge(CHALLENGE_POOL, 'theoretical-challenge', 'challenge-gone');

    expect(component.challengeOptions()[0]).toEqual({
      value: 'challenge-gone',
      label: 'Desafío actual (no está en el catálogo)',
    });
    expect(saved().challengeId).toBe('challenge-gone');
  });

  it('drops the challenge when the node changes modality, and restores it when it goes back', async () => {
    await openChallenge(CHALLENGE_POOL, 'theoretical-challenge', 'challenge-gone');

    component.changeNodeType('practical-challenge');

    expect(component.challengeId()).toBe('');
    expect(component.challengeOptions().map(option => option.value)).toEqual([
      '11111111-1111-1111-1111-111111111111',
    ]);

    component.changeNodeType('theoretical-challenge');

    expect(component.challengeId()).toBe('challenge-gone');
  });

  it('never offers a challenge picked for the other modality as the current one', async () => {
    await openChallenge(CHALLENGE_POOL, 'practical-challenge');
    component.challengeId.set('11111111-1111-1111-1111-111111111111');

    component.changeNodeType('theoretical-challenge');

    expect(component.challengeOptions().map(option => option.value)).toEqual([
      '22222222-2222-2222-2222-222222222222',
    ]);
    // The other modality's challenge is dropped, so the node cannot be saved until one is picked.
    expect(component.challengeId()).toBe('');
    expect(component.canSave()).toBe(false);
  });

  it('announces the loading, empty and error states with aria-live', async () => {
    await openChallenge({
      PRACTICAL: { status: 'loading', challenges: [] },
      THEORETICAL: { status: 'loading', challenges: [] },
    });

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
    expect(text()).toContain('Sin desafíos disponibles');
    expect(live?.textContent).toContain('Sin desafíos disponibles');

    fixture.componentRef.setInput('challengePool', {
      PRACTICAL: { status: 'empty', challenges: [] },
      THEORETICAL: { status: 'error', challenges: [] },
    });
    fixture.detectChanges();
    expect(text()).toContain('No se pudieron cargar los desafíos');
    expect(text()).toContain('No pudimos conectar con el servicio de desafíos');
    expect(text()).not.toContain('El Motor no respondió');
    expect(live?.textContent).toContain('No se pudieron cargar los desafíos');
    // The callout is not a second live region inside it.
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-callout [role]'),
    ).toBeNull();
  });

  it('asks to read the challenge pool again from the error message', async () => {
    await openChallenge({
      PRACTICAL: { status: 'empty', challenges: [] },
      THEORETICAL: { status: 'error', challenges: [] },
    });
    let retries = 0;
    component.retryChallengePool.subscribe(() => retries++);

    const retry = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find(button => button.textContent?.includes('Reintentar'));
    retry?.click();

    expect(retries).toBe(1);
  });
});

describe('EntityEditorDialogComponent — challenge archived by the Motor (HU-01 CA8, T-32.2)', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  /** Renders the editor of a saved practical node whose challenge the Motor archived. */
  async function openArchived(challengeUnavailable = true): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('initialTitle', 'Desafío de Funciones');
    fixture.componentRef.setInput('initialNodeType', 'practical-challenge');
    fixture.componentRef.setInput('initialChallengeId', 'challenge-archived');
    fixture.componentRef.setInput('initialAvailable', false);
    fixture.componentRef.setInput('challengeUnavailable', challengeUnavailable);
    fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('says the challenge was archived, without naming the Motor, and how to fix the node', async () => {
    await openArchived();

    expect(text()).toContain('Este desafío fue dado de baja y ya no está disponible');
    expect(text()).not.toContain('Motor');
    expect(text()).toContain('Elegí otro desafío y marcá «Disponible»');
    expect(component.challengeOptions()[0]).toEqual({
      value: 'challenge-archived',
      label: 'Desafío dado de baja en el catálogo',
    });
  });

  it('drops the notice once another challenge is picked and reminds to turn the node on', async () => {
    await openArchived();
    component.activeTab.set('availability');

    component.challengeId.set('11111111-1111-1111-1111-111111111111');
    fixture.detectChanges();

    expect(text()).not.toContain('El Motor dio de baja este desafío');
    expect(text()).toContain('Marcá «Disponible» para que los alumnos vuelvan a ver el nodo');

    component.available.set(true);
    fixture.detectChanges();

    expect(text()).not.toContain('Marcá «Disponible» para que los alumnos vuelvan a ver el nodo');
  });

  it('keeps the usual wording for a challenge that is only missing from the catalog', async () => {
    await openArchived(false);

    expect(text()).not.toContain('El Motor dio de baja este desafío');
    expect(component.challengeOptions()[0].label).toBe('Desafío actual (no está en el catálogo)');
  });
});

describe('EntityEditorDialogComponent — cemetery biome of a section', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  async function openSection(initialBiome?: 'cemetery'): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'section');
    fixture.componentRef.setInput('initialTitle', 'Unidad 1');
    if (initialBiome) fixture.componentRef.setInput('initialBiome', initialBiome);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('offers the cemetery biome next to the others', async () => {
    await openSection();

    const cemetery = component.biomeOptions().find(o => o.value === 'cemetery');
    expect(cemetery).toBeDefined();
    expect(cemetery?.label).toContain('Cementerio');
  });

  it('selects the cemetery biome when the section already has it', async () => {
    await openSection('cemetery');

    expect(component.biome()).toBe('cemetery');
  });

  it('picks the cemetery biome from the selector and saves it', async () => {
    await openSection();

    component.biomeValue = 'cemetery';
    fixture.detectChanges();

    expect(component.biome()).toBe('cemetery');
    expect(saved().biome).toBe('cemetery');
  });
});

describe('EntityEditorDialogComponent — pirate biome of a section', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  async function openSection(initialBiome?: 'pirate'): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'section');
    fixture.componentRef.setInput('initialTitle', 'Unidad 1');
    if (initialBiome) fixture.componentRef.setInput('initialBiome', initialBiome);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('offers the pirate biome next to the others', async () => {
    await openSection();

    const pirate = component.biomeOptions().find(o => o.value === 'pirate');
    expect(pirate).toBeDefined();
    expect(pirate?.label).toContain('Isla pirata');
  });

  it('selects the pirate biome when the section already has it', async () => {
    await openSection('pirate');

    expect(component.biome()).toBe('pirate');
  });

  it('picks the pirate biome from the selector and saves it', async () => {
    await openSection();

    component.biomeValue = 'pirate';
    fixture.detectChanges();

    expect(component.biome()).toBe('pirate');
    expect(saved().biome).toBe('pirate');
  });
});

describe('EntityEditorDialogComponent — prerequisites picked like the map (HU-59)', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  /**
   * The node can require any mandatory node of the course and any unit or subsection. Unit 1 holds
   * two of them, and the node saves `a` as its only prerequisite. `initialRule` is what the host
   * sends when the saved rule has groups.
   */
  const OPTIONS: PrerequisiteOptions = {
    sections: [
      {
        element: { id: 'u1', kind: 'section', name: 'Unidad 1', path: '', blocked: false },
        nodes: [
          { id: 'a', kind: 'node', name: 'Nodo a', path: '', blocked: false },
          { id: 'b', kind: 'node', name: 'Nodo b', path: '', blocked: false },
        ],
        sections: [],
      },
    ],
    elements: [
      { id: 'u1', kind: 'section', name: 'Unidad 1', path: '', blocked: false },
      { id: 'a', kind: 'node', name: 'Nodo a', path: '', blocked: false },
      { id: 'b', kind: 'node', name: 'Nodo b', path: '', blocked: false },
    ],
  };

  async function openNode(
    options: { rulesCombined?: boolean; initialRule?: RuleGroup } = {},
  ): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('initialTitle', 'Final');
    fixture.componentRef.setInput('initialNodeType', 'boss');
    fixture.componentRef.setInput('isNew', false);
    fixture.componentRef.setInput('ruleOptions', OPTIONS);
    fixture.componentRef.setInput('initialRuleIds', ['a']);
    fixture.componentRef.setInput('initialRuleMode', 'AND');
    fixture.componentRef.setInput('rulesCombined', options.rulesCombined ?? false);
    fixture.componentRef.setInput('initialRule', options.initialRule);
    await fixture.whenStable();
    fixture.detectChanges();
    component.activeTab.set('rules');
    fixture.detectChanges();
  }

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  /** Starts the selection mode: the list only picks from then on. */
  function startSelection(): void {
    const start = Array.from(root().querySelectorAll<HTMLElement>('generic-button')).find(button =>
      button.textContent?.includes('Elegir prerrequisitos'),
    );
    (start?.querySelector<HTMLElement>('button') ?? start)?.click();
    fixture.detectChanges();
  }

  function rowOf(name: string): HTMLElement {
    const found = Array.from(
      root().querySelectorAll<HTMLElement>('app-prerequisite-picker .row'),
    ).find(row => row.textContent?.includes(name));
    if (!found) throw new Error(`No row for ${name}`);
    return found;
  }

  /** The control that picks a row, inside its line; on a node the line is the control. */
  function pickOf(name: string): HTMLElement {
    const row = rowOf(name);
    const found = row.matches('[data-prerequisite-row]')
      ? row
      : row.querySelector<HTMLElement>('[data-prerequisite-row]');
    if (!found) throw new Error(`No pick for ${name}`);
    return found;
  }

  /** The control that folds a header, which is never the control that picks it. */
  function foldOf(name: string): HTMLElement {
    const row = rowOf(name);
    const found = row.matches('[data-prerequisite-fold]')
      ? row
      : row.querySelector<HTMLElement>('[data-prerequisite-fold]');
    if (!found) throw new Error(`No fold for ${name}`);
    return found;
  }

  /** A pointer click: a keyboard activation reaches the list with `detail` 0 and picks anyway. */
  function pointerClick(element: HTMLElement, modifiers: MouseEventInit = {}): void {
    element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...modifiers }),
    );
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  it('reads the list without picking anything until the selection mode starts', async () => {
    await openNode();
    expect(root().querySelectorAll('app-prerequisite-picker [data-prerequisite-row]').length).toBe(
      0,
    );
    expect(component.ruleLeafIds()).toEqual(['a']);

    pointerClick(rowOf('Nodo b'));
    fixture.detectChanges();

    expect(component.ruleLeafIds()).toEqual(['a']);
    expect(component.selecting()).toBe(false);
  });

  it('folds a section on its arrow while selecting, without picking it', async () => {
    await openNode();
    startSelection();
    expect(foldOf('Unidad 1').getAttribute('aria-expanded')).toBe('true');

    pointerClick(foldOf('Unidad 1'));
    fixture.detectChanges();

    expect(foldOf('Unidad 1').getAttribute('aria-expanded')).toBe('false');
    expect(component.ruleLeafIds()).toEqual(['a']);
  });

  it('adds a whole section with a click on its line, never with its arrow', async () => {
    await openNode();
    startSelection();

    pointerClick(pickOf('Nodo b'));
    expect(component.ruleLeafIds()).toEqual(['a', 'b']);

    pointerClick(foldOf('Unidad 1'));
    fixture.detectChanges();
    expect(component.ruleLeafIds()).toEqual(['a', 'b']);

    // Open again: its line picks the unit, and its nodes are still reachable.
    pointerClick(foldOf('Unidad 1'));
    fixture.detectChanges();
    pointerClick(pickOf('Unidad 1'));
    expect(component.ruleLeafIds()).toEqual(['a', 'b', 'u1']);

    pointerClick(pickOf('Nodo a'));
    expect(component.ruleLeafIds()).toEqual(['b', 'u1']);
  });

  it('numbers what is picked in the rule', async () => {
    await openNode();
    startSelection();

    pointerClick(rowOf('Nodo b'), { ctrlKey: true });
    fixture.detectChanges();

    const picked = rowOf('Nodo b');
    expect(picked.getAttribute('aria-pressed')).toBe('true');
    expect(picked.textContent).toContain('2');
    expect(saved().ruleIds).toEqual(['a', 'b']);
  });

  it('saves a rule that names a section as a rule tree, with the element as a leaf', async () => {
    await openNode();
    startSelection();

    pointerClick(pickOf('Unidad 1'));
    fixture.detectChanges();

    expect(component.ruleLeafIds()).toEqual(['a', 'u1']);
    expect(saved().rule).toEqual({
      op: 'AND',
      operands: [{ elementId: 'u1' }, { elementId: 'a' }],
    });
  });

  it('finishes the selection on its own button, keeping what was chosen', async () => {
    await openNode();
    startSelection();
    pointerClick(rowOf('Nodo b'));

    const finish = Array.from(root().querySelectorAll<HTMLElement>('generic-button')).find(button =>
      button.textContent?.includes('Terminar selección'),
    );
    (finish?.querySelector<HTMLElement>('button') ?? finish)?.click();
    fixture.detectChanges();

    expect(component.selecting()).toBe(false);
    expect(component.ruleLeafIds()).toEqual(['a', 'b']);
    expect(root().querySelectorAll('app-prerequisite-picker [data-prerequisite-row]').length).toBe(
      0,
    );
  });

  it('refuses to close the drawer while the selection is open', async () => {
    await openNode();
    expect(root().querySelectorAll('generic-drawer .tpi-icon-btn').length).toBe(1);

    startSelection();

    // `dismissable` false: no close button, no backdrop dismissal and no Esc close while picking.
    expect(root().querySelectorAll('generic-drawer .tpi-icon-btn').length).toBe(0);
  });

  it('groups two elements of the rule when both are marked', async () => {
    await openNode();
    startSelection();

    pointerClick(rowOf('Nodo b'), { ctrlKey: true });
    component.markRuleOperand('a');
    component.markRuleOperand('b');
    component.groupRuleOperands('OR');
    fixture.detectChanges();

    const result = saved();
    expect(result.rule).toEqual({
      op: 'AND',
      operands: [{ op: 'OR', operands: [{ elementId: 'a' }, { elementId: 'b' }] }],
    });
    expect(result.ruleIds).toEqual(['a', 'b']);
    expect(result.ruleMode).toBe('AND');
  });

  it('clears the pick and its outlines when the selection finishes', async () => {
    await openNode();
    startSelection();

    pointerClick(rowOf('Nodo b'), { ctrlKey: true });
    fixture.detectChanges();
    expect(root().querySelectorAll('.row.picked').length).toBe(2);

    const finish = Array.from(root().querySelectorAll<HTMLElement>('generic-button')).find(button =>
      button.textContent?.includes('Terminar selección'),
    );
    (finish?.querySelector<HTMLElement>('button') ?? finish)?.click();
    fixture.detectChanges();

    expect(component.selecting()).toBe(false);
    expect(root().querySelectorAll('.row.picked').length).toBe(0);
    expect(saved().ruleIds).toEqual(['a', 'b']);
  });

  it('drops the pick on Esc and keeps the rule the node had', async () => {
    await openNode();
    startSelection();

    pointerClick(rowOf('Nodo b'), { ctrlKey: true });
    expect(component.ruleLeafIds()).toEqual(['a', 'b']);

    root()
      .querySelector('app-prerequisite-picker .tree')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(component.selecting()).toBe(false);
    expect(component.ruleLeafIds()).toEqual(['a']);
  });

  it('edits a rule with groups when the host sends the tree', async () => {
    const tree: RuleGroup = {
      op: 'AND',
      operands: [{ op: 'OR', operands: [{ elementId: 'a' }, { elementId: 'b' }] }],
    };

    await openNode({ rulesCombined: true, initialRule: tree });

    expect(root().textContent).not.toContain('Este nodo tiene reglas combinadas');
    expect(root().textContent).toContain('Grupo 1');
    expect(saved().rule).toEqual(tree);
  });

  it('leaves the rule alone and points to the rules editor when it has groups and no tree', async () => {
    await openNode({ rulesCombined: true });

    expect(root().querySelectorAll('app-prerequisite-picker [data-prerequisite-row]').length).toBe(
      0,
    );
    expect(root().textContent).toContain('Este nodo tiene reglas combinadas');
    const result = saved();
    expect(result.ruleIds).toBeUndefined();
    expect(result.ruleMode).toBeUndefined();
    expect(result.rule).toBeUndefined();
  });
});
describe('EntityEditorDialogComponent — a challenge node needs a challenge to be saved', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  const EMPTY_POOL: ChallengePoolCatalog = {
    PRACTICAL: { status: 'empty', challenges: [] },
    THEORETICAL: { status: 'empty', challenges: [] },
  };

  async function openNode(pool: ChallengePoolCatalog, initialChallengeId = ''): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('initialTitle', 'CI/CD');
    fixture.componentRef.setInput('initialNodeType', 'theoretical-challenge');
    fixture.componentRef.setInput('initialChallengeId', initialChallengeId);
    fixture.componentRef.setInput('challengePool', pool);
    fixture.componentRef.setInput('canCreateChallenge', true);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function emitted(): EditorResult | undefined {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    return result;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('offers authoring a new challenge from the node draft and hands over what was typed', async () => {
    await openNode(EMPTY_POOL);
    component.title.set('Nuevo desafío');
    component.description.set('Enunciado');
    fixture.detectChanges();
    let result: EditorResult | undefined;
    component.createChallenge.subscribe(r => (result = r));
    const button = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button'),
    ).find(b => b.textContent?.includes('Crear un desafío nuevo'));

    button?.click();
    fixture.detectChanges();

    expect(result?.title).toBe('Nuevo desafío');
    expect(result?.description).toBe('Enunciado');
    expect(result?.nodeType).toBe('theoretical-challenge');
  });

  it('does not offer authoring a challenge when the role cannot complete the flow', async () => {
    await openNode(EMPTY_POOL);
    fixture.componentRef.setInput('canCreateChallenge', false);
    fixture.detectChanges();
    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button'),
    ).map(b => b.textContent ?? '');

    expect(buttons.some(label => label.includes('Crear un desafío nuevo'))).toBe(false);
  });

  it('does not offer it when editing a node that already exists', async () => {
    await openNode(EMPTY_POOL);
    fixture.componentRef.setInput('isNew', false);
    fixture.detectChanges();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button'),
    ).map(b => b.textContent ?? '');
    expect(buttons.some(label => label.includes('Crear un desafío nuevo'))).toBe(false);
  });

  it('does not offer saving when the Motor has no challenge of that type', async () => {
    await openNode(EMPTY_POOL);

    expect(component.canSave()).toBe(false);
    expect(emitted()).toBeUndefined();
  });

  it('does not offer saving until a challenge is picked from the catalog', async () => {
    await openNode(CHALLENGE_POOL);

    expect(component.canSave()).toBe(false);
    expect(emitted()).toBeUndefined();
  });

  it('saves once a challenge is chosen', async () => {
    await openNode(CHALLENGE_POOL);
    component.challengeId.set('22222222-2222-2222-2222-222222222222');

    expect(component.canSave()).toBe(true);
    expect(emitted()?.challengeId).toBe('22222222-2222-2222-2222-222222222222');
  });

  it('keeps saving a node that already has its challenge, even if the catalog is empty now', async () => {
    await openNode(EMPTY_POOL, '22222222-2222-2222-2222-222222222222');

    expect(component.canSave()).toBe(true);
  });

  it('saves a section with just its title: the challenge rule is only for nodes', async () => {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'section');
    fixture.componentRef.setInput('initialTitle', 'Unidad 1');
    fixture.componentRef.setInput('initialNodeType', 'theoretical-challenge');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.canSave()).toBe(true);
  });
});
describe('EntityEditorDialogComponent — name length the backend accepts', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  async function open(kind: 'section' | 'node', title: string): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', kind);
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('initialTitle', title);
    fixture.componentRef.setInput('initialNodeType', 'theory');
    // A reading with its material, so only the name decides whether it can be saved
    fixture.componentRef.setInput('materials', READY);
    fixture.componentRef.setInput('initialContentId', 'mat-1');
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('warns about a 1-letter node name and does not offer saving it', async () => {
    await open('node', 'C');

    expect(component.titleError()).toBe('El nombre tiene que tener entre 2 y 80 caracteres.');
    expect(component.canSave()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'El nombre tiene que tener entre 2 y 80 caracteres.',
    );
  });

  it('accepts a 2-letter node name, but not for a unit', async () => {
    await open('node', 'Ci');
    expect(component.titleError()).toBe('');
    expect(component.canSave()).toBe(true);

    await open('section', 'Ci');
    expect(component.titleError()).toBe('El nombre tiene que tener entre 3 y 80 caracteres.');
    expect(component.canSave()).toBe(false);
  });

  it('accepts a 3-letter name and rejects one longer than 80, also for a unit', async () => {
    await open('section', 'C++');
    expect(component.titleError()).toBe('');
    expect(component.canSave()).toBe(true);

    component.title.set('x'.repeat(81));
    expect(component.canSave()).toBe(false);
  });
});

describe('EntityEditorDialogComponent — node type hidden when the challenge sets it', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  async function openNewChallengeNode(): Promise<ComponentFixture<EntityEditorDialogComponent>> {
    const fixture = TestBed.createComponent(EntityEditorDialogComponent);
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('initialTitle', 'Bucles');
    fixture.componentRef.setInput('initialNodeType', 'practical-challenge');
    fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('hides the node type when the challenge sets it', async () => {
    const fixture = await openNewChallengeNode();
    const labels = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(labels()).toContain('Tipo de nodo');

    fixture.componentRef.setInput('hideNodeType', true);
    fixture.detectChanges();

    expect(labels()).not.toContain('Tipo de nodo');
  });
});

describe('EntityEditorDialogComponent — lives, AI and retries of a challenge node', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  async function openChallenge(
    options: {
      aiEnabled?: boolean;
      initialUsesAi?: boolean;
      retriesFromMotor?: number | null;
    } = {},
  ): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', 'node');
    fixture.componentRef.setInput('isNew', true);
    fixture.componentRef.setInput('initialTitle', 'Parcial');
    fixture.componentRef.setInput('initialNodeType', 'practical-challenge');
    fixture.componentRef.setInput('initialChallengeId', '11111111-1111-1111-1111-111111111111');
    fixture.componentRef.setInput('challengePool', CHALLENGE_POOL);
    fixture.componentRef.setInput('canCreateChallenge', true);
    fixture.componentRef.setInput('aiEnabled', options.aiEnabled ?? true);
    fixture.componentRef.setInput('initialUsesAi', options.initialUsesAi ?? false);
    fixture.componentRef.setInput('retriesFromMotor', options.retriesFromMotor ?? null);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('labels the difficulty with the dictionary, never with the key', async () => {
    await openChallenge();

    expect(text()).toContain(es.entityEditor.difficulty);
    expect(text()).not.toContain('entityEditor.difficulty');
  });

  it('offers only consuming or recovering a life, never the LLM', async () => {
    await openChallenge();

    expect(component.livesOptions().map(option => option.label)).toEqual([
      'Consume vida',
      'Recuperación de vida',
    ]);
    expect(text()).not.toContain('LLM');

    component.setLivesPolicy('RECOVERY');

    expect(saved().livesPolicy).toBe('RECOVERY');
  });

  it('turns the AI off and locks the switch when the course has it disabled', async () => {
    await openChallenge({ aiEnabled: false, initialUsesAi: true });
    component.activeTab.set('availability');
    fixture.detectChanges();

    expect(component.aiAllowed()).toBe(false);
    expect(component.usesAi()).toBe(false);
    expect(saved().usesAi).toBe(false);
    expect(text()).toContain(es.entityEditor.usesAiDisabledHint);
  });

  it('saves the AI of the node when the course allows it', async () => {
    await openChallenge({ aiEnabled: true });

    component.usesAi.set(true);

    expect(saved().usesAi).toBe(true);
  });

  it('shows the retries the chosen challenge brings in the field, and nothing without one', async () => {
    await openChallenge({ retriesFromMotor: 2 });

    expect(component.retriesPlaceholder()).toBe('2');
    component.activeTab.set('availability');
    fixture.detectChanges();
    const retries = fixture.debugElement
      .queryAll(By.css('generic-input'))
      .map(field => field.componentInstance as { label: () => string; placeholder: () => string })
      .find(field => field.label() === es.entityEditor.allowedRetries);
    expect(retries?.placeholder()).toBe('2');

    component.challengeId.set('');

    expect(component.retriesPlaceholder()).toBe('');
  });

  it('lets the teacher author the challenge before naming the node', async () => {
    await openChallenge();
    component.title.set('');
    let handed: EditorResult | undefined;
    component.createChallenge.subscribe(r => (handed = r));

    const button = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('generic-button'),
    ).find(b => b.textContent?.includes('Crear un desafío nuevo'));

    button?.click();

    // The node name is only required when the node is saved, not to open the challenge form.
    expect(handed?.title).toBe('');
  });
});

describe('EntityEditorDialogComponent — node panel (PR5)', () => {
  let fixture: ComponentFixture<EntityEditorDialogComponent>;
  let component: EntityEditorDialogComponent;

  const OFFERS: CourseCatalogManageOffer[] = [
    {
      id: 1,
      courseId: 'c-1',
      templateId: 'shield-1',
      itemType: 'SHIELD',
      customName: 'Escudo',
      coinPrice: 100,
      unitsSold: 0,
      active: true,
      configuration: { itemType: 'SHIELD', charges: 1, applicableChallenges: 'ALL' },
    },
    {
      id: 2,
      courseId: 'c-1',
      templateId: 'life-1',
      itemType: 'LIFE',
      customName: 'Vida extra',
      coinPrice: 50,
      unitsSold: 0,
      active: true,
      configuration: { itemType: 'LIFE', livesGranted: 1 },
    },
  ];

  async function openNode(
    inputs: {
      kind?: 'node' | 'section';
      isNew?: boolean;
      nodeType?: 'theory' | 'practical-challenge';
      challengeId?: string;
      initialAvailableFrom?: string;
      retriesFromMotor?: number | null;
      itemOffers?: CourseCatalogManageOffer[];
    } = {},
  ): Promise<void> {
    fixture = TestBed.createComponent(EntityEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('kind', inputs.kind ?? 'node');
    fixture.componentRef.setInput('isNew', inputs.isNew ?? true);
    fixture.componentRef.setInput('initialTitle', 'Parcial');
    fixture.componentRef.setInput('initialNodeType', inputs.nodeType ?? 'theory');
    fixture.componentRef.setInput(
      'initialChallengeId',
      inputs.challengeId ?? '11111111-1111-1111-1111-111111111111',
    );
    fixture.componentRef.setInput('initialAvailableFrom', inputs.initialAvailableFrom);
    fixture.componentRef.setInput('retriesFromMotor', inputs.retriesFromMotor ?? null);
    fixture.componentRef.setInput('itemOffers', inputs.itemOffers ?? []);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EntityEditorDialogComponent],
      providers: [provideSpanishI18n()],
    });
  });

  it('explains at the top of the panel that the changes apply only to this node', async () => {
    await openNode();

    expect(root().querySelector('generic-callout.scope-callout')?.textContent).toContain(
      es.entityEditor.scopeBody,
    );
  });

  it('does not show the node scope notice on a section', async () => {
    await openNode({ kind: 'section' });

    expect(root().textContent).not.toContain(es.entityEditor.scopeBody);
  });

  it('starts a new node available from today', async () => {
    await openNode();

    expect(component.availableFromField()).toBe(todayFieldValue());
  });

  it('keeps the saved window when the node is edited', async () => {
    await openNode({
      isNew: false,
      initialAvailableFrom: '2026-10-23T10:00:00Z',
    });

    expect(component.availableFromField()).toBe(isoToLocalDateTime('2026-10-23T10:00:00Z'));
    expect(component.availableUntilField()).toBe('');
  });

  it('says the window is invalid in the field once the end is not after the start', async () => {
    await openNode();

    component.availableFromField.set('2026-10-25T10:00');
    component.availableUntilField.set('2026-10-24T10:00');

    expect(component.windowError()).toBe(es.entityEditor.windowOrder);
    expect(component.blockingError()).toBe(es.entityEditor.windowOrder);

    // An empty end means no bound: there is nothing to compare and nothing to reject.
    component.availableUntilField.set('');
    expect(component.windowError()).toBe('');
  });

  it('never caps the start date with the end date, so the window can be fixed', async () => {
    await openNode();

    component.availableUntilField.set('2026-10-24T10:00');
    fixture.detectChanges();

    const fields = fixture.debugElement.queryAll(By.directive(GenericDateTimeField));
    expect((fields[0].componentInstance as GenericDateTimeField).max()).toBeFalsy();
    expect((fields[1].componentInstance as GenericDateTimeField).min()).toBe(
      component.availableFromField(),
    );
  });

  it('draws the market items with their own art and keeps the name on the checkbox', async () => {
    await openNode({ nodeType: 'practical-challenge', itemOffers: OFFERS });
    component.activeTab.set('availability');
    fixture.detectChanges();

    expect(root().querySelectorAll('.item-offer').length).toBe(2);
    const first = root().querySelector('.item-offer');
    expect(first?.querySelector('generic-item-icon')).not.toBeNull();
    expect(first?.querySelector('generic-checkbox')?.textContent).toContain('Escudo');
  });

  it('gives the lives policy the whole row, not half a column', async () => {
    await openNode({ nodeType: 'practical-challenge' });
    component.activeTab.set('availability');
    fixture.detectChanges();

    expect(root().querySelector('.lives-field generic-segmented')).not.toBeNull();
  });

  it('shows neither lives nor challenge limits on a reading node', async () => {
    await openNode({ nodeType: 'theory' });
    component.activeTab.set('availability');
    fixture.detectChanges();

    expect(root().querySelector('.lives-field')).toBeNull();
    expect(root().textContent).not.toContain(es.entityEditor.sections.challengeLimits);
    expect(root().textContent).not.toContain(es.entityEditor.allowedRetries);
  });

  it('keeps the long explanations out of the flow: an info icon opens the tooltip', async () => {
    await openNode({ nodeType: 'practical-challenge' });
    component.activeTab.set('availability');
    fixture.detectChanges();

    const labels = Array.from(root().querySelectorAll('generic-tooltip button')).map(
      button => button.getAttribute('aria-label') ?? '',
    );
    expect(labels.length).toBe(4);
    expect(labels.join(' ')).toContain(es.entityEditor.helpAbout.split('{{')[0].trim());
    expect(root().textContent).not.toContain(es.entityEditor.windowHint);
  });
});
