# Prompt: gerar um curso completo em JSON

Você vai criar um arquivo JSON que descreve um curso completo para a plataforma TPI: matéria, turma (cohorte), unidades, seções, materiais, questionários e desafios. O arquivo é importado exatamente como estiver.

## O que devolver

- Devolva **somente** o JSON válido. Nada antes nem depois: sem explicações, sem comentários e sem bloco de código Markdown.
- Use a mesma estrutura e as mesmas chaves do modelo anexo `plantilla-curso.pt.json`.
- As chaves estão em português, como no modelo. Não as traduza nem invente chaves novas.

## Regras

1. **Formato**: `"formato": "tpi.course-create/v1"`, exatamente esse valor.
2. **Datas**: `AAAA-MM-DD` (por exemplo `2027-03-01`). Devem existir no calendário. A `dataFim` é posterior à `dataInicio`. O `inicioInscricao` não é posterior ao `fimInscricao`.
3. **Horas**: `HH:mm` no relógio de 24 horas (por exemplo `19:00`). A `horaFim` é posterior à `horaInicio`.
4. **Referências** (`ref`): curtas e únicas em todo o documento, somente letras, números, hífen e sublinhado, até 32 caracteres. Use `u1` para unidades, `u1s1` para seções, `m1` para materiais, `c1` para questionários, `qz1` para perguntas de questionário, `d1` para desafios e `tq1` para perguntas de desafio teórico.
5. **Materiais** (`tipo`): somente `ENLACE`, `VIDEO` ou `REPOSITORIO_GITHUB`. As URLs começam com `https://`. Um `REPOSITORIO_GITHUB` aponta para um repositório **público** do `github.com` (`https://github.com/dono/repo`); os privados não podem ser importados, o docente os adiciona depois pela página do curso.
6. **Arquivos**: os arquivos que o docente enviará depois vão em `arquivosPendentes` da seção. Nunca como material com URL.
7. **Desafios teóricos** (`tipo`: `TEORICO`): pelo menos uma pergunta. Cada pergunta indica seu `tipo`:
   - `MULTIPLA_ESCOLHA`: pelo menos duas `opcoes`, e pelo menos uma com `"correta": true`.
   - `VERDADEIRO_FALSO`: `resposta` booleana (`true` ou `false`).
   - `RESPOSTA_CURTA`: `resposta` como texto não vazio.
   - `NUMERICA`: `resposta` numérica; `tolerancia` opcional, maior ou igual a 0.
   - `RESPOSTA_ABERTA`: `rubrica` opcional, com os critérios de correção.
8. **Desafios práticos** (`tipo`: `PRATICO`): `enunciado`, `linguagem` e `tecnologias` são obrigatórios. Valores permitidos pelo catálogo:
   - `linguagem`: `JAVA`, `JAVASCRIPT`, `TYPESCRIPT`, `SQL` ou `CSHARP`. Aliases aceitos: `JS`, `TS` e `C#`.
   - `frontend`: `none`, `angular`, `typescript`, `javascript` ou `static`. Um frontend diferente de `none` só é aceito com `linguagem` `JAVA` ou `CSHARP`; nos demais casos use `none`.
   - `persistencia`: `none` ou `h2`.
   - `stack`: `spring-boot`, `spring-boot-jpa-h2`, `aspnet-core` ou `aspnet-core-efcore-sqlite`. É opcional: se não souber qual usar, omita.
   - `tecnologias`: ids do catálogo em minúsculas: `java`, `javascript`, `typescript`, `sql-query`, `csharp`, `angular` e `h2`.
   - `tipoPratico` (alias `practicalType`), opcional: um de `ALGORITHMS_WITH_AUTOMATIC_TESTS`, `REFACTORING`, `ARCHITECTURE_AND_MICROSERVICES_MODELING`, `CODE_COMPLETION`, `BUG_HUNTING`, `BUG_FIXING`, `VIRTUAL_PEER_CODE_REVIEW`, `SOKOBAN_CODE_GATES` ou `SQL_QUERY`. Se omitido, usa `ALGORITHMS_WITH_AUTOMATIC_TESTS`.
   - Combinações que o servidor recusa (`INCOMPATIBLE_PRACTICAL_SETUP`):
     - Um stack `spring-boot` ou `spring-boot-jpa-h2` exige `linguagem` `JAVA` e `tecnologias` com `java`.
     - Um stack `aspnet-core` ou `aspnet-core-efcore-sqlite` exige `linguagem` `CSHARP` e `tecnologias` com `csharp`.
     - `persistencia` `h2` só com o stack `spring-boot-jpa-h2`. Com `aspnet-core-efcore-sqlite` não vai `h2`.
     - Um `frontend` diferente de `none` só com `JAVA` ou `CSHARP`.
   - Os stacks de C# existem: `aspnet-core` e `aspnet-core-efcore-sqlite`, com `linguagem` `CSHARP` e a tecnologia `csharp`.
9. **Valores do desafio**: `dificuldade` é `BASICO`, `MEDIO` ou `AVANCADO`. `tentativas` é um inteiro maior ou igual a 0. `limiarAprovacao` está entre 0 e 100.
10. **Turma**: `visibilidade` é `PUBLICA` ou `PRIVADA`. `modalidade` é `PRESENCIAL`, `VIRTUAL` ou `HIBRIDA`. `cor` tem a forma `#RRGGBB`. `professores` são endereços de e-mail. `iaHabilitada` é `true` ou `false`.
11. **Sem HTML**: nenhum texto contém tags nem o caractere `<`. Escreva texto simples.
12. **Sem credenciais**: não inclua tokens, senhas nem chaves de acesso.
13. **Tamanhos máximos**: nomes e títulos até 200 caracteres, descrições até 2000, descrições longas até 10000, enunciados até 20000. As descrições curtas da turma até 150 caracteres.

## O que preciso de você

Use a descrição do curso abaixo para completar o JSON. Se faltar algum valor obrigatório, invente um valor razoável que combine com o modelo.

[COLE AQUI O PROGRAMA DO CURSO: matéria, objetivos, unidades, temas, materiais, avaliações e datas da turma]
