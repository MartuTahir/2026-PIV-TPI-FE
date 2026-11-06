# Contextual help (help-hint): guide for each team

The **(i)** button opens a short definition (one to three steps) next to a concept on the screen.
Each team adds it to **its own screens** (`src/app/features/<feature>/`). The component already
exists in `src/app/core/ui/help-hint/`: there is nothing to build. The full rules are in
[`SKILL.md`](./SKILL.md).

## The most important thing

> **The final text of every definition is yours.** The skill researches and suggests, with the
> source of each fact, but it does not decide what the help says. **Review the definitions one by
> one**: it is what the student will read.

## Before you start

1. `npm install` and a new branch from an updated `develop`.
2. Check that `src/app/core/ui/help-hint/` exists (if it does not, update from `develop`).
3. Look at `gh pr list` in case someone else is touching the same screen.
4. Edit only your feature. Other teams' screens are not touched: ask them.

## Step by step

1. **Ask your AI agent to run the skill** (there is a ready-made prompt below).
2. **It lists the concepts** of your screen and where each displayed fact comes from.
3. **It shows a table of candidates** with suggested texts, their sources and its doubts.
4. **You write or correct every definition.** What has no source, or belongs to another service,
   is not defined unless you define it. Your definition is recorded as _"defined by <your name>"_.
5. **You review the English** it proposes: you approve both languages.
6. **The skill creates the files and puts the button** beside the heading, not inside it.
7. **It checks the screen in the real app** with a simulated backend (templates in
   [`templates/`](./templates/)): light and dark, arcade and sober, 320 px and zoom, Spanish and
   English, touch, keyboard only, extreme data, and an automatic accessibility check. It tells you
   what it could **not** check.
8. **Read your own diff as a reviewer** before asking for a review: conventions of `AGENTS.md`
   (docs, file names and metadata in English), only the help of your screens, no dead code, nothing
   rebuilt from the kit.
9. **You open a small PR** with the list of definitions and their sources. Do not push without
   reviewing.

## Quick rules

- **One to three steps**, one sentence each. Step 1 is the **definition**.
- Explain **only what the student sees** on the screen. A technical state that never appears is
  left out.
- Check that the definition matches **what the screen shows** (for example, if it shows the
  available balance, do not call it "total").
- **One text, two presentations.** The student goes through the steps with the mascot; staff
  (professor, manager, admin) reads all the steps joined in one tooltip. You always write
  `<app-help-hint>`: it chooses by role. So each step should also read well right after the
  previous one. If only some roles should see a concept, decide it with an `@if` in your template.
- A topic can have an optional **short text for staff** (`staffKey`) if the joined steps come out
  too long. Write it yourself and add it in Spanish and in English; students never see it.
- If the data belongs to another service (for example, the XP in Accounting comes from Roadmap),
  do not define it from your feature: ask its owner.
- Only components and tokens of `@2026-p4-fe/ui`. If something is missing: `npm run ui-kit:issue`,
  and do not rebuild its behaviour in the meantime.
- Do not put in the PR anything that cannot run yet, or anything unrelated: it goes in its own PR.

## If you use an AI agent

> Add contextual help to the screens of `src/app/features/<feature>` following
> `docs/skills/help-hint/SKILL.md`, `docs/design/SKILL.md` and `AGENTS.md`. First research and show
> me the table of candidates with sources; **do not write any help text until I approve it**, one
> by one, in Spanish and in English. Use `app-help-hint` beside each heading, never inside it. Do
> not touch other teams' screens. When you finish run `npm run check:fast`, the specs that changed
> and `npm run verify`, and tell me what you could **not** verify.

## Questions

Ask the UX/UI team. If a kit component is missing, open the issue with `npm run ui-kit:issue`.
