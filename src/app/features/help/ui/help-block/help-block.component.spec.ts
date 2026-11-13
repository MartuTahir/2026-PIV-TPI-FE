import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { HelpBlockItem, HelpBlockType } from '../../data-access/help-manual.models';
import { HelpBlockComponent } from './help-block.component';

const item = (label: string | null, text: string, children: string[] = []): HelpBlockItem => ({
  label,
  text,
  children,
});

describe('HelpBlockComponent', () => {
  let fixture: ComponentFixture<HelpBlockComponent>;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const render = (type: HelpBlockType, items: HelpBlockItem[]): void => {
    fixture.componentRef.setInput('block', { type, label: '', page: 1, items });
    fixture.componentRef.setInput('headingId', `help-block-${type}`);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HelpBlockComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(HelpBlockComponent);
  });

  it('titles the block from its type, not from the server label', () => {
    render('LOGICA', [item('Condiciones previas', 'Rol de administrador.')]);
    expect(host().querySelector('h2')?.textContent?.trim()).toBe('Cómo funciona');
    expect(host().querySelector('h2')?.id).toBe('help-block-LOGICA');
  });

  it('numbers the steps and nests a sub-heading with its own steps', () => {
    render('PROCEDIMIENTO', [
      item(null, 'Tocá «Nuevo umbral».'),
      item('Recordatorio a un alumno', '', ['En la fila, tocá «Enviar».', 'Tocá «Enviar».']),
    ]);
    expect(host().querySelectorAll('ol.steps')).toHaveLength(2);
    expect(host().querySelector('h3')?.textContent?.trim()).toBe('Recordatorio a un alumno');
    expect(host().querySelectorAll('ol.steps')[1].querySelectorAll('li')).toHaveLength(2);
  });

  it('shows the first outcome as a callout and the rest as text', () => {
    render('RESULTADO', [
      item('Respuesta visual inmediata', 'Aparece el aviso.'),
      item('Transición de estados', 'La alerta sigue su ciclo.'),
    ]);
    expect(host().querySelector('generic-callout')?.textContent).toContain('Aparece el aviso.');
    expect(host().querySelector('p')?.textContent).toContain('La alerta sigue su ciclo.');
  });

  it('turns each error into a disclosure and the limits into one warning', () => {
    render('ERRORES', [
      item('Resolución de errores frecuentes', ''),
      item('«No se pudo enviar»', 'Esperá y probá de nuevo.'),
      item('Reversibilidad', 'No se puede deshacer.'),
    ]);
    expect(host().querySelectorAll('generic-disclosure')).toHaveLength(1);
    expect(host().querySelector('generic-callout')?.textContent).toContain('No se puede deshacer.');
  });

  it('shows text with markup characters as text', () => {
    render('LOGICA', [item(null, '<img src=x onerror=alert(1)>')]);
    expect(host().querySelector('img')).toBeNull();
    expect(host().textContent).toContain('<img src=x');
  });
});
