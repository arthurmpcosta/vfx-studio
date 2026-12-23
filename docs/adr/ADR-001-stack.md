# ADR-001 — Stack inicial

Estado: VALIDADO TECNICAMENTE no pre-flight de 23/12/2026. Aceite formal depende da homologação do Diretor.

## Decisão

TypeScript estrito, Vite, React e PixiJS 8 com WebGL; Vitest e Playwright para testes. Core puro, modelo independente e renderer isolado. Aplicação web local, sem backend. Sem WebGPU, desktop wrapper, monorepo ou editor de nós na V0.1A.

Motivo: especialização 2D, blend e render textures, com separação do runtime de jogo.

## Versões resolvidas (`package-lock.json`)

| Pacote | Versão | Licença |
|---|---|---|
| pixi.js | 8.24.0 | MIT |
| react, react-dom | 19.3.1 | MIT |
| typescript | 5.8.3 | Apache-2.0 |
| vite | 6.4.6 | MIT |
| @vitejs/plugin-react | 4.7.0 | MIT |
| vitest | 5.1.2 | MIT |
| @playwright/test | 1.66.1 | Apache-2.0 |

As 102 dependências instaladas usam MIT (86), Apache-2.0 (6), ISC (6), BSD-3-Clause (3) e CC-BY-4.0 (1: `caniuse-lite`, só em desenvolvimento). `npm audit`: 0 vulnerabilidades.

## Ajuste em relação às faixas candidatas

**Vitest ^3 → ^5.** A versão 3.2.7 trazia advisories críticos em `tinypool` e moderados em `@vitest/mocker`. A 5.1.2 os elimina e aceita Vite 6.4. As demais faixas foram mantidas; existem versões maiores mais novas (Vite 8, TypeScript 7), sem necessidade nesta etapa.

## Ambiente verificado

Windows 11 Pro (10.0.26300), Node 26.15.0, npm 11.21.3, Git 2.56.1. Intel i5-12400, 32 GB, NVIDIA RTX 3060 Ti (driver 32.0.16.2114). Chrome 159.0.8154.113 e Edge 159.0.4402.72, ambos com WebGL 2 via ANGLE/Direct3D 11. Portas 5176 (desenvolvimento) e 4176 (build).

## Decisões de implementação

- **Fronteira do core verificada pelo compilador:** `tsconfig.core.json` compila `src/model`, `src/core` e `src/presets` sem tipos do DOM. Um teste também proíbe imports externos nessas pastas.
- **Renderização em duas passagens:** o efeito é composto na resolução lógica e só então ampliado. O zoom não altera a resolução, e o nearest neighbor vale para a composição final. O fundo entra na primeira passagem para que o aditivo se comporte como sobre uma cena.
- **Halo sem filtros:** textura radial calculada na CPU, desenhada como sprite.
- **Estado do editor fora do React:** store e controlador de reprodução são TypeScript puro. O React recebe no máximo dez atualizações por segundo durante a reprodução.

## Alternativas consideradas

- Canvas 2D: menos dependências, porém menor margem para muitas partículas aditivas. Não foi medido.
- WebGPU: adiado; o alvo atual é atendido em WebGL.

## Riscos

- O bundle tem cerca de 702 kB (211 kB com gzip), quase todo PixiJS. Aceitável em uso local; o Vite emite um aviso de tamanho.
- Validação feita em uma única máquina, com GPU dedicada. GPUs integradas não foram testadas.
- Vitest falha no Windows quando o terminal abre em `c:` minúsculo. `scripts/vitest.mjs` contorna isso; use `npm test`, não `npx vitest`.
