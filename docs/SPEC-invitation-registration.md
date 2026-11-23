# Frontend: invitation registration (staff and student)

Two screens let an invited person create their account: the staff one (`/staff-invitation#token=...`) and the student one (`/invitation/register`, reached from the invitation link). Both are a card with a progress strip and two form screens: the details first, then an optional profile photo.

## Names limit

- First names and last names are capped at **25 characters each** (`NAMES_MAX_LENGTH` in `features/auth/data-access/account-field-limits.ts`).
- The input stops accepting letters at 25 (native `maxlength`), and once the field is full a hint under it says "The maximum is 25 characters." (`auth.staffInvitation.namesLimitReached`, `invitation.register.namesLimitReached`). The form also carries `Validators.maxLength`, so a value set another way is rejected with `namesTooLong`.
- 25 is a product decision. users-service accepts up to 100 (`AccountFieldLimits.MAX_NAMES`), so the front is stricter than the service. The service should apply the same cap; until then the front check is the only one.
- The limit is used by the two registration pages only. The profile has no name editing.

## Photo step

Both pages use one shared picker, `app-invitation-photo` (`features/auth/ui/invitation-photo/`). The page owns the upload and the photo state; the picker owns what is on screen while the person chooses it, and its texts come from a `keyPrefix` (`auth.staffInvitation` or `invitation.register`).

1. The person picks a JPG, PNG or WebP of up to 5 MB. Type and size are checked first; the checks are UX only.
2. The picked image opens in `app-image-crop-dialog`: drag (or arrow keys) to move, zoom in and out. Nothing is uploaded yet.
3. "Save photo" exports a 512 px square JPEG (`avatar.jpg`) and the page uploads it with the invitation token (`uploadAvatar`: presigned URL, bytes, resulting key). The key travels in the registration request as `avatarKey`.
4. An upload failure is shown inside the open dialog so the person can retry; cancelling discards the picked image. The dialog closes when the upload ends without an error.

If there is no photo, a notice under the picker says the account is created anyway and the photo can be added later from the profile.

### Crop dialog

`ImageCropDialogComponent` lives in `core/ui/image-crop-dialog/` and is shared by the profile (photo and banner) and the picker above. It is a compact modal (`generic-modal`, size `md`) and is configured with inputs: `aspectRatio`, `outputWidth`, `maxFrameWidth`, `round`, `fileName` and `keyPrefix` (the i18n prefix holding its `adjust.*` and `errors.*` texts; the picker reuses `profile.photo`). The container owns the upload: it passes `uploading` and `uploadError` and listens to `applied` and `cancelled`.

## Staff: finishing, and going back to the photo

- The photo screen's main button reads **"Next"** (`auth.invitationFlow.next`), not "Finish": the email code is still missing.
- `register` does **not** create the account. users-service stages the data (and the photo key) with a six-digit code, mails it, and creates the account only when the code is verified.
- The code step has **"Back"**, which reopens the photo screen without sending anything. The details are locked at that point; only the photo can change.
- **Same data and photo** as the registration that was sent: "Next" returns to the code step without calling the service, so the code the person already received stays valid. The comparison covers everything the registration sends (names and photo key), not only the photo.
- **Photo changed or removed** (this includes "Skip for now" after a photo was added): "Next" registers again. users-service issues **a new code on every `register`** (`StaffInvitationHandler.register` → `issueOtp`), so the photo screen says so as soon as a registration exists: "If you change or remove the photo, we send you a new code when you continue." (`auth.staffInvitation.newCodeNotice`). After the new registration succeeds, the code field, the resend error and the "could not confirm" state of the old code are cleared.
- **"Back" on the photo screen** after a registration drops the photo change that was not sent and returns to the code screen (the details cannot change anymore, so it never goes to them). Before any registration it returns to the details.
- **If registering again fails** (any error, including 400, 401, 404, 409 or 410), the page stays on the photo screen with "We could not update the photo. Try again or go back to enter the code you already received." (`auth.staffInvitation.errors.photoUpdateFailed`), instead of the "invalid invitation" screen. "Back" returns to the code screen. A rejection of the photo itself (`invalid-avatar`, `avatar-not-uploaded`) keeps its own message and drops the photo.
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

The picker has its own spec (file checks, crop open, cancel, upload and close, remove). Both page specs cover the cap, the crop opening before any upload and the "no photo" notice. The staff spec also covers going back: same data (no second `register`), a new photo (second `register` with the new key), a failed second registration (stays on the photo screen and "Back" returns to the code), and the code field cleared after registering again. The crop dialog has its own spec and an i18n parity spec.
