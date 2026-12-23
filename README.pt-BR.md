# VFX Studio

**Simples para começar. Profundo para dominar.**
Democratizando a criação de efeitos visuais para jogos.

[English](README.md) · **Português (Brasil)**

![VFX Studio reproduzindo o preset Plasma](docs/evidence/chrome-plasma.png)

O VFX Studio é um editor independente de partículas e efeitos visuais 2D. Roda localmente no navegador, sem conta nem servidor, e não depende de nenhuma engine.

> **Em desenvolvimento inicial (V0.1A).** A fundação funciona e foi avaliada. O editor ainda não exporta imagens nem spritesheets, e a interface está disponível somente em português.

## Por que existe

Bons efeitos para jogos costumam exigir uma ferramenta presa a uma engine ou anos de prática. Queremos que uma pessoa iniciante consiga um efeito significativo em minutos, sem limitar o que um artista experiente pode construir. Os controles simples vêm primeiro, e os mais profundos ficam a um passo.

Foi pensado para:

- desenvolvedores solo e equipes pequenas, sem um artista de VFX dedicado;
- artistas de pixel art e 2D que querem dar movimento e energia ao próprio trabalho;
- estudantes e entusiastas aprendendo como efeitos são montados;
- artistas de VFX experientes que querem um rascunho leve, independente de engine.

## O que já funciona

- Dois presets originais, Plasma e Impacto, com todas as camadas editáveis.
- Emissores de partículas (contínuos ou em burst), seis formas procedurais e halos luminosos.
- Mistura normal e aditiva.
- Reproduzir, pausar, reiniciar e avançar passo a passo. A mesma seed sempre dá o mesmo resultado.
- Ajustes em Básico, Avançado e Projeto, com desfazer, refazer e aviso de alterações não salvas.
- Salvar e abrir projetos em JSON. Arquivos inválidos são recusados sem afetar o projeto aberto.
- Zoom do preview de 25% a 800%, com pixels nítidos ou suavizados.

| Preset Impacto | Zoom de 300%, pixels nítidos |
|---|---|
| ![Preset Impacto](docs/evidence/chrome-impacto-117ms.png) | ![Plasma com zoom de 300%](docs/evidence/chrome-plasma-zoom-300-nearest.png) |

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

1. Escolha um preset à esquerda.
2. Selecione uma camada para ver os ajustes dela à direita.
3. Mude cor, velocidade, vida útil ou tamanho e veja o efeito mudar durante a reprodução.
4. Abra **Avançado** para direção, aceleração e variações.
5. Salve com **Salvar JSON** e reabra quando quiser com **Abrir JSON…**.

Espaço reproduz e pausa, Ctrl+Z desfaz, Ctrl+S salva.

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
| V0.1B | Composição por camadas, sprites, curvas, rastros, timeline, comparação A/B | Em desenvolvimento |
| V0.1C | Pacotes de projeto, exportação de PNG e spritesheet, receitas de efeito | Planejada |
| V0.2+ | Keyframes gerais, máscaras, subemissores, shaders, adaptadores para engines | Em estudo |

## Limitações atuais

- As camadas podem ser editadas, mas não adicionadas, removidas, duplicadas, reordenadas ou ocultadas.
- Sem importação de imagens, curvas, navegação pela timeline ou exportação de imagens.
- Testado apenas no Windows, em Chrome e Edge, em uma máquina com GPU dedicada. Firefox, Safari e GPUs integradas não foram testados.
- A interface exige uma janela de pelo menos 960 px de largura.

## Contribuir

Relatos de erros, ideias e opiniões de artistas são bem-vindos em [Issues](https://github.com/arthurmpcosta/vfx-studio/issues), em português ou inglês. Abra uma issue antes de escrever código: o projeto avança em etapas pequenas e avaliadas, e ainda não há licença (veja abaixo).

Antes de propor uma mudança, execute `npm run validate`. Os testes de navegador rodam sem abrir janelas, com perfis temporários. Nunca inclua recursos retirados de jogos comerciais.

## Licença

**Ainda não há licença definida.** O código é público para leitura, mas, até a publicação de uma licença, não há permissão para reutilizar, modificar ou redistribuir. Os pacotes de terceiros mantêm as próprias licenças.
