import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ResolutionSpaceComponent } from './resolution-space.component';

describe('ResolutionSpaceComponent', () => {
  let fixture: ComponentFixture<ResolutionSpaceComponent>;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ResolutionSpaceComponent] });
    fixture = TestBed.createComponent(ResolutionSpaceComponent);
  });

  it('renders the resolution space with its title and header', () => {
    fixture.detectChanges();

    expect(nativeText()).toContain('Espacio de resolución');
    expect(nativeText()).toContain('Listo para resolver.');
  });

  it('shows a reading-only hint on submitted attempts', () => {
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();

    expect(nativeText()).toContain('solo lectura');
  });

  // DRAFT OFF: backend dropped draft. Restore on Git integration.
  //
  // import { ComponentFixture, TestBed } from '@angular/core/testing';
  //
  // import { ResolutionSpaceComponent } from './resolution-space.component';
  //
  // describe('ResolutionSpaceComponent', () => {
  //   let fixture: ComponentFixture<ResolutionSpaceComponent>;
  //
  //   const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';
  //   const queryButton = (): HTMLButtonElement | null =>
  //     (fixture.nativeElement as HTMLElement).querySelector('button');
  //
  //   beforeEach(() => {
  //     TestBed.configureTestingModule({ imports: [ResolutionSpaceComponent] });
  //     fixture = TestBed.createComponent(ResolutionSpaceComponent);
  //   });
  //
  //   it('seeds the buffer with the last saved draft and keeps the save disabled until it changes', () => {
  //     fixture.componentRef.setInput('draftCode', 'class Main {}');
  //     fixture.detectChanges();
  //
  //     const component = fixture.componentInstance;
  //     expect(component.draft()).toBe('class Main {}');
  //     expect(component.dirty()).toBe(false);
  //
  //     const button = queryButton()!;
  //     expect(button.disabled).toBe(true);
  //   });
  //
  //   it('shows unsaved-changes status and emits a save request when the buffer changed', () => {
  //     fixture.componentRef.setInput('draftCode', 'class Main {}');
  //     fixture.detectChanges();
  //
  //     const component = fixture.componentInstance;
  //     component.draft.set('class Main { void run() {} }');
  //     fixture.detectChanges();
  //
  //     expect(component.dirty()).toBe(true);
  //     expect(nativeText()).toContain('Cambios sin guardar');
  //
  //     let emitted = '';
  //     component.saveRequest.subscribe(content => (emitted = content));
  //     const button = queryButton()!;
  //     expect(button.disabled).toBe(false);
  //     button.click();
  //     expect(emitted).toBe('class Main { void run() {} }');
  //   });
  //
  //   it('hides the save button and refuses save requests on read-only spaces', () => {
  //     fixture.componentRef.setInput('draftCode', 'class Main {}');
  //     fixture.componentRef.setInput('readOnly', true);
  //     fixture.detectChanges();
  //
  //     expect(queryButton()).toBeNull();
  //
  //     const component = fixture.componentInstance;
  //     component.draft.set('class Main { void run() {} }');
  //     fixture.detectChanges();
  //
  //     let emitted = false;
  //     component.saveRequest.subscribe(() => (emitted = true));
  //     component.save();
  //     expect(emitted).toBe(false);
  //   });
  //
  //   it('clears the dirty state when the saved draft is updated externally', () => {
  //     fixture.componentRef.setInput('draftCode', 'a');
  //     fixture.detectChanges();
  //
  //     const component = fixture.componentInstance;
  //     component.draft.set('b');
  //     fixture.detectChanges();
  //     expect(component.dirty()).toBe(true);
  //
  //     fixture.componentRef.setInput('draftCode', 'b');
  //     fixture.detectChanges();
  //     expect(component.dirty()).toBe(false);
  //   });
  // });
});
