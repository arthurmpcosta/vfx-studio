# Guia de exportação

Como levar um efeito do VFX Studio para um jogo, um vídeo ou outra ferramenta. Clique em **Exportar…** na barra superior.

A exportação usa a mesma simulação e o mesmo desenho do preview. Ela não altera o projeto, o histórico nem o aviso de alterações não salvas.

## Qual formato escolher

| Você quer | Use | Recebe |
|---|---|---|
| Continuar editando depois, ou enviar o projeto a alguém | **Salvar** (`.vfxproj`), fora do diálogo de exportação | Projeto completo, com as imagens |
| Uma imagem parada | **Quadro atual** | Um PNG |
| Animação para vídeo ou para montar em outro programa | **Sequência** | ZIP com um PNG por quadro e um JSON |
| Animação para um jogo | **Spritesheet** | ZIP com uma ou mais folhas PNG e um JSON |
| Entregar o efeito a um programa que o reproduz, com revisão e fonte | **Publicação** | ZIP com o projeto editável, a receita, as imagens e um manifesto; o programa precisa saber usá-lo |
| Recriar as partículas em tempo real, por programação | **Receita** | ZIP com um JSON e as imagens originais; exige escrever um adaptador |

## Passo a passo

1. Para um quadro único, leve o cursor da timeline ao instante desejado. O instante 0 é sempre vazio.
2. Clique em **Exportar…** e escolha o tipo.
3. Ajuste tamanho, fundo e quadros por segundo. A prévia mostra os quadros que serão gravados.
4. Confira o resumo (quadros, dimensões, folhas e memória) e os avisos.
5. Clique em **Exportar**. Dá para cancelar no meio; nesse caso nada é gravado.

Se aparecer **Salvar arquivo…**, clique nele: o navegador pediu um novo clique para abrir a janela de salvar.

## Opções

- **Escala:** 1× usa o tamanho do canvas. Para pixel art, use escalas inteiras com **Pixels nítidos**. A ampliação parte do efeito já composto, como o zoom, e não cria detalhes novos.
- **Fundo:** transparente ou uma cor sólida.
- **Quadros por segundo:** de 1 a 120. De 12 a 30 costuma bastar em jogos e gera folhas menores.
- **Avançado:** nome dos arquivos, intervalo, colunas e linhas, espaço entre quadros e na borda, ordem e lado máximo da folha.

Se os quadros não couberem em uma folha, a exportação cria outras do mesmo tamanho. Para evitar isso, reduza a escala, os quadros por segundo ou o intervalo.

Se a engine suaviza as imagens, deixe 1 ou 2 px **Entre quadros**, para que um quadro não apareça na borda do outro.

## Usar o spritesheet

Importe o PNG com alfa comum (em inglês, *straight*, ou *not premultiplied*), corte pela lista `frames` do JSON e avance um quadro a cada `durationMs`. A âncora marca a origem do efeito e é igual em todos os quadros. Os campos estão em [`formats/frames.md`](formats/frames.md).

## Publicar para outro programa

**Publicação** é para um programa que já tem o leitor do VFX Studio; veja [Usar os efeitos em outro programa](interop.md).

Em **Versão do contrato**, deixe **Automática**. O editor usa a versão 1, que programas feitos para a V0.2A leem, sempre que ela representa o efeito inteiro. Grupos, keyframes, formas e material de rastro pedem a versão 2: confirme que o programa a conhece. Se você escolher a versão 1 para um efeito que não cabe nela, a janela lista o que impede e não exporta.

Depois da primeira publicação, o editor sugere o mesmo identificador e a revisão seguinte, só naquele navegador. Confira com o programa que vai usar: quem decide é ele. **Esquecer** apaga a sugestão.

1. Em **Identificador do efeito**, digite o nome que esse programa usa, só com letras minúsculas sem acento, dígitos e `-`. Ele continua o mesmo em todas as revisões, mesmo que o projeto mude de nome.
2. Em **Programa que vai usar**, identifique o programa, no mesmo formato.
3. Em **Revisão ativa lá**, informe a revisão em uso; `0` se for a primeira.
4. Em **Nova revisão**, use um número maior que **todos** os já publicados para esse efeito, inclusive os que foram abandonados.
5. Clique em **Exportar** e instale o ZIP com a ferramenta do programa. Exportar não altera nada nele.

