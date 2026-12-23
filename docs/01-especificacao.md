# VFX-STUDIO-SPEC-001 v0.1 — especificação funcional e arquitetura

22/12/2026

**Estado em 23/12/2026:** V0.1A homologada (VFX-STUDIO-CP-001). V0.1B implementada, aguardando avaliação (VFX-STUDIO-CP-002).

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
                                           preview     raster (futuro)
Modelo serializável → receita procedural versionada (futuro)
```

Modelo e core não dependem de React/Pixi/DOM. Renderer isolado, lifecycle e limpeza de GPU. UI não recebe atualização por partícula a cada frame. Relógio fixo candidato 120 Hz, seed explícita e PRNG por emissor; reset/seek por replay. Determinismo do estado no mesmo ambiente, não garantia de igualdade de pixels cross-GPU. Valores finitos, limites, descarte determinístico com aviso. Sem expressões executáveis importadas. Convenções detalhadas em `model/schema-notes.md`.

Composição: camadas independentes (emissor, sprite/flipbook, forma, halo aditivo, rastro simples), transformações, âncora, visibilidade, ordem, blend normal/aditivo, início/duração. Propriedades de vida separadas de automação temporal. Glow inicialmente textura radial/aditiva, sem bloom global obrigatório. Pixel snapping opcional, escala de pixels e nearest/suavização. Diferenciar matéria, energia e comportamento temporal.

## Roadmap

| Etapa | Entrega | Estado |
|---|---|---|
| V0.1A | Repo, schema v1 mínimo, core determinístico, renderer WebGL, preview play/pause/reset/step, emissor burst/contínuo, formas simples, normal/add, halo, inspector, camada editável, dois presets originais, undo/redo, JSON autossuficiente e testes | Homologada |
| V0.1B | Composição múltipla, adicionar/duplicar/reordenar/ocultar camadas, PNG/flipbook/atlas explícito, âncoras, rampas, curvas por vida, rastro limitado, timeline início/duração e scrubbing, A/B simples | Implementada; aguarda VFX-STUDIO-CP-002 |
| V0.1C | MVP utilizável: pacote editável .vfxproj, PNG frames/spritesheet/metadados, receita JSON com recursos, importação atômica e validação de export | Futuro após avaliação |
| V0.2+ | Keyframes gerais, curvas avançadas, máscaras, afterimages contextuais, ondas especializadas, grupos/subemissores, shaders, adaptadores, GPU, desktop, 3D em pesquisa | Fora da primeira missão |

### Persistência futura

`.vfxproj` é nome candidato: ZIP com `project.json`, `manifest.json`, `assets/`. Recursos originais imutáveis, hashes, autoria/licença. Importar atomicamente, validar paths, limites e ZIP bomb, recusar versão incompatível, sem execução de código ou assets remotos. Export não altera projeto nem limpa dirty. Na V0.1A, JSON autossuficiente sem dependência de arquivos externos.

### Exportação futura

A: PNG transparente, sequência e atlas sem rotação; metadados de retângulo, ordem, duração, âncora, dimensões e FPS. Amostragem controlada `t=i/fps`, i=0…ceil(durationMs*fps/1000)-1; documentar duração final. Preview e export usam mesmo core/renderer. Efeitos aditivos rasterizados não preservam universalmente blend sobre fundo arbitrário; comunicar limitações. B: receita procedural versionada, assets e propriedades preservados; requer adaptador, não equivale a runtime universal. Nenhuma integração automática com jogos.

## MVP final

Usuário cria efeito com pelo menos três camadas, sprite e curva, salva/reabre preservando dados/recursos, exporta PNG/atlas e receita, reimporta projeto editável e verifica reprodução. UI com preview contextual, biblioteca, camada, inspector e timeline; modo básico/avançado, undo/redo. Ver critérios em `03-criterios-aceitacao.md`.

## Restrições

Independência de jogos. Sem publicação ou integração automática, sem alterar outras ferramentas homologadas. O desenvolvimento autorizado é incremental. Priorizar qualidade e fatia utilizável.
