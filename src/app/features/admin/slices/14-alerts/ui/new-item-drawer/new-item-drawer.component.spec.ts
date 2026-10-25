import { ComponentFixture, TestBed } from '@angular/core/testing';

import { expect } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { NewAlertItemDrawerComponent, NewAlertItemKind } from './new-item-drawer.component';

describe('NewAlertItemDrawerComponent', () => {
  let component: NewAlertItemDrawerComponent;
  let fixture: ComponentFixture<NewAlertItemDrawerComponent>;
  let chosen: NewAlertItemKind[];
  let closedCount: number;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NewAlertItemDrawerComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(NewAlertItemDrawerComponent);
    component = fixture.componentInstance;
    chosen = [];
    closedCount = 0;
    component.chosen.subscribe(kind => chosen.push(kind));
    component.closed.subscribe(() => closedCount++);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  it('closed_rendersNothing', () => {
    // GIVEN / WHEN
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();

    // THEN
    expect(root().querySelector('generic-drawer')).toBeNull();
  });

  it('open_offersAnAlertAndAThresholdCard', () => {
    // GIVEN / WHEN: opened in beforeEach

    // THEN
    const text = root().textContent ?? '';
    expect(text).toContain('Nueva alerta');
    expect(text).toContain('Nuevo umbral');
  });

  it('pickCard_alert_emitsAlertAtOnce', () => {
    // GIVEN / WHEN
    component.choose('alert');

    // THEN
    expect(chosen).toEqual(['alert']);
  });

  it('pickCard_threshold_emitsThresholdAtOnce', () => {
    // GIVEN / WHEN
    component.choose('threshold');

    // THEN
    expect(chosen).toEqual(['threshold']);
  });

  it('pickCard_unknownValue_emitsNothing', () => {
    // GIVEN / WHEN
    component.choose(undefined);
    component.choose('other');

    // THEN
    expect(chosen).toEqual([]);
  });

  it('noContinueButton_theCardIsTheWholeDecision', () => {
    // GIVEN / WHEN / THEN
    expect((root().textContent ?? '').includes('Continuar')).toBe(false);
  });

  it('close_emitsClosed', () => {
    // GIVEN / WHEN
    root().querySelector<HTMLButtonElement>('generic-drawer button[aria-label="Cerrar"]')?.click();
    component.close();

    // THEN
    expect(closedCount).toBeGreaterThanOrEqual(1);
    expect(chosen).toEqual([]);
  });
});
