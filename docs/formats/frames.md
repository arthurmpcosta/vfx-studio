# Imagens exportadas e metadados `vfx-studio-frames`, versão 1

Formato das sequências e dos spritesheets. Não depende de engine: são arquivos PNG e um JSON. Como escolher as opções está no [guia de exportação](../guia-exportacao.md).

Fonte de verdade: [`metadata.ts`](../../src/export/metadata.ts) e [`plan.ts`](../../src/export/plan.ts). Exemplos: [sequência](../../examples/v0.1c/impacto-frames/) e [spritesheet](../../examples/v0.1c/chama-arcana-spritesheet/).

## Arquivos

| Exportação | Arquivo gerado | Conteúdo |
|---|---|---|
| Quadro atual | `<nome>.png` | Uma imagem, sem metadados |
| Sequência | `<nome>-frames.zip` | `<nome>.json` e `<nome>_0000.png`, `<nome>_0001.png`… (primeiro número e dígitos ajustáveis) |
| Spritesheet | `<nome>-spritesheet.zip` | `<nome>.json` e `<nome>.png`; com mais de uma folha, `<nome>_01.png`, `<nome>_02.png`… |

Os PNGs têm 8 bits por canal, RGBA, **alfa comum** (cor não multiplicada pelo alfa) e nenhum perfil de cor; os valores são sRGB.

## Convenções

- Pixels da imagem, com origem no canto superior esquerdo, +x à direita e +y para baixo.
- Tempos em milissegundos, contados do início do intervalo exportado.
- `frames` está em ordem de reprodução. Siga essa lista, e não a posição na folha.
- Todos os quadros têm o mesmo tamanho e a mesma âncora. Nada é aparado nem girado.

## Campos

| Campo | Significado |
|---|---|
| `format`, `formatVersion` | `vfx-studio-frames` e `1` |
| `generator` | Programa que gerou o arquivo |
| `kind` | `sequence` ou `spritesheet` |
| `effect` | `id`, `name` e `author` do projeto |
| `fps`, `frameCount`, `durationMs` | `durationMs` é `frameCount × 1000 / fps`; pode passar do intervalo pedido em menos de um quadro |
| `loop` | Se o projeto estava configurado para repetir |
| `frameSize` | Largura e altura de cada quadro |
| `anchor` | Origem do efeito dentro do quadro, em pixels (`x`, `y`) e em fração (`normalizedX`, `normalizedY`) |
| `alpha` | `straight` (transparente) ou `opaque` (exportado com cor de fundo) |
| `blending` | Como desenhar; ver abaixo |
| `images` | Arquivos, com largura e altura. Todas as folhas têm o mesmo tamanho. |
| `sheet` | `columns`, `rows`, `spacing` (entre quadros), `padding` (borda) e `order` (`rows` ou `columns`); `null` em sequências |
| `frames` | Um item por quadro; ver abaixo |
| `source` | Origem da exportação: `schemaVersion`, `canvas`, `projectDurationMs`, `startMs`, `endMs`, `seed`, `simulationHz`, `scale`, `scaling` (`nearest` ou `linear`) e `background` (cor ou `null`) |
| `credits` | Nome, autoria e licença das imagens usadas, quando preenchidas no projeto |

Cada item de `frames`: `index`, `image` (posição em `images`), `x`, `y`, `width`, `height`, `timeMs`, `durationMs` e `step` (passo da simulação desenhado).

`blending`:

| Campo | Significado |
|---|---|
| `layers` | Mistura das camadas visíveis: `normal`, `add` ou `mixed` |
| `recommended` | Como desenhar as imagens sobre a cena: `normal` ou `add` |
| `exact` | `true` quando isso repete o preview sobre qualquer fundo, salvo arredondamento |

- **Normal:** `resultado = cor × alfa + fundo × (1 − alfa)`
- **Aditiva:** `resultado = cor × alfa + fundo`

As contas são feitas nos valores sRGB, como no preview. Uma cena composta em espaço linear mostrará um brilho diferente.

## Tempo e amostragem

Há um quadro em `t = i / fps`, para `i` de 0 a `ceil(intervalo × fps) − 1`. O fim do intervalo não entra, para que um ciclo não repita o primeiro quadro.

A simulação roda a 120 passos por segundo. O quadro `i` mostra o passo `início + floor(i × 120 / fps) + 1`, em que `início` é o começo do intervalo em passos. O passo 0 é o estado vazio antes do efeito e nunca é exportado. A 120 fps, cada passo sai exatamente uma vez.

## Limites

| Item | Limite |
|---|---|
| Quadros por segundo | Inteiro de 1 a 120 |
| Escala | 0,05 a 16 |
| Lado do quadro | 4096 px |
| Quadros | 3.600 |
| Colunas e linhas | 256 |
| Lado da folha | 1024, 2048, 4096 ou 8192 px |
| Total | 4 GiB de pixels sem compressão |

## Versões

`formatVersion` sobe quando um campo muda de sentido ou desaparece. Campos novos podem surgir sem mudar a versão: ignore os que não conhecer.
