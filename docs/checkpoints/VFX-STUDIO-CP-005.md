# VFX-STUDIO-CP-005 — Autoria avançada V0.3

Estado em 26/12/2026: **IMPLEMENTADO; NÃO HOMOLOGADO.**

Implementação: branch `feat/v0.3-advanced-authoring`, até o commit `e70bee1`. Relatório completo e roteiro de homologação: [`VFX-RET-CC-005`](../handoffs/VFX-RET-CC-005.md).

| Critério | Verificado | Evidência |
|---|---|---|
| Rastro com material próprio, independente da partícula, nos dois fundos | [x] | `tests/unit/trail-material.test.ts`, `tests/e2e/authoring.spec.ts` |
| Keyframes iguais ao reproduzir, voltar, repetir e saltar | [x] | `tests/unit/animation.test.ts`, contra valores analíticos |
| Nove primitivas, gradiente, contorno e casos degenerados | [x] | `tests/unit/geometry.test.ts`; Canvas 2D independente em `tests/e2e/authoring.spec.ts` |
| Grupos: herança, matriz completa, ordem e pontos de composição | [x] | `tests/unit/hierarchy.test.ts`, `tests/e2e/authoring.spec.ts` |
| Revisar o movimento não altera projeto, histórico ou dirty | [x] | `tests/unit/review.test.ts`, `tests/e2e/authoring.spec.ts` |
| Limites explícitos, conferidos ao abrir | [x] | [Schema v3](../model/schema-v3.md#limites), testes unitários |
| Contrato v2 com capacidades conferidas | [x] | `tests/unit/contract-v2.test.ts`, `interop/v2/` |
| Contrato v1 com o código original de `a69cd16` | [x] | `tests/unit/contract-v1.test.ts`: 30 presets, todos os passos |
| Nenhum downgrade silencioso | [x] | `tests/unit/contract-v2.test.ts`, `tests/e2e/authoring.spec.ts` |
| Projetos anteriores com os mesmos estados e pixels | [x] | `tests/unit/legacy*.test.ts`; 35 projetos × 12 instantes, 0 pixels diferentes |
| Desempenho comparado e medido nos limites | [x] | [`docs/evidence/v0.3/`](../evidence/v0.3/). Ritmo na tela não medido |
| Exportação igual ao preview | [x] | `tests/e2e/authoring.spec.ts` |
| Seis exemplos públicos originais | [x] | [Galeria](../galeria-v0.3.md), `tests/unit/examples.test.ts` |
| WebGL real, console limpo, sem janelas | [x] | 148 de 148 em Chrome e Edge |
| Build de produção | [x] | `npm run test:build`, 2 de 2 |
| Cópia isolada do núcleo | [x] | Compila sozinha; 17 de 17 casos |
| Instalação a partir de clone limpo | [x] | `e70bee1`: 804 de 804, build, 2 de 2 e 148 de 148 |
| **Avaliação artística pelo Diretor** | [ ] | Pendente |
| **Homologação humana pelo Diretor** | [ ] | Pendente |

Sem merge, release ou etapa seguinte até a decisão do Diretor.
