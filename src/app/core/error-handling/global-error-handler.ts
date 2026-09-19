import { ErrorHandler, Injectable, inject } from '@angular/core';
import { LoggerService } from '../logger/logger.service';

/**
 * Global application error handler.
 */
@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly logger = inject(LoggerService);

  /**
   * Handle an unhandled application error.
   * @param error The unhandled error
   */
  handleError(error: unknown): void {
    this.logger.error('Unhandled application error', error);
    
    // In a real application, you would inject a toast or notification service here
    // to display a user-friendly message.
    console.error('Showing toast to user: An unexpected error occurred.');
  }
}
