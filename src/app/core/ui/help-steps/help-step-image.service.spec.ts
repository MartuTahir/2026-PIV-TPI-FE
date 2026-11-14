import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../http/http-generic.service';
import { HelpStepImageService } from './help-step-image.service';

describe('HelpStepImageService', () => {
  it('downloads once per id and revokes object URLs on reset', () => {
    const response = new Subject<Blob>();
    const getBlob = vi.fn().mockReturnValue(response);
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: { getBlob } }],
    });
    const service = TestBed.inject(HelpStepImageService);
    service.preload('one');
    service.preload('one');
    expect(getBlob).toHaveBeenCalledTimes(1);
    response.next(new Blob());
    expect(service.sources().get('one')).toEqual({ status: 'ready', url: 'blob:test' });
    service.reset();
    expect(revoke).toHaveBeenCalledWith('blob:test');
    create.mockRestore();
    revoke.mockRestore();
  });

  it.each([
    [404, 'missing'],
    [500, 'failed'],
  ])('maps %s to %s', (status, expected) => {
    const response = new Subject<Blob>();
    TestBed.configureTestingModule({
      providers: [
        { provide: HttpGenericService, useValue: { getBlob: (): Subject<Blob> => response } },
      ],
    });
    const service = TestBed.inject(HelpStepImageService);
    service.preload('one');
    response.error(new HttpErrorResponse({ status }));
    expect(service.sources().get('one')?.status).toBe(expected);
    service.reset();
  });
});
