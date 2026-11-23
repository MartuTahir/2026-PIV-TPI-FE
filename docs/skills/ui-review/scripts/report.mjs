/** Spanish markdown for the teams: module report and pull request comment. */
import { HUMAN } from './rules.mjs';

export const MARKER = '<!-- ui-review -->';
const cell = text => String(text).replaceAll('|', '\\|').replace(/\s+/g, ' ');
const code = text => `\`${cell(text)}\``;

function header({ version, outdated, result }) {
  const out = [];
  if (outdated) {
    out.push(
      '> ⚠️ El kit instalado es más viejo que el que pide `package.json`: corré `npm install` y volvé a auditar.',
      '',
    );
  }
  out.push(`Auditado con el kit \`@2026-p4-fe/ui\` ${version ?? '(sin versión)'}.`);
  for (const rule of result.inactive)
    out.push(`- ${rule.id} ${rule.title}: inactiva (${rule.reason}).`);
  return out;
}

function byRule(findings) {
  const groups = new Map();
  for (const f of findings) {
    const key = `${f.id}|${f.used}|${f.fix}`;
    const group = groups.get(key) ?? { ...f, count: 0 };
    group.count += 1;
    groups.set(key, group);
  }
  const rows = [...groups.values()].sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
  return [
    '| Regla | Qué es | Usa hoy | Cambiar por | Veces |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map(
      r =>
        `| ${r.id} | ${cell(r.title)}${r.severity === 'review' ? ' (revisar)' : ''} | ${code(r.used)} | ${code(r.fix)} | ${r.count} |`,
    ),
  ];
}

function byFile(findings) {
  return [
    '| Archivo | Línea | Regla | Cambio |',
    '| --- | --- | --- | --- |',
    ...[...findings]
      .sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)
      .map(f => `| ${code(f.file)} | ${f.line} | ${f.id} | ${code(f.fix)} |`),
  ];
}

export function planPrs(findings, debt) {
  const weight = new Map();
  for (const f of findings) weight.set(f.file, (weight.get(f.file) ?? 0) + 1);
  for (const d of debt) weight.set(d.file, (weight.get(d.file) ?? 0) + d.count);
  const files = [...weight.entries()].sort((a, b) => b[1] - a[1]);
  const prs = [];
  for (const [file, count] of files) {
    const last = prs.at(-1);
    if (last && last.files.length < 3 && last.count + count <= 40) {
      last.files.push(file);
      last.count += count;
    } else if (prs.length < 5) prs.push({ files: [file], count });
  }
  return prs;
}

export function renderModuleReport({ target, version, outdated, result, debt, regressions, date }) {
  const { findings } = result;
  const blocking = debt.reduce((sum, d) => sum + d.count, 0) + regressions.length;
  const top = byRule(findings)
    .slice(2, 5)
    .map(row => row.split('|')[2].trim());
  return [
    `# Auditoría de UI: ${target}`,
    '',
    `${date}. ${header({ version, outdated, result }).join('\n')}`,
    '',
    '## Resumen',
    '',
    `- Bloqueantes del harness: ${blocking} (deuda congelada ${blocking - regressions.length}, nuevos ${regressions.length}).`,
    `- Sugerencias: ${findings.length}${top.length ? `; las que más aparecen: ${top.join(', ')}` : ''}.`,
    '',
    '## Bloqueantes del harness',
    '',
    debt.length + regressions.length === 0
      ? 'Sin deuda del harness en estos archivos.'
      : [
          '| Archivo | Chequeo | Qué | Cantidad |',
          '| --- | --- | --- | --- |',
          ...debt.map(d => `| ${code(d.file)} | ${d.check} | ${d.category} | ${d.count} |`),
          ...regressions.map(
            r => `| ${code(`${r.file}:${r.line}`)} | ${r.check} (nuevo) | ${r.category} | 1 |`,
          ),
        ].join('\n'),
    '',
    '## Qué cambiar',
    '',
    findings.length ? byRule(findings).join('\n') : 'Sin sugerencias.',
    '',
    '## Por archivo',
    '',
    findings.length ? byFile(findings).join('\n') : 'Sin sugerencias.',
    '',
    '## Revisión humana',
    '',
    ...HUMAN.map(h => `- [ ] ${h.id} ${h.title}`),
    '',
    '## Siguientes PRs',
    '',
    ...planPrs(findings, debt).map(
      (pr, i) => `${i + 1}. ${pr.files.map(code).join(', ')} (${pr.count} puntos)`,
    ),
    '',
  ].join('\n');
}

export function renderPrComment({ version, outdated, result, regressions, olderCount }) {
  const { findings } = result;
  return [
    MARKER,
    '## Revisión de UI',
    '',
    header({ version, outdated, result }).join('\n'),
    '',
    regressions.length
      ? `**Bloqueantes nuevos del harness: ${regressions.length}.** ${regressions.map(r => code(`${r.file}:${r.line} ${r.category}`)).join(', ')}`
      : 'Sin bloqueantes nuevos del harness.',
    '',
    findings.length
      ? '### En las líneas que agrega o cambia este PR'
      : 'Sin sugerencias en las líneas que agrega o cambia este PR.',
    '',
    ...(findings.length ? [...byFile(findings), '', ...byRule(findings)] : []),
    '',
    olderCount
      ? `Además hay ${olderCount} hallazgos en líneas que este PR no tocó; no hace falta arreglarlos acá.`
      : '',
    '',
    `Revisión humana: ${HUMAN.map(h => h.id).join(', ')} (ver \`docs/skills/ui-review/rules.md\`).`,
    '',
  ].join('\n');
}
