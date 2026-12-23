# Exemplos

São os presets do editor no formato salvo por ele (schema v2). Abra-os com **Abrir JSON…**.

| Arquivo | Mostra |
|---|---|
| `plasma.vfx.json` | Energia contínua, da V0.1A |
| `impacto.vfx.json` | Explosão curta em burst, da V0.1A |
| `reator-de-plasma.vfx.json` | Seis camadas, curvas de vida e rastros |
| `explosao-energetica.vfx.json` | Partículas com imagem animada, ondas e rastros |
| `faiscas-direcionais.vfx.json` | Cone com gravidade e rastros |
| `chama-arcana.vfx.json` | Sprite animado em pixel art, com um círculo rúnico achatado |

Um teste confere se continuam iguais aos presets; após alterar um preset, atualize-os com `npm test -- -u`.

## Procedência das imagens

As três imagens embutidas nos presets (chama, círculo rúnico e fumaça) são originais do projeto. O script [`scripts/make-assets.mjs`](../scripts/make-assets.mjs) as desenha somente com fórmulas, sem fotografias, bancos de imagens, geradores de terceiros ou material de jogos. Elas seguem a mesma situação de licença do repositório: nenhuma licença foi definida ainda.
