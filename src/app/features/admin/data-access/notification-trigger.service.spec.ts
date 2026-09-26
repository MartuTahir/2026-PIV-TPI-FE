import { TestBed } from '@angular/core/testing';
import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { NotificationTrigger } from './notification-trigger.models';
import { NotificationTriggerService } from './notification-trigger.service';

class HttpGenericServiceStub {
  resourceEndpoint = '';
  reloadCalled = false;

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
      destroy: () => {},
      set: () => {},
      update: () => {},
    } as unknown as HttpResourceRef<T | undefined>;
  }
}

describe('NotificationTriggerService', () => {
  let service: NotificationTriggerService;
  let httpStub: HttpGenericServiceStub;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [
        NotificationTriggerService,
        { provide: HttpGenericService, useValue: httpStub },
      ],
    });
    service = TestBed.inject(NotificationTriggerService);
  });

  it('configures resource pointing to /admin/notification-triggers', () => {
    expect(httpStub.resourceEndpoint).toBe('/admin/notification-triggers');
  });

  it('delegates reload() to triggersResource.reload()', () => {
    service.reload();
    expect(httpStub.reloadCalled).toBe(true);
  });
});
