# Galeria da Starter Library (V0.2A)

São 24 presets originais, em 12 famílias. Cada família tem duas variações com comportamentos diferentes, e não a mesma composição em outra cor.

Tudo aqui foi gerado pelo próprio editor, na build de produção. As animações vêm da exportação de sequência PNG, sobre fundo preto, a 20 quadros por segundo e 320 px de largura; no editor, o movimento é mais suave. O `ffmpeg` só juntou os quadros. As folhas mostram sete instantes sobre fundo escuro e um sobre fundo claro.

Para refazer: `npm run gallery` (exige `ffmpeg` no sistema).

**Fundos claros:** quase todos os efeitos usam mistura aditiva, que clareia o que está atrás e por isso perde contraste sobre fundos claros. A última coluna de cada folha mostra isso. Pedra estilhaçada, Vórtice de vento e Ciclone usam só mistura normal e funcionam sobre qualquer fundo.

## Golpes

### Corte

| Corte rápido · Quick Slash | Corte pesado · Heavy Slash |
|---|---|
| ![Arco azul fino](evidence/v0.2a/animacoes/corte-rapido.webp) | ![Lâmina vermelha larga com impacto](evidence/v0.2a/animacoes/corte-pesado.webp) |
| Arco fino e veloz, que some quase no mesmo instante | Lâmina larga e rasgada, com aviso, clarão, pedras e poeira |

**O que muda:** forma do arco, duração (0,46 s e 1,2 s), consequência no ambiente. [Quadros](evidence/v0.2a/familias/corte.webp)

### Pancada

| Impacto leve · Light Impact | Impacto esmagador · Crushing Impact |
|---|---|
| ![Estrela dourada](evidence/v0.2a/animacoes/impacto-leve.webp) | ![Chão rachado com pedras](evidence/v0.2a/animacoes/impacto-esmagador.webp) |
| Estrela seca e brilhante | Racha o chão, levanta pedras e espalha poeira |

**O que muda:** radial no ar e achatado no chão, com antecipação e gravidade só no segundo. [Quadros](evidence/v0.2a/familias/pancada.webp)

### Faíscas

| Faíscas de metal · Metal Sparks | Ricochete · Ricochet Sparks |
|---|---|
| ![Leque de faíscas](evidence/v0.2a/animacoes/faiscas-de-metal.webp) | ![Disparo que muda de direção](evidence/v0.2a/animacoes/ricochete.webp) |
| Leque quente que esfria e cai | Disparo que bate, muda de direção e bate de novo |

**O que muda:** um evento em leque e uma trajetória com duas batidas e jatos estreitos. [Quadros](evidence/v0.2a/familias/faiscas.webp)

### Fragmentos

| Pedra estilhaçada · Stone Shatter | Energia estilhaçada · Energy Shatter |
|---|---|
| ![Bloco de pedra quebrando](evidence/v0.2a/animacoes/pedra-estilhacada.webp) | ![Cristal roxo se partindo](evidence/v0.2a/animacoes/energia-estilhacada.webp) |
| O bloco racha, cede e cai em pedaços | O cristal se parte e se dissolve no ar |

**O que muda:** peso, queda e poeira contra ausência de gravidade, rastros e dissolução. [Quadros](evidence/v0.2a/familias/fragmentos.webp)

## Elementos

### Fogo

| Bola de fogo · Fireball | Bola de fogo explosiva · Explosive Fireball |
|---|---|
| ![Projétil em chamas](evidence/v0.2a/animacoes/bola-de-fogo.webp) | ![Projétil que explode](evidence/v0.2a/animacoes/bola-de-fogo-explosiva.webp) |
| Projétil contínuo, para ser movido pelo jogo | Cruza a tela, explode e deixa fumaça |

**O que muda:** um ciclo contínuo parado no lugar e uma sequência de voo, detonação e fumaça. [Quadros](evidence/v0.2a/familias/fogo.webp)

### Pilares

