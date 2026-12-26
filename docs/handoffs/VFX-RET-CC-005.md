# VFX-RET-CC-005 — retorno Claude Code → VFX

Data: 26/12/2026
Estado: **implementado; não homologado.** Aguarda avaliação do Diretor.
Referências: VFX-HND-CC-008, VFX-ACC-001, VFX-STUDIO-CP-005

## Resumo

A V0.3 está pronta: material de rastro, keyframes, formas, grupos, revisão do movimento e a versão 2 do contrato com outros programas. Seis efeitos originais mostram o resultado na [galeria](../galeria-v0.3.md). Não há bloqueios.

O que já existia não mudou: os 30 presets e os projetos antigos dão os mesmos pixels, e as publicações na versão 1 continuam aceitas pelo código que o consumidor já copiou.

Três pontos pedem atenção na homologação:

1. **Projetos salvos pela V0.3 não abrem na V0.2A.** Guarde uma cópia dos seus arquivos antes de salvar por cima.
2. **A qualidade artística não foi validada.** Os testes provam que os efeitos desenham o que descrevem, não que são bonitos.
3. **Nada foi testado dentro de uma engine.** Um consumidor precisa copiar o código novo e aprender a desenhar formas, gradientes, faixas e matriz completa.

## Git

| Item | Valor |
|---|---|
| Base | `6f4aae2`, branch `feat/vfx-int-p01a-contract`, que não está em `main` |
| `main` | `c179ebf`, inalterada |
| Branch da V0.3 | `feat/v0.3-advanced-authoring` |
| Commit do contrato v2 | `ff938c2` |
| Commit final da implementação | `e70bee1`. Este relatório está nos commits seguintes. |
| Merge, PR, release, force push | Nenhum |

| Commit | Conteúdo |
|---|---|
| `27bc095` | Escopo e medição de base |
| `d8df191` | Schema v3 e núcleo |
| `ff938c2` | Receita e publicação v2 |
| `82d11ac` | Interface |
| `f0471e5` | Seis exemplos e testes de navegador |
| `e7aa8b3` | Cenários de limite, comparação de desempenho e galeria |
| `e70bee1` | Documentação |

## Módulos

| Módulo | Entregue |
|---|---|
| **M01 Material de rastro** | Cor, opacidade e largura ao longo do rastro, opacidade ao longo da vida, mistura e ordem próprias, pontas redondas e até quatro faixas luminosas. O rastro antigo segue pelo código antigo. |
| **M02 Keyframes** | Posição, rotação, escala, opacidade e medidas das formas. Valores exatos em qualquer ordem de reprodução; a curva √t é exata, não aproximada. |
| **M03 Formas** | Nove primitivas, inclusive forma livre de até 64 vértices, com gradiente linear ou radial e contorno. |
| **M04 Composição** | Grupos de até quatro níveis, matriz completa, opacidade herdada, bloqueio e pontos de composição. |
| **M05 Experiência de autoria** | Árvore de camadas, aba Animação, keyframes na timeline, câmera lenta, avanço por quadro, tempo exato, lado a lado, fundo duplo, zoom de até 16× com deslocamento e folha de quadros. |
| **M06 Interoperabilidade** | Receita e publicação v2, capacidades declaradas e conferidas, escolha visível da versão, identidade lembrada e removível. |

As decisões e as alternativas descartadas estão no [ADR-005](../adr/ADR-005-autoria-avancada.md).

### Os sete complementos da aprovação

