# Publicação `vfx-studio-publication`, versões 1 e 2

Pacote para entregar um efeito a outro programa com identidade, revisão e integridade, sem perder a ligação com a fonte editável.

Fonte de verdade: [`interop/publication.ts`](../../src/interop/publication.ts) (manifesto), [`publishedFiles.ts`](../../src/persistence/publishedFiles.ts) e [`export/publication.ts`](../../src/export/publication.ts) (pacote). Exemplos: [`dispersao-leve`](../../interop/fixture/) (1) e [`clarao-composto`](../../interop/v2/fixture/) (2).

**Exportar não aplica.** O Studio só gera o arquivo. Validar, instalar e ativar a revisão é tarefa do programa consumidor.

## Versões

O manifesto tem sempre a versão da receita que acompanha.

| | Versão 1 | Versão 2 |
|---|---|---|
| Receita | [versão 1](recipe.md) | [versão 2](recipe-v2.md) |
| `source.schemaVersion` | até 2 | até 3 |
| `compatibility` | `stepsPerSecond`, `random`, `integration` | mais `keyframes`, `hierarchy` e `geometry` |
| `compatibility.requires` | sempre vazia | igual ao `requires` da receita |

Quem só conhece a versão 1 recusa a 2, por causa de `formatVersion`. **A versão 1 não mudou:** o editor da V0.3 a grava sempre que o efeito cabe nela, com a fonte convertida para o schema 2. A conversão só é aceita se, reaberta, der exatamente o projeto atual; caso contrário, a publicação na versão 1 é bloqueada, com os motivos.

## Pacote

Um ZIP comum:

```text
publication.json     o manifesto
recipe.json          a receita, derivada da fonte
source.vfxproj       a fonte editável completa, inclusive camadas ocultas
images/<id>.png      as imagens que a receita usa
```

`images/` não existe quando o efeito não usa imagens. A fonte manda: para mudar o efeito, edite `source.vfxproj` e publique outra revisão; nunca edite a receita.

## Manifesto

| Campo | Conteúdo |
|---|---|
| `format`, `formatVersion` | `vfx-studio-publication`, `1` ou `2` |
| `effectId` | Identidade do efeito no catálogo do consumidor: de 1 a 64 caracteres entre `a-z`, `0-9` e `-`. Escolhida uma vez; independe do nome e do `projectId` do projeto. |
| `consumer` | Quem usa o efeito, no mesmo formato. O Studio não interpreta. |
| `revision` | Inteiro a partir de 1; ver abaixo |
| `baseRevision` | Revisão que estava ativa quando esta foi feita; `0` na primeira. Sempre menor que `revision`. |
| `publishedAt` | Data ISO 8601 em UTC, terminada em `Z` |
| `playback` | `oneShot`, único valor: toca uma vez. **Prevalece** sobre `timeline.loop` da receita. |
| `source` | `file`, `schemaVersion` e `contentSha256`, o hash do `project.json` de dentro do `.vfxproj` |
| `recipe` | `file`, `formatVersion` e `sha256` dos bytes de `recipe.json` |
| `resources` | Uma entrada por imagem: `file`, `bytes`, `sha256` |
| `compatibility` | `stepsPerSecond`, `random` e `integration`, iguais aos da receita, e `requires` |

`requires` lista capacidades que o consumidor precisa ter. A versão 1 não define nenhuma: a lista é vazia, e qualquer nome é motivo de recusa. As da versão 2 estão na [receita](recipe-v2.md#na-raiz).

O hash da fonte é do conteúdo, e não do ZIP, porque a compressão pode variar entre navegadores. Hashes detectam dano e troca acidental; **não são assinatura**.

## Revisões

- **Um número de revisão nunca é reutilizado**, nem o de uma revisão abandonada depois de um rollback. A nova revisão deve ser maior que **todas** as que já existiram para aquele `effectId`, e não só maior que a ativa.
- Revisões são imutáveis. Voltar atrás é reativar uma revisão anterior, sem alterar arquivos.
- Exemplo: existem 1 a 5 e o catálogo voltou para a 2. A próxima publicação usa `baseRevision: 2` e `revision: 6`.

O manifesto sozinho só permite conferir que `revision` é maior que `baseRevision`; o Studio não conhece o catálogo. **Cabe ao consumidor** recusar um número já usado e uma `baseRevision` que não seja a ativa.

### O que o Studio lembra

Depois de publicar, o editor guarda **naquele navegador**, por projeto, o identificador, o programa e a última revisão, e sugere a seguinte na próxima vez. Isso não entra no projeto nem no arquivo exportado. A sugestão pode ser alterada, e **Esquecer** a apaga.

É só uma conveniência. O Studio não vê o catálogo: se outra pessoa publicou, ou se houve rollback, a sugestão estará errada. Monotonicidade, `baseRevision` e imutabilidade continuam sendo responsabilidade do consumidor.

## Validação

`unpackPublication(bytes)` confere o pacote inteiro em memória, tudo ou nada, sem gravar nada em disco:

| Verificação | Regra |
|---|---|
| Tamanho | ZIP de até 32 MiB; conteúdo de até 64 MiB e 35 arquivos. O limite vale durante a descompressão. |
| Caminhos | Relativos, sem `..`, `\`, `:` ou nomes repetidos, inclusive só por maiúsculas |
| Arquivos | Todos os declarados, e nenhum outro |
| Integridade | Tamanho das imagens; SHA-256 das imagens, da receita e do conteúdo da fonte |
| Manifesto e receita | Versões, algoritmos, campos e limites; desconhecidos são recusados. Ver a [receita](recipe.md#leitura). |
| Fonte | Abre como projeto válido e produz exatamente a receita do pacote |

O Studio faz essa mesma leitura antes de entregar o arquivo. Se algo falhar, nenhum pacote é gerado e o projeto aberto não muda.

`readPublishedFiles(arquivos)` faz a conferência de uma revisão já instalada, com ou sem `source.vfxproj`. Os problemas aparecem como `recipe.json#layers[0].blend`.

## Evolução

Valem as regras da [receita](recipe.md#evolução): o conjunto de campos está fechado, e qualquer campo novo ou outro valor de `playback` exige nova versão.
