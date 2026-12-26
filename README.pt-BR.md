# VFX Studio

**Simples para começar. Profundo para dominar.**
Democratizando a criação de efeitos visuais para jogos.

[English](README.md) · **Português (Brasil)**

![A biblioteca de presets, com o preview animado da Aura do despertar](docs/evidence/v0.2a/chrome-biblioteca.png)

O VFX Studio é um editor independente de partículas e efeitos visuais 2D. Roda localmente no navegador, sem conta nem servidor, e não depende de nenhuma engine.

> **Em desenvolvimento inicial.** O MVP (V0.1C) e a biblioteca inicial de presets (V0.2A) estão concluídos: já é possível partir de um preset, compor, animar, salvar e exportar efeitos como imagens PNG, sequências de quadros e spritesheets. Não há exportação direta para engines, e a interface está disponível somente em português.

## Por que existe

Criar efeitos visuais não deveria depender de orçamento, de uma engine específica ou de anos de formação. O VFX Studio é gratuito e de código aberto, e os efeitos que você cria com ele são seus.

Bons efeitos para jogos costumam exigir uma ferramenta presa a uma engine ou anos de prática. Queremos que uma pessoa iniciante consiga um efeito significativo em minutos, sem limitar o que um artista experiente pode construir. Os controles simples vêm primeiro, e os mais profundos ficam a um passo.

Foi pensado para:

- desenvolvedores solo e equipes pequenas, sem um artista de VFX dedicado;
- artistas de pixel art e 2D que querem dar movimento e energia ao próprio trabalho;
- estudantes e entusiastas aprendendo como efeitos são montados;
- artistas de VFX experientes que querem um rascunho leve, independente de engine.

## O que já funciona

