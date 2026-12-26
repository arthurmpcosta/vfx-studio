# Schema v3 — contrato implementado na V0.3

Fonte de verdade: [`src/model/project.ts`](../../src/model/project.ts) (campos e limites), [`validate.ts`](../../src/model/validate.ts) e [`migrate.ts`](../../src/model/migrate.ts). Exemplos: [`examples/v0.3/`](../../examples/v0.3/). As convenções da [v1](schema-v1.md) e da [v2](schema-v2.md) continuam valendo; este documento descreve o que mudou.

## Estrutura

Projeto: os campos da v2 com `schemaVersion` 3.

Camada (1–128, com os grupos): os campos da v2 e mais quatro.

| Campo | Regra |
|---|---|
| `parentId` | `null`, ou o `id` do grupo em que a camada está |
| `opacity` | 0–1. Multiplica a opacidade de tudo o que a camada desenha e, em um grupo, a das camadas dele. |
| `locked` | Só o editor usa: camada bloqueada, ou em grupo bloqueado, recusa edições |
| `animation` | Lista de trilhas de keyframes; vazia quando nada é animado |

Tipos novos de `type`: `shape` e `group`.

## Grupos

- A lista de camadas continua plana. O grupo vem **antes** das camadas dele, que ficam **contíguas** logo depois. Isso impede ciclos, grupos partidos e referências a grupos inexistentes.
- Até **4 níveis** de grupo.
- O grupo transmite transformação e opacidade. Não é um framebuffer: cada camada mantém a própria mistura e a própria ordem, e um grupo meio transparente deixa ver uma camada através da outra.
- `visible: false` no grupo oculta as camadas dele. A janela de tempo do grupo **não** as esconde; ela só marca de onde os keyframes do grupo contam. `blend` e `durationMs` do grupo não têm efeito.
- `slot` é o **ponto de composição**: um rótulo curto, como `corpo` ou `luz`, permitido só em grupos fora de qualquer outro. O Studio o guarda e o publica sem interpretar.

### Transformações

Cada camada aplica escala, depois rotação, depois posição. A matriz final é o produto das matrizes, do grupo de fora até a camada, guardado **inteiro**: `x' = a·x + c·y + tx`, `y' = b·x + d·y + ty`.

Um grupo com escala desigual em volta de uma camada girada produz **cisalhamento**, que posição, ângulo e duas escalas não conseguem descrever. Por isso a matriz não é decomposta em nenhum ponto do modelo, do snapshot ou da receita. No preview, as formas aplicam a matriz diretamente. Partículas, halos e sprites passam pelo PixiJS, que a guarda como duas escalas e dois ângulos, sem perda além de cerca de 10⁻⁵ rad.

O que acontece com cada parte:

| Parte | Efeito da matriz |
|---|---|
| Contorno | A faixa é construída nas coordenadas da camada e transformada junto. Com escala desigual, a espessura também fica desigual, como no `scale()` de um canvas 2D. |
| Cantos do contorno | O corte de cantos agudos é decidido antes da matriz |
| Gradiente | Preso à caixa da forma, também antes da matriz: gira, estica e inclina com ela. Um gradiente radial em um grupo achatado vira elíptico. |
| Lados das curvas | Dependem do tamanho final, para uma forma ampliada não ficar facetada |
| Rastro | Trajetória e largura são calculadas na camada e transformadas juntas. O grupo leva o rastro inteiro consigo: mover o grupo não deixa rastro. |
| Textura de partícula | Inclina com a matriz |

## Keyframes

`animation: [{ property, keys: [{ timeMs, value, easing, curve? }] }]`

- **Propriedades:** `x`, `y`, `rotationDeg`, `scaleX`, `scaleY` e `opacity` em qualquer camada. Em formas, também `widthPx`, `heightPx`, `radiusPx`, `innerRadiusPx`, `startDeg`, `sweepDeg`, `lengthPx`, `thicknessPx`, `endThicknessPx`, `fillOpacity`, `strokeWidthPx` e `strokeOpacity`.
- O valor da trilha **substitui** o valor fixo da propriedade. Antes do primeiro keyframe e depois do último, vale o da ponta.
- **Tempo:** em ms desde o `startMs` da camada. Mover a camada leva os keyframes junto. No passo `n`, o tempo é `max(0, n − passos(startMs) − 1) × 1000 / 120`: o primeiro passo em que a camada pode aparecer mostra o tempo 0.
- O valor é função só do passo. Reproduzir, voltar, repetir e saltar dão o mesmo número.
- `easing` diz como ir de um keyframe ao **seguinte**: `linear`, `hold` (mantém até o próximo) ou `bezier`, com `curve: [x1, y1, x2, y2]`, `x` de 0 a 1 e `y` de −2 a 3. Se a curva passa do destino, o valor é limitado à faixa da propriedade.
- A Bézier é resolvida com 40 bisseções, só com somas e multiplicações, e dá o mesmo número em qualquer motor JavaScript.

Várias curvas conhecidas são cúbicas exatas:

| Progresso | `curve` | Uso |
|---|---|---|
| `√x` | `0, 1/3, 1/3, 2/3` | Expansão de ondas e explosões |
| `1 − (1 − x)²` | `1/3, 2/3, 2/3, 1` | Desacelera |
| `1 − (1 − x)³` | `1/3, 1, 2/3, 1` | Desacelera com força |
| `x²` | `1/3, 0, 2/3, 1/3` | Acelera |
| `x³` | `1/3, 0, 2/3, 0` | Acelera com força |
| `x²(3 − 2x)` | `1/3, 0, 2/3, 1` | Suave nas pontas |

