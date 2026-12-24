# VFX-STUDIO-CP-004 — Starter Library V0.2A

Estado em 23/12/2026: **HOMOLOGADO PELO DIRETOR.**

Implementação: branch `feat/v0.2a-starter-library`, até o commit `bd925d3`. Relatório completo e roteiro de homologação: [`VFX-RET-CC-004`](../handoffs/VFX-RET-CC-004.md).

| Critério | Verificado | Evidência |
|---|---|---|
| 24 presets novos, em 12 famílias com duas variações | [x] | `tests/unit/library.test.ts`, [galeria](../galeria-v0.2a.md) |
| Variações diferem em pelo menos duas dimensões além de cor e seed | [x] | `tests/unit/library.test.ts` compara camadas, imagens, canvas e ritmo. Se a diferença convence, avalia o Diretor |
| Imagens originais, feitas por fórmulas | [x] | `scripts/library-drawings.mjs`, `scripts/make-assets.mjs` |
| Cada preset abre, desenha, termina e fica dentro do canvas | [x] | `tests/e2e/library.spec.ts` |
| Editar, salvar, reabrir e exportar | [x] | Todos os presets em `tests/unit/`; amostras no navegador em `tests/e2e/library.spec.ts` |
| Biblioteca com categorias, pesquisa, miniaturas reais e descrição | [x] | `tests/e2e/library.spec.ts`, [capturas](../evidence/v0.2a/) |
| Um só preview animado; recursos liberados ao fechar | [x] | `tests/e2e/library.spec.ts` |
| Abrir protege o trabalho não salvo e cria cópia independente | [x] | `tests/e2e/library.spec.ts` |
| Adicionar ao projeto é uma só alteração, que pode ser desfeita | [x] | `tests/unit/library.test.ts`, `tests/e2e/library.spec.ts` |
| Presets do MVP e projetos anteriores com o mesmo resultado | [x] | `tests/unit/legacy.test.ts`, `tests/unit/legacy-v0.1b.test.ts` |
| Avisos de mistura e exportação preservados | [x] | `tests/e2e/export.spec.ts` |
| Documentação pública, sem anunciar presets que não existem | [x] | READMEs, galeria, especificação, UI/UX, testes e [backlog](../backlog.md) |
| WebGL real, console limpo, sem janelas | [x] | 124 de 124 em Chrome e Edge |
| Build de produção | [x] | `npm run test:build`, 2 de 2 |
| Instalação a partir de clone limpo | [x] | Clone da branch publicada (`10fa6fe`): 418 unitários, build, 2 de 2 e 124 de 124 |
| **Avaliação artística pelo Diretor** | [x] | Biblioteca aprovada sem pedidos de ajuste |
| **Homologação humana pelo Diretor** | [x] | 22 de 22 critérios aprovados em 23/12/2026, comunicados no handoff VFX-HND-CC-005 |

Com a homologação, o Diretor autorizou o merge da V0.2A em `main` e adiou a V0.2B. A etapa seguinte é uma investigação de interoperabilidade, sem implementação.