| Pilar de chamas · Flame Pillar | Pilar infernal · Inferno Pillar |
|---|---|
| ![Coluna de fogo fina](evidence/v0.2a/animacoes/pilar-de-chamas.webp) | ![Erupção larga](evidence/v0.2a/animacoes/pilar-infernal.webp) |
| Coluna limpa e vertical | O chão racha, brilha e explode em erupção |

**O que muda:** largura, aviso no chão, fumaça, pedras e ritmo. [Quadros](evidence/v0.2a/familias/pilares.webp)

### Gelo

| Estacas de gelo · Ice Shards | Explosão gélida · Frost Burst |
|---|---|
| ![Estacas saindo do chão](evidence/v0.2a/animacoes/estacas-de-gelo.webp) | ![Floco que estoura](evidence/v0.2a/animacoes/explosao-gelida.webp) |
| Três grupos rompem o chão em sequência | Um floco se abre e estoura em cristais, névoa e neve |

**O que muda:** crescimento lateral no chão e estouro radial no ar. [Quadros](evidence/v0.2a/familias/gelo.webp)

### Vento

| Vórtice de vento · Wind Vortex | Ciclone · Cyclone |
|---|---|
| ![Redemoinho raso com folhas](evidence/v0.2a/animacoes/vortice-de-vento.webp) | ![Funil alto](evidence/v0.2a/animacoes/ciclone.webp) |
| Redemoinho raso, que puxa para o centro | Funil que sobe e arrasta pedras e poeira |

**O que muda:** direção do movimento (para dentro e para cima), altura e matéria carregada. [Quadros](evidence/v0.2a/familias/vento.webp)

### Eletricidade

| Queda de raio · Lightning Strike | Explosão trovejante · Thunder Burst |
|---|---|
| ![Raio vertical](evidence/v0.2a/animacoes/queda-de-raio.webp) | ![Descarga radial](evidence/v0.2a/animacoes/explosao-trovejante.webp) |
| Um raio desce, pisca duas vezes e queima o chão | A carga se acumula e descarrega para todos os lados |

**O que muda:** eixo vertical com marca no chão e descarga radial precedida de carga. [Quadros](evidence/v0.2a/familias/eletricidade.webp)

## Energia

### Ondas energéticas

| Onda de energia · Energy Wave | Onda de energia carregada · Charged Energy Wave |
|---|---|
| ![Crescente verde](evidence/v0.2a/animacoes/onda-de-energia.webp) | ![Onda violeta com anéis](evidence/v0.2a/animacoes/onda-carregada.webp) |
| Crescente que atravessa a tela e se desfaz | Carrega, dispara uma onda enorme e explode no fim |

**O que muda:** disparo imediato e estrutura de carga, travessia por anéis e choque. [Quadros](evidence/v0.2a/familias/ondas-energeticas.webp)

### Feixes

| Feixe de energia · Energy Beam | Feixe supremo · Ultimate Beam |
|---|---|
| ![Feixe azul](evidence/v0.2a/animacoes/feixe-de-energia.webp) | ![Feixe laranja largo](evidence/v0.2a/animacoes/feixe-supremo.webp) |
| Feixe reto e limpo, com ponto de contato | Carga longa, corpo em três camadas, anéis, arcos e explosão |

**O que muda:** espessura, fase de carga e reação no alvo. [Quadros](evidence/v0.2a/familias/feixes.webp)

### Auras

| Aura de poder · Power Aura | Aura do despertar · Awakening Aura |
|---|---|
| ![Aura azul contínua](evidence/v0.2a/animacoes/aura-de-poder.webp) | ![Aura dourada com rachaduras](evidence/v0.2a/animacoes/aura-do-despertar.webp) |
| Chama calma, que envolve um personagem | Explosão que racha o chão e ergue uma aura dourada |

**O que muda:** estado contínuo e transformação em três tempos, com pilar de luz, arcos e pedras. [Quadros](evidence/v0.2a/familias/auras.webp)
