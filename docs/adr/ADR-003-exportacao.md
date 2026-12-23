# ADR-003 — Pacote de projeto e exportação na V0.1C

Estado: IMPLEMENTADO em 23/12/2026. Aceite formal depende da homologação do Diretor (VFX-STUDIO-CP-003).

A stack do ADR-001 não mudou e nenhuma dependência foi acrescentada. Os formatos estão em [`docs/formats/`](../formats/).

## Decisões

| Decisão | Motivo | Custo aceito |
|---|---|---|
| ZIP e PNG próprios, sobre a compressão nativa do navegador | Os limites valem durante a descompressão, e o PNG guarda a cor de pixels translúcidos com um só arredondamento; um canvas arredondaria duas vezes | Cerca de 330 linhas para manter, cobertas por testes e conferidas com extratores do Windows |
| O schema continua na versão 2 | O modelo não mudou; o JSON salvo segue abrindo na V0.1B | As opções de exportação não ficam no projeto e se perdem ao recarregar a página |
| Pacote com hash por arquivo e recusa de arquivos desconhecidos | Detecta dano e evita conteúdo oculto | Editar o pacote à mão exige recalcular o manifesto |
| Cena única (`EffectScene`) para preview e exportação | As duas não podem divergir | Nenhum relevante; 72 capturas de pixels ficaram idênticas após a mudança |
| Renderer próprio e temporário para exportar | Não toca no preview nem no projeto e é destruído no fim | Um segundo contexto WebGL enquanto o diálogo está aberto. Os dois dão pixels idênticos na máquina testada. |
| Thread principal, com pausas a cada 12 ms | A interface responde e permite cancelar, sem duplicar o renderer em um Worker | Um quadro muito grande ainda ocupa a página enquanto é lido da GPU |
| Só alfa comum, com `blending` nos metadados | É o que qualquer ferramenta abre | Efeitos que combinam mistura normal e aditiva não têm PNG exato; ver o [guia](../guia-exportacao.md) |
| O passo 0 não é exportado | É sempre vazio, e o preview em repetição também não o mostra | O primeiro quadro mostra o passo 1 |
| Folhas em grade regular, sem aparar nem girar | Âncora constante e leitura simples em qualquer engine | Folhas maiores que as de um empacotador com aparo |
| Receita separada do projeto | Pode evoluir para consumidores externos sem prender o schema do editor | Dois formatos para manter; um teste reconstrói os presets só com a receita |

## Alternativas descartadas

- **Bibliotecas de ZIP e PNG:** resolveriam o formato, mas não os limites nem o arredondamento, e seriam mais dependências para acompanhar.
- **PNG com alfa pré-multiplicado:** guardaria os dois tipos de mistura em uma imagem só, mas o arquivo pareceria errado na maioria dos programas e exigiria configuração especial na engine.
- **Exportar pelo renderer do preview:** disputaria a tela com a reprodução e com a edição.
- **Capturar a reprodução:** o resultado dependeria do desempenho da máquina.
