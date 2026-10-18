import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n, spanishSubset } from '../../../../../../core/i18n/i18n-testing';
import { TestTreeStatus } from '../../data-access/test-tree/test-tree.models';
import { TEST_CLASSES } from '../../data-access/test-tree/testing/test-classes.fixture';
import { ClassMethodsSelectorComponent } from './class-methods-selector.component';

const BASIC = 'ar.edu.utn.dijkstra.BasicDijkstraTest';

describe('ClassMethodsSelectorComponent', () => {
  let fixture: ComponentFixture<ClassMethodsSelectorComponent>;
  let host: HTMLElement;
  let classChanges: string[];
  let methodChanges: string[][];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ClassMethodsSelectorComponent],
      providers: [provideFakeI18n(spanishSubset('autoGrading'))],
    });
    fixture = TestBed.createComponent(ClassMethodsSelectorComponent);
    host = fixture.nativeElement as HTMLElement;
    classChanges = [];
    methodChanges = [];
    fixture.componentInstance.classNameChange.subscribe(value => classChanges.push(value));
    fixture.componentInstance.methodsChange.subscribe(value => methodChanges.push([...value]));
  });

  function render(inputs: {
    status?: TestTreeStatus;
    selectsMethods?: boolean;
    className?: string;
    methods?: string[];
  }): void {
    const status = inputs.status ?? 'tree';
    fixture.componentRef.setInput('treeStatus', status);
    fixture.componentRef.setInput('classes', status === 'tree' ? TEST_CLASSES : []);
    fixture.componentRef.setInput('selectsMethods', inputs.selectsMethods ?? true);
    fixture.componentRef.setInput('className', inputs.className ?? '');
    fixture.componentRef.setInput('methods', inputs.methods ?? []);
    fixture.detectChanges();
  }

  const select = (): HTMLSelectElement | null => host.querySelector('select');
  const checkboxes = (): HTMLInputElement[] =>
    Array.from(host.querySelectorAll<HTMLInputElement>('generic-checkbox input'));

  it('emits the chosen class and then shows its methods with the counter', () => {
    render({});
    const control = select();
    if (!control) {
      throw new Error('class select not rendered');
    }
    control.value = BASIC;
    control.dispatchEvent(new Event('change'));
    expect(classChanges).toEqual([BASIC]);

    render({ className: BASIC, methods: ['testGrafoVacio', 'testPesoCero'] });

    expect(checkboxes().length).toBe(6);
    expect(checkboxes().filter(box => box.checked).length).toBe(2);
    expect(host.textContent).toContain('2 de 6 elegidos');
    expect(host.textContent).toContain('Encontrada en el repo de tests.');
  });

  it('emits the methods in tree order when a checkbox is toggled', () => {
    render({ className: BASIC, methods: ['testPesoCero'] });

    const first = checkboxes()[0];
    first.checked = true;
    first.dispatchEvent(new Event('change'));

    expect(methodChanges).toEqual([['testCaminoDirectoDosNodos', 'testPesoCero']]);
  });

  it('keeps every method when two checkboxes change before the next render', () => {
    render({ className: BASIC, methods: [] });

    const [first, , third] = checkboxes();
    first.checked = true;
    first.dispatchEvent(new Event('change'));
    third.checked = true;
    third.dispatchEvent(new Event('change'));

    expect(methodChanges).toEqual([
      ['testCaminoDirectoDosNodos'],
      ['testCaminoDirectoDosNodos', 'testGrafoVacio'],
    ]);
  });

  it('shows a chosen method the class no longer has, so it can be unchecked', () => {
    render({ className: BASIC, methods: ['testPesoCero', 'testBorrado'] });

    const gone = checkboxes()[6];
    expect(checkboxes().length).toBe(7);
    expect(gone.checked).toBe(true);
    expect(host.textContent).toContain('testBorrado (ya no está en la clase)');

    gone.checked = false;
    gone.dispatchEvent(new Event('change'));

    expect(methodChanges).toEqual([['testPesoCero']]);
  });

  it('shows an error on a methods card without methods', () => {
    render({ className: BASIC, methods: [] });

    expect(host.textContent).toContain('Elegí al menos un método');
  });

  it('hides the methods on a whole-class card', () => {
    render({ selectsMethods: false, className: BASIC });

    expect(checkboxes().length).toBe(0);
    expect(host.textContent).not.toContain('Elegí al menos un método');
  });

  it('keeps a class that is no longer in the tree as an option and shows the error', () => {
    render({ selectsMethods: false, className: 'ar.edu.utn.Gone' });

    const options = Array.from(select()?.options ?? []).map(option => option.value);
    expect(options).toContain('ar.edu.utn.Gone');
    expect(host.textContent).toContain('La clase ya no está en el repo de tests');
  });

  it('switches to typed names with a notice in manual mode', () => {
    render({ status: 'manual', className: 'ar.edu.9utn.Foo', methods: ['ok', 'class'] });

    const inputs = Array.from(host.querySelectorAll<HTMLInputElement>('generic-input input'));
    expect(inputs.length).toBe(2);
    expect(host.textContent).toContain(
      'La plantilla no tiene clases de test privadas (tests/src/test/java); escribí los nombres a mano.',
    );
    expect(host.textContent).toContain('El nombre de la clase no es válido');
    expect(host.textContent).toContain('"class" no es un nombre de método válido.');

    inputs[1].value = 'testUno, testDos';
    inputs[1].dispatchEvent(new Event('input'));
    expect(methodChanges).toEqual([['testUno', 'testDos']]);
  });
});
