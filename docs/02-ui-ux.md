# VFX-UI-001 — wireframe e comportamento

Proposta conceitual, ainda não homologada. A ferramenta deverá ser desktop-first no MVP e usar texto PT-BR inicial com strings centralizadas para futura localização.

```text
+--------------------------------------------------------------------------+
| VFX STUDIO     Projeto    Editar    Exibir                   Exportar   |
+----------------+----------------------------------+----------------------+
| BIBLIOTECA     | PREVIEW                          | INSPECTOR            |
| Presets        | Fundo checkerboard / grelha      | Básico | Avançado    |
| Plasma         | Zoom / origem                    | Intensidade          |
| Impacto        |                                  | Cor                  |
| Recursos       |         EFEITO REAL               | Velocidade          |
|----------------|                                  | Vida útil            |
| CAMADAS        |                                  | Dispersão            |
| Visível/ordem  |                                  | Tamanho / Opacidade  |
| Seleção        | Play / Pause / Reset / Step       | Blend               |
+----------------+----------------------------------+----------------------+
| TIMELINE / TRANSPORTE — tempo, trilhas, cursor                            |
+--------------------------------------------------------------------------+
```

V0.1A: barra superior, presets, painel de camada, preview, inspector e controles temporais funcionais. Recursos importados, timeline com tracks completos e export final pertencem a B/C. Não criar botões que aleguem ação não implementada; esconder ou indicar explicitamente indisponível.

Fluxo rápido: preset → ajustes principais → reprodução → salvar JSON. Modo composição: camadas e parâmetros próprios. Modo avançado: opções reveladas progressivamente; não exigir grafo de nós.

Requisitos: sliders e campos numéricos sincronizados, foco e seleção preservados durante playback, scroll restrito ao painel, arraste agrupado em uma entrada de histórico, undo/redo e dirty claros, validação de campos, feedback de erro, teclado, contraste legível, nomes claros, zoom sem alterar resolução lógica, opção de movimento reduzido (pausa de autoplay/preview quando aplicável). Evitar depender só da cor. Painéis recolhíveis quando pertinente.

## Implementado na V0.1B

- **Barra lateral:** presets, camadas (adicionar, visibilidade, ordem, duplicar, remover) e recursos (importar, cortar em frames, filtro, autoria e licença).
- **Inspector progressivo:** Básico mostra valor inicial e final; com mais de dois pontos, um único controle escala a curva pelo pico. Avançado traz curvas, rampa, rastro, rotação, transformação e tempo em grupos recolhíveis.
- **Timeline** abaixo do transporte: uma faixa por camada, com arraste para mover e bordas para mudar início e duração. A linha fina depois da barra indica até quando partículas podem viver.
- **A/B** na barra do preview: B é uma referência fixa, somente leitura, só desta sessão. Editar volta sempre para A.
- **Teclado:** Espaço reproduz e pausa, B alterna A/B, setas no cursor da timeline avançam ou voltam passos (Shift: dez), setas em uma faixa a movem (Shift: mudam a duração).

## Implementado na V0.1C

- **Barra superior:** Abrir…, Salvar (`.vfxproj`), Salvar JSON e Exportar…. O restante do layout não mudou.
- **Exportar** é um diálogo com quatro tipos: quadro atual, sequência, spritesheet e receita. Escala, tamanho, fundo e quadros por segundo ficam à vista; nomes, intervalo e grade ficam em Avançado.
- **Prévia real** dos quadros que serão gravados, com seletor de quadro e de fundo. Efeitos só aditivos podem ser vistos com as duas misturas.
- **Antes de exportar:** resumo com quadros, dimensões, folhas e memória, e avisos sobre divisão em folhas, escala não inteira e mistura. Uma opção impossível explica o motivo e bloqueia o botão.
- **Durante:** progresso e cancelamento; nada é gravado se cancelar ou falhar. Resumo e botões ficam sempre visíveis.
- Abrir o diálogo pausa a reprodução; fechar a retoma. Exporta sempre A, nunca a referência B. As opções valem só para a sessão.

