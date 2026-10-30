# Portuguese (pt-BR) glossary

Reference for `src/assets/i18n/pt.json`. The source language is Spanish (rioplatense); the target is Brazilian Portuguese. Keep these terms consistent when adding or editing keys. There is no native reviewer yet, so this file is the shared decision record.

## Domain terms

| Spanish                  | Portuguese                                    | Notes                                                |
| ------------------------ | --------------------------------------------- | ---------------------------------------------------- |
| alumno / estudiante      | aluno                                         |                                                      |
| docente                  | docente / professor                           | `equipe docente` for "cátedra"                       |
| cátedra                  | equipe docente                                |                                                      |
| materia                  | disciplina                                    |                                                      |
| curso / cursada          | curso / matrícula (when it is the enrollment) |                                                      |
| cohorte                  | coorte                                        |                                                      |
| comisión                 | comissão                                      |                                                      |
| insignia                 | insígnia                                      | never `selo`, `crachá` or `emblema`                  |
| consigna                 | enunciado                                     | never `senha` / `armário`                            |
| meta                     | meta                                          |                                                      |
| padrón / nómina          | lista                                         | avoid `cadastro` / `registro`                        |
| asistencia               | presença                                      | "Assistência de IA" is kept for AI assistance        |
| intento                  | tentativa                                     |                                                      |
| corrida                  | execução                                      |                                                      |
| legajo                   | matrícula                                     |                                                      |
| hueco                    | lacuna                                        | never `buraco` / `slot`                              |
| hoja de ruta / roadmap   | roteiro                                       | "Roadmap 3D" is kept in "Modo Aventura (Roadmap 3D)" |
| rúbrica                  | rubrica                                       |                                                      |
| vitrina                  | vitrine                                       |                                                      |
| difusión                 | difusão                                       |                                                      |
| fijados                  | fixadas                                       |                                                      |
| encuesta                 | enquete                                       |                                                      |
| nota de voz              | nota de voz                                   |                                                      |
| borrador                 | rascunho                                      | never `draft`                                        |
| llamadas                 | chamadas                                      |                                                      |
| etiquetas                | etiquetas / tags                              |                                                      |
| plantilla                | template                                      | never `modelo` for this meaning                      |
| reporte (community)      | denúncia                                      | moderation flow                                      |
| reporte (reports module) | relatório                                     |                                                      |
| devolución               | devolutiva                                    | feedback on a submission                             |
| mago (creation wizard)   | assistente de criação                         | never `mágico`                                       |
| Motor                    | Motor                                         | never `Engine`                                       |
| Golden Set               | Golden Set                                    | kept in English                                      |
| IA                       | IA                                            |                                                      |
| cargar (costs / uploads) | enviar / cobrar / economizar                  | by context; never a literal calque                   |
| dar de baja              | desligar / desativar                          | never `cancelar` / `abandonar`                       |

## Style rules

- Dialect: pt-BR. No European Portuguese wording (`utilizador`, `ecrã`, `ficheiro`, `inquérito`, `quadrimestre` is accepted because it matches the source term).
- Spanish voseo is not carried over. Imperatives use "Escolha / Digite / Toque…"; buttons use the infinitive ("Ir para", "Salvar", "Excluir").
- Quotes: `«texto»` with no inner spaces, including around `{{ params }}`.
- Percentages: `70%`, no space.
- `{{ params }}` must be identical to the Spanish source (enforced by `dictionaries.spec.ts`).
- Real newlines in values stay as `\n`; code snippets keep the source indentation and identifiers.
- Messages that come from external tools (Docker CLI output, `Retry-After`, `wsl --version`) stay in English.
- When a Spanish label is ambiguous, check `en.json` for context (`pasarela` = walkway, `Equipo del alumno` = student device).

## Known limits

- No native speaker has reviewed the file. Earlier random samples of machine-translated long sentences showed a 14–20% flaw rate before this pass; the whole dictionary was read and corrected once, but residual errors are expected.
- Backend language support (`Accept-Language`, `SUPPORTED_LANGUAGES`) is out of scope here.
