import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { PanelDirectoryPerson } from '../../data-access/chat-panel.models';
import { ChatComposeListComponent } from './chat-compose-list.component';

const PEOPLE: readonly PanelDirectoryPerson[] = [
  { userId: 'ana', name: 'Ana Gómez', legajo: null, role: 'STUDENT' },
  { userId: 'luis', name: 'Luis Paz', legajo: null, role: 'PROFESSOR' },
];

describe('ChatComposeListComponent', () => {
  let fixture: ComponentFixture<ChatComposeListComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const names = (): string[] =>
    Array.from(element().querySelectorAll('.compose-row')).map(row => row.textContent ?? '');

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ChatComposeListComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ChatComposeListComponent);
    fixture.componentRef.setInput('people', PEOPLE);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  it('lists every person it is given, without filtering them again by name', () => {
    expect(names()).toHaveLength(2);
    expect(names()[0]).toContain('Ana Gómez');
    expect(names()[1]).toContain('Luis Paz');
  });

  it('says it is searching, instead of "no one", while the search waits for its answer', () => {
    fixture.componentRef.setInput('people', []);
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();

    expect(element().textContent).toContain('Buscando personas');
    expect(element().textContent).not.toContain('No hay participantes');
  });

  it('says there is no one when the search ended empty', () => {
    fixture.componentRef.setInput('people', []);
    fixture.detectChanges();

    expect(element().textContent).toContain('No hay participantes');
  });

  it('emits the chosen person to write to', () => {
    const written = vi.fn();
    fixture.componentInstance.write.subscribe(written);

    element().querySelector<HTMLButtonElement>('.compose-row button')?.click();

    expect(written).toHaveBeenCalledWith(PEOPLE[0]);
  });

  it('keeps who was marked when the list changes to the result of another search', () => {
    const created = vi.fn();
    fixture.componentInstance.create.subscribe(created);
    element().querySelector<HTMLInputElement>('.compose-row input[type="checkbox"]')?.click();
    fixture.componentRef.setInput('people', [PEOPLE[1]]);
    fixture.detectChanges();

    element().querySelector<HTMLButtonElement>('.compose-create button')?.click();
    fixture.detectChanges();
    element().querySelector<HTMLButtonElement>('.compose-name button')?.click();

    expect(created).toHaveBeenCalledWith({ title: '', memberIds: ['ana'] });
  });
});
