# VFX Studio

**Simples para começar. Profundo para dominar.**
Democratizando a criação de efeitos visuais para jogos.

[English](README.md) · **Português (Brasil)**

![VFX Studio com o preset Reator de plasma, de seis camadas](docs/evidence/v0.1b/chrome-reator-de-plasma.png)

O VFX Studio é um editor independente de partículas e efeitos visuais 2D. Roda localmente no navegador, sem conta nem servidor, e não depende de nenhuma engine.

> **Em desenvolvimento inicial (V0.1B, em avaliação).** Já é possível compor, animar, salvar e reabrir efeitos. O editor ainda não exporta imagens nem spritesheets, e a interface está disponível somente em português.

## Por que existe

Bons efeitos para jogos costumam exigir uma ferramenta presa a uma engine ou anos de prática. Queremos que uma pessoa iniciante consiga um efeito significativo em minutos, sem limitar o que um artista experiente pode construir. Os controles simples vêm primeiro, e os mais profundos ficam a um passo.

Foi pensado para:

- desenvolvedores solo e equipes pequenas, sem um artista de VFX dedicado;
- artistas de pixel art e 2D que querem dar movimento e energia ao próprio trabalho;
- estudantes e entusiastas aprendendo como efeitos são montados;
- artistas de VFX experientes que querem um rascunho leve, independente de engine.

## O que já funciona

- **Camadas:** até 16 por projeto. Adicione, renomeie, duplique, reordene, oculte e remova emissores de partículas, halos e sprites, cada um com posição, rotação, escala e mistura (normal ou aditiva).
- **Suas imagens:** importe arquivos PNG, corte uma folha em frames e use como sprites ou como partículas, com pixels nítidos ou suavizados. As imagens ficam dentro do arquivo do projeto.
- **Mudança ao longo da vida:** curvas de tamanho e opacidade e rampas de cor com até oito pontos.
- **Rastros:** comprimento, persistência, opacidade, espessura, afinamento e dissipação.
- **Timeline:** arraste as camadas para mudar início e duração, navegue pelo tempo ou avance passo a passo. A mesma seed sempre dá o mesmo resultado.
- **Comparação A/B:** fixe uma versão, ou abra outro arquivo, e alterne entre as duas no mesmo instante.
- **Seis presets originais**, totalmente editáveis, e a opção de começar em branco.
- **Edição segura:** desfazer e refazer, aviso de alterações não salvas e recusa de arquivos inválidos sem afetar o projeto aberto. Projetos da V0.1A continuam abrindo.

| Pixel art animada e seus frames | Rastros |
|---|---|
| ![Preset Chama arcana com a folha cortada em oito frames](docs/evidence/v0.1b/chrome-chama-arcana-frames.png) | ![Preset Faíscas direcionais com os ajustes de rastro](docs/evidence/v0.1b/chrome-faiscas-direcionais-rastro.png) |

| Curvas ao longo da vida da partícula | Comparação A/B |
|---|---|
| ![Preset Explosão energética com curvas de tamanho e opacidade](docs/evidence/v0.1b/chrome-explosao-energetica.png) | ![Preview mostrando a referência B fixada](docs/evidence/v0.1b/chrome-comparacao-b.png) |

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

1. Escolha um preset à esquerda ou comece com **Em branco**.
2. Selecione uma camada para ver os ajustes dela à direita, ou adicione uma com **+ Emissor**, **+ Halo** ou **+ Sprite…** (escolha um PNG).
3. Em **Básico**, mude cor, velocidade, vida útil ou tamanho e veja o efeito mudar durante a reprodução.
4. Arraste as barras da timeline para decidir quando cada camada começa e termina.
5. Abra **Avançado** para curvas, rastros, rotação e transformações.
6. Guarde o estado atual com **Fixar atual como B**, continue editando e compare as duas versões.
7. Salve com **Salvar JSON** e reabra quando quiser com **Abrir JSON…**.

Espaço reproduz e pausa, B alterna A/B, Ctrl+Z desfaz, Ctrl+S salva.

## Como é construído

TypeScript, React, [PixiJS 8](https://pixijs.com) sobre WebGL e Vite. Os testes usam Vitest e Playwright.

```text
Editor (React) → comandos e histórico → projeto validado → simulação determinística (120 Hz)
                                                                   ↓ snapshots
                                                          preview PixiJS / WebGL
```

O modelo do projeto e a simulação são TypeScript puro, sem depender de React, PixiJS ou do navegador. O renderer só desenha o que a simulação informa.

| Pasta | Conteúdo |
|---|---|
| `src/model` | Formato do projeto, limites e validação |
| `src/core` | Simulação determinística |
| `src/presets` | Presets originais |
| `src/persistence` | JSON e acesso a arquivos |
| `src/renderer` | Desenho com PixiJS / WebGL |
| `src/editor` | Comandos, histórico, reprodução e interface |

Os documentos detalhados estão em [`docs/`](docs/).

## Roadmap

| Versão | Objetivo | Estado |
|---|---|---|
| V0.1A | Simulação determinística, preview WebGL, presets editáveis, projetos JSON | Concluída |
| V0.1B | Composição por camadas, sprites, curvas, rastros, timeline, comparação A/B | Implementada, em avaliação |
| V0.1C | Pacotes de projeto, exportação de PNG e spritesheet, receitas de efeito | Planejada |
| V0.2+ | Keyframes gerais, máscaras, subemissores, shaders, adaptadores para engines | Em estudo |

## Limitações atuais

- Ainda não há exportação de imagem, spritesheet ou para engines: os efeitos só podem ser salvos como projetos editáveis.
- Uma animação vem de uma única folha PNG com grade regular. Arquivos separados não são reunidos em sequência.
- A comparação A/B mostra uma versão por vez, não lado a lado, e a referência se perde ao recarregar a página.
- As camadas são reordenadas por botões, e o preview não tem deslocamento.
- Com suavização, frames vizinhos podem vazar um no outro nas bordas.
- Testado apenas no Windows, em Chrome e Edge, em uma máquina com GPU dedicada. Firefox, Safari e GPUs integradas não foram testados.
- A interface exige uma janela de pelo menos 960 px de largura.

## Contribuir

Relatos de erros, ideias e opiniões de artistas são bem-vindos em [Issues](https://github.com/arthurmpcosta/vfx-studio/issues), em português ou inglês. Abra uma issue antes de escrever código: o projeto avança em etapas pequenas e avaliadas, e ainda não há licença (veja abaixo).

Antes de propor uma mudança, execute `npm run validate`. Os testes de navegador rodam sem abrir janelas, com perfis temporários. Nunca inclua recursos retirados de jogos comerciais.

## Licença

**Ainda não há licença definida.** O código é público para leitura, mas, até a publicação de uma licença, não há permissão para reutilizar, modificar ou redistribuir. Os pacotes de terceiros mantêm as próprias licenças.
