import { type DebugElement } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ResourceWizardComponent } from './resource-wizard.component';
import { MAX_BATCH_RESOURCES, type ResourceUploadPort } from './resource-wizard.batch';
import type { ResourceUploadEvent } from './resource-wizard.upload';

function el(debug: DebugElement): HTMLElement {
  return debug.nativeElement as HTMLElement;
}

function pdf(): File {
  return new File(['contenido'], 'apunte-unidad-2.pdf', { type: 'application/pdf' });
}

describe('ResourceWizardComponent: the batch', () => {
  async function create(
    port: ResourceUploadPort | null = null,
  ): Promise<ComponentFixture<ResourceWizardComponent>> {
    await TestBed.configureTestingModule({
      imports: [ResourceWizardComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(ResourceWizardComponent);
    fixture.componentRef.setInput('uploadPort', port);
    fixture.detectChanges();
    return fixture;
  }

  function listItems(fixture: ComponentFixture<ResourceWizardComponent>): DebugElement[] {
    return fixture.debugElement.queryAll(By.css('.items > li'));
  }

  function footerButton(
    fixture: ComponentFixture<ResourceWizardComponent>,
    key: string,
  ): DebugElement | undefined {
    return fixture.debugElement
      .queryAll(By.css('.footer generic-button'))
      .find(button => el(button).textContent.trim() === key);
  }

  it('lists every resource with its state: missing parts, then ready', async () => {
    const fixture = await create();
    const batch = fixture.componentInstance.batch;
    batch.add();
    const first = batch.items()[0];
    first.state.pickKind('link');
    first.state.patch({ title: 'Guía', linkUrl: 'https://example.com/guia' });
    fixture.detectChanges();

    const items = listItems(fixture);
    expect(items).toHaveLength(2);
    expect(el(items[0]).textContent).toContain('resourceWizard.batch.ready');
    expect(el(items[1]).textContent).toContain('resourceWizard.batch.missing');
  });

  it('shows the state of a resource after the teacher tried to continue', async () => {
    const fixture = await create();
    fixture.componentInstance.batch.state.showErrors(1);
    fixture.detectChanges();

    expect(el(listItems(fixture)[0]).querySelector('.item-status')?.classList).toContain('bad');
  });

  it('adds up to eight resources and then says the batch is full', async () => {
    const fixture = await create();
    const batch = fixture.componentInstance.batch;
    for (let i = 1; i < MAX_BATCH_RESOURCES; i++) batch.add();
    fixture.detectChanges();

    expect(listItems(fixture)).toHaveLength(MAX_BATCH_RESOURCES);
    const addButton = el(fixture.debugElement.query(By.css('.addtab'))) as HTMLButtonElement;
    expect(addButton.disabled).toBe(true);
    expect(el(fixture.debugElement).textContent).toContain('resourceWizard.list.full');
  });

  it('removes a resource from the row menu, but the last one has no menu', async () => {
    const fixture = await create();
    expect(fixture.debugElement.query(By.css('.item-actions'))).toBeNull();

    fixture.componentInstance.batch.add();
    fixture.detectChanges();
    expect(fixture.debugElement.queryAll(By.css('.item-actions'))).toHaveLength(2);
  });

  it('opens the phone list from its toggle, and closes it after a pick', async () => {
    const fixture = await create();
    fixture.componentInstance.batch.add();
    fixture.detectChanges();
    const list = el(fixture.debugElement.query(By.css('.resource-list')));
    const toggle = el(fixture.debugElement.query(By.css('.list-toggle')));

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    fixture.detectChanges();
    expect(list.classList).toContain('open');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    el(listItems(fixture)[0].query(By.css('.item-pick'))).click();
    fixture.detectChanges();
    expect(list.classList).not.toContain('open');
  });

  it('waits for the upload of a file before the final button, and enables it when it ends', async () => {
    const events = new Subject<ResourceUploadEvent>();
    const port: ResourceUploadPort = {
      start: () => events.asObservable(),
      discard: () => undefined,
      describe: () => 'sin detalle',
    };
    const fixture = await create(port);
    const component = fixture.componentInstance;
    // The file picker lives inside the file type, so the teacher picks the type first.
    component.batch.state.pickKind('file');
    component.batch.attachFile(component.batch.active().id, pdf());
    component.batch.goTo(2);
    component.batch.goTo(3);
    fixture.detectChanges();

    const waiting = footerButton(fixture, 'resourceWizard.actions.waitingOne');
    expect(waiting).toBeDefined();
    expect(el(waiting!).querySelector<HTMLButtonElement>('button')!.disabled).toBe(true);
    expect(component.batch.pendingUploads()).toBe(1);

    events.next({ kind: 'created', contentId: 'c1' });
    events.next({ kind: 'done', contentId: 'c1', rowVersion: 1 });
    fixture.detectChanges();

    expect(footerButton(fixture, 'resourceWizard.actions.waitingOne')).toBeUndefined();
    const finish = footerButton(fixture, 'resourceWizard.actions.finishOne');
    expect(finish).toBeDefined();
    expect(el(finish!).querySelector<HTMLButtonElement>('button')!.disabled).toBe(false);
  });

  it('asks before continuing when a resource keeps content of another kind', async () => {
    const fixture = await create();
    const state = fixture.componentInstance.state;
    state.patch({ title: 'Texto' });
    state.pickKind('text');
    state.patch({ markdown: '# Hola' });
    state.pickKind('link');
    state.patch({ linkUrl: 'https://example.com/guia' });
    fixture.detectChanges();

    footerButton(fixture, 'resourceWizard.actions.next')?.triggerEventHandler('click', null);
    fixture.detectChanges();

    expect(state.step()).toBe(1);
    expect(fixture.debugElement.query(By.css('generic-confirm-modal'))).not.toBeNull();
  });
});
