import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { MeResponse, Role } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { CatalogManagePageComponent } from './catalog-manage-page.component';

function meWithRole(role: Role): MeResponse {
  return {
    id: 'u-1',
    firstNames: 'Test',
    lastNames: 'User',
    email: 'test@frc.utn.edu.ar',
    role,
    accountStatus: 'ACTIVE',
    mustChangePassword: false,
    firstLogin: false,
    guidedTourCompleted: true,
    emailVerified: true,
  };
}

const CATALOG_URL = '/api/market/courses/C1/catalog/manage';

describe('CatalogManagePageComponent · forbidden state (professor-catalog-entry ext. 1)', () => {
  let fixture: ComponentFixture<CatalogManagePageComponent>;
  let http: HttpTestingController;

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(): string {
    return element().textContent?.replace(/\s+/g, ' ') ?? '';
  }

  async function renderAs(role: Role): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [CatalogManagePageComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    TestBed.inject(TokenStoreService).setFromMe(meWithRole(role));
    http = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(CatalogManagePageComponent);
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.detectChanges();
  }

  afterEach(() => {
    try {
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('shows the forbidden state and makes no request for a STUDENT', async () => {
    await renderAs('STUDENT');

    expect(text()).toContain('No tenés permisos para gestionar esta vitrina');
    http.expectNone(() => true);
  });

  it('loads the catalog and renders the dashboard for a PROFESSOR', async () => {
    await renderAs('PROFESSOR');

    http.expectOne(CATALOG_URL).flush([]);
    fixture.detectChanges();

    expect(text()).toContain('Gestión del catálogo');
    expect(text()).not.toContain('No tenés permisos para gestionar esta vitrina');
  });

  it('loads the catalog and renders the dashboard for a GESTOR', async () => {
    await renderAs('GESTOR');

    http.expectOne(CATALOG_URL).flush([]);
    fixture.detectChanges();

    expect(text()).toContain('Gestión del catálogo');
  });

  it('shows the forbidden state instead of the generic callout on a 403', async () => {
    await renderAs('PROFESSOR');

    http
      .expectOne(CATALOG_URL)
      .flush(
        { status: 403, detail: 'No estás asignado a esta cohorte.' },
        { status: 403, statusText: 'Forbidden' },
      );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).toContain('No tenés permisos para gestionar esta vitrina');
    expect(text()).not.toContain('No pudimos cargar el catálogo');
  });

  it('keeps the existing error callout and retry on a 500', async () => {
    await renderAs('PROFESSOR');

    http.expectOne(CATALOG_URL).flush({}, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).toContain('No pudimos cargar el catálogo');

    const retryButton = Array.from(element().querySelectorAll('button')).find(button =>
      button.textContent?.trim().startsWith('Reintentar'),
    );
    retryButton?.click();
    fixture.detectChanges();

    http.expectOne(CATALOG_URL).flush([]);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).not.toContain('No pudimos cargar el catálogo');
  });
});
