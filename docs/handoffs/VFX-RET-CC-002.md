# VFX-RET-CC-002 — retorno Claude Code → VFX

Data: 23/12/2026
Estado: **implementado; não homologado.** Aguarda avaliação do Diretor.
Referências: VFX-HND-CC-002, VFX-STUDIO-CP-002

## Resumo

A V0.1B transforma o editor em uma ferramenta de composição: camadas livres, imagens próprias, curvas, rastros, timeline e comparação A/B. Projetos da V0.1A abrem com imagem idêntica. Todos os testes passam no Chrome e no Edge, sem abrir janelas. Não há bloqueios.

Três pontos pedem atenção na homologação:

1. **Aparência:** a qualidade dos quatro presets novos é julgamento do Diretor.
2. **Medição da composição pesada:** 60 fps, com uma parada isolada de 1 s que atingiu o navegador inteiro (detalhes em Desempenho).
3. **Licença:** o repositório é público e segue sem licença. Sem ela, ninguém pode reutilizar o código.

## Git

| Item | Valor |
|---|---|
| Repositório | https://github.com/arthurmpcosta/vfx-studio |
| Baseline homologada | `7853163` e `906b8d2` no histórico publicado (originais `985cb98` e `5b74160`) |
| `main` | `ac71a20`: baseline, registro do CP-001 e README público |
| Branch da V0.1B | `feat/v0.1b-composition` |
| Commit final da implementação | `c80b5ec`. Este relatório está no commit seguinte. |
| Merge, PR, release, force push | Nenhum |

O histórico foi publicado como cópia limpa, sem e-mail pessoal, caminhos locais, links internos ou referências a outros projetos. A tabela de equivalência está no CP-001, e os commits originais permanecem em backup local. O nome completo do autor continua visível nos commits.

## Entrega

- **Camadas:** adicionar, renomear, duplicar, reordenar, ocultar e remover; posição, rotação, escala e mistura por camada.
- **Imagens:** importação de PNG guardado dentro do projeto, corte em frames por grade, sprites animados, partículas com imagem, âncora, pixels nítidos ou suavizados, autoria e licença por imagem.
- **Vida da partícula:** curvas de tamanho e opacidade e rampa de cor, com 2 a 8 pontos e três interpolações.
- **Rastros:** persistência, comprimento, opacidade, espessura, afinamento e dissipação, com limite de 4.000 partículas.
- **Timeline:** início e duração por arraste ou teclado, navegação pelo tempo, passos de 1 e 10 nos dois sentidos.
- **A/B:** referência fixada do estado atual ou aberta de um arquivo; mesmo instante, escala e fundo; opção de mesma seed.
- **Presets:** Reator de plasma, Explosão energética, Faíscas direcionais e Chama arcana, além de Plasma, Impacto e "Em branco".

### Mudanças de arquitetura e schema

O schema passou da versão 1 para a 2, com migração automática e testada ([schema v2](../model/schema-v2.md)). As decisões e seus custos estão no [ADR-002](../adr/ADR-002-composicao.md). Nenhuma dependência foi acrescentada.

A V0.1A não abre arquivos salvos pela V0.1B.

### Erro encontrado e corrigido

