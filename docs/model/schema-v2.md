# Schema v2 — contrato implementado na V0.1B

> Substituído pela [v3](schema-v3.md) na V0.3. Projetos v2 continuam abrindo, com o mesmo resultado.

Fonte de verdade: [`src/model/project.ts`](../../src/model/project.ts) (campos e limites), [`validate.ts`](../../src/model/validate.ts) e [`migrate.ts`](../../src/model/migrate.ts). Exemplos: [`examples/`](../../examples/). As convenções da [v1](schema-v1.md) continuam valendo (espaço, ângulos, tempo, cor, ordem); este documento descreve o que mudou.

## Estrutura

Projeto: os campos da v1 com `schemaVersion` 2, mais `assets` (0–32).

Camada (1–16): `id`, `type` (`emitter`, `halo` ou `sprite`), `name`, `visible`, `blend`, `x`, `y`, `rotationDeg`, `scaleX`, `scaleY`, `startMs`, `durationMs`, `properties`.

| Tema | Regra |
|---|---|
| Transformação | Escala, depois rotação, depois posição, em torno da origem da camada. Vale para a camada inteira: também gira direção e aceleração das partículas. Escala negativa espelha. |
| Visibilidade | Camada oculta não é simulada nem desenhada. |
| Ordem | A última camada da lista fica por cima. |

### Curvas e rampas

`sizeOverLife` e `opacityOverLife` têm `{ interpolation, keys: [{ t, value }] }`; `colorOverLife` tem `{ interpolation, keys: [{ t, color }] }`.

- `t` é a **vida normalizada da partícula**, de 0 a 1, e não o tempo da composição.
- De 2 a 8 pontos em ordem crescente, o primeiro em 0 e o último em 1.
- `interpolation`: `linear`, `smooth` (suavizada entre pontos) ou `hold` (em degraus).

### Emissor

Além dos campos da v1, com as curvas no lugar dos pares inicial e final:

| Campos | Função |
|---|---|
| `shape`, `assetId` | Forma procedural, ou `image` com um recurso |
| `frameMode`, `framesPerSecond` | Frame da imagem: `life` (distribuídos pela vida), `fps` ou `random` (um por partícula) |
| `orientation`, `rotationDeg`, `rotationVariationDeg` | Ângulo fixo ou seguindo o movimento, com variação aleatória |
| `spinDegPerS`, `spinVariation` | Giro; acima de 1 de variação, parte gira ao contrário |
| `trailEnabled`, `trailMs`, `trailLengthPx` | Rastro: persistência e comprimento máximo |
| `trailOpacity`, `trailWidth`, `trailTaper`, `trailFade` | Opacidade, espessura relativa à partícula, afinamento e dissipação na cauda |

### Sprite

`assetId`, `tint` (multiplica as cores; branco mantém), `opacity`, `anchorX`, `anchorY` (fração do frame que fica na posição da camada), `fadeInMs`, `fadeOutMs`, `firstFrame`, `lastFrame`, `framesPerSecond`, `playback` (`loop`, `once`, `pingpong`). Índices além do último frame usam o último.

### Recursos

`id`, `name`, `author`, `license`, `filter` (`nearest` ou `linear`), `width`, `height`, `mime` (`image/png`), `frames` (1–256 retângulos `x`, `y`, `width`, `height`, na ordem da animação) e `data`.

`data` é o arquivo PNG original em base64, byte a byte. Assim o projeto nunca depende de outros arquivos. As dimensões declaradas são conferidas com o cabeçalho do PNG.

## Limites

| Item | Limite |
|---|---|
| Arquivo JSON | 20.000.000 de caracteres |
| PNG | 4 MiB por arquivo, 12 MiB no total, 4096 px por lado, 4096 × 4096 pixels somados |
| Partículas | Soma de `maxParticles` até 10.000; até 4.000 nos emissores com rastro |

## Simulação

As regras da v1 continuam idênticas: um teste compara projetos da V0.1A com estados gravados antes da mudança.

- **Aleatoriedade:** os seis sorteios por partícula não mudaram. Rotação e frame aleatórios usam fluxos próprios, derivados do `id` da camada. Remover, ocultar, copiar ou reordenar uma camada não altera as demais.
- **Cópia:** recebe `id` novo e, portanto, dispersão própria.
- **Rastro:** 12 pontos por partícula, calculados a partir do estado atual, sem guardar histórico. É exato após qualquer seek. Depois da morte da partícula, o rastro termina de se dissipar; até lá ele ocupa uma vaga no limite de partículas.
- **Garantia:** igual à da v1 (mesmo ambiente JavaScript; sem promessa de pixels iguais entre GPUs).

## Migração da v1

1. O arquivo é validado pelas regras da v1, com mensagens sobre os campos que ele de fato tem.
2. Os pares inicial e final viram curvas e rampas lineares de dois pontos. Fagulhas recebem `orientation: "velocity"`, que na v1 era implícito. Os demais campos novos recebem valores neutros.
3. O resultado passa pela validação da v2.

A interface avisa da conversão. O arquivo original só muda se o usuário salvar por cima. A V0.1A não abre arquivos v2.

## Validação

Continua tudo ou nada. Além das regras da v1: recurso citado precisa existir, frames precisam caber na imagem e o PNG precisa ser decodificável. Se uma imagem falhar, o arquivo inteiro é recusado e o projeto aberto permanece.
