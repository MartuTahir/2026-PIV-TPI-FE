import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import {
  COMMUNITY_ATTACHMENT_MAX_BYTES,
  COMMUNITY_ATTACHMENT_MAX_COUNT,
  communityAttachmentContentType,
  isImageFile,
  createAttachmentUploadItem,
  revalidateAttachmentQueue,
  classifyAttachmentUploadError,
  validateCommunityAttachment,
} from './community-attachments';
import { ApiError } from '../../../core/models/problem-details.model';

describe('community attachment validation', () => {
  it('accepts Java and PNG files up to the exact backend size limit', () => {
    expect(validateCommunityAttachment(new File(['code'], 'Main.java'), 0)).toBeNull();
    expect(
      validateCommunityAttachment(
        new File([new Uint8Array(COMMUNITY_ATTACHMENT_MAX_BYTES)], 'diagram.png'),
        0,
      ),
    ).toBeNull();
  });

  it('rejects a six megabyte file before a request can be made', () => {
    const oversized = new File([new Uint8Array(6 * 1024 * 1024)], 'Main.java');

    expect(validateCommunityAttachment(oversized, 0)).toBe('community.attachments.errors.tooLarge');
  });

  it('rejects unsupported extensions and a queue already at the attachment limit', () => {
    expect(validateCommunityAttachment(new File(['binary'], 'program.exe'), 0)).toBe(
      'community.attachments.errors.unsupportedType',
    );
    expect(
      validateCommunityAttachment(
        new File(['code'], 'Another.java'),
        COMMUNITY_ATTACHMENT_MAX_COUNT,
      ),
    ).toBe('community.attachments.errors.tooMany');
  });

  it('recalculates a corrected selection and clears its previous validation error', () => {
    const invalid = createAttachmentUploadItem(new File(['binary'], 'notes.exe'), 'upload-1');
    const corrected = createAttachmentUploadItem(new File(['source'], 'Main.java'), 'upload-2');

    expect(invalid.errorKey).toBe('community.attachments.errors.unsupportedType');
    expect(corrected.errorKey).toBeNull();
  });

  it('clears a queue limit error after another selected file is removed', () => {
    const files = Array.from({ length: COMMUNITY_ATTACHMENT_MAX_COUNT + 1 }, (_, index) =>
      createAttachmentUploadItem(new File(['code'], `File${index}.java`), `upload-${index}`),
    );
    const validated = revalidateAttachmentQueue(files, 0);

    expect(validated.at(-1)?.status).toBe('invalid');
    const revalidated = revalidateAttachmentQueue(validated.slice(1), 0);

    expect(revalidated.every(item => item.status === 'queued' && item.errorKey === null)).toBe(
      true,
    );
  });

  it('uses the file MIME type or a known extension fallback for the signed request', () => {
    expect(communityAttachmentContentType(new File(['code'], 'Main.java'))).toBe('text/x-java');
    expect(
      communityAttachmentContentType(new File(['png'], 'diagram.png', { type: 'image/png' })),
    ).toBe('image/png');
  });
  describe('classifyAttachmentUploadError', () => {
    const apiFailure = (status: number, slug = 'about:blank'): ApiError =>
      new ApiError(
        {
          type: slug === 'about:blank' ? slug : `https://tpi.utn.frc/errors/${slug}`,
          title: 'Failure',
          status,
          detail: 'raw backend text',
          instance: '/api/community',
          requestId: 'req-1',
        },
        null,
      );

    it.each([
      [403, 'community.attachments.errors.forbidden'],
      [404, 'community.attachments.errors.notFound'],
      [409, 'community.attachments.errors.conflict'],
      [413, 'community.attachments.errors.tooLarge'],
      [415, 'community.attachments.errors.unsupportedType'],
    ])('treats a %i as a final failure, as ApiError and as a raw response', (status, errorKey) => {
      const expected = { errorKey, retryable: false };

      expect(classifyAttachmentUploadError(apiFailure(status))).toEqual(expected);
      expect(classifyAttachmentUploadError(new HttpErrorResponse({ status }))).toEqual(expected);
    });

    it.each([
      ['attachment-too-large', 'community.attachments.errors.tooLarge'],
      ['attachment-type-not-allowed', 'community.attachments.errors.unsupportedType'],
    ])('reads the %s slug whatever the status is', (slug, errorKey) => {
      expect(classifyAttachmentUploadError(apiFailure(400, slug))).toEqual({
        errorKey,
        retryable: false,
      });
    });

    it.each([
      ['a 500 problem', apiFailure(500)],
      ['a 503 raw response', new HttpErrorResponse({ status: 503 })],
      ['a storage transfer failure', new Error('Attachment transfer failed with status 403')],
      ['an unknown value', null],
    ])('lets the person retry after %s', (_label, error) => {
      expect(classifyAttachmentUploadError(error)).toEqual({
        errorKey: 'community.attachments.errors.uploadFailed',
        retryable: true,
      });
    });
  });
});

describe('isImageFile', () => {
  it.each(['a.png', 'a.JPG', 'a.jpeg', 'a.gif', 'a.webp', 'a.svg'])(
    'detects %s by extension',
    name => {
      expect(isImageFile({ name, type: '' })).toBe(true);
    },
  );

  it('detects an image by MIME type even without a known extension', () => {
    expect(isImageFile({ name: 'photo', type: 'image/avif' })).toBe(true);
  });

  it.each(['Main.java', 'doc.pdf', 'bundle.zip', 'pngnotes.txt'])('rejects %s', name => {
    expect(isImageFile({ name, type: '' })).toBe(false);
  });
});
