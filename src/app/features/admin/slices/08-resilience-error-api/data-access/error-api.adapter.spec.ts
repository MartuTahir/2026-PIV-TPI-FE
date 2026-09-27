import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';

import { isErrorApi, toErrorApi } from './error-api.adapter';
import { ErrorApi } from './error-api.model';

const testBadRequest: ErrorApi = {
  timestamp: '2026-09-22T00:00:00Z',
  status: 400,
  error: 'Bad Request',
  message: 'Invalid parameter value',
};

const testInternalError: ErrorApi = {
  timestamp: '2026-09-22T00:00:00Z',
  status: 500,
  error: 'Internal Server Error',
  message: 'Unexpected server failure',
};

describe('ErrorApi Adapter', () => {
  describe('isErrorApi', () => {
    it('returns true for a valid ErrorApi object', () => {
      expect(isErrorApi(testBadRequest)).toBe(true);
    });

    it('returns false for null or undefined', () => {
      expect(isErrorApi(null)).toBe(false);
      expect(isErrorApi(undefined)).toBe(false);
    });

    it('returns false for primitives', () => {
      expect(isErrorApi('error string')).toBe(false);
      expect(isErrorApi(500)).toBe(false);
      expect(isErrorApi(true)).toBe(false);
    });

    it('returns false when required fields are missing or have wrong types', () => {
      expect(isErrorApi({ timestamp: '2026-09-22', status: 400, error: 'Bad' })).toBe(false);
      expect(
        isErrorApi({ timestamp: '2026-09-22', status: '400', error: 'Bad', message: 'Msg' }),
      ).toBe(false);
      expect(
        isErrorApi({ timestamp: '2026-09-22', status: NaN, error: 'Bad', message: 'Msg' }),
      ).toBe(false);
      expect(isErrorApi({ timestamp: 123456, status: 400, error: 'Bad', message: 'Msg' })).toBe(
        false,
      );
    });
  });

  describe('toErrorApi', () => {
    it('passes through an already compliant ErrorApi object directly', () => {
      const result = toErrorApi(testBadRequest);
      expect(result).toBe(testBadRequest);
      expect(result.status).toBe(400);
      expect(result.error).toBe('Bad Request');
    });

    it('adapts an HttpErrorResponse with ErrorApi payload', () => {
      const httpError = new HttpErrorResponse({
        error: testInternalError,
        status: 500,
        statusText: 'Internal Server Error',
        url: '/api/administration/metrics',
      });

      const result = toErrorApi(httpError);
      expect(result.status).toBe(500);
      expect(result.error).toBe('Internal Server Error');
      expect(result.message).toBe('Unexpected server failure');
      expect(result.timestamp).toBe(testInternalError.timestamp);
    });

    it('adapts a status 0 network error into a descriptive ErrorApi', () => {
      const networkError = new HttpErrorResponse({
        error: { type: 'error' },
        status: 0,
        statusText: 'Unknown Error',
        url: '/api/administration/parameters',
      });

      const result = toErrorApi(networkError);
      expect(result.status).toBe(0);
      expect(result.error).toBe('Network Error');
      expect(result.message).toContain('Unable to connect to the administration server');
      expect(result.timestamp).toBeDefined();
    });

    it('handles an HttpErrorResponse with HTML error body gracefully', () => {
      const htmlBody = `<!DOCTYPE html><html><body><h1>502 Bad Gateway</h1></body></html>`;
      const httpError = new HttpErrorResponse({
        error: htmlBody,
        status: 502,
        statusText: 'Bad Gateway',
        url: '/api/administration/settings',
      });

      const result = toErrorApi(httpError);
      expect(result.status).toBe(502);
      expect(result.error).toBe('Bad Gateway');
      expect(result.message).toContain('Unexpected HTML response received');
      expect(result.message).toContain('502');
    });

    it('handles an HttpErrorResponse with plain string error body', () => {
      const httpError = new HttpErrorResponse({
        error: 'Custom backoffice failure explanation',
        status: 400,
        statusText: 'Bad Request',
        url: '/api/administration/parameters',
      });

      const result = toErrorApi(httpError);
      expect(result.status).toBe(400);
      expect(result.error).toBe('Bad Request');
      expect(result.message).toBe('Custom backoffice failure explanation');
    });

    it('handles an HttpErrorResponse with generic object containing code or message', () => {
      const httpError = new HttpErrorResponse({
        error: {
          code: 'RESOURCE_LOCKED',
          message: 'Resource is currently locked by another admin',
        },
        status: 423,
        statusText: 'Locked',
      });

      const result = toErrorApi(httpError);
      expect(result.status).toBe(423);
      expect(result.error).toBe('RESOURCE_LOCKED');
      expect(result.message).toBe('Resource is currently locked by another admin');
    });

    it('handles standard Javascript Error instances', () => {
      const clientError = new TypeError('Cannot read properties of undefined');
      const result = toErrorApi(clientError);

      expect(result.status).toBe(500);
      expect(result.error).toBe('TypeError');
      expect(result.message).toBe('Cannot read properties of undefined');
    });

    it('handles string input (plain string vs HTML string)', () => {
      const plainResult = toErrorApi('Operation timed out');
      expect(plainResult.status).toBe(500);
      expect(plainResult.error).toBe('Error');
      expect(plainResult.message).toBe('Operation timed out');

      const htmlResult = toErrorApi('<html><head><title>Error</title></head></html>');
      expect(htmlResult.status).toBe(500);
      expect(htmlResult.message).toBe('Unexpected HTML error response received.');
    });

    it('preserves plain text error messages with angle brackets without classifying them as HTML', () => {
      const result = toErrorApi('Parameter <param_key> is required and must not be empty');
      expect(result.status).toBe(500);
      expect(result.error).toBe('Error');
      expect(result.message).toBe('Parameter <param_key> is required and must not be empty');

      const httpError = new HttpErrorResponse({
        error: 'Field <model_version> has an invalid format',
        status: 400,
        statusText: 'Bad Request',
      });
      const httpResult = toErrorApi(httpError);
      expect(httpResult.status).toBe(400);
      expect(httpResult.error).toBe('Bad Request');
      expect(httpResult.message).toBe('Field <model_version> has an invalid format');
    });

    it('preserves plain text messages that mention HTML tag names literally', () => {
      const httpError = new HttpErrorResponse({
        error: 'Use <p> or <div> tags only; <span> and <table> are not allowed',
        status: 400,
        statusText: 'Bad Request',
        headers: new HttpHeaders({ 'Content-Type': 'text/plain' }),
      });

      const httpResult = toErrorApi(httpError);
      expect(httpResult.message).toBe(
        'Use <p> or <div> tags only; <span> and <table> are not allowed',
      );

      const stringResult = toErrorApi('Invalid <span> element in the description');
      expect(stringResult.message).toBe('Invalid <span> element in the description');
    });

    it('classifies a body as HTML when the response content-type is text/html', () => {
      const httpError = new HttpErrorResponse({
        error: '<h1>502 Bad Gateway</h1>',
        status: 502,
        statusText: 'Bad Gateway',
        headers: new HttpHeaders({ 'Content-Type': 'text/html; charset=utf-8' }),
      });

      const result = toErrorApi(httpError);
      expect(result.message).toContain('Unexpected HTML response received');
    });

    it('never leaks the request URL when a 2xx response fails to parse', () => {
      const parseError = new HttpErrorResponse({
        error: { error: new SyntaxError('Unexpected token < in JSON'), text: 'not-json' },
        status: 200,
        statusText: 'OK',
        url: 'http://localhost:8012/api/administration/parameters',
      });
      // Angular sets error.message to "Http failure during parsing for http://localhost:8012/..."

      const result = toErrorApi(parseError);
      expect(result.message).not.toContain('http://localhost');
      expect(result.message).toBe('An unexpected server error occurred.');
    });

    it('sanitizes internal Angular diagnostic URLs from fallback error.message', () => {
      const httpError = new HttpErrorResponse({
        error: null,
        status: 500,
        statusText: 'Internal Server Error',
        url: 'http://localhost:8012/api/administration/secret-parameters',
      });
      // Angular sets error.message to "Http failure response for http://localhost:8012/api/...: 500 Internal Server Error"
      const result = toErrorApi(httpError);
      expect(result.status).toBe(500);
      expect(result.error).toBe('Internal Server Error');
      expect(result.message).toBe('Internal Server Error');
      expect(result.message).not.toContain('http://localhost');
    });

    it('handles unexpected unknown types as fallback', () => {
      const fallbackResult = toErrorApi({ random: 12345 });
      expect(fallbackResult.status).toBe(500);
      expect(fallbackResult.error).toBe('Unknown Error');
      expect(fallbackResult.message).toContain('unexpected error occurred');
    });
  });
});