## Formas

`properties.primitive` escolhe a geometria; só as medidas dela são usadas.

| Primitiva | Medidas |
|---|---|
| `rectangle`, `ellipse` | `widthPx`, `heightPx` |
| `circle` | `radiusPx` |
| `polygon` | `sides` (3–32), `radiusPx` até os cantos |
| `star` | `sides` (pontas), `radiusPx`, `innerRadiusPx` |
| `ring` | `radiusPx`, `innerRadiusPx` |
| `arc` | as de `ring`, `startDeg` e `sweepDeg` (positivo: sentido horário) |
| `segment` | `lengthPx`, `thicknessPx` no início (−x), `endThicknessPx` no fim, `cap` (`flat` ou `round`) |
| `path` | `vertices`: de 3 a 64 pontos, sem cruzar o próprio contorno |

- O primeiro canto do polígono e da estrela aponta para cima.
- `anchorX`, `anchorY`: fração da caixa que fica na origem da camada. `path` não usa: tem coordenadas próprias.
- **Preenchimento** (`fill`): `none`, `solid`, `linear` ou `radial`, com `fillOpacity`. O gradiente tem de 2 a 8 paradas `{ t, color, opacity }`; cor e opacidade são interpoladas separadamente e só depois multiplicadas.
  - `linear`: atravessa a caixa inteira na direção `fillAngleDeg`.
  - `radial`: `fillCentreX`, `fillCentreY` em fração da caixa; `fillRadius` 1 alcança o meio dos lados.
- **Contorno** (`strokeEnabled`): centrado na linha e desenhado sobre o preenchimento, com `strokeColor`, `strokeWidthPx`, `strokeOpacity`. Junções em esquadria até 4 vezes a meia espessura; além disso, o canto é cortado.
- **Curvas** são polígonos: a volta inteira tem `4 × ceil(π × √(5r) / 4)` lados, de 12 a 128, com `r` em pixels já ampliados. O desvio fica perto de 0,1 px até o limite.

## Material do rastro

`trailMaterial: "particle"` é o rastro da V0.2A, sem nenhuma mudança. `"own"` dá aparência própria ao rastro, sobre a mesma trajetória:

| Campo | Função |
|---|---|
| `trailColorAlong`, `trailOpacityAlong`, `trailWidthAlong` | Curvas da cabeça (0), junto à partícula, até a cauda (1) |
| `trailOpacityOverLife` | Curva da vida da partícula. Depois da morte, vale o último valor enquanto a cauda se recolhe. |
| `trailWidthMode` | `relative` (vezes o tamanho da partícula naquele ponto) ou `fixed` (`trailWidthPx`) |
| `trailBlend`, `trailOrder`, `trailCap` | Mistura própria; atrás ou à frente das partículas; pontas `flat` ou `round` |
| `trailStrands` | De 1 a 4 faixas `{ width, opacity, color, profile }`. Multiplicam a largura, a opacidade e, canal a canal, a cor. `profile`: `soft` ou `solid`. |

- Cor, tamanho e opacidade da partícula não afetam o material próprio, exceto o tamanho em `relative`. `trailOpacity` multiplica tudo. `trailTaper` e `trailFade` só valem no material da partícula.
- As faixas não criam partículas nem sorteios. A ordem é: partícula por partícula, e dentro dela a primeira faixa no fundo.

## Limites

Todos são conferidos antes de o projeto abrir, inclusive a soma da geometria no pior caso. Assim, nenhum projeto válido cresce sem teto.

| Item | Limite | O que controla |
|---|---|---|
| Camadas, com grupos | 128 | Percurso e objetos por quadro |
| Níveis de grupo | 4 | Produtos de matriz por camada |
| Keyframes | 32 por propriedade, 2.048 no projeto | Memória e busca por quadro |
| Vértices de uma forma livre | 64 | Triangulação, que cresce com o quadrado |
| Triângulos das formas | 65.536 no projeto | Memória e envio à GPU por quadro |
| Lados de uma volta | 128 | Triângulos por curva |
| Paradas de gradiente e pontos de curva | 2 a 8 | — |
| Faixas por rastro | 4 | — |
| Partículas × faixas nos emissores com rastro | 8.000 | Memória das faixas |
| Partículas | 10.000; 4.000 com rastro | Como na v2 |

Os triângulos são contados pelo **maior número que a forma pode precisar**, qualquer que seja o tamanho dela na animação. Por isso a edição de um raio nunca faz o projeto passar do limite.

## Migração

- **v2 → v3:** camadas sem grupo, opacidade 1, desbloqueadas e sem keyframes; rastros com material da partícula. O resultado simula os mesmos estados e desenha os mesmos pixels.
- **v1 → v2 → v3:** a migração da v1 não mudou.
- A interface avisa da conversão. O arquivo original só muda se o usuário salvar por cima. **A V0.2A não abre arquivos v3.**
- **v3 → v2** só existe para publicar na versão 1 do contrato, e só quando a volta ao v3 é idêntica. Caso contrário, os motivos são listados. Não há perda silenciosa.

## Ainda não existe

Cor, gradiente e vértices animados; repetidor radial; recorte e máscara; subemissores; órbitas; amortecimento; partículas em espaço global; modo sustentado. Ver o [backlog](../backlog.md).
