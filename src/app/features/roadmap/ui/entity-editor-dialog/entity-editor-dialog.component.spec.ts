import { ComponentFixture, TestBed } from '@angular/core/testing';

import type { MaterialChoices } from '../../data-access/roadmap/roadmap.models';
import { EntityEditorDialogComponent, type EditorResult } from './entity-editor-dialog.component';

const READY: MaterialChoices = {
  status: 'ready',
  materials: [
    { contentId: 'mat-1', title: 'Guía de lectura' },
    { contentId: 'mat-2', title: 'Apunte teórico' },
  ],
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
    TestBed.configureTestingModule({ imports: [EntityEditorDialogComponent] });
  });

  it('offers no material plus the files of the unit, with the linked one selected', async () => {
    await open(READY, 'mat-2');

    expect(component.materialOptions().map(option => option.label)).toEqual([
      'Sin material',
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

  it('saves null to unlink when the teacher picks no material', async () => {
    await open(READY, 'mat-1');

    component.contentId.set('');

    expect(saved().contentId).toBeNull();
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

  function biomeSelect(): HTMLSelectElement {
    const select = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('select'),
    ).find(s => Array.from(s.options).some(o => o.value === 'meadow'));
    if (!select) throw new Error('The biome select is not rendered');
    return select;
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [EntityEditorDialogComponent] });
  });

  it('offers the zombie biome next to the others', async () => {
    await openSection();

    const zombie = Array.from(biomeSelect().options).find(o => o.value === 'zombie');
    expect(zombie).toBeDefined();
    expect(zombie?.textContent).toContain('Zombie');
  });

  it('selects the zombie biome when the section already has it', async () => {
    await openSection('zombie');

    expect(component.biome()).toBe('zombie');
  });

  it('picks the zombie biome from the select and saves it', async () => {
    await openSection();
    const select = biomeSelect();

    select.value = 'zombie';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(component.biome()).toBe('zombie');
    expect(saved().biome).toBe('zombie');
  });

  it('falls back to meadow for an unknown value', async () => {
    await openSection();
    const select = biomeSelect();
    const unknown = document.createElement('option');
    unknown.value = 'atlantis';
    select.add(unknown);

    select.value = 'atlantis';
    select.dispatchEvent(new Event('change'));

    expect(component.biome()).toBe('meadow');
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

  function biomeSelect(): HTMLSelectElement {
    const select = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('select'),
    ).find(s => Array.from(s.options).some(o => o.value === 'meadow'));
    if (!select) throw new Error('The biome select is not rendered');
    return select;
  }

  function saved(): EditorResult {
    let result: EditorResult | undefined;
    component.saveResult.subscribe(r => (result = r));
    component.save();
    if (!result) throw new Error('The dialog did not emit a result');
    return result;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [EntityEditorDialogComponent] });
  });

  it('offers the cemetery biome next to the others', async () => {
    await openSection();

    const cemetery = Array.from(biomeSelect().options).find(o => o.value === 'cemetery');
    expect(cemetery).toBeDefined();
    expect(cemetery?.textContent).toContain('Cementerio');
  });

  it('selects the cemetery biome when the section already has it', async () => {
    await openSection('cemetery');

    expect(component.biome()).toBe('cemetery');
  });

  it('picks the cemetery biome from the select and saves it', async () => {
    await openSection();
    const select = biomeSelect();

    select.value = 'cemetery';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(component.biome()).toBe('cemetery');
    expect(saved().biome).toBe('cemetery');
  });
});
