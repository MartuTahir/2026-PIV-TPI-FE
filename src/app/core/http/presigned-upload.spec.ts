import { firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { putFileToPresignedUrl } from './presigned-upload';

describe('putFileToPresignedUrl', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('PUTs the bytes with the signed content type and no credentials', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);
    const file = new File(['x'], 'logo.png', { type: 'image/png' });

    await firstValueFrom(putFileToPresignedUrl('https://storage/put', file));

    expect(fetchMock).toHaveBeenCalledWith('https://storage/put', {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': 'image/png' },
      credentials: 'omit',
    });
  });

  it('fails when storage rejects the upload', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }));
    const file = new File(['x'], 'logo.png', { type: 'image/png' });

    await expect(
      firstValueFrom(putFileToPresignedUrl('https://storage/put', file)),
    ).rejects.toThrow('403');
  });
});
