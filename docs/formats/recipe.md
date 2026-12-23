# Receita de efeito `vfx-studio-recipe`, versão 1

Descrição do efeito para **outros programas** recriarem as partículas em tempo real, com a mistura de cada camada preservada.

- **Não é o projeto editável.** Camadas ocultas, imagens sem uso e ajustes inativos ficam de fora, e o editor não reabre receitas. Para continuar editando, use [`.vfxproj`](vfxproj.md).
- **Não é compatível com nenhuma engine por si só.** Quem quiser usá-la em Unity, Godot, Phaser ou outra precisa escrever um adaptador. O projeto ainda não oferece nenhum.

Fonte de verdade: [`recipe.ts`](../../src/export/recipe.ts) e [`src/core/`](../../src/core/). Exemplo: [`chama-arcana-recipe`](../../examples/v0.1c/chama-arcana-recipe/). Um [teste](../../tests/unit/recipe-consumer.test.ts) reconstrói as partículas dos presets só com a receita e as regras desta página, e serve de ponto de partida para um adaptador.

O arquivo `<nome>-recipe.zip` traz `recipe.json` e as imagens originais em `images/`.

## Convenções

| Tema | Regra |
|---|---|
| Espaço | Pixels do canvas, origem no **centro**, +x à direita, +y para baixo |
| Ângulos | Graus, sentido horário, 0° = +x |
| Tempo | Milissegundos. Em passos: `passos(ms) = round(ms × 120 / 1000)` |
| Cor | `#rrggbb` em sRGB, sem alfa. Interpolação e mistura feitas nos valores sRGB. |
| Variação | `v` multiplica o valor por um fator aleatório em [1 − v, 1 + v) |

## Estrutura

| Campo | Conteúdo |
|---|---|
| `format`, `formatVersion`, `generator` | `vfx-studio-recipe`, `1` e o programa |
| `effect` | `id`, `name`, `author` |
| `canvas` | Área de autoria. O preview e as imagens cortam o que passa dela. |
| `conventions` | As convenções acima, legíveis por programa |
| `timeline` | `durationMs` e `loop` (repetir reinicia tudo no passo 0) |
| `simulation` | `stepsPerSecond`, `seed` e o nome dos algoritmos descritos abaixo |
| `images` | `id`, `file`, `name`, `author`, `license`, `filter` (`nearest` ou `linear`), dimensões e `frames` (retângulos na ordem da animação) |
| `layers` | Camadas visíveis, **da primeira desenhada para a última** (que fica por cima) |

Cada camada tem `id`, `name`, `type`, `blend` (`normal` ou `add`), `startMs`, `durationMs`, `transform` e um bloco com o nome do seu tipo. `transform` aplica escala, depois rotação, depois posição a todo o conteúdo, inclusive ao movimento das partículas.

### `emitter`

| Bloco | Campos |
|---|---|
| `emission` | `mode` (`burst` com `count`, ou `continuous` com `ratePerSecond`), `maxParticles`, `area` (disco de raio `radiusPx`) |
| `motion` | `directionDeg`, `spreadDeg` (abertura total), `speedPxPerS`, `speedVariation`, `accelerationPxPerS2` |
| `life` | `durationMs`, `variation` |
| `appearance` | `visual`, `sizePx`, `sizeVariation`, `color`, `opacity` |
| `rotation` | `orientation` (`fixed` ou `velocity`), `initialDeg`, `initialVariationDeg`, `spinDegPerS`, `spinVariation` |
| `trail` | `null`, ou `persistenceMs`, `maxLengthPx`, `opacity`, `width`, `taper`, `fade` |

`sizePx`, `color` e `opacity` são curvas sobre a vida da partícula: `{ interpolation, keys: [{ t, value }] }` (`color` no lugar de `value` nas cores), com `t` de 0 (nascimento) a 1 (morte).

`visual` é `{ type: "shape", shape }` ou `{ type: "image", image, frames }`. `frames.mode`: `life` (distribuídos pela vida), `fps` (com `framesPerSecond`, em repetição) ou `random` (um por partícula).

### `halo`

`color`, `opacity`, `radiusPx` (`start`, `end`), `fadeMs` (`in`, `out`), `pulse` (`amount`, `frequencyHz`).

### `sprite`

`image`, `tint` (multiplica as cores), `opacity`, `anchor` (fração do frame colocada na posição da camada), `fadeMs`, `animation` (`firstFrame`, `lastFrame`, `framesPerSecond`, `playback`: `loop`, `once` ou `pingpong`).

## Simulação

O estado depende só da receita e do passo. O passo 0 é vazio. Com `dt = 1 / 120` s, em cada passo `n ≥ 1` e para cada emissor:

1. **Envelhecer:** a idade, em passos, aumenta 1. A partícula sai ao atingir a vida. Com rastro, ela fica invisível, mas segue em movimento e ocupa a vaga por mais `max(1, passos(persistenceMs))` passos.
2. **Mover:** `v = v + a × dt`, depois `p = p + v × dt` (`semi-implicit-euler/1`).
3. **Emitir** com idade 0, se o passo local `k = n − passos(startMs)` estiver entre 1 e `max(1, passos(durationMs))`:
   - `burst`: `count` partículas em `k = 1`;
   - `continuous`: `floor(k × taxa / 120) − floor((k − 1) × taxa / 120)`;
   - acima de `maxParticles`, as novas são descartadas **sem** sortear números.

