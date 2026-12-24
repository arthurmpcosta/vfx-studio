# Usar os efeitos em outro programa

Como reproduzir em tempo real, em um programa JavaScript ou TypeScript, um efeito feito no VFX Studio. Para imagens prontas, sem programar, use o [guia de exportação](guia-exportacao.md).

O caminho é copiar a leitura e a simulação deste repositório, em um commit fixo, e escrever a parte que desenha. **Não há pacote npm nem SDK**, e nenhum adaptador de engine está incluído.

| Parte | Quem faz |
|---|---|
| Validar a receita, simular partículas, halos, sprites e rastros | Código copiado |
| Desenhar o estado, carregar texturas, avançar o relógio | Seu programa |
| Instalar e ativar revisões, voltar atrás, decidir quando o efeito toca | Seu programa |

Formatos: [receita](formats/recipe.md) e [publicação](formats/publication.md).

## O que copiar

[`interop/consumer-files.json`](../interop/consumer-files.json) lista os arquivos, com o SHA-256 de cada um e de cada grupo:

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
| Camada | `transform`: escala, depois rotação, depois posição |
| `particles` | Rastros atrás; depois as partículas, na ordem do vetor, centradas em `x`, `y`. `size` é o lado maior da forma ou do frame. Tamanho 0 significa partícula morta com rastro ainda visível. |
| Formas | `shapePixels(forma)` dá a textura RGBA branca pré-multiplicada; a cor é multiplicada por cima |
| `halo` | Textura `glow`, com diâmetro `2 × radius` |
| `sprite` | Frame `frame` da imagem, com a âncora em fração do frame |
| Cores | `0xRRGGBB` em sRGB, sem alfa pré-multiplicado; `alpha` à parte. Mistura calculada em sRGB. |
| Filtro | `filter` da imagem: `nearest` ou `linear` |
| Rastros | 12 pontos por partícula, do mais novo ao mais antigo; geometria e perfil em [Rastro](formats/recipe.md#rastro) |

O canvas da receita é a área de autoria. O editor corta o que passa dela; seu programa não precisa cortar.

## Conferir a cópia

[`interop/conformance/vectors.json`](../interop/conformance/vectors.json) guarda 11 casos, com receita, imagens e estados esperados. No seu framework de teste:

```ts
import { checkConformance } from './vfx/src/interop/conformance';
import vectors from './vfx/interop/conformance/vectors.json';

expect(checkConformance(vectors)).toEqual([]);
```

Cobrem estado inicial, primeiro passo, burst, emissão contínua, cor, tamanho, opacidade, rotação, frames, halos, sprites, rastros, ordem, encerramento, descarte pelo limite e outra seed. Cada caso é percorrido para a frente e para trás. Inteiros e cores devem ser iguais; decimais têm tolerância de 10⁻⁶.

Os vetores comparam o estado calculado, **não os pixels**. A aparência precisa de comparação visual no seu programa.

## Fixture

[`interop/fixture/`](../interop/fixture/) traz a **Dispersão leve**, original e neutra, no ZIP de publicação e extraída: oito partículas com imagem de quatro frames, uma só vez, em 400 ms. O projeto dela tem **Repetir** ligado de propósito, para testar se o consumidor obedece ao manifesto.

## Limitações

- O efeito inteiro se move junto: não há partículas que fiquem para trás de um emissor em movimento.
- Não há modo sustentado nem "parar de emitir"; só `oneShot`.
- Os limites da receita são os do editor. Um jogo pode precisar de limites menores: some `maxParticles` das camadas e recuse o que não couber.
- Custo de desenho e uso de memória dependem do seu programa e precisam ser medidos nele.
- As mensagens de erro estão em português.

## Manter esta entrega

Depois de mudar um arquivo listado, rode `npm run interop`. Um teste falha se a lista, os vetores ou a fixture ficarem desatualizados. Se os **vetores** mudarem, os números mudaram: isso quebra consumidores e exige novo nome de algoritmo ou nova versão.
