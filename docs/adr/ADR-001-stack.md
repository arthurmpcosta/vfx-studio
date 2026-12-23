# ADR-001 — Stack inicial

Estado: PROPOSTA, validação pelo Claude Code no pre-flight.

TypeScript estrito + Vite + React + PixiJS 8 WebGL; Vitest/Playwright para testes. Core puro, modelo independente, renderer isolado. Web app local-first sem backend obrigatório. Canvas 2D pode auxiliar; não é fallback obrigatório. Sem WebGPU obrigatório, desktop wrapper, monorepo ou node editor na V0.1A.

Motivo: especialização 2D, blend e render textures; separação do runtime de jogo. Risco: compatibilidade WebGL, custo de filtros, lifecycle GPU e dependências. Mitigação: teste real e medição inicial, versões compatíveis e lockfile, sem filtros excessivos.

Preencher após pre-flight: versões Node/npm/browser/GPU, versões exatas resolvidas, licenças, decisão, alternativas avaliadas, incompatibilidades, evidência. Não declarar ADR aceito antes disso.
