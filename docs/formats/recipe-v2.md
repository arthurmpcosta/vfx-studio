# Receita de efeito `vfx-studio-recipe`, versão 2

Descreve efeitos com grupos, keyframes, formas e material próprio de rastro. Este documento traz só o que muda em relação à [versão 1](recipe.md); convenções, sorteios, emissor, halo e sprite são idênticos.

Fonte de verdade: o leitor [`interop/recipe.ts`](../../src/interop/recipe.ts), o gravador [`export/recipe.ts`](../../src/export/recipe.ts) e [`src/core/`](../../src/core/). Exemplo: [`clarao-composto`](../../interop/v2/fixture/clarao-composto/). O significado de cada campo está no [schema v3](../model/schema-v3.md).

## Qual versão usar

| | Versão 1 | Versão 2 |
|---|---|---|
| Grava | Efeitos que a V0.2A faria | Todos |
| Lida por | Programas feitos para a V0.2A e para a V0.3 | Programas com a cópia da V0.3 |
| Camadas | 16 | 128, com os grupos |

O editor usa a **versão 1 sempre que ela representa o efeito sem perda** e a 2 nos demais casos. A janela de exportação mostra a versão e permite trocá-la. Pedir a versão 1 para um efeito que não cabe nela **bloqueia** a exportação e lista os motivos. Nada é simplificado em silêncio.

## O que muda

### Na raiz

- `formatVersion`: `2`.
- `requires`: as capacidades que o efeito usa, uma vez cada e nesta ordem. A lista precisa corresponder ao conteúdo; a mais ou a menos, a receita é recusada.

| Capacidade | Exigida quando há |
|---|---|
| `groups/1` | camada `group` |
| `layer-animation/1` | alguma trilha de keyframes |
| `shapes/1` | camada `shape` |
| `trail-material/1` | rastro com material próprio |

Um programa que não tem uma delas deve recusar o efeito, em vez de desenhá-lo pela metade. Uma lista vazia é possível: um efeito comum gravado na versão 2 por escolha.

- `simulation` nomeia mais três algoritmos: `keyframes` (`cubic-bezier-bisection/1`), `hierarchy` (`affine-matrix-product/1`) e `geometry` (`shape-triangles/1`).

### Em cada camada

| Campo | Conteúdo |
|---|---|
| `parent` | `null` ou o `id` do grupo. O grupo vem antes, e as camadas dele logo depois, contíguas. |
| `opacity` | Multiplicada pela dos grupos em volta |
| `animation` | `[{ property, keys: [{ timeMs, value, easing, curve? }] }]` |

`property` usa os nomes do schema (`x`, `scaleX`, `radiusPx`…), e não o caminho na receita. O valor da trilha substitui o fixo.

Camadas ocultas, e as de grupos ocultos, ficam de fora, assim como grupos sem nenhuma camada visível.

### `group`

`{ slot }`: `null` ou o ponto de composição, de 1 a 64 letras minúsculas sem acento, dígitos ou `-`. Camadas `group` não têm `blend` nem `durationMs`.

### `shape`

| Bloco | Campos |
|---|---|
| `geometry` | `type`, só as medidas dessa primitiva e, exceto em `path`, `anchor` (`x`, `y`) |
| `fill` | `null`, ou `type` e `opacity`, com `color` (`solid`), `gradient` e `angleDeg` (`linear`) ou `gradient`, `centre` e `radius` (`radial`) |
| `stroke` | `null`, ou `color`, `widthPx`, `opacity` |

### `trail`

Ganha `material`. Com `null`, continuam `width`, `taper` e `fade`, como na versão 1. Com material próprio, esses três não existem, e `material` traz `blend`, `order` (`behind`, `front`), `cap` (`flat`, `round`), `width` (`mode`: `relative` ou `fixed`, e `value`), `color`, `opacityAlong`, `widthAlong`, `opacityOverLife` e `strands`.

## Do passo ao desenho

O snapshot da `Simulation` já traz tudo resolvido; estas regras servem a quem reimplementa.

1. **Tempo dos keyframes:** `max(0, n − passos(startMs) − 1) × 1000 / 120` ms, no passo `n`.
2. **Progresso da Bézier:** 40 bisseções em `t` para achar `x`; depois, `y`. O valor é limitado à faixa da propriedade.
3. **Matriz:** `grupo externo × … × grupo interno × camada`, cada uma com escala, rotação e posição. **Não a decomponha** em posição, ângulo e escala: grupos com escala desigual cisalham.
4. **Formas:** triângulos nas coordenadas da camada, primeiro o preenchimento e depois o contorno. A posição no gradiente vem de `paint.matrix` aplicada ao vértice **antes** da matriz da camada: `x'` no linear; `√(x'² + y'²)`, por pixel, no radial. `gradientPixels()` dá a tira de cores, já multiplicada pelo alfa.
5. **Rastro com material:** para cada partícula, uma faixa por item de `strands`, da primeira à última. Largura, opacidade e cor da amostra são multiplicadas pelas da faixa. De um lado ao outro, com `s` de −1 a 1, `soft` cai com `(1 − s²)²`, e `solid` é cheia, com borda suavizada em 1 pixel. Pontas `round` são semicírculos com o mesmo perfil.

## Leitura

`readRecipe` lê as duas versões e aceita ou recusa a receita inteira. Além das regras da versão 1, valem os [limites do schema v3](../model/schema-v3.md#limites), inclusive o total de triângulos no pior caso.

`effect.formatVersion` e `effect.requires` permitem ao programa decidir antes de desenhar.

## Evolução

A política é a da [versão 1](recipe.md#evolução): conjunto de campos fechado, desconhecidos recusados. Uma capacidade nova recebe um nome novo; se os números de uma existente mudarem, o número dela aumenta, como em `shapes/2`.
