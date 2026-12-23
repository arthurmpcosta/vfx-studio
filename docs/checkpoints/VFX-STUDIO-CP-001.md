# VFX-STUDIO-CP-001 — Fundação funcional V0.1A

Estado em 23/12/2026: **HOMOLOGADO PELO DIRETOR.**

Implementação: commit `eda9d79`, branch `feat/v0.1a-foundation`, sem remoto. Relatório completo: `docs/handoffs/VFX-RET-CC-001.md`.

| Item | Situação | Evidência |
|---|---|---|
| Pre-flight e ADR-001 | [x] | `docs/adr/ADR-001-stack.md` |
| Git local e lockfile | [x] | `b281a06`; `npm ci` reproduz a instalação |
| Modelo versionado e core determinístico | [x] | `docs/model/schema-v1.md`, `tests/unit/core.test.ts` |
| Emissão contínua/burst, normal/add, halo | [x] | `tests/unit/core.test.ts`, `tests/e2e/preview.spec.ts` |
| Preview e controles temporais reais | [x] | `tests/e2e/preview.spec.ts` |
| Presets Plasma e Impacto originais | [x] | `examples/`, capturas |
| Inspector, undo/redo, dirty, foco/scroll | [x] | `tests/unit/editor.test.ts`, `tests/e2e/editing.spec.ts` |
| JSON mínimo, validação e round-trip | [x] | `tests/unit/persistence.test.ts`, `tests/e2e/editing.spec.ts` |
| Build, typecheck, testes unitários | [x] | 70 de 70; build e typecheck sem erros |
| Browser real e evidências | [x] | 38 de 38 em Chrome e Edge 159; `docs/evidence/` |
| Medições de desempenho | [x] | 60 fps; p95 de 16,7 ms (Chrome) e 16,8 ms (Edge), para alvo candidato de 16,7 ms |
| Retorno VFX-RET-CC-001 e commit local | [x] | `docs/handoffs/VFX-RET-CC-001.md` |
| **Homologação humana pelo Diretor** | [x] | Aprovada em 23/12/2026, comunicada no handoff VFX-HND-CC-002 |

Principais limitações: uma única máquina testada; tempo de GPU não medido; janela nativa de salvar depende de conferência manual (passo 10 do roteiro).

Adendo de 23/12/2026: testes de navegador passaram a rodar sem janelas por padrão, com 38 de 38 aprovados (Adendo 1 do VFX-RET-CC-001). Aplicação inalterada.

A V0.1B foi autorizada na mesma data e termina no VFX-STUDIO-CP-002.

## Histórico publicado

O histórico público foi recriado a partir dos commits homologados para retirar dados privados (e-mail do autor, links internos, caminho local e referências a outros projetos) antes da primeira publicação. Código, testes, exemplos, mensagens, datas e ordem são idênticos; só documentos mudaram. Os commits originais permanecem em backup local.

| Commit homologado | Commit publicado |
|---|---|
| `8813acc` | `b281a06` |
| `8effcf1` | `eda9d79` |
| `985cb98` | `7853163` |
| `5b74160` | `906b8d2` |
