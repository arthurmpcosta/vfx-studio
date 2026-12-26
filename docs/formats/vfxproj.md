# Pacote de projeto `.vfxproj`, versão 1

Projeto editável em um único arquivo, com as imagens dentro. É o formato de **Salvar** e Ctrl+S. Para levar o efeito a outro programa, use as [imagens](frames.md) ou a [receita](recipe.md).

Fonte de verdade: [`projectPackage.ts`](../../src/persistence/projectPackage.ts) e [`zip.ts`](../../src/persistence/zip.ts). Exemplo: [`chama-arcana.vfxproj`](../../examples/v0.1c/chama-arcana.vfxproj).

## Conteúdo

O arquivo é um ZIP comum; qualquer programa de ZIP o abre.

```text
manifest.json        identificação e lista de arquivos
project.json         o projeto
assets/<id>.png      as imagens originais, byte a byte
```

`project.json` segue o [schema v3](../model/schema-v3.md); versões anteriores do Studio gravavam o v2. Há uma diferença: cada recurso tem `file` (caminho da imagem no pacote) no lugar de `data` (a imagem em base64).

`manifest.json`:

| Campo | Conteúdo |
|---|---|
| `format` | `vfx-studio-project` |
| `formatVersion` | `1`: versão do pacote |
| `schemaVersion` | Versão do schema de `project.json`; só informativo, pois vale a do próprio projeto |
| `projectId` | Identificador do projeto; só informativo |
| `files` | Todos os demais arquivos: `path`, `bytes` e `sha256` (hexadecimal) |

O mesmo projeto gera sempre os mesmos bytes no mesmo navegador, pois as datas internas do ZIP são fixas.

## Leitura

O tipo é reconhecido pelo conteúdo, não pela extensão. É tudo ou nada: qualquer problema recusa o arquivo inteiro e mantém o projeto aberto.

| Verificação | Regra |
|---|---|
| Tamanho | Arquivo de até 33 MiB; conteúdo de até 32 MiB e 64 arquivos. O limite vale durante a descompressão, sem confiar no tamanho declarado. |
| Caminhos | Relativos, com `/`, sem `..`, `\`, `:` ou nomes repetidos (maiúsculas e minúsculas contam como iguais) |
| ZIP | Sem senha, sem ZIP64; compressão deflate ou nenhuma; CRC-32 conferido |
| Manifesto | Todo arquivo precisa estar listado, presente e com o hash certo; nada além disso pode existir |
| Imagens | Cada uma é usada por exatamente um recurso e precisa ser um PNG decodificável |
| Projeto | Mesma validação e migração do JSON |

O hash detecta dano e edição acidental. **Não é assinatura:** não prova quem criou o arquivo.

## Compatibilidade

- A V0.3 abre todos os formatos anteriores e grava o schema 3, que **a V0.2A e as versões anteriores recusam** com explicação. O pacote em si continua na versão 1.
- A V0.1C abre `.vfxproj`, JSON da V0.1B e JSON da V0.1A.
- O JSON salvo pela V0.1C abre na V0.1B, porque o schema não mudou. O `.vfxproj` não abre em versões anteriores.
- Uma versão de pacote diferente de `1` é recusada com explicação.

Para editar um pacote à mão, extraia-o, altere `project.json`, corrija `bytes` e `sha256` no manifesto e compacte de novo. **Salvar JSON** é mais prático para isso.
