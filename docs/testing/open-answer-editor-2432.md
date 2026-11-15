# Open-answer editor: issue #2432

What the AI looks at and the weighted criteria are the AI corrector's rubric, so
they show only while "Corregir con IA" is on, in the three-step flow (decided after
PR #2631, which had shown them with the AI off too). Turning AI correction off hides
them without clearing them: turning it back on shows the same values, and they are
still sent on save. A course without AI shows neither the switch nor the rubric.

Nonempty weighted criteria must have a name, a description, valid weights and a
total of 100 before the question can be added. Hidden criteria (AI off) are still
sent and the backend validates them all the same, so invalid ones still block the
question, with one message asking to turn "Corregir con IA" on to review them. A
course without AI has no switch: there a question whose saved criteria are invalid
shows them, with each problem named, so they can be fixed or cleared.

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
   has `ai_correction: true`. Confirm the switch is on and the stepper shows.
   Turn the switch off and confirm the stepper, what the AI looks at and the
   criteria are hidden; turn it on again and confirm the same values are back.
2. Save with the switch off, close and reopen. Confirm the switch is off. Enable
   AI and confirm the criteria were preserved; save and reopen again and confirm
   the switch is on.
3. With the AI on, enter criteria totaling 70. Confirm adding the question is
   blocked with the weight error. Correct the total to 100 and confirm it saves.
4. Start a new question with the switch off. Confirm the AI rubric is not shown.
   In a course without AI, confirm neither the switch nor the rubric shows.
   Open a question saved with invalid criteria in a course without AI and confirm
   the criteria show with their problems and can be fixed.
5. Repeat the visibility and step navigation checks with the keyboard and at a
   narrow viewport. Check focus, field labels and validation announcements.

## Related work

- [Issue #2432](https://github.com/2026-P4-FE/2026-PIV-TPI-FE/issues/2432)
- [PR #2399](https://github.com/2026-P4-FE/2026-PIV-TPI-FE/pull/2399)
  addresses invalid rubric insertion. This change validates the criteria while the
  AI corrects the question; it does not establish that every scenario of #2399 has
  been merged or deployed.

Closing the issue requires confirming the deployed editor and backend contract,
including the invalid-rubric insertion scenario covered by the related PR.
