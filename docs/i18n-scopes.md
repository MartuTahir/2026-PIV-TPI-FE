# Scoped i18n dictionaries

The Spanish dictionary alone was 2.2 MB, and the first render waited for it. It is now split in a
**core** dictionary and one dictionary per **scope**, which lazy routes load with their code.

## Layout

| File                                  | Loaded                                      |
| ------------------------------------- | ------------------------------------------- |
| `src/assets/i18n/<lang>.json`         | Before the first render (login, shell)      |
| `src/assets/i18n/<scope>/<lang>.json` | With the lazy routes that declare `<scope>` |

Each dictionary is a lazy chunk of the build (`i18n-scopes.generated.ts`), so its file name has a
content hash: it is cached for good and a deploy never pairs a new app with an old dictionary.
`src/assets/i18n/**` is not copied as an asset anymore.

A top-level group (`courses`, `admin`...) lives in the core or in **one** scope, never both.
The three languages hold the same keys in the same files.

## Declaring the scopes of a route

```ts
{
  path: 'courses',
  loadChildren: withI18n(['courses', 'dashboards'], () =>
    import('./courses.routes').then(m => m.COURSES_ROUTES)),
}
```

The route activates when its code and its dictionaries are there, so guards, titles and the first
render find their texts. A dictionary that fails to load does not block the route: the adapter asks
for it again when one of its keys is read, and the text replaces the raw key when it arrives.
Changing the language reloads the scopes already loaded.

You do not write the list by hand: `withI18n([], () => import(...))` and then
`npm run i18n:scopes:fix` fills it with what the route reads.

## Checks

`npm run check:i18n-scopes` (part of `lint:all`) fails when:

- a dictionary lacks a key of another language, or a key is in two files;
- a key the startup code may read is outside the core (`--fix` moves it);
- a `withI18n` declares other scopes than its route reads (`--fix` rewrites it);
- a lazy import of the startup code reads a scope and does not use `withI18n`;
- `i18n-scopes.generated.ts` or `dictionaries.testing.ts` are out of date (`--fix` writes them).

Keys are found by their literal text in the sources. A key built at runtime counts as every key
under its literal prefix. A key built with no literal prefix is not seen: the safety net above
loads its scope on first use, and warns in development.

## Moving a feature out of the core

```sh
node scripts/i18n/extract-scope.mjs <scope> <group> [<group>...]   # moves the groups, all languages
npm run i18n:scopes:fix                                            # declares the scopes on the routes
```

Prefer one scope per large group (`courses`, `admin`, `marketplace`) and a `<feature>-misc` scope for
the many small ones. Generic groups (`navbar`, `errors`, `common`, `kit`, `breadcrumb`) stay in the core.

## In specs

Import the whole dictionary of a language from `core/i18n/dictionaries.testing`
(`import { es } from '.../core/i18n/dictionaries.testing'`). Never import it from the app: it
would put every dictionary in one chunk. `provideSpanishI18n()` and friends already use it.
