# VFX-STUDIO-CP-003 — Persistência e exportação V0.1C (MVP)

Estado em 23/12/2026: **IMPLEMENTADO; AGUARDA HOMOLOGAÇÃO DO DIRETOR.**

Implementação: branch `feat/v0.1c-export-persistence`, até o commit `9f5b3c3`. Relatório completo: [`VFX-RET-CC-003`](../handoffs/VFX-RET-CC-003.md).

| Critério | Verificado | Evidência |
|---|---|---|
| Salvar e reabrir `.vfxproj` sem perda, com a mesma reprodução | [x] | `tests/unit/package.test.ts`, `tests/e2e/editing.spec.ts` |
| Projetos V0.1A e V0.1B abrem com o mesmo resultado | [x] | `tests/unit/legacy.test.ts`, `tests/unit/legacy-v0.1b.test.ts` |
| Pacote inválido, alterado ou acima dos limites é recusado sem afetar o projeto | [x] | `tests/unit/package.test.ts`, `tests/e2e/editing.spec.ts` |
| Pacote abre em outros programas | [x] | Extraído com `tar` e `Expand-Archive` do Windows |
| PNG, sequência e spritesheet: dimensões, transparência, ordem, âncora e metadados | [x] | `tests/unit/export.test.ts`, `tests/unit/exported-examples.test.ts`, `tests/e2e/export.spec.ts` |
| Pixels exportados iguais aos do preview | [x] | `tests/e2e/export.spec.ts`; preview idêntico em 72 capturas antes e depois da mudança |
| Receita versionada e suficiente por si só | [x] | `tests/unit/recipe-consumer.test.ts` |
| Mistura normal e aditiva medida sobre fundos claros e escuros | [x] | [Guia de exportação](../guia-exportacao.md) |
| Estimativas, prévia, progresso e cancelamento; projeto, histórico e dirty preservados | [x] | `tests/e2e/export.spec.ts` |
| Licença MIT e avisos de terceiros | [x] | `LICENSE`, `public/THIRD-PARTY-NOTICES.txt`, `tests/unit/notices.test.ts` |
| WebGL real, console limpo, sem janelas | [x] | 92 de 92 em Chrome e Edge |
| Build de produção | [x] | `npm run test:build`, 2 de 2 |
| Instalação a partir de clone limpo | [x] | Clone da branch publicada: 233 unitários, build, 2 de 2 e 92 de 92 |
| Documentação pública | [x] | READMEs, [`docs/formats/`](../formats/), guia, ADR-003 e [backlog](../backlog.md) |
| Janela nativa de salvar | [ ] | Só uma pessoa pode conferir |
| Uso dos arquivos em outra ferramenta | [ ] | Só uma pessoa pode conferir |
| **Homologação humana pelo Diretor** | [ ] | Roteiro no relatório |

Sem merge em `main`, release ou force push da V0.1C.
