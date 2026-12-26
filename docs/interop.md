# Usar os efeitos em outro programa

Como reproduzir em tempo real, em um programa JavaScript ou TypeScript, um efeito feito no VFX Studio. Para imagens prontas, sem programar, use o [guia de exportação](guia-exportacao.md).

O caminho é copiar a leitura e a simulação deste repositório, em um commit fixo, e escrever a parte que desenha. **Não há pacote npm nem SDK**, e nenhum adaptador de engine está incluído.

| Parte | Quem faz |
|---|---|
| Validar a receita, simular partículas, halos, sprites e rastros | Código copiado |
| Desenhar o estado, carregar texturas, avançar o relógio | Seu programa |
| Instalar e ativar revisões, voltar atrás, decidir quando o efeito toca | Seu programa |

Formatos: receita [versão 1](formats/recipe.md) e [versão 2](formats/recipe-v2.md), e [publicação](formats/publication.md).

## Duas versões do contrato

| | Versão 1 | Versão 2 |
|---|---|---|
| Pasta | [`interop/`](../interop/), **congelada** no commit `a69cd16` | [`interop/v2/`](../interop/v2/) |
| Efeitos | Emissores, halos, sprites e rastros da V0.2A | Mais grupos, keyframes, formas e material de rastro |
| Código a copiar | O do commit `a69cd16` | O da V0.3, que **lê as duas** |

Quem já copiou a versão 1 não precisa fazer nada: as publicações na versão 1 feitas pela V0.3 continuam aceitas. Um teste extrai o código daquele commit e o executa contra as publicações atuais. Para receber efeitos da versão 2, troque a cópia inteira.

O resto desta página vale para as duas, com os caminhos de `interop/v2/`.

## O que copiar

[`interop/v2/consumer-files.json`](../interop/v2/consumer-files.json) lista os arquivos, com o SHA-256 de cada um e de cada grupo:

| Grupo | Para quê | Requisitos |
|---|---|---|
| `runtime` | Ler a receita e o manifesto, simular, conferir os vetores | ES2022; sem DOM, React ou PixiJS |
| `package` | Abrir o ZIP de publicação e conferir hashes, por exemplo no script que instala o efeito. Depende do `runtime`. | Mais as APIs web `Blob`, `Response`, `DecompressionStream`, `TextDecoder`, `atob` e `crypto.subtle`, presentes no Node 22 |
| `license` | Aviso da licença MIT | Obrigatório manter junto da cópia |

1. Anote o commit de origem.
2. Copie os arquivos **com os mesmos caminhos a partir de `src/`**, pois os imports são relativos, e a `LICENSE`.
3. Confira os hashes. Eles são calculados com fim de linha LF; se o seu Git converte para CRLF, inclua a pasta no `.gitattributes` com `text eol=lf`.
4. Rode os vetores de conformidade.

Não edite a cópia. Para atualizar, repita os passos com outro commit.

**Compilação:** TypeScript 5.7 ou mais novo. Os imports não têm extensão e `Simulation` usa *parameter properties*: use um bundler ou um executor como `tsx`. O Node sozinho não executa estes arquivos, e a opção `erasableSyntaxOnly` não os aceita.

## Reproduzir um efeito

```ts
import { readPublication } from './vfx/src/interop/publication';
import { readRecipe } from './vfx/src/interop/recipe';
import { Simulation } from './vfx/src/core/simulation/simulation';

// `images`: Map com os bytes de cada PNG, pela chave usada na receita ("images/x.png").
const manifest = readPublication(publicationJson);
const recipe = readRecipe(recipeJson, images);
if (!manifest.ok || !recipe.ok) return useFallback();

const simulation = new Simulation({ ...recipe.effect, seed: visualSeed });

// A cada atualização, com o tempo que já passou desde o início do efeito:
const target = Math.floor((elapsedMs * 120) / 1000);
while (simulation.stepIndex < target && simulation.step());
draw(simulation.snapshot());
if (simulation.atEnd) finish();
```

Este trecho não confere hashes. Faça isso ao instalar, com `unpackPublication`, ou ao carregar, com `readPublishedFiles`.

- **Tempo:** passo fixo de 120 Hz. O passo 0 é vazio, e o efeito aparece no passo 1. A cópia não tem temporizador: quem manda é o seu relógio, já com pausa e velocidade aplicadas. Defina um teto de passos por atualização para uma pausa longa não travar a tela.
- **Fim:** `step()` devolve `false` e `atEnd` fica verdadeiro ao fim da duração. A simulação nunca repete sozinha. Partículas ainda vivas nesse instante somem; um efeito bem publicado termina vazio.
- **Seed:** use uma seed visual própria, um inteiro de 0 a 4.294.967.295, e nunca o gerador de números da lógica do programa. Não renomeie as camadas: os IDs participam do sorteio.
- **Instâncias:** crie uma `Simulation` por execução. `recipe.effect` pode ser compartilhado.
- **Memória:** `snapshot()` devolve vistas de memória reutilizada. Leia antes do próximo `step()`, `seek()` ou `reset()` e só os primeiros `count` itens.

## Desenhar o estado

