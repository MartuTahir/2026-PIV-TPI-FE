import { Injectable } from '@angular/core';
import { environment } from '../../../../environments/environment';

type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

/**
 * Application logger service to standardize logging.
 */
@Injectable({ providedIn: 'root' })
export class LoggerService {
  private readonly sessionId = crypto.randomUUID?.() || Math.random().toString(36).substring(2);

  /**
   * Log a debug message.
   */
  debug(message: string, data?: unknown): void {
    this.log('DEBUG', message, data);
  }

  /**
   * Log an informational message.
   */
  info(message: string, data?: unknown): void {
    this.log('INFO', message, data);
  }

  /**
   * Log a warning message.
   */
  warn(message: string, data?: unknown): void {
    this.log('WARN', message, data);
  }

  /**
   * Log an error message.
   */
  error(message: string, error?: unknown): void {
    this.log('ERROR', message, error);
  }

  private log(level: LogLevel, message: string, data?: unknown): void {
    // Only emit errors in production
    if (environment.production && level !== 'ERROR') {
      return;
    }

    const logEntry = {
      timestamp: new Date().toISOString(),
      level,
      sessionId: this.sessionId,
      message,
      data: this.sanitizeData(data),
    };

    switch (level) {
      case 'DEBUG':
        console.debug(JSON.stringify(logEntry));
        break;
      case 'INFO':
        console.info(JSON.stringify(logEntry));
        break;
      case 'WARN':
        console.warn(JSON.stringify(logEntry));
        break;
      case 'ERROR':
        console.error(JSON.stringify(logEntry));
        break;
    }
  }

  private sanitizeData(data: unknown): unknown {
    if (!data || typeof data !== 'object') {
      return data;
    }

    const sensitiveKeys = ['password', 'token', 'authorization', 'secret'];
    const sanitized: any = Array.isArray(data) ? [] : {};

    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (sensitiveKeys.some(k => key.toLowerCase().includes(k))) {
        sanitized[key] = '[REDACTED]';
      } else if (typeof value === 'object') {
        sanitized[key] = this.sanitizeData(value);
      } else {
        sanitized[key] = value;
      }
    }

    return sanitized;
  }
}
