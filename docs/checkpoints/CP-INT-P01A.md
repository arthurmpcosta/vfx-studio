# CP-INT-P01A — Contrato de interoperabilidade

Estado em 24/12/2026: **IMPLEMENTADO; NÃO HOMOLOGADO.** Aguarda a homologação conjunta com o primeiro consumidor. Sem merge em `main`.

Branch: `feat/vfx-int-p01a-contract`, a partir de `c179ebf`. **Contrato fixado no commit `a69cd16`**; os commits seguintes não mudaram nenhum arquivo do contrato.

| Critério | Verificado | Evidência |
|---|---|---|
| Leitor validado, sem DOM, React ou PixiJS, que recusa o desconhecido | [x] | `tests/unit/interop.test.ts`, `tests/unit/boundaries.test.ts`, `tsconfig.core.json` |
| 30 presets com o mesmo estado pela receita e pelo projeto, em todos os passos | [x] | `tests/unit/interop.test.ts` |
| Receita da V0.1C continua legível | [x] | `tests/unit/interop.test.ts`, com `examples/v0.1c/chama-arcana-recipe/` |
| Núcleo copiável com hashes | [x] | [`consumer-files.json`](../../interop/consumer-files.json), conferido com os arquivos do Git |
| A cópia compila sozinha e reproduz os vetores | [x] | Cópia só dos arquivos listados, TypeScript 5.8 estrito, sem DOM no grupo `runtime`; verificação manual, não automatizada |
| Vetores válidos em Node, Chrome e Edge | [x] | `tests/unit/interop.test.ts`, `tests/e2e/interop.spec.ts` |
| Publicação coerente; pacote inválido recusado inteiro e nunca gerado | [x] | `tests/unit/interop.test.ts` |
| Identidade fora do projeto; `oneShot` independente do `loop` | [x] | `tests/unit/interop.test.ts`, `tests/e2e/export.spec.ts` |
| Fixture original e neutra | [x] | [`interop/fixture/`](../../interop/fixture/), desenhada por fórmula em `tests/fixtures/interop.ts` |
| Publicar não altera projeto, histórico nem dirty | [x] | `tests/e2e/export.spec.ts`, [captura](../evidence/p01a/exportar-publicacao.png) |
| Fórmulas das formas com os mesmos pixels | [x] | Hash das seis texturas igual ao de `c179ebf` |
| V0.2A preservada | [x] | Presets, exemplos, miniaturas e testes anteriores sem mudança; só as opções de exportação de um teste ganharam o campo novo |
| Clone limpo da branch publicada (`e79545a`) | [x] | 594 unitários, build, 2 de 2 no teste da build e 134 de 134 E2E no Chrome e no Edge |
| **Reprodução em um consumidor real** | [ ] | Fora desta entrega |
| **Homologação conjunta** | [ ] | Pendente |

Ambiente: Windows 11, Node 26.15, Chrome e Edge instalados, WebGL real, sem janelas.

Não verificado: aparência e desempenho em outro renderizador, Firefox e Safari.
