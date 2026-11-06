# Frontend: invitation registration (staff and student)

Two screens let an invited person create their account: the staff one (`/staff-invitation#token=...`) and the student one (`/invitation/register`, reached from the invitation link). Both are a card with a progress strip and two form screens: the details first, then an optional profile photo.

## Names limit

- First names and last names are capped at **25 characters each** (`NAMES_MAX_LENGTH` in `features/auth/data-access/account-field-limits.ts`).
- The input stops accepting letters at 25 (native `maxlength`), and once the field is full a hint under it says "The maximum is 25 characters." (`auth.staffInvitation.namesLimitReached`, `invitation.register.namesLimitReached`). The form also carries `Validators.maxLength`, so a value set another way is rejected with `namesTooLong`.
- 25 is a product decision. users-service accepts up to 100 (`AccountFieldLimits.MAX_NAMES`), so the front is stricter than the service. The service should apply the same cap; until then the front check is the only one.
- The limit is used by the two registration pages only. The profile has no name editing.

## Photo step

1. The person picks a JPG, PNG or WebP of up to 5 MB. Type and size are checked first; the checks are UX only.
2. The picked image opens in `app-image-crop-dialog`: drag (or arrow keys) to move, zoom in and out. Nothing is uploaded yet.
3. "Save photo" exports a 512 px square JPEG (`avatar.jpg`) and uploads it with the invitation token (`uploadAvatar`: presigned URL, bytes, resulting key). The key travels in the registration request as `avatarKey`.
4. An upload failure is shown inside the open dialog so the person can retry; cancelling discards the picked image.

If there is no photo, a notice under the picker says the account is created anyway and the photo can be added later from the profile.

### Crop dialog

`ImageCropDialogComponent` lives in `core/ui/image-crop-dialog/` and is shared by the profile (photo and banner) and both registrations. It is a compact modal (`generic-modal`, size `md`) and is configured with inputs: `aspectRatio`, `outputWidth`, `maxFrameWidth`, `round`, `fileName` and `keyPrefix` (the i18n prefix holding its `adjust.*` and `errors.*` texts; the registrations reuse `profile.photo`). The container owns the upload: it passes `uploading` and `uploadError` and listens to `applied` and `cancelled`.

## Staff: finishing, and going back to the photo

- The photo screen's main button reads **"Next"** (`auth.invitationFlow.next`), not "Finish": the email code is still missing.
- `register` does **not** create the account. users-service stages the data (and the photo key) with a six-digit code, mails it, and creates the account only when the code is verified.
- The code step has **"Back"**, which reopens the photo screen without sending anything.
  - If the photo is the same as the one the registration went with, "Next" returns to the code step without calling the service, so the code the person already received stays valid.
  - If the photo changed (or was removed), "Next" registers again with the new key. users-service issues **a new code on every `register`** (`StaffInvitationHandler.register` → `issueOtp`), so the screen warns "If you change the photo, we send you a new code when you continue." (`auth.staffInvitation.newCodeNotice`).
- Keeping the same code after a photo change needs a change in users-service: update the staged registration without issuing another code. If that lands, the notice can go.

## Student

The student screen has the same cap, crop and "no photo" notice. Its "Skip for now" and "Create account" buttons register at once and move on to the code route, so there is no way back to the photo from there.

## Where things are

| Piece                         | Place                                                                            |
| ----------------------------- | -------------------------------------------------------------------------------- |
| Staff page                    | `features/auth/pages/staff-invitation-page/`                                     |
| Student page                  | `features/auth/pages/invitation-register-page/`                                  |
| Field limits                  | `features/auth/data-access/account-field-limits.ts`                              |
| Crop dialog                   | `core/ui/image-crop-dialog/`                                                     |
| Registration and upload calls | `features/auth/data-access/staff-invitation.service.ts`, `invitation.service.ts` |

## Tests

Both page specs cover the cap, the crop opening before any upload, the "no photo" notice, and (staff) going back with the same photo (no second `register`) and with a new one (second `register` carrying the new key and the new-code notice). The crop dialog has its own spec and an i18n parity spec.
