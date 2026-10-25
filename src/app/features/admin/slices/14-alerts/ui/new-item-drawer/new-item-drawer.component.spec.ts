import { ComponentFixture, TestBed } from '@angular/core/testing';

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

  it('render_whenDrawerIsClosed_rendersNothing', () => {
    // GIVEN
    fixture.componentRef.setInput('open', false);

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(root().querySelector('generic-drawer')).toBeNull();
  });

  it('render_whenDrawerIsOpen_offersAlertAndThresholdCards', () => {
    // GIVEN
    const text = root().textContent ?? '';

    // WHEN / THEN
    expect(text).toContain('Nueva alerta');
    expect(text).toContain('Nuevo umbral');
  });

  it('choose_whenAlertSelected_emitsAlert', () => {
    // GIVEN
    const selectedKind = 'alert';

    // WHEN
    component.choose(selectedKind);

    // THEN
    expect(chosen).toEqual(['alert']);
  });

  it('choose_whenThresholdSelected_emitsThreshold', () => {
    // GIVEN
    const selectedKind = 'threshold';

    // WHEN
    component.choose(selectedKind);

    // THEN
    expect(chosen).toEqual(['threshold']);
  });

  it('choose_whenValueIsUnknownOrUndefined_emitsNothing', () => {
    // GIVEN
    const unknownKind = 'other';

    // WHEN
    component.choose(undefined);
    component.choose(unknownKind);

    // THEN
    expect(chosen).toEqual([]);
  });

  it('render_whenDrawerIsOpen_doesNotRenderContinueButton', () => {
    // GIVEN
    const renderedText = root().textContent ?? '';

    // WHEN / THEN
    expect(renderedText.includes('Continuar')).toBe(false);
  });

  it('close_whenInvoked_emitsClosed', () => {
    // GIVEN
    root().querySelector<HTMLButtonElement>('generic-drawer button[aria-label="Cerrar"]')?.click();

    // WHEN
    component.close();

    // THEN
    expect(closedCount).toBeGreaterThanOrEqual(1);
    expect(chosen).toEqual([]);
  });
});
