/** Tone of the badge of a request status: one place for every table that lists requests. */
export function statusTone(status: unknown): 'danger' | 'success' | 'primary' {
  if (status === 'REJECTED' || status === 'FAILED') return 'danger';
  return status === 'INFORMED' ? 'success' : 'primary';
}
