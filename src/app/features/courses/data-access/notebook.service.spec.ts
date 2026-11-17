import { HttpResourceRequest } from '@angular/common/http';
import { Injector, runInInjectionContext, signal } from '@angular/core';
import { Observable, of } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { NotebookService } from './notebook.service';

interface Call {
  method: string;
  url: string;
  body?: unknown;
  options?: RequestOptions;
}

class HttpStub {
  requestFn: (() => string | HttpResourceRequest | undefined) | undefined;
  calls: Call[] = [];

  resource(fn: () => string | HttpResourceRequest | undefined): object {
    this.requestFn = fn;
    return {};
  }
  get(url: string, options?: RequestOptions): Observable<object> {
    this.calls.push({ method: 'GET', url, options });
    return of({});
  }
  post(url: string, body: unknown, options?: RequestOptions): Observable<object> {
    this.calls.push({ method: 'POST', url, body, options });
    return of({});
  }
  put(url: string, body: unknown, options?: RequestOptions): Observable<object> {
    this.calls.push({ method: 'PUT', url, body, options });
    return of({});
  }
  patch(url: string, body: unknown, options?: RequestOptions): Observable<object> {
    this.calls.push({ method: 'PATCH', url, body, options });
    return of({});
  }
  delete(url: string, options?: RequestOptions): Observable<object> {
    this.calls.push({ method: 'DELETE', url, options });
    return of({});
  }
}

function setup(): { http: HttpStub; service: NotebookService } {
  const http = new HttpStub();
  const injector = Injector.create({
    providers: [{ provide: HttpGenericService, useValue: http }, NotebookService],
  });
  return { http, service: runInInjectionContext(injector, () => injector.get(NotebookService)) };
}

describe('NotebookService', () => {
  it('reads the info and the sources quietly, idle without a course', () => {
    const { http, service } = setup();
    const cohortId = signal<string | undefined>(undefined);

    service.info(cohortId);
    expect(http.requestFn?.()).toBeUndefined();
    cohortId.set('c 1');
    const info = http.requestFn?.() as HttpResourceRequest;
    expect(info.url).toBe('/llm/courses/c%201/agent/notebook');
    expect(info.context!.get(SKIP_ERROR_TOAST)).toBe(true);

    service.sources(cohortId);
    const sources = http.requestFn?.() as HttpResourceRequest;
    expect(sources.url).toBe('/llm/courses/c%201/agent/notebook/sources');
    expect(sources.context!.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('sends a file as multipart with its idempotency key', () => {
    const { http, service } = setup();
    const file = new File(['hola'], 'apunte.pdf', { type: 'application/pdf' });
    service.addFile('c1', file, 'key-1').subscribe();

    const call = http.calls[0];
    expect(call.url).toBe('/llm/courses/c1/agent/notebook/sources/files');
    expect((call.body as FormData).get('file')).toBeInstanceOf(File);
    expect(call.options?.headers).toEqual({ 'Idempotency-Key': 'key-1' });
    expect(call.options!.context!.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('sends a trimmed link with its key', () => {
    const { http, service } = setup();
    service.addLink('c1', '  https://youtu.be/abc  ', 'key-2').subscribe();

    expect(http.calls[0].url).toBe('/llm/courses/c1/agent/notebook/sources/links');
    expect(http.calls[0].body).toEqual({ url: 'https://youtu.be/abc' });
    expect(http.calls[0].options?.headers).toEqual({ 'Idempotency-Key': 'key-2' });
  });

  it('changes, retries and removes an own source quietly', () => {
    const { http, service } = setup();
    service.change('c1', 's 1', { name: 'Resumen', labelIds: ['l1'] }).subscribe();
    service.retry('c1', 's 1').subscribe();
    service.remove('c1', 's 1').subscribe();

    expect(http.calls.map(call => `${call.method} ${call.url}`)).toEqual([
      'PATCH /llm/courses/c1/agent/notebook/sources/s%201',
      'POST /llm/courses/c1/agent/notebook/sources/s%201/retry',
      'DELETE /llm/courses/c1/agent/notebook/sources/s%201',
    ]);
    expect(http.calls[0].body).toEqual({ name: 'Resumen', labelIds: ['l1'] });
    expect(http.calls.every(call => call.options!.context!.get(SKIP_ERROR_TOAST))).toBe(true);
  });

  it('creates and removes labels', () => {
    const { http, service } = setup();
    service.createLabel('c1', '  Parcial ', null).subscribe();
    service.removeLabel('c1', 'l 1').subscribe();

    expect(http.calls[0].url).toBe('/llm/courses/c1/agent/notebook/labels');
    expect(http.calls[0].body).toEqual({ name: 'Parcial', color: null });
    expect(http.calls[1].url).toBe('/llm/courses/c1/agent/notebook/labels/l%201');
  });

  it('asks with the chosen sources and the key, without a mode', () => {
    const { http, service } = setup();
    service
      .ask('c1', 'Qué es un árbol?', 'key-3', { documentIds: ['d1'], ownSourceIds: ['o1'] })
      .subscribe();
    service.ask('c1', 'Hola', 'key-4').subscribe();

    expect(http.calls[0].url).toBe('/llm/courses/c1/agent/notebook/messages');
    expect(http.calls[0].body).toEqual({
      text: 'Qué es un árbol?',
      documentIds: ['d1'],
      ownSourceIds: ['o1'],
    });
    expect(http.calls[0].options?.headers).toEqual({ 'Idempotency-Key': 'key-3' });
    expect(http.calls[1].body).toEqual({ text: 'Hola' });
  });

  it('reads the history of the default or of a given conversation', () => {
    const { http, service } = setup();
    const cohortId = signal<string | undefined>(undefined);
    const conversationId = signal<string | undefined>(undefined);

    service.history(cohortId, conversationId);
    expect(http.requestFn?.()).toBeUndefined();
    cohortId.set('c1');
    const plain = http.requestFn?.() as HttpResourceRequest;
    expect(plain.url).toBe('/llm/courses/c1/agent/notebook/messages');
    expect(plain.params).toBeUndefined();
    conversationId.set('v1');
    expect((http.requestFn?.() as HttpResourceRequest).params).toEqual({ conversation_id: 'v1' });
  });

  it('reads one own source and changes a label', () => {
    const { http, service } = setup();
    service.source('c1', 's 1').subscribe();
    service.changeLabel('c1', 'l 1', { name: 'TP', color: null }).subscribe();

    expect(http.calls[0].method + ' ' + http.calls[0].url).toBe(
      'GET /llm/courses/c1/agent/notebook/sources/s%201',
    );
    expect(http.calls[1].method + ' ' + http.calls[1].url).toBe(
      'PATCH /llm/courses/c1/agent/notebook/labels/l%201',
    );
    expect(http.calls[1].body).toEqual({ name: 'TP', color: null });
  });

  it('writes, opens and edits a note quietly', () => {
    const { http, service } = setup();
    const note = { title: 'Resumen', content: 'x'.repeat(120), format: 'md' as const };

    service.createNote('c1', note).subscribe();
    service.note('c1', 'n 1').subscribe();
    service.updateNote('c1', 'n 1', note).subscribe();

    const base = '/llm/courses/c1/agent/notebook/sources/notes';
    expect(http.calls.map(({ method, url, body }) => ({ method, url, body }))).toEqual([
      { method: 'POST', url: base, body: note },
      { method: 'GET', url: `${base}/n%201`, body: undefined },
      { method: 'PUT', url: `${base}/n%201`, body: note },
    ]);
    expect(http.calls.every(call => call.options?.context?.get(SKIP_ERROR_TOAST))).toBe(true);
  });
});
