import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, RouterLink } from '@angular/router';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';
import { GenericButton, GenericSpinner } from '@2026-p4-fe/ui';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { HarborPageComponent } from './harbor-page.component';

describe('HarborPageComponent', () => {
  let fixture: ComponentFixture<HarborPageComponent>;
  let component: HarborPageComponent;
  let root: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HarborPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: (): string => 'cohort-123' },
              queryParamMap: { get: (): null => null },
            },
            params: of({ cohortId: 'cohort-123' }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(HarborPageComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('cohortId', 'cohort-123');
    fixture.detectChanges();
    root = fixture.nativeElement as HTMLElement;
  });

  it('renders harbor page shell with accessible title and landmark', () => {
    expect(component).toBeTruthy();
    expect(root.querySelector('.harbor')?.getAttribute('aria-label')).toContain(
      'Muelle del archipiélago',
    );
    expect(root.querySelector('main')).toBeNull();
  });

  it('renders loading spinner and placeholder', () => {
    const spinner = fixture.debugElement.query(By.directive(GenericSpinner));
    expect(spinner).not.toBeNull();
    expect(root.textContent).toContain('Cargando muelle...');
  });

  it('renders back button linking to course detail', () => {
    const backBtn = fixture.debugElement.query(By.directive(GenericButton));
    expect(backBtn).not.toBeNull();
    const btnEl = backBtn.nativeElement as HTMLElement;
    expect(btnEl.textContent).toContain('Volver al curso');

    const routerLink = fixture.debugElement
      .query(By.directive(RouterLink))
      ?.injector.get(RouterLink);
    expect(routerLink?.urlTree?.toString()).toBe('/courses/cohort-123');
  });
});
