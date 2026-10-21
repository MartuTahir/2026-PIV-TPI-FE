# Auto-grading preview (HU-9.2-T8)

This profile runs the actual frontend with the existing cookie-backed mock login and shows the
auto-grading page of a practical challenge, including its "3. Probar y publicar" dry-run section.
It does not contact real microservices, run any test, or create repositories. The challenge, its
template files and the grading profile are fictional.

In PowerShell, start these commands in separate terminals at the repository root:

```powershell
$env:AUTO_GRADING_PREVIEW_MOCK = '1'; node mock-server/server.mjs
```

```powershell
npx ng serve --host 127.0.0.1 --port 4200 -c preview --proxy-config proxy.conf.practical-mock.cjs
```

The `preview` serve configuration enables the dry-run button with a fictional model solution.

Open http://localhost:4200/login and sign in as `profesor@utn.edu.ar`, password `profesor123`,
second-factor code `000000`. Then open
http://localhost:4200/challenges/practical/edit/demo-auto-grading and click the
"Ejecución y límites" (execution) tab. Any other challenge id shows the same demo content.

The template has a `tests/grading.yml` with two suites, two Java test classes and one source
file, plus one profile, `java21-junit`. The form reads only the profile and the limits from that
file: turning its suites into cards is HU-8.3-T13, not merged yet. So the section starts with
"Agregá al menos una prueba para probar."; add a card with "Agregar prueba", give it points and pick
`com.acme.pila.PilaBasicaTest` or `com.acme.pila.PilaBordesTest` to enable the button.

`ng serve` takes about 2.5 GB of RAM: close other heavy apps and do not run tests while it is up.

## Dry-run states

The dry-run answers come from `sandbox-dry-run-api.mjs`. The outcome depends on a marker anywhere
in the compiled grading config; type it in a card name, e.g. `Pila básica # mock:error`:

- No marker: runs alternate between partial and full, starting with partial.
- `# mock:partial`: completed, 70 of 100 points, one failing test per suite.
- `# mock:full`: completed, 100 of 100 points, every test passes.
- `# mock:error`: ends with an internal error, without score or detail.
- `# mock:rate-limit`: starting the dry-run answers 429 (`Retry-After: 30`).

Every run goes through QUEUED and RUNNING (one poll each) before the final status. Suites in the
result are the card ids of the form.

Restarting the mock clears its sessions and dry-runs. Without `AUTO_GRADING_PREVIEW_MOCK=1` these
endpoints are not installed. Do not set it together with `PRACTICAL_LAUNCH_MOCK=1`: both use
`/api/practical-challenge/challenges/:id` and the launch one wins. Production configuration is
unchanged.

Run the fixture check with `node --test mock-server/auto-grading-preview-api.spec.mjs`.

## Review notes

Checked in Chrome on 20/10/2026: login, the authoring page, the "Ejecución y límites" tab, the
disabled reason, a class card, the run (focus moves to the status, "En cola", then
"70 de 100 puntos") and the result per suite. Contrast, 200% zoom and a screen reader were not
checked. The wire shapes were read from the frontend models, not from the real services, and the
card type ids (`class`, `methods`) and selector formats are guesses that match what the editor
reads.
