# ADR-002 — Composição, recursos e tempo na V0.1B

Estado: IMPLEMENTADO em 23/12/2026. Aceite formal depende da homologação do Diretor (VFX-STUDIO-CP-002).

A stack do ADR-001 não mudou e nenhuma dependência foi acrescentada.

## Decisões

| Decisão | Motivo | Custo aceito |
|---|---|---|
| PNG original em base64 dentro do JSON | Projeto autossuficiente em um só arquivo, sem depender de caminhos locais | Arquivo cerca de um terço maior que as imagens; o pacote `.vfxproj` fica para a V0.1C |
| Frames como lista explícita de retângulos; a grade só ajuda a preenchê-la | O formato aceita atlas irregulares sem mudar | A interface ainda só edita grades regulares |
| Rastro calculado para trás a partir do estado atual | Exato após seek, sem histórico e com memória fixa | Só vale para aceleração constante. Turbulência ou colisão exigirão guardar posições. |
| Rastro como malha própria com cor e opacidade por vértice | Uma chamada de desenho por camada | Um pequeno shader interno; não é um recurso de shaders para o usuário |
| Fluxos aleatórios separados para rotação e frame | Projetos da V0.1A dão o mesmo resultado | Nenhum relevante |
| Referência B só na sessão, sem seed própria por padrão | Compara ajustes sem misturar com sorteio; B nunca é editada | B se perde ao recarregar a página |
| Cursor da timeline movido fora do React | A reprodução não renderiza a interface a cada quadro | Um pequeno trecho imperativo |
| Decodificar imagens antes de abrir | Falha antes de tocar no projeto aberto | Abertura passa a ser assíncrona |

## Alternativas descartadas

- **Guardar caminhos ou URLs das imagens:** o projeto deixaria de abrir em outro computador.
- **Histórico de posições para o rastro:** exigiria refazer a simulação de outra forma a cada seek e memória proporcional à persistência.
- **Comparação lado a lado:** dobraria a carga da GPU e reduziria a área de cada prévia. A alternância no mesmo instante mostra diferenças pequenas com mais clareza.

## Build no Windows

Terminais do Windows podem abrir a pasta como `c:\`, com letra minúscula. O Vite então incluía duas cópias do React e a build de produção não iniciava. A raiz agora é normalizada em `vite.config.ts`, e `npm run test:build` abre a build de verdade.