| Complemento | Como foi atendido |
|---|---|
| Complexidade | [Tabela de limites](../model/schema-v3.md#limites), conferidos ao abrir. A geometria é contada pelo pior caso da animação. |
| Batching | Só formas consecutivas, com a mesma mistura e o mesmo ponto de composição, saem juntas. Nada é reordenado, ainda que custe draw calls. |
| Transformações | A matriz não é decomposta no modelo, no snapshot nem na receita. A [semântica](../model/schema-v3.md#transformações) de contornos, gradientes e rastros está documentada e é comparada com um desenho independente em Canvas 2D. |
| Publicação | A identidade lembrada pode ser alterada ou esquecida. A interface e os [formatos](../formats/publication.md#o-que-o-studio-lembra) dizem que o catálogo do consumidor é quem decide. |
| Referência artística | Nenhuma equivalência com engines é declarada. |
| Compatibilidade | Testes executam o código original de `a69cd16`; ver abaixo. |
| Execução | Rodada única, sem agentes nem revisores externos. |

## Schema e migrações

- Projeto no [schema v3](../model/schema-v3.md). A migração v1 → v2 → v3 é automática e avisada, e o arquivo original só muda se for salvo por cima.
- Limite de camadas de 16 para 128, contando os grupos.
- A volta v3 → v2 só existe para publicar na versão 1, e só quando nada se perde.

## Contrato

| | Versão 1 | Versão 2 |
|---|---|---|
| Pasta | `interop/`, intacta desde `a69cd16` | `interop/v2/` |
| Vetores | 11 casos | 6 casos |
| Lista de arquivos | [`interop/consumer-files.json`](../../interop/consumer-files.json) | [`interop/v2/consumer-files.json`](../../interop/v2/consumer-files.json) |

A V0.3 lê as duas. Quem copiar os arquivos da versão 2 deve passar nos 17 casos.

| Item da versão 2 | SHA-256 |
|---|---|
| Grupo `runtime`, 24 arquivos | `6df84a99f28bd2c1f00f8e8ee2615ae7f3b3380c109468f5db71f5513021a9da` |
| Grupo `package`, 10 arquivos | `97d0421524f0cbabeddfe41daa2d76fdea742dc46896be6b3212295424772853` |
| Vetores | `281ad94eabd9b3dada81e680be77e20e8bc4ca2ea959d1d2621ad396e50f072c` |
| Fixture `clarao-composto` (ZIP) | `7d13e1534dde799abc437bf54905f5d565f5840384a731b8d1dcf1fd11fab169` |

O hash de cada arquivo está na lista.

### Compatibilidade

- **Código original:** o teste extrai `src/` de `a69cd16` do Git e executa aquele código. Ele instala as publicações na versão 1 dos 30 presets, com estados iguais em todos os passos, e recusa a versão 2.
- **Vetores da versão 1:** passam sem edição.
- **Sem downgrade silencioso:** se a versão 1 não representa o efeito, a exportação é bloqueada e os motivos aparecem.
- **Pixels:** 35 projetos em 12 instantes, na versão anterior e nesta, sem nenhum pixel diferente.
- **Cópia isolada:** os arquivos listados, fora do repositório, compilam sem dependências. O grupo `runtime` compila também sem as bibliotecas do navegador. Os 17 casos passam.

## Testes

| Comando | Resultado |
|---|---|
| `npm test` | 804 de 804 |
| `npm run build` (inclui typecheck) | Sem erros; aviso do tamanho do bundle (909 kB; 285 kB com gzip) |
| `npm run test:build` | 2 de 2 |
| `npm run test:e2e` | 148 de 148: 74 cenários em cada navegador |
| `npm audit` | 0 vulnerabilidades |
| Clone limpo da branch, com `npm ci` | `e70bee1`: 804 de 804, build, 2 de 2 e 148 de 148 |

Ambiente: Windows 11, i5-12400, RTX 3060 Ti, Chrome e Edge. Nenhuma janela foi aberta.

**Falha intermitente:** em uma execução anterior, o teste de exportação “scales with hard or smooth pixels” esperou demais por um download no Edge. Repetido quatro vezes em cada navegador, passou em todas, e também nas duas execuções completas finais. A causa não foi encontrada. Na mesma execução falhou um teste novo de revisão do movimento, por erro do próprio teste, já corrigido.

## Desempenho

Medido em Node e em Chrome sem janela, na mesma máquina, antes e depois. Dados em [`docs/evidence/v0.3/`](../evidence/v0.3/). O ritmo de quadros na tela **não** foi medido, porque exige abrir janelas; `npm run measure` faz isso, se você quiser.

| Cenário existente | Antes | Depois |
|---|---|---|
| 1.000 partículas, um passo | 0,011 ms | 0,011 ms |
| Cena pesada, snapshot | 0,94 ms | 0,89 ms |
| 10.000 partículas, refazer 30 s | 438 ms | 440 ms |
| 4.000 rastros, refazer | 227 ms | 173 ms |
| CPU média por quadro, 35 projetos no navegador | 0,53 ms; 0,60 ms em outra medição | 0,46 ms |
| Onda carregada, snapshot | 0,004 ms | 0,012 ms |
| Comando de edição | 0,014 ms | 0,021 ms |

As duas últimas linhas ficaram mais lentas, sem efeito perceptível. As diferenças pequenas nas outras estão dentro da variação entre medições.

| Limite novo | Custo |
|---|---|
| 128 formas com 2.048 keyframes, snapshot | 0,50 ms |
| O mesmo projeto, um comando de edição | 2,3 ms |
| Triângulos no limite, snapshot | 3,7 ms |
| 2.000 rastros de quatro faixas, snapshot | 2,2 ms |
| Quatro faixas, CPU por quadro no navegador | 5,7 ms |
| 128 formas alternando misturas | 1,7 ms e 129 draw calls |
| Os seis exemplos | Menos de 0,5 ms e de 4 a 8 draw calls |

**VFX-STUDIO-PERF-001:** a parte de simulação foi medida e a causa está no [backlog](../backlog.md). Refazer um projeto extremo até o fim continua levando cerca de 0,44 s. Nada foi otimizado.

## Exemplos e galeria

Seis efeitos em [`examples/v0.3/`](../../examples/v0.3/), sem imagens nem material de terceiros: Fragmento com rastro, Estrela de impacto, Onda expansiva, Impacto energético, Projétil energético e Disparo completo. A [galeria](../galeria-v0.3.md) mostra cada um em movimento e sobre fundos escuro e claro.

As fontes experimentais pedidas para um consumidor específico foram feitas e comparadas, mas ficam fora do repositório público. O relatório delas foi entregue à parte.

## Limitações

- Efeitos aditivos somem em fundos claros, como antes.
- Um grupo meio transparente deixa ver uma camada através da outra.
- Formas e grupos animados não deixam rastro. O contorno é uma partícula invisível que voa junto.
- Cor, gradiente e vértices não são animados.
- Alternar misturas camada a camada custa um draw call por camada.
- A identidade de publicação lembrada fica só naquele navegador.
- Efeitos contínuos ainda começam vazios.
- Testado só no Windows, em uma máquina com GPU dedicada.

O que ficou fora do escopo está no [backlog](../backlog.md#extensões-da-autoria-avançada).

## Homologação

Na branch `feat/v0.3-advanced-authoring`: `npm ci`, depois `npm run dev`, e abrir http://127.0.0.1:5176 no Chrome ou Edge.

| # | Ação | Resultado esperado |
|---|---|---|
| 1 | Abrir um projeto seu de versão anterior | Aviso de conversão; mesmo efeito de antes |
| 2 | Abrir `examples/v0.3/disparo-completo.vfx.json` e reproduzir | Carga, disparo, voo e impacto, com um grupo por etapa |
| 3 | Reproduzir a 0,25× e avançar por quadro a 24 por segundo | O mesmo movimento, mais lento; o projeto não fica “alterado” |
| 4 | Escolher o fundo Escuro e claro, zoom de 8× e arrastar o preview | Bordas limpas; os dois fundos juntos |
| 5 | Arrastar a barra de um grupo na timeline e desfazer | A etapa inteira se move e volta em um só Desfazer |
| 6 | Em um projeto em branco, adicionar uma forma estrela e animar o raio | A estrela cresce; os keyframes aparecem na timeline |
| 7 | Trocar a curva de um keyframe para Expansão em raiz quadrada | Começo rápido, fim lento |
| 8 | Arrastar vértices de uma forma livre até cruzar o contorno | A mudança inválida não é aceita |
| 9 | Agrupar duas camadas, girar o grupo e achatá-lo | As duas se inclinam juntas |
| 10 | Abrir Faíscas direcionais e pôr o material do rastro em Próprio, com outra cor | O rastro muda sem mudar as partículas |
| 11 | Fixar como B, mudar algo e ver Lado a lado | As duas versões no mesmo instante |
| 12 | Abrir Quadros… | Instantes sobre os dois fundos; clicar leva o cursor até lá |
| 13 | Exportar a publicação de um preset antigo | Versão 1, automática |
| 14 | Exportar a do Impacto energético e forçar a versão 1 | Exportação bloqueada, com os motivos |
| 15 | Publicar, reabrir a janela e usar Esquecer | Sugere a revisão seguinte; depois, nada |
| 16 | Exportar um PNG ou spritesheet de um exemplo | Igual ao preview, com os avisos de mistura |

Para a avaliação artística, basta anotar por exemplo: aprovado, ajustar (o quê) ou refazer.

## O que cabe a quem consome o contrato

1. Continuar na versão 1 não exige nada.
2. Para a versão 2: trocar a cópia inteira pelos arquivos de `interop/v2/consumer-files.json` e passar nos 17 casos.
3. Desenhar triângulos com gradiente, a matriz completa e o material de rastro.
4. Decidir a profundidade de cada ponto de composição e o que fazer com um rótulo desconhecido.
5. Manter o catálogo: revisões crescentes, `baseRevision` e imutabilidade.

O [guia](../interop.md) detalha cada item.

## Decisões do Diretor

1. Homologar ou apontar ajustes.
2. Definir a ordem dos merges: a V0.3 contém o P01.A, que também não está em `main`.
3. Definir a próxima etapa.

**Isolamento:** nenhum outro projeto foi alterado.

**Solicita-se a homologação humana do VFX-STUDIO-CP-005.**
