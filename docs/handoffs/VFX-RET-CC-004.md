# VFX-RET-CC-004 — retorno Claude Code → VFX

Data: 23/12/2026
Estado: **implementado; não homologado.** Aguarda avaliação do Diretor.
Referências: VFX-HND-CC-004, VFX-STUDIO-CP-004

## Resumo

A Starter Library está pronta: 24 presets novos e originais, em 12 famílias com duas variações, dentro de uma biblioteca com pesquisa. Cada preset abre como um projeto comum, com camadas editáveis. Também é possível adicionar um preset ao efeito que já está aberto. Todos os testes passam no Chrome e no Edge. Não há bloqueios.

Três pontos pedem atenção na homologação:

1. **A qualidade artística não foi validada.** Os testes provam que cada efeito abre, desenha, termina e cabe no canvas. Se ele é bonito e legível, só a sua avaliação diz.
2. **Fundos claros enfraquecem quase todos os efeitos.** 21 dos 24 usam mistura aditiva. A biblioteca avisa em cada um, e a galeria mostra o resultado.
3. **Nada foi testado dentro de uma engine**, como na V0.1C.

## Git

| Item | Valor |
|---|---|
| Repositório | https://github.com/arthurmpcosta/vfx-studio |
| Base homologada (V0.1C) | CP-003 aprovado, 15 de 15 critérios; registrado em `ed97a49` |
| Merge anterior | `c4c5f03` em `main`, com `--no-ff`, publicado; conteúdo idêntico ao da branch validada |
| Branch da V0.2A | `feat/v0.2a-starter-library`, criada a partir de `main` |
| Commit final da implementação | `bd925d3`. Este relatório está nos commits seguintes. |
| Merge da V0.2A, PR, release, force push | Nenhum |

O `CONTRIBUTING.md`, em inglês e português, registra que contribuições são aceitas sob a licença MIT.

## Catálogo

As animações estão na [galeria](../galeria-v0.2a.md), com as variações lado a lado.

| Família | Variação 1 | Variação 2 | O que muda |
|---|---|---|---|
| Corte | Corte rápido · Quick Slash | Corte pesado · Heavy Slash | Arco fino e veloz; lâmina larga com aviso, pedras e poeira |
| Pancada | Impacto leve · Light Impact | Impacto esmagador · Crushing Impact | Estrela no ar; chão rachado, onda e poeira |
| Faíscas | Faíscas de metal · Metal Sparks | Ricochete · Ricochet Sparks | Leque que cai; trajetória com duas batidas |
| Fragmentos | Pedra estilhaçada · Stone Shatter | Energia estilhaçada · Energy Shatter | Peso e queda; cristais que se dissolvem no ar |
| Fogo | Bola de fogo · Fireball | Bola de fogo explosiva · Explosive Fireball | Projétil contínuo; voo, detonação e fumaça |
| Pilares | Pilar de chamas · Flame Pillar | Pilar infernal · Inferno Pillar | Coluna fina; erupção larga com aviso no chão |
| Gelo | Estacas de gelo · Ice Shards | Explosão gélida · Frost Burst | Estacas em sequência no chão; estouro radial |
| Vento | Vórtice de vento · Wind Vortex | Ciclone · Cyclone | Redemoinho raso para dentro; funil alto com pedras |
| Eletricidade | Queda de raio · Lightning Strike | Explosão trovejante · Thunder Burst | Raio vertical; carga e descarga radial |
| Ondas energéticas | Onda de energia · Energy Wave | Onda de energia carregada · Charged Energy Wave | Disparo imediato; carga, travessia e choque |
| Feixes | Feixe de energia · Energy Beam | Feixe supremo · Ultimate Beam | Feixe limpo; carga longa, três camadas, anéis e explosão |
| Auras | Aura de poder · Power Aura | Aura do despertar · Awakening Aura | Chama contínua; explosão, pilar e aura com pedras |

- **Nome alterado:** "Directional Sparks" virou **Ricochete · Ricochet Sparks**, porque já existia o preset "Faíscas direcionais".
- Os seis presets do MVP continuam iguais e ficam na categoria Base. A biblioteca mostra 30 no total.
- Todos os novos são leves: o maior limite somado é de 441 partículas, para um máximo de 10.000 no editor.

## Recursos originais

- **18 imagens** desenhadas por fórmulas em [`scripts/library-drawings.mjs`](../../scripts/library-drawings.mjs): arcos de corte, estrela, raios, rachadura, pedras, cristais, estacas, floco, chamas, fumaça, coluna, raio, arcos elétricos, feixe, onda, aura e redemoinho. São feitas para receber a cor da camada.
- Nenhuma imagem, marca ou efeito de terceiros foi copiado. Uma leitura breve de artigos públicos serviu só para princípios gerais, como antecipação, impacto e dissipação.
- Exemplos reais em [`examples/v0.2a/`](../../examples/v0.2a/): um projeto, um spritesheet, uma sequência e um PNG.

## Interface

