import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { DEV_GOD_MODE_ENABLED } from '../../data-access/dev-mock-bank.service';
import { DevGodModePanelComponent, NOT_MOCK_MESSAGE } from './dev-god-mode-panel.component';

const BALANCE_URL = '/api/market/dev/mock-bank/balance';
const WIRE_BALANCE = { student_id: 's-1', course_id: 'c-1', balance: 120, unlimited: false };

describe('DevGodModePanelComponent', () => {
  let fixture: ComponentFixture<DevGodModePanelComponent>;
  let host: HTMLElement;
  let http: HttpTestingController;

  function setup(enabled = true): void {
    TestBed.configureTestingModule({
      imports: [DevGodModePanelComponent],
      providers: [
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        { provide: DEV_GOD_MODE_ENABLED, useValue: enabled },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DevGodModePanelComponent);
    fixture.componentRef.setInput('courseId', 'c-1');
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function button(text: string): HTMLButtonElement {
    const found = Array.from(host.querySelectorAll('button')).find(candidate =>
      candidate.textContent?.trim().startsWith(text),
    );
    if (!found) {
      throw new Error(`Button "${text}" not found`);
    }
    return found;
  }

  /** Opens the panel and answers the first balance read with `WIRE_BALANCE`. */
  async function openWithBalance(): Promise<void> {
    button('Modo dios').click();
    fixture.detectChanges();
    http.expectOne(r => r.url === BALANCE_URL).flush(WIRE_BALANCE);
    await settle();
  }

  function typeAmount(value: string): void {
    const input = host.querySelector('input');
    if (!input) {
      throw new Error('Amount input not found');
    }
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('renders nothing and never calls the backend when the tools are disabled (production)', async () => {
    setup(false);

    expect(host.querySelector('aside')).toBeNull();
    expect(host.querySelector('button')).toBeNull();
    await settle();
    http.expectNone(() => true);
  });

  it('is collapsed and does not call the backend until it is opened', () => {
    setup();

    expect(host.querySelector('.panel')).toBeNull();
    http.expectNone(() => true);
  });

  it('shows the balance of the course once opened', async () => {
    setup();

    await openWithBalance();

    expect(host.querySelector('.panel')).not.toBeNull();
    expect(host.querySelector('.balance')?.textContent).toContain('120');
  });

  it('shows "Ilimitado" for an unlimited balance', async () => {
    setup();
    button('Modo dios').click();
    fixture.detectChanges();
    http
      .expectOne(r => r.url === BALANCE_URL)
      .flush({ ...WIRE_BALANCE, balance: null, unlimited: true });
    await settle();

    expect(host.querySelector('.balance')?.textContent).toContain('Ilimitado');
  });

  it('credits 100 coins from the quick button and shows the new balance', async () => {
    setup();
    await openWithBalance();

    button('+100').click();
    const req = http.expectOne(`${BALANCE_URL}/credit`);
    expect(req.request.body).toEqual({ course_id: 'c-1', amount: 100 });
    req.flush({ ...WIRE_BALANCE, balance: 220 });
    await settle();

    expect(host.querySelector('.balance')?.textContent).toContain('220');
  });

  it('credits a custom amount', async () => {
    setup();
    await openWithBalance();

    typeAmount('250');
    button('Sumar').click();

    const req = http.expectOne(`${BALANCE_URL}/credit`);
    expect(req.request.body).toEqual({ course_id: 'c-1', amount: 250 });
    req.flush({ ...WIRE_BALANCE, balance: 370 });
  });

  it('sets the exact balance, e.g. 0 to test insufficient funds', async () => {
    setup();
    await openWithBalance();

    typeAmount('0');
    button('Fijar saldo').click();

    const req = http.expectOne(BALANCE_URL);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ course_id: 'c-1', balance: 0 });
    req.flush({ ...WIRE_BALANCE, balance: 0 });
    await settle();

    expect(host.querySelector('.balance')?.textContent).toContain('0');
  });

  it('refreshes the balance on demand', async () => {
    setup();
    await openWithBalance();

    button('Actualizar').click();
    fixture.detectChanges();
    http.expectOne(r => r.url === BALANCE_URL).flush({ ...WIRE_BALANCE, balance: 5 });
    await settle();

    expect(host.querySelector('.balance')?.textContent).toContain('5');
  });

  it('does not allow a custom action without a valid amount', async () => {
    setup();
    await openWithBalance();

    typeAmount('-3');

    expect(button('Sumar').disabled).toBe(true);
    expect(button('Fijar saldo').disabled).toBe(true);
  });

  it('tells the back is not in mock mode when the endpoint answers 404', async () => {
    setup();
    button('Modo dios').click();
    fixture.detectChanges();

    http
      .expectOne(r => r.url === BALANCE_URL)
      .flush(null, { status: 404, statusText: 'Not Found' });
    await settle();

    expect(host.querySelector('.error')?.textContent).toContain(NOT_MOCK_MESSAGE);
  });

  it('tells the back is not in mock mode when a credit answers 404', async () => {
    setup();
    await openWithBalance();

    button('+500').click();
    http.expectOne(`${BALANCE_URL}/credit`).flush(null, { status: 404, statusText: 'Not Found' });
    await settle();

    expect(host.querySelector('.error')?.textContent).toContain(NOT_MOCK_MESSAGE);
  });
});
