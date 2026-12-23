# VFX-STUDIO-CP-001 — Fundação funcional V0.1A

Estado em 23/12/2026: **EXECUTADO / AGUARDANDO HOMOLOGAÇÃO HUMANA.**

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
| **Homologação humana pelo Diretor** | [ ] | Pendente; não marcada pelo agente |

Principais limitações: uma única máquina testada; tempo de GPU não medido; janela nativa de salvar depende de conferência manual (passo 10 do roteiro).

Adendo de 23/12/2026: testes de navegador passaram a rodar sem janelas por padrão, com 38 de 38 aprovados (Adendo 1 do VFX-RET-CC-001). Aplicação inalterada.

V0.1B não foi iniciada.