O pacote leva uma cópia da fonte, mas não substitui **Salvar**. O efeito toca uma vez, mesmo com **Repetir** ligado no projeto.

## Mistura normal e aditiva

Camadas aditivas somam luz ao que está atrás. Um PNG não guarda essa instrução: cada pixel só tem cor e transparência, e quem desenha a imagem decide como misturar. Por isso o resultado depende do efeito e da engine.

| Camadas visíveis | Como desenhar o PNG | Resultado |
|---|---|---|
| Só normais | Mistura normal | Igual ao preview em qualquer fundo, salvo arredondamento |
| Só aditivas | Mistura **aditiva** | Igual ao preview em qualquer fundo |
| Normais e aditivas | Mistura normal | Próximo em fundos escuros; **visivelmente diferente em fundos claros** |

O JSON traz essa orientação em `blending`.

### O que foi medido

Cada imagem exportada foi desenhada por cálculo sobre um fundo escuro (`#07090c`) e um claro (`#d9dde2`), e comparada com o preview no mesmo instante. Os números são a maior diferença em um canal de cor, de 0 a 255, em um quadro por efeito. Chrome e Edge deram os mesmos valores.

| Efeito | Camadas | Mistura usada | Fundo escuro | Fundo claro |
|---|---|---|---|---|
| Plasma, Reator de plasma, Faíscas direcionais | aditivas | aditiva | 0 | 0 |
| Plasma | aditivas | normal | 11 | 214 |
| Reator de plasma | aditivas | normal | 12 | 186 |
| Faíscas direcionais | aditivas | normal | 12 | 226 |
| Efeito de teste | normais | normal | 2 | 3 |
| Impacto | as duas | normal | 11 | 126 |
| Explosão energética | as duas | normal | 12 | 188 |
| Chama arcana | as duas | normal | 12 | 143 |
| Efeito de teste | as duas | em duas partes (ver abaixo) | 2 | 2 |

As diferenças de 2 a 3 vêm do arredondamento de cores a 8 bits a cada partícula sobreposta.

| Mistura normal sobre fundo claro | Mistura aditiva sobre fundo claro |
|---|---|
| ![O efeito aditivo exportado escurece o fundo claro](evidence/v0.1c/chrome-exportar-aditivo-mistura-normal.png) | ![O mesmo efeito, desenhado com mistura aditiva, repete o preview](evidence/v0.1c/chrome-exportar-aditivo-mistura-aditiva.png) |

### Se o efeito combina as duas misturas

- Sobre cenas escuras, a mistura normal costuma bastar.
- Para fidelidade em qualquer cena, exporte em duas partes: oculte as camadas aditivas e exporte as normais; depois faça o inverso. Desenhe a parte normal com mistura normal e, por cima, a aditiva com mistura aditiva. Isso repete o preview, salvo arredondamento, quando todas as camadas aditivas ficam acima das normais; ocultar uma camada não altera as outras.
- Se a cena tem um fundo fixo de cor única, exporte com essa cor de fundo.
- A receita preserva a mistura de cada camada, para quem for recriar o efeito por programação.

Na prévia, troque **Ver sobre fundo** para **Claro** para enxergar o problema antes de exportar.

## Limitações

- **Repetição:** o efeito exportado começa vazio, como no preview, e a emenda entre o fim e o início só é imperceptível se o efeito terminar vazio. Para um trecho contínuo, exporte um intervalo a partir do momento em que ele já está formado; a emenda ainda pode aparecer.
- **Limites:** quadros de até 4096 px de lado, 3.600 quadros e 4 GB de pixels por exportação.
- **Visualizadores que ignoram a transparência** mostram discos ou blocos de cor chapada no lugar do brilho. O arquivo está correto: abra-o em um programa que mostre transparência.
- **Cores:** a mistura é feita nos valores sRGB. Uma engine em espaço linear mostrará brilhos diferentes.
- Não há exportação direta para engines, GIF ou vídeo.

## Direitos

Os efeitos que você cria são seus, inclusive a partir dos presets e das imagens deles, sem exigência de crédito. Imagens de terceiros que você importar mantêm as próprias licenças; autoria e licença preenchidas em **Recursos** seguem no JSON, em `credits` ou `images`.