- **Camadas:** até 128 por projeto. Adicione, renomeie, duplique, reordene, bloqueie, oculte e remova emissores de partículas, halos, sprites e formas, cada um com posição, rotação, escala, opacidade e mistura (normal ou aditiva).
- **Grupos:** reúna camadas e mova, gire, escale ou esmaeça todas juntas, em até quatro níveis.
- **Formas:** retângulo, elipse, círculo, polígono, estrela, anel, arco, segmento e forma livre, com preenchimento sólido ou em gradiente e contorno.
- **Keyframes:** anime posição, rotação, escala, opacidade e as medidas das formas, com curvas prontas ou desenhadas por você.
- **Suas imagens:** importe arquivos PNG, corte uma folha em frames e use como sprites ou como partículas, com pixels nítidos ou suavizados. As imagens ficam dentro do arquivo do projeto.
- **Mudança ao longo da vida:** curvas de tamanho e opacidade e rampas de cor com até oito pontos.
- **Rastros:** comprimento, persistência, opacidade, espessura, afinamento e dissipação. Podem ter material próprio: cor, mistura e até quatro faixas luminosas, sem depender da partícula.
- **Timeline:** arraste as camadas para mudar início e duração, navegue pelo tempo ou avance passo a passo. A mesma seed sempre dá o mesmo resultado.
- **Comparação A/B:** fixe uma versão, ou abra outro arquivo, e alterne entre as duas ou veja-as lado a lado, no mesmo instante.
- **Revisão do movimento:** câmera lenta, avanço por quadro, zoom de até 16×, fundo escuro e claro ao mesmo tempo e uma folha de instantes representativos.
- **Uma biblioteca de 30 presets originais**, com pesquisa, todos editáveis. Veja a [Starter Library](#starter-library) abaixo.
- **Projetos portáteis:** salve tudo, com as imagens, em um único arquivo `.vfxproj`, ou em JSON puro.
- **Exportação:** quadro atual, sequência de PNGs ou spritesheet, com transparência, de 1 a 120 quadros por segundo, e um JSON com posições, tempos e âncoras. Uma prévia real mostra o resultado sobre fundos escuros e claros.
- **Receitas de efeito:** uma descrição documentada em JSON, com camadas, curvas e seed, para quem programa e quer recriar as partículas em tempo real. Exige um adaptador que desenhe; nenhum está incluído. Programas em JavaScript podem [copiar o leitor e a simulação](docs/interop.md).
- **Publicações:** receita, projeto editável e imagens em um pacote com identidade, revisão e hashes, para um programa que reproduz o efeito.
- **Edição segura:** desfazer e refazer, aviso de alterações não salvas e recusa de arquivos inválidos sem afetar o projeto aberto. Projetos de versões anteriores continuam abrindo.

| Pixel art animada e seus frames | Rastros |
|---|---|
| ![Preset Chama arcana com a folha cortada em oito frames](docs/evidence/v0.1c/chrome-chama-arcana-frames.png) | ![Preset Faíscas direcionais com os ajustes de rastro](docs/evidence/v0.1c/chrome-faiscas-direcionais-rastro.png) |

| Curvas ao longo da vida da partícula | Comparação A/B |
|---|---|
| ![Preset Explosão energética com curvas de tamanho e opacidade](docs/evidence/v0.1c/chrome-explosao-energetica.png) | ![Preview mostrando a referência B fixada](docs/evidence/v0.1c/chrome-comparacao-b.png) |

| Exportação de spritesheet |
|---|
| ![Diálogo de exportação com prévia do quadro, ajustes da folha e estimativas de tamanho](docs/evidence/v0.1c/chrome-exportar-spritesheet.png) |

## Autoria avançada

Seis efeitos originais feitos com grupos, keyframes, formas e material de rastro. A [galeria](docs/galeria-v0.3.md) mostra todos, e os projetos estão em [`examples/v0.3/`](examples/v0.3/).

| Fragmento com rastro | Estrela de impacto | Impacto energético |
|---|---|---|
| ![Fragmento com rastro](docs/evidence/v0.3/animacoes/fragmento-com-rastro.webp) | ![Estrela de impacto](docs/evidence/v0.3/animacoes/estrela-de-impacto.webp) | ![Impacto energético](docs/evidence/v0.3/animacoes/impacto-energetico.webp) |

| Onda expansiva | Projétil energético | Disparo completo |
|---|---|---|
| ![Onda expansiva](docs/evidence/v0.3/animacoes/onda-expansiva.webp) | ![Projétil energético](docs/evidence/v0.3/animacoes/projetil-energetico.webp) | ![Disparo completo](docs/evidence/v0.3/animacoes/disparo-completo.webp) |

![Keyframes de uma forma no inspector e na timeline](docs/evidence/v0.3/chrome-animacao.png)

## Starter Library

São 24 presets em 12 famílias, somados aos seis do MVP. Cada família tem duas variações com comportamentos diferentes, e não o mesmo efeito em duas cores.

| Corte pesado | Impacto esmagador | Queda de raio | Estacas de gelo |
|---|---|---|---|
| ![Corte pesado](docs/evidence/v0.2a/animacoes/corte-pesado.webp) | ![Impacto esmagador](docs/evidence/v0.2a/animacoes/impacto-esmagador.webp) | ![Queda de raio](docs/evidence/v0.2a/animacoes/queda-de-raio.webp) | ![Estacas de gelo](docs/evidence/v0.2a/animacoes/estacas-de-gelo.webp) |

| Pilar infernal | Ciclone | Feixe supremo | Aura de poder |
|---|---|---|---|
| ![Pilar infernal](docs/evidence/v0.2a/animacoes/pilar-infernal.webp) | ![Ciclone](docs/evidence/v0.2a/animacoes/ciclone.webp) | ![Feixe supremo](docs/evidence/v0.2a/animacoes/feixe-supremo.webp) | ![Aura de poder](docs/evidence/v0.2a/animacoes/aura-de-poder.webp) |

| Categoria | Famílias |
|---|---|
| **Golpes** | Corte, pancada, faíscas, fragmentos |
| **Elementos** | Fogo, pilares, gelo, vento, eletricidade |
| **Energia** | Ondas energéticas, feixes, auras |
| **Base** | Os seis presets do MVP |

As animações foram exportadas pelo próprio editor. A [galeria completa](docs/galeria-v0.2a.md) mostra os 24 lado a lado.

- Pesquise pelo nome em português ou inglês, pelo tipo de efeito ou por palavra-chave.
- **Abrir preset** abre uma cópia independente. **Adicionar ao projeto** soma o preset ao efeito que já está aberto.
- Cada preset explica como foi feito e tem camadas com nomes claros, para você desmontar e aprender.
- As imagens são originais, desenhadas por fórmulas em [`scripts/library-drawings.mjs`](scripts/library-drawings.mjs).

## Instalar e executar

Requer [Node.js](https://nodejs.org) 22.12 ou superior e Chrome ou Edge com aceleração gráfica.

```sh
git clone https://github.com/arthurmpcosta/vfx-studio.git
cd vfx-studio
npm ci
npm run dev
```

Depois abra http://127.0.0.1:5176.

## Fluxo básico

1. Abra a **Biblioteca…**, escolha um preset e clique em **Abrir preset**, ou comece com **Em branco**.
2. Selecione uma camada para ver os ajustes dela à direita, ou adicione uma com **+ Emissor**, **+ Halo**, **+ Forma** ou **+ Sprite…** (escolha um PNG).
3. Em **Básico**, mude cor, velocidade, vida útil ou tamanho e veja o efeito mudar durante a reprodução.
4. Arraste as barras da timeline para decidir quando cada camada começa e termina.
5. Abra **Avançado** para curvas, rastros, rotação e transformações, e **Animação** para keyframes.
6. Guarde o estado atual com **Fixar atual como B**, continue editando e compare as duas versões.
7. Guarde o projeto editável com **Salvar** e reabra quando quiser com **Abrir…**.
8. Clique em **Exportar…**, escolha quadro atual, sequência, spritesheet, receita ou publicação, confira a prévia e exporte.

Espaço reproduz e pausa, B alterna A/B, Ctrl+Z desfaz, Ctrl+S salva.

Imagens com brilho aditivo pedem cuidado sobre fundos claros. O [guia de exportação](docs/guia-exportacao.md) explica como desenhá-las, com medições, e [`examples/`](examples/) traz um arquivo real de cada tipo.

## Como é construído

TypeScript, React, [PixiJS 8](https://pixijs.com) sobre WebGL e Vite. Os testes usam Vitest e Playwright.

```text
Editor (React) → comandos e histórico → projeto validado → simulação determinística (120 Hz)
                                                                   ↓ snapshots
                                                      cena PixiJS / WebGL → preview
                                                                          → PNG, sequência, spritesheet
```

O modelo do projeto e a simulação são TypeScript puro, sem depender de React, PixiJS ou do navegador. O renderer só desenha o que a simulação informa, e o preview e a exportação usam a mesma cena.

| Pasta | Conteúdo |
|---|---|
| `src/model` | Formato do projeto, limites e validação |
| `src/core` | Simulação determinística |
| `src/interop` | Contrato com outros programas: leitor de receita, manifesto e conformidade |
| `src/presets` | Presets originais |
| `src/persistence` | Pacotes de projeto, JSON e acesso a arquivos |
| `src/renderer` | Desenho com PixiJS / WebGL |
| `src/export` | Quadros, folhas, metadados, receitas, publicações e codificação de PNG |
| `src/editor` | Comandos, histórico, reprodução e interface |

Os documentos detalhados estão em [`docs/`](docs/), inclusive os [formatos de arquivo](docs/formats/).

## Roadmap

| Versão | Objetivo | Estado |
|---|---|---|
| V0.1A | Simulação determinística, preview WebGL, presets editáveis, projetos JSON | Concluída |
| V0.1B | Composição por camadas, sprites, curvas, rastros, timeline, comparação A/B | Concluída |
| V0.1C | Pacotes de projeto, exportação de PNG e spritesheet, receitas de efeito | Concluída |
| V0.2A | Starter Library: 24 presets, pesquisa e galeria | Concluída |
| P01.A | Contrato para outros programas reproduzirem os efeitos | Em homologação |
| V0.3 | Autoria avançada: grupos, keyframes, formas, material de rastro e contrato v2 | Em homologação |
| Futuro | Máscaras, subemissores, shaders, adaptadores para engines | Em estudo |

## Limitações atuais

- Não há exportação direta para engines, GIF ou vídeo. Os spritesheets não foram testados dentro de engines específicas.
- Um PNG não representa por completo efeitos que combinam camadas normais e aditivas: sobre fundos claros, eles ficam diferentes do preview.
- Efeitos contínuos começam vazios, e a repetição do material exportado pode mostrar a emenda.
- Exportações ampliadas aumentam a imagem pronta, sem criar detalhes.
- Projetos salvos pela V0.3 não abrem em versões anteriores. Os antigos abrem na V0.3.
- Grupos multiplicam a opacidade das camadas, sem achatá-las: em um grupo meio transparente, uma camada aparece através da outra.
- Cores, gradientes e vértices não são animados, e formas e grupos não deixam rastro.
- Uma animação vem de uma única folha PNG com grade regular. Arquivos separados não são reunidos em sequência.
- A referência B da comparação se perde ao recarregar a página.
- As camadas são reordenadas por botões, sem arrastar.
- Com suavização, frames vizinhos podem vazar um no outro nas bordas.
- Testado apenas no Windows, em Chrome e Edge, em uma máquina com GPU dedicada. Firefox, Safari e GPUs integradas não foram testados.
- A maioria dos presets brilha com mistura aditiva e perde contraste sobre fundos claros.
- A interface exige uma janela de pelo menos 960 px de largura.

## Contribuir

Relatos de erros, ideias e opiniões de artistas são bem-vindos em [Issues](https://github.com/arthurmpcosta/vfx-studio/issues), em português ou inglês. Abra uma issue antes de escrever código: o projeto avança em etapas pequenas e avaliadas.

As contribuições são aceitas sob a licença MIT, e tudo o que você enviar deve ser criação sua. Os detalhes estão em [CONTRIBUTING.md](CONTRIBUTING.md#português).

## Licença

O software é distribuído sob a [licença MIT](LICENSE).

**Os efeitos que você cria são seus.** O projeto não reivindica direitos sobre o que você cria ou exporta e não pede crédito, mesmo quando você parte dos presets incluídos e das imagens deles.

Material de terceiros mantém a própria licença: imagens importadas continuam sujeitas aos termos de quem as criou, e os pacotes usados pelo editor estão em [THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt).
