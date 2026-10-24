import { TestBed } from '@angular/core/testing';
import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { Observable, of } from 'rxjs';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import {
  CreateNotificationTriggerRequest,
  NotificationTrigger,
  UpdateNotificationTriggerRequest,
} from './notification-trigger.models';
import { NotificationTriggerService } from './notification-trigger.service';

class HttpGenericServiceStub {
  resourceEndpoint = '';
  reloadCalled = false;
  postEndpoint = '';
  postBody: unknown = null;
  patchEndpoint = '';
  patchBody: unknown = null;

  resource<T>(urlOrRequestFn: () => string | undefined): HttpResourceRef<T | undefined> {
    const res = urlOrRequestFn();
    this.resourceEndpoint = typeof res === 'string' ? res : '';
    const valSignal = signal<T | undefined>(undefined);

    return {
      value: valSignal,
      isLoading: signal(false),
      error: signal(undefined),
      status: signal('idle'),
      reload: () => {
        this.reloadCalled = true;
        return true;
      },
      destroy: () => void 0,
      set: () => void 0,
      update: () => void 0,
    } as unknown as HttpResourceRef<T | undefined>;
  }

  post<T>(endpoint: string, body: unknown): Observable<T> {
    this.postEndpoint = endpoint;
    this.postBody = body;
    return of(body as T);
  }

  patch<T>(endpoint: string, body: unknown): Observable<T> {
    this.patchEndpoint = endpoint;
    this.patchBody = body;
    return of(body as T);
  }
}

describe('NotificationTriggerService', () => {
  let service: NotificationTriggerService;
  let httpStub: HttpGenericServiceStub;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [NotificationTriggerService, { provide: HttpGenericService, useValue: httpStub }],
    });
    service = TestBed.inject(NotificationTriggerService);
  });

  it('configures resource pointing to /notifications/admin/notification-triggers', () => {
    expect(httpStub.resourceEndpoint).toBe('/notifications/admin/notification-triggers');
  });

  it('delegates reload() to triggersResource.reload()', () => {
    service.reload();
    expect(httpStub.reloadCalled).toBe(true);
  });

  it('sends POST request to /notifications/admin/notification-triggers on createTrigger()', () => {
    const payload: CreateNotificationTriggerRequest = {
      triggerId: 'NUEVO_DESAFIO',
      triggerName: 'Aviso de desafío',
      templateId: 'TPL_DESAFIO',
      status: 'ACTIVO',
      channel: 'IN_APP',
      modificationReason: 'Alta de disparador',
    };

    let result: NotificationTrigger | undefined;
    service.createTrigger(payload).subscribe(res => (result = res));

    expect(httpStub.postEndpoint).toBe('/notifications/admin/notification-triggers');
    expect(httpStub.postBody).toEqual(payload);
    expect(result?.triggerId).toBe('NUEVO_DESAFIO');
  });

  it('sends PATCH request to /notifications/admin/notification-triggers/{id} on updateTrigger()', () => {
    const payload: UpdateNotificationTriggerRequest = {
      triggerName: 'Aviso de desafío v2',
      templateId: 'TPL_DESAFIO_V2',
      status: 'ACTIVO',
      channel: 'IN_APP',
      modificationReason: 'Actualización de plantilla',
    };

    let result: NotificationTrigger | undefined;
    service.updateTrigger('NUEVO_DESAFIO', payload).subscribe(res => (result = res));

    expect(httpStub.patchEndpoint).toBe('/notifications/admin/notification-triggers/NUEVO_DESAFIO');
    expect(httpStub.patchBody).toEqual(payload);
    expect(result?.templateId).toBe('TPL_DESAFIO_V2');
  });
});
