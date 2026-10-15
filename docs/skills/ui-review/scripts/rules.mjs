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

const FIELDS = /^generic-(input|select|textarea|checkbox|combobox|time-field|date-time-field)$/;
const NAME_ATTRS = ['label', 'aria-label', 'ariaLabel'];
const hasAttr = (tag, names) => tag.attrs.some(attr => names.includes(attr.name) && !attr.event);
const componentOf = (ctx, tag) => ctx.profile.components.get(tag.name);
const hit = (ctx, index, used, fix) => ({ line: ctx.lineOf(index), used, fix });

function* inputUses(ctx) {
  for (const tag of tagsIn(ctx, /^generic-/)) {
    const component = componentOf(ctx, tag);
    if (!component) continue;
    for (const attr of tag.attrs) {
      if (attr.event) continue;
      const input = component.inputs.get(attr.name);
      if (input) yield { tag, attr, input, value: staticValue(attr) };
    }
  }
}

function* templateMatches(ctx, re) {
  for (const template of ctx.templates) {
    for (const match of template.text.matchAll(re)) {
      yield { match, index: template.offset + match.index };
    }
  }
}

const COMPONENT_RULES = [
  {
    id: 'UI-010',
    title: 'Estilos dentro del .ts',
    severity: 'suggestion',
    applies: isTs,
    check: ctx =>
      [...ctx.text.matchAll(/\bstyles\s*:\s*[[`]/g)].map(m =>
        hit(ctx, m.index, 'styles: [...]', 'mover al .component.css (styleUrl)'),
      ),
  },
  {
    id: 'UI-011',
    title: 'Estilo en línea',
    severity: 'suggestion',
    applies: hasTemplate,
    check: ctx =>
      [...tagsIn(ctx, /./)].flatMap(tag =>
        tag.attrs
          .filter(attr => attr.raw === 'style')
          .map(attr =>
            hit(ctx, attr.index, `style="${attr.value}"`, 'una clase en el .css del componente'),
          ),
      ),
  },
  {
    id: 'UI-020',
    title: 'Valor deprecado del kit',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: needsKitTypes,
    check: ctx =>
      [...inputUses(ctx)]
        .filter(use => use.value !== null && use.input.deprecatedValues.has(use.value))
        .map(use =>
          hit(
            ctx,
            use.attr.index,
            `<${use.tag.name} ${use.attr.name}="${use.value}">`,
            use.input.deprecatedValues.get(use.value),
          ),
        ),
  },
  {
    id: 'UI-021',
    title: 'Input deprecado del kit',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: needsKitTypes,
    check: ctx =>
      [...inputUses(ctx)]
        .filter(use => use.input.deprecated)
        .map(use =>
          hit(
            ctx,
            use.attr.index,
            `<${use.tag.name} ${use.attr.name}>`,
            `${use.input.deprecated} Sacar el input.`,
          ),
        ),
  },
  {
    id: 'UI-022',
    title: 'Valor que el componente no tiene',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: needsKitTypes,
    check: ctx =>
      [...inputUses(ctx)]
        .filter(
          use => use.value !== null && use.input.values && !use.input.values.includes(use.value),
        )
        .map(use =>
          hit(
            ctx,
            use.attr.index,
            `<${use.tag.name} ${use.attr.name}="${use.value}">`,
            `uno de: ${use.input.values.filter(v => !use.input.deprecatedValues.has(v)).join(', ')}`,
          ),
        ),
  },
  {
    id: 'UI-030',
    title: 'Botón con [loading]',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: profile =>
      profile.components.get('generic-button')?.inputs.has('loading') === false
        ? null
        : 'el botón del kit acepta loading o no está',
    check: ctx =>
      [...tagsIn(ctx, /^generic-button$/)].flatMap(tag =>
        tag.attrs
          .filter(a => a.name === 'loading')
          .map(a =>
            hit(
              ctx,
              a.index,
              '[loading]',
              '[disabled]="saving()" y cambiar el texto ("Guardando…")',
            ),
          ),
      ),
  },
  {
    id: 'UI-031',
    title: 'Botón usado para navegar',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: profile =>
      hasDirective(profile, 'genericButton')
        ? null
        : 'el kit instalado no trae la directiva genericButton',
    check: ctx => [
      ...[...tagsIn(ctx, /^generic-button$/)]
        .filter(tag => hasAttr(tag, ['routerLink', 'href']))
        .map(tag =>
          hit(ctx, tag.index, '<generic-button routerLink>', '<a genericButton routerLink="…">'),
        ),
      ...[...templateMatches(ctx, /<a\b(?:[^>"']|"[^"]*"|'[^']*')*>\s*(<generic-button)/g)].map(
        ({ match, index }) =>
          hit(
            ctx,
            index + match[0].lastIndexOf('<generic-button'),
            '<a><generic-button>',
            '<a genericButton …> (sin anidar)',
          ),
      ),
    ],
  },
  {
    id: 'UI-032',
    title: 'Botón de ícono sin nombre',
    severity: 'suggestion',
    applies: hasTemplate,
    check: ctx =>
      [...tagsIn(ctx, /^generic-button$/)]
        .filter(tag => hasAttr(tag, ['iconOnly']) && !hasAttr(tag, ['ariaLabel', 'aria-label']))
        .map(tag => hit(ctx, tag.index, 'iconOnly sin ariaLabel', '[ariaLabel]="\'clave\' | t"')),
  },
  {
    id: 'UI-033',
    title: 'Clase tpi-btn escrita a mano',
    severity: 'suggestion',
    applies: hasTemplate,
    check: ctx =>
      [...templateMatches(ctx, /class="[^"]*\btpi-btn\b/g)].map(({ index }) =>
        hit(ctx, index, 'class="tpi-btn"', '<button genericButton> o <a genericButton>'),
      ),
  },
  {
    id: 'UI-034',
    title: 'Botón rojo en una acción que no destruye',
    severity: 'review',
    applies: hasTemplate,
    check: ctx =>
      [...tagsIn(ctx, /^generic-button$/)]
        .filter(tag => tag.attrs.some(a => a.name === 'variant' && staticValue(a) === 'danger'))
        .filter(
          tag => !DESTRUCTIVE.test(`${tag.inner} ${tag.attrs.map(a => a.value ?? '').join(' ')}`),
        )
        .map(tag =>
          hit(
            ctx,
            tag.index,
            'variant="danger"',
            'secondary; danger solo para confirmar eliminar, archivar o desactivar',
          ),
        ),
  },
  {
    id: 'UI-035',
    title: 'Más de un botón principal',
    severity: 'review',
    applies: hasTemplate,
    check: ctx => {
      const primaries = [...tagsIn(ctx, /^generic-button$/)].filter(tag => {
        const variant = tag.attrs.find(a => a.name === 'variant');
        return !variant || staticValue(variant) === 'primary';
      });
      if (primaries.length < 2) return [];
      return [
        hit(
          ctx,
          primaries[1].index,
          `${primaries.length} botones primary (sin variant cuenta como primary)`,
          'uno solo primary por zona; el resto secondary o ghost (revisar ramas @if)',
        ),
      ];
    },
  },
  {
    id: 'UI-040',
    title: 'Campo sin etiqueta',
    severity: 'suggestion',
    applies: hasTemplate,
    check: ctx =>
      [...tagsIn(ctx, FIELDS)]
        .filter(tag => componentOf(ctx, tag)?.inputs.has('label') && !hasAttr(tag, NAME_ATTRS))
        .map(tag =>
          hit(
            ctx,
            tag.index,
            `<${tag.name}> sin label`,
            'label="…" (o aria-label si el diseño la oculta)',
          ),
        ),
  },
  {
    id: 'UI-041',
    title: 'Modal o drawer sin título',
    severity: 'suggestion',
    applies: hasTemplate,
    check: ctx =>
      [...tagsIn(ctx, /^generic-(modal|drawer)$/)]
        .filter(tag => componentOf(ctx, tag)?.inputs.has('title') && !hasAttr(tag, ['title']))
        .map(tag => hit(ctx, tag.index, `<${tag.name}> sin title`, '[title]="\'clave\' | t"')),
  },
  {
    id: 'UI-042',
    title: 'Tabla sin caption',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: profile =>
      profile.components.get('generic-table')?.inputs.has('caption')
        ? null
        : 'la tabla del kit no tiene caption',
    check: ctx =>
      [...tagsIn(ctx, /^generic-table$/)]
        .filter(tag => !hasAttr(tag, ['caption', 'aria-label']))
        .map(tag =>
          hit(ctx, tag.index, '<generic-table> sin caption', '[caption]="\'clave\' | t"'),
        ),
  },
  {
    id: 'UI-043',
    title: 'Filtro por columna en la tabla',
    severity: 'suggestion',
    applies: isTs,
    check: ctx =>
      [...ctx.text.matchAll(/\bfilterable\s*:\s*true/g)].map(m =>
        hit(
          ctx,
          m.index,
          'filterable: true',
          'sacarlo; filtrar desde la barra de la página (segmented o combobox)',
        ),
      ),
  },
  {
    id: 'UI-044',
    title: 'Columna de acciones armada a mano',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: profile =>
      profile.components.get('generic-table')?.inputs.has('actions')
        ? null
        : 'la tabla del kit no tiene actions',
    check: ctx =>
      [...templateMatches(ctx, /genericTableCell\s*=\s*"(actions|acciones)"/g)].map(({ index }) =>
        hit(
          ctx,
          index,
          'genericTableCell="actions"',
          '[actions] + (actionClick) (menú ⋮ por fila)',
        ),
      ),
  },
  {
    id: 'UI-045',
    title: 'Campo de hora nativo',
    severity: 'suggestion',
    applies: hasTemplate,
    requires: profile =>
      hasComponent(profile, 'generic-time-field') ||
      hasComponent(profile, 'generic-date-time-field')
        ? null
        : 'el kit instalado no trae campos de hora',
    check: ctx =>
      [...templateMatches(ctx, /<input\b[^>]*\btype="(time|datetime-local)"/g)].flatMap(
        ({ match, index }) => {
          const selector = match[1] === 'time' ? 'generic-time-field' : 'generic-date-time-field';
          return hasComponent(ctx.profile, selector)
            ? [hit(ctx, index, `<input type="${match[1]}">`, `<${selector}>`)]
            : [];
        },
      ),
  },
  {
    id: 'UI-046',
    title: 'Modal grande o con formulario',
    severity: 'review',
    applies: hasTemplate,
    check: ctx =>
      [...tagsIn(ctx, /^generic-modal$/)].flatMap(tag => {
        const sizeAttr = tag.attrs.find(a => a.name === 'size');
        const size = sizeAttr ? staticValue(sizeAttr) : null;
        const fields = (
          tag.inner.match(
            /<generic-(input|select|textarea|checkbox|combobox|time-field|date-time-field)\b/g,
          ) ?? []
        ).length;
        const big = size === 'lg' || size === 'xl';
        if (!big && fields < 4) return [];
        return [
          hit(
            ctx,
            tag.index,
            big ? `size="${size}"` : `${fields} campos`,
            'modal solo para confirmar o decidir, sm o md; formularios y detalles en drawer o página',
          ),
        ];
      }),
  },
];

export const RULES = [...STYLE_RULES, ...COMPONENT_RULES];
