import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ArcadeSelectComponent } from './arcade-select.component';

describe('ArcadeSelectComponent', () => {
  let fixture: ComponentFixture<ArcadeSelectComponent>;

  const options = [
    { value: 'ALL', label: 'Todos los desafíos' },
    { value: 'PRACTICAL_ONLY', label: 'Solo prácticos' },
  ];

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function nativeSelect(): HTMLSelectElement {
    return element().querySelector<HTMLSelectElement>('generic-select select')!;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ArcadeSelectComponent] }).compileComponents();
    fixture = TestBed.createComponent(ArcadeSelectComponent);
    fixture.componentRef.setInput('label', 'Desafíos donde aplica');
    fixture.componentRef.setInput('placeholder', 'Elegí dónde aplica');
    fixture.componentRef.setInput('options', options);
    fixture.detectChanges();
  });

  it('forwards the label, the placeholder and the options to the kit select', () => {
    expect(element().querySelector('generic-select label')?.textContent).toContain(
      'Desafíos donde aplica',
    );
    expect([...nativeSelect().options].map(option => option.textContent?.trim())).toEqual([
      'Elegí dónde aplica',
      'Todos los desafíos',
      'Solo prácticos',
    ]);
  });

  it('forwards the current value and the error', () => {
    fixture.componentRef.setInput('value', 'PRACTICAL_ONLY');
    fixture.componentRef.setInput('error', 'Elegí dónde aplica.');
    fixture.detectChanges();

    expect(nativeSelect().value).toBe('PRACTICAL_ONLY');
    expect(element().querySelector('generic-select .tpi-err')?.textContent).toContain(
      'Elegí dónde aplica.',
    );
  });

  it('emits the picked value', () => {
    const picked: string[] = [];
    fixture.componentInstance.valueChange.subscribe(value => picked.push(value));

    nativeSelect().value = 'ALL';
    nativeSelect().dispatchEvent(new Event('change'));

    expect(picked).toEqual(['ALL']);
  });

  it('forwards the disabled state', () => {
    expect(nativeSelect().disabled).toBe(false);

    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    expect(nativeSelect().disabled).toBe(true);
  });
});
