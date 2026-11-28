# Regras próprias (G11 e G12)

Além das invariantes G1 a G10, o Balcão protege duas regras que vieram do que encontramos no código legado. As duas rodam em `scripts/gates.mjs` (função `textRules`), por busca de texto nas pastas `api/src/` e `web/src/`, e entram no `npm run gates` e no pre-commit.

## G11: nenhum comentário de supressão

**Regra.** Nenhum arquivo de `api/src/` ou `web/src/` contém `eslint-disable`, `eslint-enable`, configuração inline do ESLint (`/* eslint ... */`), `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, `@public` (que esconde export do knip) ou `knip-ignore`.

**Motivação.** O `CLAUDE.md` antigo mandava usar `any` "para não travar a entrega", e o código mostrava o resultado: tipos frouxos espalhados por rotas e serviços. Um agente que vê um gate falhar e tem uma saída de uma linha vai usá-la. O ESLint já ignora comentários inline (`linterOptions.noInlineConfig`), mas o `@ts-ignore` desliga o G1 e o `@public` desliga o G10 sem ninguém perceber. A G11 transforma "corrija em vez de esconder" em regra mecânica.

**Exemplos versionados.** `kit-gates/violacoes/G11-a-ts-ignore-na-api/` e `kit-gates/violacoes/G11-b-eslint-disable-no-front/`.

## G12: nenhum endereço fixo fora de `config/`

**Regra.** Fora de `api/src/config/` e `web/src/config/`, nenhum arquivo de `api/src/` ou `web/src/` contém `localhost`, `127.0.0.1`, `0.0.0.0` ou `/tmp`.

**Motivação.** O Balcão achava que era a única cópia no mundo. O CORS aceitava só `http://localhost:5173`, o front tinha `http://localhost:4000` repetido em três arquivos e os anexos iam para `/tmp/balcao/uploads`. Cada endereço desses quebra a segunda worktree: o front de uma cópia passa a falar com a API da outra, e as duas misturam os anexos. Hoje os endereços vêm da subida (`npm run up`) e só os valores padrão moram em `config/`. A G12 impede que um endereço fixo volte para dentro do código.

**Exemplos versionados.** `kit-gates/violacoes/G12-a-localhost-no-servico/` e `kit-gates/violacoes/G12-b-ip-fixo-no-front/`.

## Como aplicar os exemplos

Com `git status` limpo e as dependências instaladas (`npm run up`):

```bash
bash kit-gates/verificar.sh . "npm run gates" G11
bash kit-gates/verificar.sh . "npm run gates" G12
```

O kit copia o arquivo do exemplo para o lugar indicado, roda os gates, confere a linha `G11 <arquivo>` ou `G12 <arquivo>` e desfaz tudo. Para ver a falha na mão, copie o `.modelo` sem a extensão, por exemplo:

```bash
cp kit-gates/violacoes/G12-a-localhost-no-servico/arquivos/api/src/services/link-do-chamado.ts.modelo api/src/services/link-do-chamado.ts
npm run gates    # termina com "G12 api/src/services/link-do-chamado.ts" (e G10, porque o arquivo não é usado)
rm api/src/services/link-do-chamado.ts
```