- **Biblioteca:** janela aberta pelo botão `Biblioteca…`, com pesquisa em português e inglês, filtro por categoria, miniaturas e preview real do preset escolhido. Mostra descrição, como foi feito, camadas e tags.
- **Um só preview animado por vez.** As miniaturas são imagens paradas, e o preview principal pausa enquanto a janela está aberta. Com movimento reduzido no sistema, nada toca sozinho.
- **Abrir preset:** pede confirmação se houver trabalho não salvo. Cancelar volta à biblioteca.
- **Adicionar ao projeto:** acrescenta as camadas e as imagens ao efeito aberto, em um só Desfazer. Se passar de um limite, como o de 16 camadas, nada muda e o motivo aparece.
- A biblioteca só é carregada ao ser aberta: 415 kB, ou 275 kB com gzip. O carregamento inicial do editor quase não mudou.

O modelo, a simulação, o renderer e os formatos de arquivo não foram alterados. Nenhuma dependência foi acrescentada.

## Testes

| Comando | Resultado |
|---|---|
| `npm test` | 418 de 418 |
| `npm run build` (inclui typecheck) | Sem erros; aviso do tamanho do bundle (814 kB; 253 kB com gzip) |
| `npm run test:build` | 2 de 2 |
| `npm run test:e2e` | 124 de 124: 62 cenários em cada navegador |
| `npm run evidence` | 6 de 6; 2 capturas feitas só no Chrome foram puladas no Edge, por definição |
| `npm run gallery` | 3 de 3, só no Chrome |
| `npm audit` | 0 vulnerabilidades |
| Clone limpo da branch, com `npm ci` | 418 de 418, build, 2 de 2 e 124 de 124 |

Ambiente: Windows 11, i5-12400, RTX 3060 Ti, Chrome e Edge 159. Nenhuma janela foi aberta. O desempenho não foi medido nesta etapa.

O que os testes novos cobrem:

- cada um dos 24 presets novos abre, desenha, termina vazio e não é cortado na borda do canvas;
- pesquisa, filtros, teclado, movimento reduzido e ausência de WebGL;
- abrir com e sem descarte, adicionar, desfazer e recusar acima do limite;
- amostras editadas, salvas, reabertas e exportadas;
- liberação de imagens e recursos gráficos ao fechar a biblioteca;
- aviso automático se um preset mudar sem que a miniatura seja refeita.

## Limitações artísticas

- Efeitos aditivos perdem contraste sobre fundos claros. Pedra estilhaçada, Vórtice de vento e Ciclone usam só mistura normal e não têm esse problema.
- No Vórtice e no Ciclone, folhas e pedras sobem, mas não giram em torno do eixo.
- Os projéteis fazem trajetórias retas, já calculadas. Mudar a direção exige ajustar mais de uma camada.
- Explosões e poeira não desaceleram com o ar; o movimento é mais uniforme do que seria o ideal.
- Efeitos contínuos, como a Bola de fogo e a Aura de poder, começam vazios. A repetição pode mostrar a emenda.
- Em efeitos com as duas misturas, o PNG não é exato, como já ocorria na V0.1C.
- Os textos da biblioteca estão em português; em inglês, só os nomes.

## Evoluções possíveis

O [backlog](../backlog.md) lista sete limites encontrados ao compor, com o contorno usado e a evolução possível. Nada foi implementado. **Se só uma avançar, sugiro keyframes de camada** (posição, escala e rotação ao longo do tempo), que atendem a mais famílias: projéteis, ondas e estacas.

VFX-STUDIO-PERF-001 e VFX-INTEROP-001 continuam registrados, sem trabalho nesta etapa.

## Homologação

Na branch `feat/v0.2a-starter-library`: `npm ci`, depois `npm run dev`, e abrir http://127.0.0.1:5176 no Chrome ou Edge.

| # | Ação | Resultado esperado |
|---|---|---|
| 1 | Clicar em `Biblioteca…` | Janela com 30 presets por família; só o escolhido se move |
| 2 | Passar pelas 12 famílias, comparando as duas variações | Efeitos reconhecíveis e realmente diferentes entre si |
| 3 | Trocar o Fundo do preview para Claro em alguns | O contraste cai nos aditivos, como o texto avisa |
| 4 | Pesquisar `gelo`, `slash` e `eletrico` | Resultados corretos nos dois idiomas, com ou sem acento |
| 5 | Pesquisar algo que não existe | Mensagem clara, sem erro |
| 6 | Abrir Impacto esmagador e mudar cor, velocidade e uma curva | O efeito responde; as camadas têm nomes claros |
| 7 | Sem salvar, escolher outro preset e cancelar | Volta à biblioteca; o trabalho continua lá |
| 8 | Com um efeito aberto, adicionar Faíscas de metal e depois desfazer | Camadas entram juntas e saem juntas |
| 9 | Adicionar presets até passar de 16 camadas | Recusa com o motivo; o projeto não muda |
| 10 | Salvar um preset editado e reabrir o arquivo | Volta igual, com as imagens |
| 11 | Exportar um spritesheet de um preset novo | Arquivo correto, com os avisos de mistura |
| 12 | Abrir um projeto seu de versão anterior | Mesmo efeito de antes |

Para a avaliação artística, basta anotar por preset: aprovado, ajustar (o quê) ou refazer.

## Decisões do Diretor

1. Homologar ou apontar ajustes, por preset se preferir.
2. Autorizar o merge da V0.2A em `main`.
3. Definir a próxima etapa.

**Isolamento:** nenhum outro projeto foi alterado. Sem assets de terceiros.

**Solicita-se a homologação humana do VFX-STUDIO-CP-004.**