| Item | Regra |
|---|---|
| Espaço | Pixels lógicos, origem no centro do efeito, +x à direita, +y para baixo. Posicione, gire e escale o efeito inteiro em um nó pai. |
| Ângulos | O snapshot traz **radianos**, em sentido horário |
| Ordem | Camadas na ordem da lista, a primeira atrás. Não agrupe por mistura: normal e aditiva podem se alternar. |
| Camada | `matrix`, completa: `x' = a·x + c·y + tx`, `y' = b·x + d·y + ty`. Fora de grupos, equivale a `transform` (escala, depois rotação, depois posição). Dentro deles pode haver cisalhamento, que `transform` não mostra. |
| Opacidade | Todo `alpha` já inclui a da camada e a dos grupos |
| `slot` | Ponto de composição do grupo externo, ou `null`; ver [Profundidade](#profundidade) |
| `particles` | Rastros atrás; depois as partículas, na ordem do vetor, centradas em `x`, `y`. `size` é o lado maior da forma ou do frame. Tamanho 0 significa partícula morta com rastro ainda visível. |
| Formas | `shapePixels(forma)` dá a textura RGBA branca pré-multiplicada; a cor é multiplicada por cima |
| `halo` | Textura `glow`, com diâmetro `2 × radius` |
| `sprite` | Frame `frame` da imagem, com a âncora em fração do frame |
| `shape` | `parts`, na ordem: triângulos nas coordenadas da camada, `paint` e `alpha`. Ver [Do passo ao desenho](formats/recipe-v2.md#do-passo-ao-desenho). |
| Cores | `0xRRGGBB` em sRGB, sem alfa pré-multiplicado; `alpha` à parte. Mistura calculada em sRGB. |
| Filtro | `filter` da imagem: `nearest` ou `linear` |
| Rastros | 12 pontos por partícula, do mais novo ao mais antigo; geometria e perfil em [Rastro](formats/recipe.md#rastro). Com `material`, seguem mistura, ordem, pontas e faixas próprias. |

### Profundidade

Um grupo externo pode ter um **ponto de composição**, um rótulo como `corpo` ou `luz`. Seu programa decide o que ele significa, por exemplo a altura em que o grupo entra na cena. O Studio não conhece os rótulos do seu programa.

- Trate cada sequência de camadas com o mesmo `slot` como um bloco e coloque-o na profundidade correspondente. Dentro do bloco, a ordem das camadas continua valendo.
- Camadas com `slot: null` ficam no plano do efeito.
- Se não conhecer um rótulo, recuse o efeito ou use o plano do efeito; combine isso com quem cria.
- Ao separar blocos em profundidades diferentes, o que ficar entre eles na cena aparece no meio. É o objetivo, mas muda a mistura em relação ao preview.

O canvas da receita é a área de autoria. O editor corta o que passa dela; seu programa não precisa cortar.

## Conferir a cópia

[`interop/v2/conformance/vectors.json`](../interop/v2/conformance/vectors.json) guarda 6 casos da versão 2, e [`interop/conformance/vectors.json`](../interop/conformance/vectors.json), 11 da versão 1. A cópia da V0.3 deve passar nos dois. Cada caso traz receita, imagens e estados esperados. No seu framework de teste:

```ts
import { checkConformance } from './vfx/src/interop/conformance';
import v1 from './vfx/interop/conformance/vectors.json';
import v2 from './vfx/interop/v2/conformance/vectors.json';

expect(checkConformance(v1)).toEqual([]);
expect(checkConformance(v2)).toEqual([]);
```

Os da versão 2 cobrem keyframes, as nove primitivas, formas animadas, grupos com cisalhamento e opacidade, materiais de rastro e a fixture. Os da versão 1 cobrem estado inicial, primeiro passo, burst, emissão contínua, cor, tamanho, opacidade, rotação, frames, halos, sprites, rastros, ordem, encerramento, descarte pelo limite e outra seed. Cada caso é percorrido para a frente e para trás. Inteiros e cores devem ser iguais; decimais têm tolerância de 10⁻⁶.

Os vetores comparam o estado calculado, **não os pixels**. A aparência precisa de comparação visual no seu programa.

## Fixture

[`interop/v2/fixture/`](../interop/v2/fixture/) traz o **Clarão composto**: dois grupos com pontos de composição, formas animadas e um emissor com rastro de duas faixas. [`interop/fixture/`](../interop/fixture/), da versão 1, traz a **Dispersão leve**, original e neutra, no ZIP de publicação e extraída: oito partículas com imagem de quatro frames, uma só vez, em 400 ms. O projeto dela tem **Repetir** ligado de propósito, para testar se o consumidor obedece ao manifesto.

## Limitações

- O efeito inteiro se move junto, inclusive o que está em um grupo animado: não há partículas que fiquem para trás de um emissor em movimento.
- Não há modo sustentado nem "parar de emitir"; só `oneShot`.
- As formas chegam em triângulos sem suavização de bordas. O preview usa MSAA; sem ele, as bordas ficam serrilhadas.
- Os limites da receita são os do editor. Um jogo pode precisar de limites menores: some `maxParticles` das camadas e recuse o que não couber.
- Custo de desenho e uso de memória dependem do seu programa e precisam ser medidos nele.
- As mensagens de erro estão em português.

## Manter esta entrega

`interop/`, na raiz, é o registro da versão 1 e **não é regerada**. Depois de mudar um arquivo listado em `interop/v2/`, rode `npm run interop`, que só escreve nessa pasta. Um teste falha se a lista, os vetores ou a fixture ficarem desatualizados. Se os **vetores** mudarem, os números mudaram: isso quebra consumidores e exige novo nome de algoritmo ou nova versão.
