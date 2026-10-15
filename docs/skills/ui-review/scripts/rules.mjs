/**
 * The ui-review rule catalogue. Every kit name comes from the profile (kit-profile.mjs); the only
 * constants are project decisions, documented in ../rules.md. Titles and fixes are Spanish because
 * they go straight into the report for the teams.
 */
import { stripCssComments } from '../../../../scripts/harness/kit-tokens.mjs';
import { closestToken, hasComponent, hasDirective, tokensOf, toPx } from './kit-profile.mjs';
import { staticValue, tagsIn } from './scan.mjs';

/** Project decisions (rules.md "Decisions"). */
export const PAGE_SIZES = [10, 12, 20];
const CENTERED_BLOCK = 'max-width: 75rem; margin-inline: auto';
const DESTRUCTIVE =
  /elimin|borr|quit|archiv|desactiv|descart|revoc|bloque|expuls|delete|remove|archive|disable|discard|revoke|block|destroy|reset|leave|salir|abandon/i;

const isCss = path => path.endsWith('.css');
const isTs = path => path.endsWith('.ts');
const hasTemplate = path => /\.(html|ts)$/.test(path);
const isPage = path => path.includes('/pages/') && path.endsWith('.component.ts');

const needsFamily = (fam, label) => profile =>
  tokensOf(profile, fam).length > 0 ? null : `el kit instalado no trae tokens de ${label}`;
const needsComponent = selector => profile =>
  hasComponent(profile, selector) ? null : `el kit instalado no trae <${selector}>`;
const needsKitTypes = profile =>
  profile.components.size > 0 ? null : 'no se pudo leer el .d.ts del kit';

function* declarations(ctx, propTest) {
  const clean = stripCssComments(ctx.text);
  for (const match of clean.matchAll(/(?:^|[;{\s])([a-z-]+)\s*:\s*([^;{}]+)/g)) {
    if (!propTest.test(match[1])) continue;
    yield {
      prop: match[1],
      value: match[2].trim(),
      line: ctx.lineOf(match.index + match[0].indexOf(match[1])),
    };
  }
}

const firstLine = (ctx, re) => {
  const match = re.exec(ctx.text);
  return match ? ctx.lineOf(match.index) : null;
};

const tokenList = (profile, fam) =>
  tokensOf(profile, fam)
    .map(t => `var(${t})`)
    .join(' o ');

const SPACING =
  /^(padding|margin|gap|row-gap|column-gap)(-(top|right|bottom|left|inline|block)(-(start|end))?)?$/;

const STYLE_RULES = [
  {
    id: 'UI-001',
    title: 'Esquina escrita a mano',
    severity: 'suggestion',
    applies: isCss,
    requires: needsFamily('radius', 'radio'),
    check: ctx =>
      [...declarations(ctx, /^border(-[a-z]+)*-radius$/)]
        .filter(d => !d.value.includes('var(') && !/%|^0$|^(inherit|initial|unset)$/.test(d.value))
        .map(d => ({
          line: d.line,
          used: `${d.prop}: ${d.value}`,
          fix: tokenList(ctx.profile, 'radius'),
        })),
  },
  {
    id: 'UI-002',
    title: 'Sombra escrita a mano',
    severity: 'suggestion',
    applies: isCss,
    requires: needsFamily('shadow', 'sombra'),
    check: ctx =>
      [...declarations(ctx, /^box-shadow$/)]
        .filter(d => !d.value.includes('var(') && !/^(none|inherit|initial|unset)$/.test(d.value))
        .map(d => ({
          line: d.line,
          used: `${d.prop}: ${d.value}`,
          fix: tokenList(ctx.profile, 'shadow'),
        })),
  },
  {
    id: 'UI-003',
    title: 'Espaciado escrito a mano',
    severity: 'suggestion',
    applies: isCss,
    requires: needsFamily('space', 'espaciado'),
    check: ctx =>
      [...declarations(ctx, SPACING)].flatMap(d => {
        const parts = d.value.split(/\s+/);
        const literal = parts.some(p => (toPx(p) ?? 0) > 0);
        if (!literal || d.value.includes('calc(')) return [];
        const fixed = parts.map(p => {
          const px = toPx(p);
          return px === null || px <= 0 ? p : `var(${closestToken(ctx.profile, 'space', px)})`;
        });
        return [
          { line: d.line, used: `${d.prop}: ${d.value}`, fix: `${d.prop}: ${fixed.join(' ')}` },
        ];
      }),
  },
  {
    id: 'UI-004',
    title: '::ng-deep sobre un componente del kit',
    severity: 'suggestion',
    applies: isCss,
    check: ctx =>
      [...ctx.text.matchAll(/::ng-deep/g)].map(m => ({
        line: ctx.lineOf(m.index),
        used: '::ng-deep',
        fix: 'estilar el contenedor propio; si falta una variante, pedirla al kit (npm run ui-kit:issue)',
      })),
  },
  {
    id: 'UI-005',
    title: 'Foco oculto sin reemplazo',
    severity: 'suggestion',
    applies: isCss,
    check: ctx =>
      ctx.text.includes(':focus-visible')
        ? []
        : [...declarations(ctx, /^outline$/)]
            .filter(d => /^(none|0)$/.test(d.value))
            .map(d => ({
              line: d.line,
              used: `outline: ${d.value}`,
              fix: 'agregar un estilo :focus-visible visible (contraste 3:1, 2px)',
            })),
  },
  {
    id: 'UI-006',
    title: 'Animación sin prefers-reduced-motion',
    severity: 'suggestion',
    applies: isCss,
    check: ctx => {
      if (ctx.text.includes('prefers-reduced-motion')) return [];
      const line = firstLine(ctx, /@keyframes|(?:^|[;{\s])animation(?:-name)?\s*:/m);
      return line
        ? [
            {
              line,
              used: 'animación',
              fix: '@media (prefers-reduced-motion: reduce) { animation: none; }',
            },
          ]
        : [];
    },
  },
];

export const RULES = [...STYLE_RULES];
