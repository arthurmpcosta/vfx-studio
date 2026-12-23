# Exemplos

## Projetos editáveis

São os presets do editor no formato de **Salvar JSON** (schema v2). Abra-os com **Abrir…**.

| Arquivo | Mostra |
|---|---|
| `plasma.vfx.json` | Energia contínua, da V0.1A |
| `impacto.vfx.json` | Explosão curta em burst, da V0.1A |
| `reator-de-plasma.vfx.json` | Seis camadas, curvas de vida e rastros |
| `explosao-energetica.vfx.json` | Partículas com imagem animada, ondas e rastros |
| `faiscas-direcionais.vfx.json` | Cone com gravidade e rastros |
| `chama-arcana.vfx.json` | Sprite animado em pixel art, com um círculo rúnico achatado |

Um teste confere se continuam iguais aos presets; após alterar um preset, atualize-os com `npm test -- -u`.

## Arquivos da V0.1C

Gerados pelo próprio editor, na build de produção. Os que saem em ZIP foram extraídos, para que possam ser vistos aqui.

| Caminho em `v0.1c/` | Mostra |
|---|---|
| `chama-arcana.vfxproj` | [Pacote de projeto](../docs/formats/vfxproj.md), com as imagens dentro; abra com **Abrir…** |
| `reator-de-plasma.png` | Quadro único transparente. Só tem camadas aditivas: desenhe com mistura aditiva. |
| `impacto-frames/` | [Sequência](../docs/formats/frames.md) do primeiro segundo, a 12 quadros por segundo e escala 0,5× |
| `chama-arcana-spritesheet/` | [Spritesheet](../docs/formats/frames.md) do efeito inteiro, a 8 quadros por segundo e escala 0,5× |
| `chama-arcana-recipe/` | [Receita](../docs/formats/recipe.md) para outros programas, com as imagens originais |

Visualizadores que ignoram a transparência mostram cores chapadas no lugar do brilho; os arquivos estão corretos. `npm run evidence` refaz estes arquivos, e um teste confere se continuam coerentes com o código.

## Procedência das imagens

As três imagens embutidas nos presets (chama, círculo rúnico e fumaça) são originais do projeto. O script [`scripts/make-assets.mjs`](../scripts/make-assets.mjs) as desenha somente com fórmulas, sem fotografias, bancos de imagens, geradores de terceiros ou material de jogos. O uso nos seus efeitos é livre, sem crédito, inclusive em jogos comerciais. O repositório está sob a [licença MIT](../LICENSE).