## Implementado na V0.2A

- **Barra lateral:** a seção Presets tem agora dois botões, `Biblioteca…` e `Em branco`, no lugar da lista. O restante do layout não mudou.
- **Biblioteca** é uma janela com pesquisa, filtro por categoria (Golpes, Elementos, Energia, Base) e cartões agrupados por família, com miniatura estática. A pesquisa ignora acentos e maiúsculas e cobre nome em português e inglês, família, categoria, descrição e tags.
- **Detalhes à direita:** preview animado do preset escolhido, com pausa e troca de fundo, descrição, duração, tamanho, efeito da mistura sobre fundos claros, como foi feito, camadas e tags clicáveis.
- **Um só preview animado por vez.** O preview do editor pausa com a janela aberta e volta depois. Com movimento reduzido no sistema, a janela mostra um quadro parado e o botão Reproduzir.
- **Abrir preset** (ou duplo clique) pede confirmação se houver alterações não salvas. Cancelar volta à biblioteca, com pesquisa e escolha preservadas.
- **Adicionar ao projeto** soma as camadas por cima das atuais, em um só Desfazer. Um aviso informa se a duração mudou ou se o preset é maior que o canvas. Uma recusa explica o motivo na própria janela.

## Implementado no P01.A

- **Exportar** ganhou um quinto tipo, **Publicação**. O restante do layout não mudou.
- **Campos:** identificador do efeito, programa que vai usar, revisão ativa lá e nova revisão. O identificador começa vazio, para ser uma escolha e não uma cópia do nome do projeto. **Exportar** só fica disponível com os quatro válidos.
- Mudar a revisão ativa sugere a seguinte, sem diminuir um número já digitado. Uma nota lembra que números de revisão não se repetem.
- A janela informa que o efeito toca uma vez, seja qual for o ajuste **Repetir** do projeto, e que publicar não substitui **Salvar**.
- A identidade vale para a sessão, como as demais opções de exportação.

## Implementado na V0.3

- **Camadas em árvore:** grupos recolhíveis, seleção múltipla com Ctrl+clique, Agrupar, Desagrupar, Mover para e bloqueio. Uma camada bloqueada mostra os ajustes, mas não aceita mudanças.
- **Formas:** botão `+ Forma`. O Básico traz tipo, medidas e preenchimento; a forma livre tem vértices arrastáveis e lista de coordenadas.
- **Aba Animação** no inspector: escolher a propriedade, animar, editar tempo, valor e curva de cada keyframe. As curvas têm nomes, como “Expansão em raiz quadrada”; a personalizada tem alças.
- **Keyframes na timeline**, só da camada selecionada: arrastar move, setas ajustam, Delete remove, Enter leva o cursor até ele. Cada arraste é um só Desfazer. Arrastar a barra de um grupo move as camadas dele.
- **Material do rastro** no Avançado, dentro do emissor. As opções aparecem ao escolher “Próprio”.
- **Revisão do movimento:** velocidade 1×, 0,5× e 0,25×; quadro anterior e próximo a 60, 30, 24 ou 12 por segundo; tempo exato em ms.
- **Lado a lado:** A e B no mesmo instante, com a mesma posição e zoom. O fundo “Escuro e claro” divide a tela para ver os dois juntos.
- **Preview:** zoom de até 16×, botão 100%, deslocamento por arraste ou setas, roda do mouse para o zoom.
- **Quadros…:** instantes representativos sobre os dois fundos, com B embaixo, se houver. Clicar leva o cursor até o quadro.
- **Exportar** receita e publicação mostra a versão do contrato e permite trocá-la. Se a versão 1 não serve, explica por quê. A última identidade publicada é sugerida e pode ser esquecida.
- Nada da revisão altera projeto, histórico, dirty ou exportação. Os avisos passaram a ficar acima dos controles de reprodução.