A build de produção não iniciava quando gerada em um terminal aberto como `c:\`, com letra minúscula: ela incluía duas cópias do React. O servidor de desenvolvimento não tinha o problema. Foi corrigido, e `npm run validate` agora também abre a build de produção.

## Testes

| Comando | Resultado |
|---|---|
| `npm test` | 150 de 150 |
| `npm run typecheck` e `npm run build` | Sem erros; aviso do tamanho do bundle (776 kB; 239 kB com gzip) |
| `npm run test:e2e` | 64 de 64: 32 cenários em cada navegador |
| `npm run test:build` | 2 de 2 |
| `npm run evidence` | 2 de 2 |
| `npm audit` | 0 vulnerabilidades |

Comparação com a V0.1A: em 8 pontos de 3 projetos, os pixels lidos da GPU no Chrome têm o mesmo hash nas duas versões.

**Navegadores (OP-BROWSER-01):** sem janelas por padrão, no máximo dois ao mesmo tempo, perfis temporários e porta própria. A única janela aberta foi a da medição, por cerca de 30 segundos. A metodologia está em [`docs/testing.md`](../testing.md).

### Desempenho

Uma rodada, só no Chrome, com a build de produção em janela visível, canvas 512×512, 3 s de aquecimento e 10 s de medição. Máquina da V0.1A: i5-12400, RTX 3060 Ti, monitor de 60 Hz.

| Medida | V0.1A, 1.000 partículas | V0.1B, 1.000 partículas | V0.1B, composição pesada |
|---|---|---|---|
| Intervalo entre quadros, p50 / p95 | 16,7 / 16,7 ms | 16,7 / 16,8 ms | 16,7 / 16,8 ms |
| Quadros acima de 20 ms | 0 | 0 | 1, de 1.000 ms |
| Simulação em CPU, p95 | 0,1 ms | 0,1 ms | 0,2 ms |
| Envio do desenho em CPU, p95 | 0,3 ms | 0,4 ms | 2,1 ms |
| Pior replay causado por uma edição | 265 ms | 377 ms | 169 ms (limite de 4.000 com rastro) |

Composição pesada: 1.000 partículas com rastro, 500 com imagem animada e 3 sprites.

- **Parada de 1 s:** um contador independente do editor parou igualmente (496 quadros nos dois), e o custo máximo do editor em um quadro foi de cerca de 3,5 ms. Isso indica pausa do navegador ou do sistema, sem causa confirmada. A média com ela é de 53,6 fps. A medição não foi repetida.
- **Pior replay:** ficou mais lento que na V0.1A. É o caso extremo, com 30 s e 10.000 partículas, e a causa não foi investigada.
- O tempo de GPU não foi medido.

## Capturas

Em [`docs/evidence/v0.1b/`](../evidence/v0.1b/): os quatro presets novos, a comparação A e B, o Reator de plasma no Edge e os dois arquivos de medição. As evidências da V0.1A foram mantidas.

## Homologação

Na branch `feat/v0.1b-composition`: `npm ci`, depois `npm run dev`, e abrir http://127.0.0.1:5176 no Chrome ou Edge.

| # | Ação | Resultado esperado |
|---|---|---|
| 1 | Abrir os quatro presets novos | Efeitos distintos e com boa aparência |
| 2 | Clicar em Em branco, depois em + Halo e em + Sprite… com um PNG seu | Três camadas; a imagem aparece no centro |
| 3 | Em Recursos, abrir a imagem e informar colunas e linhas | A folha é cortada e o sprite anima |
| 4 | Duplicar, mover, ocultar e remover camadas; desfazer tudo | Só a camada escolhida muda; o histórico volta passo a passo |
| 5 | Em Avançado, adicionar um ponto à curva de tamanho e uma cor à rampa | O efeito muda durante a reprodução |
| 6 | Em Rastro, ligar Desenhar rastro e ajustar Persistência | O rastro segue a partícula e se dissipa depois dela |
| 7 | Na timeline, arrastar uma barra, suas bordas e o cursor | O tempo da camada muda; o preview acompanha o cursor |
| 8 | Durante a reprodução, digitar em um campo sem confirmar | Foco, texto e rolagem não se alteram |
| 9 | Fixar atual como B, mudar algo e alternar com a tecla B | Mesmo instante e escala; B não muda; editar volta para A |
| 10 | Salvar, abrir outro preset e reabrir o arquivo | O projeto volta igual, com as imagens |
| 11 | Abrir um projeto salvo pela V0.1A | Mesmo efeito, com aviso de conversão |

## Limitações

- A/B mostra uma versão por vez, e a referência se perde ao recarregar a página.
- A animação vem de uma única folha PNG com grade regular.
- Camadas são reordenadas por botões; o preview não tem deslocamento.
- Com suavização, frames vizinhos podem vazar um no outro nas bordas.
- Um rastro ocupa a vaga da partícula até se dissipar, o que pode exigir limite maior.
- A janela nativa de salvar só pode ser conferida por uma pessoa.
- Uma única máquina testada, com GPU dedicada; sem Firefox, Safari ou GPU integrada.
- Interface só em português e com largura mínima de cerca de 960 px.

## Pendências para a V0.1C

Previstas no roadmap e **não iniciadas**: pacote `.vfxproj`, exportação de PNG e spritesheet com metadados e receita de efeito.

Decisões do Diretor: homologar ou apontar ajustes, autorizar o merge em `main` e escolher a licença.

**Isolamento:** nenhum outro projeto foi alterado. Sem assets de terceiros.

**Solicita-se a homologação humana do VFX-STUDIO-CP-002.**
