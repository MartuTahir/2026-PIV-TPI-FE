# Open-answer editor: issue #2432

The rubric editor is available for manual and AI correction. Turning AI correction
off shows the instructions and weighted criteria together; turning it on uses the
existing three-step flow. Neither action clears the rubric. A new manual question
does not automatically receive the default AI rubric.

Nonempty weighted criteria must have a name, a description, valid weights and a
total of 100 before the question can be added, including when AI correction is off.
A manual question can still be saved without weighted criteria.

## Saved switch state

The current frontend already seeds the switch from `aiCorrection`, independently
of whether the question has a rubric. The HTTP interceptor converts the backend's
`ai_correction` field to that property and converts it back on update. Regression
tests cover both `true` and `false`, and reopening an item after local edits.
The rubric's presence must not be used to infer AI correction: manual questions
can also have rubrics.

## Release acceptance checks

Use a professor account with permission to edit theoretical questions. These are
acceptance steps to run through the deployed gateway; unit tests do not prove them.

1. In an AI-enabled course, open a saved open-answer question whose API response
   has `ai_correction: true`. Confirm the switch is on. Navigate to the criteria
   step, turn the switch off, and confirm the same instructions and criteria are
   visible and editable together.
2. Change a manual criterion, save, close and reopen. Confirm the criterion is
   preserved and the switch is off. Enable AI, save and reopen again; confirm the
   switch is on and the criterion is preserved.
3. In manual mode, enter criteria totaling 70. Confirm adding the question is
   blocked with the weight error. Correct the total to 100 and confirm it saves.
4. Start a new manual question. Confirm no default rubric is applied merely by
   opening the editor. In a course without AI, confirm criteria remain editable
   and the AI correction switch is absent.
5. Repeat the visibility and step navigation checks with the keyboard and at a
   narrow viewport. Check focus, field labels and validation announcements.

## Related work

- [Issue #2432](https://github.com/2026-P4-FE/2026-PIV-TPI-FE/issues/2432)
- [PR #2399](https://github.com/2026-P4-FE/2026-PIV-TPI-FE/pull/2399)
  addresses invalid rubric insertion. This change also validates manual criteria
  now that their editor is visible; it does not establish that every scenario of
  #2399 has been merged or deployed.

Closing the issue requires confirming the deployed editor and backend contract,
including the invalid-rubric insertion scenario covered by the related PR.