### Sorteios (`sfc32-splitmix32-fnv1a/1`)

Cada emissor tem três fluxos independentes, criados com a seed e um nome: `<id>`, `<id>:rotation` e `<id>:frame`. Cada chamada devolve `u` em [0, 1). Inteiros de 32 bits com estouro; `>>>` é o deslocamento sem sinal e `imul` a multiplicação de 32 bits:

```text
fnv1a(texto):  h = 0x811c9dc5; por caractere: h = imul(h ^ código, 0x01000193)

splitmix32(s): estado = s; por chamada:
               estado += 0x9e3779b9; z = estado
               z = imul(z ^ (z >>> 16), 0x21f0aaad)
               z = imul(z ^ (z >>> 15), 0x735a2d97)
               devolve z ^ (z >>> 15)

fluxo(seed, nome):
  A = splitmix32(seed); B = splitmix32(fnv1a(nome))
  a = A(); b = B(); c = A() ^ B(); n = 1
  descartar 12 chamadas

chamada (sfc32):
  t = a + b + n; n += 1
  a = b ^ (b >>> 9); b = c + (c << 3); c = ((c << 21) | (c >>> 11)) + t
  devolve (t sem sinal) / 2^32
```

Ao nascer, cada partícula sorteia nesta ordem, mesmo que o valor não seja usado. `variar(x, v) = x × (1 + v × (2u − 1))`:

| Fluxo | Sorteios |
|---|---|
| `<id>` | 1. direção = `directionDeg + (u − 0,5) × spreadDeg`; 2. velocidade = `variar(speedPxPerS, speedVariation)`; 3. vida = `variar(durationMs, variation)`; 4. escala = `variar(1, sizeVariation)`; 5. ângulo de origem = `u × 360°`; 6. raio de origem = `sqrt(u) × radiusPx` |
| `<id>:rotation` | 1. ângulo = `initialDeg + (u − 0,5) × initialVariationDeg`; 2. giro = `variar(spinDegPerS, spinVariation)` |
| `<id>:frame` | 1. frame no modo `random` = `floor(u × frames)` |

A vida em passos é `max(1, vida × 120 / 1000)`, sem arredondar.

### Aparência em cada passo

Com `t = idade / vida`:

- **Curvas:** no trecho entre dois pontos, `x` vai de 0 a 1. `linear` usa `x`; `smooth` usa `x² × (3 − 2x)`; `hold` mantém o ponto anterior até o próximo. Cores são interpoladas por canal e arredondadas para inteiros.
- **Tamanho:** `sizePx(t) × escala`. É o diâmetro, ou o lado maior do frame. Na fagulha, é o comprimento.
- **Rotação:** `ângulo + giro × tempo de vida`, mais a direção da velocidade atual quando `orientation` é `velocity`.
- **Frame:** `life` = `min(frames − 1, floor(t × frames))`; `fps` = `floor(idade em segundos × framesPerSecond + 10⁻⁹) mod frames` (a tolerância evita erros de arredondamento).
- **Ordem:** as mais antigas primeiro; os rastros da camada ficam atrás de todas as suas partículas.

### Halo e sprite

Funções diretas do passo local `k`, visíveis só dentro da janela da camada. Com `e = k × 1000 / 120` e `T` = duração da janela em ms:

- `fade = limitar(e / in) × limitar((T − e) / out)`, entre 0 e 1; fator 1 quando `in` ou `out` é 0.
- **Halo:** raio interpolado linearmente por `e / T`; opacidade = `opacity × fade × (1 − amount × (0,5 − 0,5 × cos(2π × frequencyHz × e / 1000)))`. O perfil é `(1 − r²)³`, com `r` = distância dividida pelo raio.
- **Sprite:** opacidade = `opacity × fade`; o frame usa o tempo `(k − 1) / 120` s, e o primeiro passo visível mostra `firstFrame`. Índices além do último frame usam o último.

### Rastro

Faixa de 12 pontos por partícula, do mais novo ao mais antigo, ao longo do caminho percorrido. `k` passos atrás, a posição era `p − k × v × dt + a × dt² × k × (k − 1) / 2`. A faixa termina na persistência ou em `maxLengthPx`, o que vier antes.

Em cada ponto, `cauda` vai de 0 a 1: é o maior valor entre tempo / persistência e comprimento / `maxLengthPx`. A largura é `sizePx × escala × width × (1 − taper × cauda)`, dividida por 4 na fagulha. A opacidade é `opacity da curva × trail.opacity × (1 − fade × cauda)`. Tamanho, cor e opacidade usam a vida que a partícula tinha naquele ponto. De um lado ao outro da faixa, a intensidade cai com `(1 − s²)²`, com `s` de −1 a 1.

### Formas

Desenho branco multiplicado pela cor, com `x` e `y` de −1 a 1 dentro da forma. As fórmulas de cobertura estão em [`shapeTextures.ts`](../../src/renderer/shapeTextures.ts): `circle`, `square`, `diamond`, `ring`, `glow` e `spark` (quatro vezes mais longa que grossa, com a cabeça em +x).

## Garantias

- No mesmo ambiente JavaScript, a mesma receita dá o mesmo estado. Em outra linguagem, funções como seno e cosseno podem diferir na última casa.
- Se o resultado dos algoritmos mudar, o nome em `simulation` muda. Confira-o antes de prometer resultado idêntico.
- `formatVersion` sobe quando um campo muda de sentido ou desaparece. Ignore campos que não conhecer.
