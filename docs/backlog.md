# Backlog

Itens registrados para o futuro. **Nada aqui está implementado, prometido ou autorizado.** Cada item exige decisão própria antes de começar.

## VFX-STUDIO-PERF-001 — Edição em projetos extremos

**Estado:** registrado; causa não confirmada.

| Evidência | Valor |
|---|---|
| Pior espera após uma edição, com 30 s e 10.000 partículas, na V0.1A | até 270 ms |
| O mesmo caso, na V0.1B | até 380 ms |
| Composição pesada, na V0.1B | uma parada isolada de cerca de 1 s em 10 s de medição |

- Ao editar, o editor refaz a simulação do início até o instante atual. A espera cresce com a duração e o número de partículas. Por que a V0.1B ficou mais lenta não foi investigado.
- Na parada de 1 s, um contador independente do editor também parou. Isso sugere uma pausa do navegador ou do sistema, sem confirmação.
- A V0.1C não mediu nem otimizou estes casos.

**Antes de otimizar:** repetir a medição com `npm run measure` e identificar a causa.

## VFX-INTEROP-001 — Uso dos efeitos em engines

**Estado:** pesquisa futura. O interesse principal é a Unity.

| Opção | O que seria | Base existente |
|---|---|---|
| A | Spritesheets e flipbooks universais | As folhas e o JSON da V0.1C; falta validar em cada engine |
| B | Adaptador para o Unity Particle System | [Receita](formats/recipe.md) |
| C | Adaptador para o Unity Visual Effect Graph | Receita |
| D | Adaptadores para Godot e Phaser | Receita e metadados |
| E | Runtime ou SDK independente | Receita e as regras de simulação documentadas |

**Perguntas em aberto:** que parte de cada efeito a engine consegue reproduzir; se vale igualar a aparência ou o resultado exato; como tratar rastros e mistura por camada; quem mantém cada adaptador.

**Condição:** o núcleo do VFX Studio não recebe dependências de engines. Adaptadores consomem os formatos exportados.
