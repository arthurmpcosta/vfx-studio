# VFX-STUDIO-SPEC-001 v0.1 — especificação funcional e arquitetura

22/12/2026

**Estado em 23/12/2026:** V0.1A homologada (VFX-STUDIO-CP-001). V0.1B homologada (VFX-STUDIO-CP-002). V0.1C homologada (VFX-STUDIO-CP-003), o que conclui o MVP. V0.2A homologada (VFX-STUDIO-CP-004).

## Produto

Ferramenta independente, local-first, 2D, desktop-first no navegador. Simples para começar, profundo para dominar. Pode atender a jogos de estilos diversos. Não incorporar contratos ou estética exclusiva de um jogo. Presets rápidos, composição modular, controles avançados progressivos; shaders e módulos especializados futuros. Não obrigar editor de nós.

## Arquitetura proposta

TypeScript estrito, Vite, React, PixiJS 8 WebGL, Vitest e Playwright. Validar versões e backend no pre-flight (ADR-001). Sem backend obrigatório, Electron/Tauri, monorepo ou WebGPU obrigatório na primeira etapa.

```text
Editor → comandos/undo → modelo serializável validado → simulação pura TS
                                                     ↓
                                                snapshot visual
                                                     ↓
                                             PixiJS / WebGL
                                              ↙          ↘
                                           preview     PNG, sequência, spritesheet
Modelo serializável → receita procedural versionada
```

Modelo e core não dependem de React/Pixi/DOM. Renderer isolado, lifecycle e limpeza de GPU. UI não recebe atualização por partícula a cada frame. Relógio fixo candidato 120 Hz, seed explícita e PRNG por emissor; reset/seek por replay. Determinismo do estado no mesmo ambiente, não garantia de igualdade de pixels cross-GPU. Valores finitos, limites, descarte determinístico com aviso. Sem expressões executáveis importadas. Convenções detalhadas em `model/schema-notes.md`.

Composição: camadas independentes (emissor, sprite/flipbook, forma, halo aditivo, rastro simples), transformações, âncora, visibilidade, ordem, blend normal/aditivo, início/duração. Propriedades de vida separadas de automação temporal. Glow inicialmente textura radial/aditiva, sem bloom global obrigatório. Pixel snapping opcional, escala de pixels e nearest/suavização. Diferenciar matéria, energia e comportamento temporal.

## Roadmap

| Etapa | Entrega | Estado |
|---|---|---|
| V0.1A | Repo, schema v1 mínimo, core determinístico, renderer WebGL, preview play/pause/reset/step, emissor burst/contínuo, formas simples, normal/add, halo, inspector, camada editável, dois presets originais, undo/redo, JSON autossuficiente e testes | Homologada |
| V0.1B | Composição múltipla, adicionar/duplicar/reordenar/ocultar camadas, PNG/flipbook/atlas explícito, âncoras, rampas, curvas por vida, rastro limitado, timeline início/duração e scrubbing, A/B simples | Homologada |
| V0.1C | MVP utilizável: pacote editável .vfxproj, PNG frames/spritesheet/metadados, receita JSON com recursos, importação atômica e validação de export | Homologada |
| V0.2A | Starter Library: 24 presets em 12 famílias, biblioteca com pesquisa e preview, adicionar um preset ao projeto aberto, galeria | Homologada |
| P01.A | Contrato de interoperabilidade: leitor de receita, núcleo copiável, publicação com fonte e hashes, vetores de conformidade | Implementada; aguarda homologação |
| V0.3 | Autoria avançada: grupos, keyframes de camada, formas, material de rastro, revisão do movimento e contrato v2 | Implementada; aguarda homologação |
| Futuro | Máscaras, afterimages contextuais, ondas especializadas, subemissores, shaders, adaptadores, GPU, desktop, 3D em pesquisa | Fora da primeira missão |

### Persistência

`.vfxproj` é um ZIP com `project.json`, `manifest.json` e `assets/`: recursos originais intactos, hashes, autoria e licença. A importação é atômica, valida caminhos, limites e ZIP bomb, recusa versão incompatível e nunca executa código nem busca recursos remotos. O JSON autossuficiente continua disponível. Contrato em [`formats/vfxproj.md`](formats/vfxproj.md).

### Exportação

- **Imagens:** PNG transparente, sequência e spritesheet sem rotação, com metadados de retângulo, ordem, duração, âncora, dimensões e FPS ([`formats/frames.md`](formats/frames.md)). Preview e exportação usam o mesmo core e a mesma cena. Efeitos que combinam mistura normal e aditiva não têm PNG exato; medições e orientação no [guia](guia-exportacao.md).
- **Receita:** descrição procedural versionada ([versão 1](formats/recipe.md) e [versão 2](formats/recipe-v2.md)). A versão 1 é usada sempre que não há perda. Requer adaptador e não equivale a um runtime universal. Há um leitor validado, que recusa o que não conhece.
- **Publicação:** pacote com fonte editável, receita, imagens e manifesto com identidade, revisão e hashes ([`formats/publication.md`](formats/publication.md)). É só um arquivo: instalar e ativar cabe ao programa que o usa. O código que ele pode copiar e a forma de conferir a cópia estão em [`interop.md`](interop.md).
- Exportar não altera o projeto nem limpa o dirty. Não há integração automática com jogos. Adaptadores estão no [backlog](backlog.md), só como pesquisa.

### Autoria avançada

Regras completas no [schema v3](model/schema-v3.md).

- **Grupos** de até quatro níveis, com transformação e opacidade herdadas e, opcionalmente, um ponto de composição para o programa consumidor.
- **Keyframes** de posição, rotação, escala, opacidade e medidas das formas, com curvas exatas e reproduzíveis.
- **Formas:** nove primitivas, inclusive forma livre, com preenchimento sólido ou em gradiente e contorno.
- **Material de rastro** independente da partícula, com até quatro faixas luminosas.
- **Limites** conferidos ao abrir, para nenhum projeto válido crescer sem teto em geometria, memória ou processamento.

### Biblioteca de presets

- **Catálogo** em `src/presets/`: cada entrada tem ID estável, nomes em português e inglês, categoria, família, variação, descrição, notas de construção, tags, instante da miniatura, procedência e versão. Duração, canvas, camadas e recursos são lidos do projeto do preset, para não divergirem dele.
- **Um preset é um projeto comum.** Não há formato, simulação ou desenho especial: tudo o que ele mostra pode ser feito e alterado no editor. Abrir cria uma cópia com identificador próprio.
- **Adicionar ao projeto** é um só comando: copia camadas e imagens com IDs novos, reaproveita imagens iguais e aumenta a duração se preciso. Se passar de um limite, nada muda.
- **Imagens** desenhadas por fórmulas em `scripts/library-drawings.mjs`, em tons de cinza, e coloridas por cada camada.
- A biblioteca é carregada sob demanda e não pesa na abertura do editor.

## MVP final

Usuário cria efeito com pelo menos três camadas, sprite e curva, salva/reabre preservando dados/recursos, exporta PNG/atlas e receita, reimporta projeto editável e verifica reprodução. UI com preview contextual, biblioteca, camada, inspector e timeline; modo básico/avançado, undo/redo. Ver critérios em `03-criterios-aceitacao.md`.

## Restrições

Independência de jogos. Sem publicação ou integração automática, sem alterar outras ferramentas homologadas. O desenvolvimento autorizado é incremental. Priorizar qualidade e fatia utilizável.
