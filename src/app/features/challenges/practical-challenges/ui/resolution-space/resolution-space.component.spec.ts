import { ComponentFixture, TestBed } from '@angular/core/testing';

import { WorkspaceFileDto } from '../../data-access/practical-challenges.models';
import { ResolutionSpaceComponent } from './resolution-space.component';

describe('ResolutionSpaceComponent', () => {
  let fixture: ComponentFixture<ResolutionSpaceComponent>;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  const tabs = (): HTMLButtonElement[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.resolution-space__tab'));

  const files: WorkspaceFileDto[] = [
    { path: 'src/Main.java', content: 'class Main {}' },
    { path: 'src/Solver.java', content: 'class Solver {}' },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ResolutionSpaceComponent] });
    fixture = TestBed.createComponent(ResolutionSpaceComponent);
  });

  it('renders the resolution space with its title and header', () => {
    fixture.detectChanges();

    expect(nativeText()).toContain('Espacio de resolución');
    expect(nativeText()).toContain('Listo para resolver.');
  });

  it('seeds the buffer with the first file and exposes a tab per file', () => {
    fixture.componentRef.setInput('files', files);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.activePath()).toBe('src/Main.java');
    expect(component.buffer()).toBe('class Main {}');

    const labels = tabs().map(tab => tab.textContent?.trim());
    expect(labels).toEqual(['Main.java', 'Solver.java']);
  });

  it('switches the buffer to the selected file tab', () => {
    fixture.componentRef.setInput('files', files);
    fixture.detectChanges();

    tabs()[1].click();
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.activePath()).toBe('src/Solver.java');
    expect(component.buffer()).toBe('class Solver {}');
  });

  it('re-seeds the buffer when the file list changes externally', () => {
    fixture.componentRef.setInput('files', files);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.buffer.set('class Main { void run() {} }');
    fixture.detectChanges();

    fixture.componentRef.setInput('files', [
      { path: 'src/Main.java', content: 'class Main { void newMethod() {} }' },
    ]);
    fixture.detectChanges();

    expect(component.buffer()).toBe('class Main { void newMethod() {} }');
  });

  it('shows a reading-only hint on submitted attempts', () => {
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();

    expect(nativeText()).toContain('solo lectura');
  });

  it('shows an empty-project message when there are no files', () => {
    fixture.componentRef.setInput('files', []);
    fixture.detectChanges();

    expect(nativeText()).toContain('aún no tiene archivos');
    expect(tabs().length).toBe(0);
  });

  it('keeps a trackable basename for every file path', () => {
    const component = fixture.componentInstance;
    expect(component.basename('src/Main.java')).toBe('Main.java');
    expect(component.basename('Main.java')).toBe('Main.java');
  });

  describe('save and submit actions', () => {
    const actionButtons = (): HTMLElement[] =>
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll(
          '.resolution-space__actions generic-button',
        ),
      );

    it('emits saveRequested with the active buffer content merged in', () => {
      fixture.componentRef.setInput('files', files);
      fixture.detectChanges();
      const component = fixture.componentInstance;
      component.buffer.set('class Main { /* edited */ }');
      fixture.detectChanges();

      let emitted: WorkspaceFileDto[] | undefined;
      component.saveRequested.subscribe(emittedFiles => (emitted = emittedFiles));
      actionButtons()[0].click();

      expect(emitted).toEqual([
        { path: 'src/Main.java', content: 'class Main { /* edited */ }' },
        { path: 'src/Solver.java', content: 'class Solver {}' },
      ]);
    });

    it('hides save and submit actions when read-only', () => {
      fixture.componentRef.setInput('files', files);
      fixture.componentRef.setInput('readOnly', true);
      fixture.detectChanges();

      expect(actionButtons().length).toBe(0);
    });

    it('opens the confirmation modal without emitting submitRequested on Entregar', () => {
      fixture.componentRef.setInput('files', files);
      fixture.detectChanges();
      const component = fixture.componentInstance;
      let emitted = false;
      component.submitRequested.subscribe(() => (emitted = true));

      actionButtons()[1].click();

      expect(component.confirmOpen()).toBe(true);
      expect(emitted).toBe(false);
    });

    it('emits submitRequested with the merged files once the entrega is confirmed', () => {
      fixture.componentRef.setInput('files', files);
      fixture.detectChanges();
      const component = fixture.componentInstance;
      component.confirmOpen.set(true);

      let emitted: WorkspaceFileDto[] | undefined;
      component.submitRequested.subscribe(emittedFiles => (emitted = emittedFiles));
      component.confirmSubmit();

      expect(emitted).toEqual(files);
      expect(component.confirmOpen()).toBe(false);
    });
  });
});
