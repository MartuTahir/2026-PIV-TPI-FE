# Practical challenge type labels

The visible name of a practical challenge type and its internal code are separate. Renaming what a
screen shows only touches the translations; the code the backend sends stays the same.

## Base code + tests

| Visible label              | Internal code                     |
| -------------------------- | --------------------------------- |
| es: "Código base + tests"  | `ALGORITHMS_WITH_AUTOMATIC_TESTS` |
| en: "Base code + tests"    |                                   |
| pt: "Código base + testes" |                                   |

"Base code + tests" is the type formerly shown as "Algoritmos con pruebas automatizadas" /
"Algoritmos con tests automáticos" (en "Algorithms with automatic tests"). It is the same type: the
professor ships a base project and the hidden tests decide the result. Only the label changed.

What keeps the old name, on purpose:

- The enum value `ALGORITHMS_WITH_AUTOMATIC_TESTS` in `tpi-practical-challenge`, `tpi-engine-challenge`,
  the mock server, the e2e fixtures and the TypeScript models.
- The catalog slug `algorithms-auto-tests` and the database and event values.

Renaming any of those is a contract change across services, not a text change. Search the code by
`ALGORITHMS_WITH_AUTOMATIC_TESTS`, not by the label.

## Where the label lives

Two keys in `src/assets/i18n/{es,en,pt}.json` translate the code, and both carry the same label:

- `contentPage.type.ALGORITHMS_WITH_AUTOMATIC_TESTS`: the type selector when creating a challenge and
  the content page.
- `practicalLabels.modality.ALGORITHMS_WITH_AUTOMATIC_TESTS`: the launch hero and the attempt context
  panel.
