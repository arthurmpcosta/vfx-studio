# Backlog

Itens registrados para o futuro. **Nada aqui está implementado, prometido ou autorizado.** Cada item exige decisão própria antes de começar.

## VFX-STUDIO-PERF-001 — Edição em projetos extremos

**Estado:** registrado; causa não confirmada.

| Evidência | Valor |
|---|---|
| Pior espera após uma edição, com 30 s e 10.000 partículas, na V0.1A | até 270 ms |
| O mesmo caso, na V0.1B | até 380 ms |
| Composição pesada, na V0.1B | uma parada isolada de cerca de 1 s em 10 s de medição |

- Ao editar, o editor refaz a simulação do início até o instante atual. A espera cresce com a duração e o número de partículas. Por que a V0.1B ficou mais lenta não foi investigado.
- Na parada de 1 s, um contador independente do editor também parou. Isso sugere uma pausa do navegador ou do sistema, sem confirmação.
- A V0.1C não mediu nem otimizou estes casos.

**Medido na V0.3,** em Node e com a máquina ociosa ([dados](evidence/v0.3/bench-core.json)): refazer 30 s com 10.000 partículas até o fim leva cerca de 440 ms, igual antes e depois da V0.3. É o custo de simular 3.600 passos, e não uma falha pontual: a edição perto do fim de um projeto extremo continua esperando isso. Guardar estados intermediários resolveria, com mais memória.

**Antes de otimizar:** decidir se projetos desse tamanho são um caso real. Os presets e exemplos refazem tudo em menos de 1 ms.

## VFX-INTEROP-001 — Uso dos efeitos em engines

**Estado:** pesquisa futura. O interesse principal é a Unity. O P01.A já oferece o [leitor de receita e o núcleo copiável](interop.md) para programas em JavaScript; nenhum adaptador que desenhe está incluído.

| Opção | O que seria | Base existente |
|---|---|---|
| A | Spritesheets e flipbooks universais | As folhas e o JSON da V0.1C; falta validar em cada engine |
| B | Adaptador para o Unity Particle System | [Receita](formats/recipe.md) |
| C | Adaptador para o Unity Visual Effect Graph | Receita |
| D | Adaptadores para Godot e Phaser | Receita e metadados |
| E | Runtime ou SDK independente | Receita e as regras de simulação documentadas |

**Perguntas em aberto:** que parte de cada efeito a engine consegue reproduzir; se vale igualar a aparência ou o resultado exato; como tratar rastros e mistura por camada; quem mantém cada adaptador.

**Condição:** o núcleo do VFX Studio não recebe dependências de engines. Adaptadores consomem os formatos exportados.

## Recursos que os presets pediram

**Estado:** registrado durante a V0.2A. São limites reais, encontrados ao compor os 24 presets. Cada linha mostra o contorno usado hoje.

| Limite atual | Onde apareceu | Contorno na V0.2A | Evolução possível |
|---|---|---|---|
| Partículas nascem só em um ponto ou disco | Estacas, brasas de pilares, poeira do Impacto esmagador | Várias camadas com posições diferentes | Origem em linha, anel e retângulo |
| A direção não depende do lugar de nascimento | Cargas da Onda carregada, do Feixe supremo e do Despertar | Uma imagem de linhas que encolhe | Emissão para dentro ou para fora do centro |
| Partículas não giram em torno de um ponto | Folhas do Vórtice, pedras do Ciclone | Anéis que giram no lugar; folhas e pedras só sobem | Movimento orbital |
| Sem resistência do ar | Explosões, poeira, neve | Velocidade menor desde o início | Amortecimento da velocidade |
| Uma partícula não cria outras | Ricochete, Bola de fogo explosiva | Camadas atrasadas na timeline, com o ponto calculado à mão | Subemissores |

Os keyframes de camada e as pontas arredondadas de rastro, que estavam nesta lista, foram feitos na V0.3.

## Extensões da autoria avançada

**Estado:** registrado durante a V0.3; fora do escopo dela.

| Item | Contorno atual |
|---|---|
| Repetidor radial | Grupos copiados e girados à mão; um efeito com muitas lascas chega perto de 100 camadas |
| Cor e gradiente animados | Duas camadas com opacidades cruzadas |
| Vértices animados | Escala e medidas animadas |
| Recorte e máscara | Ordem de camadas |
| Rastro para camadas e grupos animados | Uma partícula invisível que voa junto e deixa o rastro, como em [Fragmento com rastro](galeria-v0.3.md) |
| Partículas em espaço global | O efeito inteiro se move junto |
| Modo sustentado | Só `oneShot` |
| Estados intermediários para seek em projetos extremos | Ver VFX-STUDIO-PERF-001 |
