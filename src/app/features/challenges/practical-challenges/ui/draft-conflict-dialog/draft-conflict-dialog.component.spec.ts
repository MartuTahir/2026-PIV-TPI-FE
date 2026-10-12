import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { WorkspaceFileDto } from '../../data-access/practical-challenges.models';
import { DraftConflictDialogComponent } from './draft-conflict-dialog.component';

describe('DraftConflictDialogComponent', () => {
  let fixture: ComponentFixture<DraftConflictDialogComponent>;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  const actionButtons = (): HTMLElement[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'));

  const saved: WorkspaceFileDto[] = [
    { path: 'src/Main.java', content: 'class Main {}' },
    { path: 'src/Solver.java', content: 'class Solver {}' },
  ];

  const draft: WorkspaceFileDto[] = [
    { path: 'src/Main.java', content: 'class Main { /* draft */ }' },
    { path: 'src/Solver.java', content: 'class Solver {}' },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DraftConflictDialogComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(DraftConflictDialogComponent);
  });

  const openDialog = (): void => {
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('original', saved);
    fixture.componentRef.setInput('modified', draft);
    fixture.detectChanges();
  };

  it('states the conflict and lists the differing files', () => {
    openDialog();

    const component = fixture.componentInstance;
    expect(component.changes()).toEqual([{ path: 'src/Main.java', kind: 'modified' }]);
    expect(nativeText()).toContain('Tenés cambios sin guardar');
    expect(nativeText()).toContain('src/Main.java');
  });

  it('emits keep when the student keeps the draft', () => {
    openDialog();
    let kept = false;
    fixture.componentInstance.keep.subscribe(() => (kept = true));

    actionButtons()[1].click();

    expect(kept).toBe(true);
  });

  it('emits discard when the student discards the draft', () => {
    openDialog();
    let discarded = false;
    fixture.componentInstance.discard.subscribe(() => (discarded = true));

    actionButtons()[0].click();

    expect(discarded).toBe(true);
  });
});
