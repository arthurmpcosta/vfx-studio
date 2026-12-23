# VFX-STUDIO-CP-002 — Composição modular V0.1B

Estado em 23/12/2026: **HOMOLOGADO PELO DIRETOR.**

Implementação: branch `feat/v0.1b-composition`, até o commit `c80b5ec`. Relatório completo: [`VFX-RET-CC-002`](../handoffs/VFX-RET-CC-002.md).

| Critério | Verificado | Evidência |
|---|---|---|
| Três ou mais camadas independentes; editar uma não altera as outras | [x] | `tests/e2e/composition.spec.ts`, `tests/unit/composition.test.ts` |
| Adicionar, remover, renomear, duplicar, reordenar e ocultar | [x] | `tests/unit/editor.test.ts`, `tests/e2e/composition.spec.ts` |
| Importar PNG; sprite estático e animado; nearest e suavizado | [x] | `tests/e2e/composition.spec.ts` |
| Curvas de vida, rampa de cor e rastro | [x] | `tests/unit/composition.test.ts`, `tests/e2e/composition.spec.ts` |
| Início, duração, reprodução e navegação na timeline | [x] | `tests/e2e/composition.spec.ts` |
| Foco e rolagem preservados na reprodução | [x] | `tests/e2e/editing.spec.ts` |
| Comparação A/B sem alterar a referência | [x] | `tests/unit/editor.test.ts`, `tests/e2e/composition.spec.ts` |
| Salvar e reabrir | [x] | `tests/e2e/composition.spec.ts`, `tests/unit/persistence.test.ts` |
| Projetos V0.1A abrem com o mesmo resultado | [x] | `tests/unit/legacy.test.ts`; pixels idênticos em 8 pontos |
| Undo/redo e determinismo | [x] | `tests/unit/` |
| WebGL real, console limpo, sem janelas | [x] | 64 de 64 em Chrome e Edge |
| Build de produção | [x] | `npm run test:build`, 2 de 2 |
| Documentação pública | [x] | `README.md`, `README.pt-BR.md` |
| **Homologação humana pelo Diretor** | [x] | 14 de 14 critérios aprovados em 23/12/2026, comunicados no handoff VFX-HND-CC-003 |

Com a homologação, o Diretor autorizou o merge da V0.1B em `main`, a licença MIT e o início da V0.1C, que termina no VFX-STUDIO-CP-003.
