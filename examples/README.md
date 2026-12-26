# Exemplos

## Autoria avançada (V0.3)

Seis efeitos originais, no formato de **Salvar JSON** (schema v3). Abra-os com **Abrir…**. A [galeria](../docs/galeria-v0.3.md) mostra todos em movimento. Versões anteriores do Studio não os abrem.

| Arquivo em `v0.3/` | Mostra |
|---|---|
| `fragmento-com-rastro.vfx.json` | Fragmentos opacos com rastro de luz independente |
| `estrela-de-impacto.vfx.json` | Formas com raio, rotação e opacidade animados |
| `onda-expansiva.vfx.json` | Anéis em raiz quadrada, achatados por um grupo |
| `impacto-energetico.vfx.json` | Estilhaços facetados e luz em grupos com pontos de composição |
| `projetil-energetico.vfx.json` | Corpo de projétil em formas livres, em ciclo sem emenda |
| `disparo-completo.vfx.json` | Carga, disparo, voo e impacto, um grupo por etapa |

São gerados de [`tests/fixtures/advanced.ts`](../tests/fixtures/advanced.ts) por `npm run examples`; um teste confere que continuam iguais. Não usam nenhuma imagem.

## Projetos editáveis

São os seis presets do MVP, categoria Base da biblioteca, no formato de **Salvar JSON** (schema v2). Abra-os com **Abrir…**.

| Arquivo | Mostra |
|---|---|
| `plasma.vfx.json` | Energia contínua, da V0.1A |
| `impacto.vfx.json` | Explosão curta em burst, da V0.1A |
| `reator-de-plasma.vfx.json` | Seis camadas, curvas de vida e rastros |
| `explosao-energetica.vfx.json` | Partículas com imagem animada, ondas e rastros |
| `faiscas-direcionais.vfx.json` | Cone com gravidade e rastros |
| `chama-arcana.vfx.json` | Sprite animado em pixel art, com um círculo rúnico achatado |

Um teste confere se continuam iguais aos presets; após alterar um preset, atualize-os com `npm test -- -u`. Os 24 presets da Starter Library não têm cópia aqui: abra-os pela **Biblioteca…**.

## Arquivos da V0.2A

Amostras da Starter Library, gravadas pelo editor na build de produção. Os ZIPs foram extraídos.

| Caminho em `v0.2a/` | Mostra |
|---|---|
| `impacto-esmagador.vfxproj` | Pacote de projeto com nove camadas e as imagens dentro |
| `estacas-de-gelo-spritesheet/` | Spritesheet a 10 quadros por segundo e escala 0,5×. Combina as duas misturas: fica próximo do preview, não idêntico. |
| `onda-de-energia-frames/` | Sequência a 12 quadros por segundo e escala 0,5×. Só tem camadas aditivas: desenhe com mistura aditiva. |
| `vortice-de-vento.png` | Quadro único. Só tem mistura normal: serve para qualquer fundo. |

`npm run evidence` refaz estes arquivos.

## Arquivos da V0.1C

Gerados pelo próprio editor, na build de produção. Os que saem em ZIP foram extraídos, para que possam ser vistos aqui.

| Caminho em `v0.1c/` | Mostra |
|---|---|
| `chama-arcana.vfxproj` | [Pacote de projeto](../docs/formats/vfxproj.md), com as imagens dentro; abra com **Abrir…** |
| `reator-de-plasma.png` | Quadro único transparente. Só tem camadas aditivas: desenhe com mistura aditiva. |
| `impacto-frames/` | [Sequência](../docs/formats/frames.md) do primeiro segundo, a 12 quadros por segundo e escala 0,5× |
| `chama-arcana-spritesheet/` | [Spritesheet](../docs/formats/frames.md) do efeito inteiro, a 8 quadros por segundo e escala 0,5× |
| `chama-arcana-recipe/` | [Receita](../docs/formats/recipe.md) para outros programas, com as imagens originais |

Visualizadores que ignoram a transparência mostram cores chapadas no lugar do brilho; os arquivos estão corretos. Estes arquivos não são mais refeitos: um teste confere que continuam válidos com o código atual.

## Procedência das imagens

As imagens embutidas nos presets são originais do projeto: três no MVP (chama, círculo rúnico e fumaça) e 18 na Starter Library. O script [`scripts/make-assets.mjs`](../scripts/make-assets.mjs), com os desenhos de [`library-drawings.mjs`](../scripts/library-drawings.mjs), as gera somente com fórmulas, sem fotografias, bancos de imagens, geradores de terceiros ou material de jogos. O uso nos seus efeitos é livre, sem crédito, inclusive em jogos comerciais. O repositório está sob a [licença MIT](../LICENSE).
