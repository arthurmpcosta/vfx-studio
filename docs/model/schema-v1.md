# Schema v1 — contrato implementado na V0.1A

> Substituído pelo [schema v2](schema-v2.md) na V0.1B. Arquivos v1 continuam abrindo, por migração. As convenções abaixo seguem válidas.

Fonte de verdade: [`src/model/project.ts`](../../src/model/project.ts) (campos e limites) e [`src/model/validate.ts`](../../src/model/validate.ts). Arquivos de exemplo: [`examples/`](../../examples/). Substitui, para o subconjunto V0.1A, as notas candidatas de `schema-notes.md`.

## Convenções

| Tema | Regra |
|---|---|
| Espaço | Pixels lógicos. Origem no **centro** do canvas, +x à direita, +y para baixo. |
| Ângulos | Graus, sentido horário, 0° = +x. `spreadDeg` é a abertura total do cone. |
| Tempo | Milissegundos, arredondados ao passo mais próximo. 1 passo = 1/120 s. |
| Movimento | px/s e px/s². |
| Cor | `#rrggbb` minúsculo, sRGB, sem alpha. Opacidade em campo próprio, 0–1. Interpolação linear nos canais sRGB. |
| Tamanho | Diâmetro. Em Fagulha é o comprimento; a espessura é 1/4 dele. Em Halo usa-se raio, onde o brilho chega a zero. |
| Variação | `v` multiplica o valor base por um fator aleatório em [1 − v, 1 + v). |
| Ordem | A lista `layers` é desenhada da primeira para a última (a última fica por cima). |

## Estrutura

`schemaVersion` (1), `projectId`, `metadata` (`name`, `author`), `canvas` (`width`, `height`, 16–1024), `durationMs` (100–30.000), `loop`, `seed` (inteiro de 32 bits), `simulationHz` (120), `layers` (1–16).

Camada: `id`, `type` (`emitter` ou `halo`), `name`, `blend` (`normal` ou `add`), `x`, `y`, `startMs`, `durationMs`, `properties`.

Limites globais: arquivo de até 1.000.000 de caracteres; soma de `maxParticles` de até 10.000.

Campos das notas candidatas ainda ausentes, por não terem função na V0.1A: `assets`, `markers`, `exportSettings`, `enabled`, `locked`, `order`, `transform` completo, `curves`. Incluí-los exigirá nova versão do schema ou migração.

## Simulação

O estado depende somente de (projeto, passo). O passo 0 é sempre vazio. Em cada passo, nesta ordem:

1. envelhecer as partículas e remover as que atingiram a vida útil;
2. integrar velocidade e depois posição (Euler semi-implícito);
3. emitir novas partículas, com idade 0.

- **Janela da camada:** `startMs` e `durationMs` limitam a emissão. Partículas vivas continuam até o fim da própria vida ou do projeto.
- **Contínua:** no passo local `k`, o total emitido é `floor(k × taxa / 120)`, sem erro acumulado.
- **Burst:** emissão única no primeiro passo da janela.
- **Limite:** ao atingir `maxParticles`, as partículas novas são descartadas sem consumir números aleatórios. A interface mostra quantas foram.
- **Aleatoriedade:** sfc32 por emissor, semeado por `seed` e `id` da camada. Alterar uma camada não muda as demais. São sempre seis sorteios por partícula: ângulo, velocidade, vida, tamanho, ângulo de origem e raio de origem.
- **Loop:** reinício completo no passo 0; não há pré-aquecimento.
- **Edição e seek:** a edição mantém o tempo atual, refazendo a simulação até o mesmo passo. `Simulation.seek` funciona do mesmo modo. A interface não expõe scrubbing (V0.1B).

**Garantia:** mesmo projeto e mesmo passo geram o mesmo estado no mesmo ambiente JavaScript. Não há garantia de pixels iguais entre GPUs, nem de estado idêntico entre motores JavaScript distintos (`Math.sin`, `Math.cos` e `Math.atan2` podem variar no último bit).

## Validação

Tudo ou nada: campo ausente, desconhecido, de tipo errado, não finito ou fora do intervalo rejeita o arquivo inteiro e mantém o projeto aberto. Os mesmos limites valem para edições na interface e antes de gravar. Arquivos nunca executam código nem buscam recursos externos.
