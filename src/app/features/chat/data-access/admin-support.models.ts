/**
 * One account of the platform directory, as `GET /api/users` returns it
 * (users-service, snake_case on the wire; the interceptor turns it camelCase).
 */
export interface DirectoryUser {
  readonly id: string;
  readonly firstNames: string;
  readonly lastNames: string;
  readonly email: string;
  readonly role: string;
  readonly legajo?: string;
}
