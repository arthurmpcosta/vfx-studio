# VFX-RET-CC-003 — retorno Claude Code → VFX

Data: 23/12/2026
Estado: **implementado; não homologado.** Aguarda avaliação do Diretor.
Referências: VFX-HND-CC-003, VFX-STUDIO-CP-003

## Resumo

A V0.1C completa o MVP: o editor salva projetos portáteis e exporta PNG, sequência, spritesheet e receita. O material exportado sai da mesma simulação e do mesmo desenho do preview. Todos os testes passam no Chrome e no Edge, também a partir de um clone limpo da branch publicada. Não há bloqueios.

Dois pontos pedem atenção na homologação:

1. **Efeitos que combinam mistura normal e aditiva não têm PNG exato.** Sobre fundos escuros ficam próximos do preview; sobre fundos claros, a diferença é visível. O diálogo avisa, e o [guia](../guia-exportacao.md) traz medições e uma saída testada. Impacto, Explosão energética e Chama arcana estão neste caso.
2. **Nenhum arquivo foi testado dentro de uma engine.** Os formatos foram conferidos por testes e por uma leitura independente da receita.

## Git

| Item | Valor |
|---|---|
| Repositório | https://github.com/arthurmpcosta/vfx-studio |
| Merge homologado da V0.1B | `efcb5f0` em `main`, com `--no-ff`, publicado; conteúdo idêntico ao da branch validada |
| Registro do CP-002 | `f6b229a`, incluído no merge |
| Branch da V0.1C | `feat/v0.1c-export-persistence`, criada a partir de `main` e publicada |
| Commit final da implementação | `9f5b3c3`. Este relatório está no commit seguinte. |
| Merge da V0.1C, PR, release, force push | Nenhum |

## Licença

- **Software:** MIT, em nome de Arthur Marques Pereira da Costa.
- **Criações dos usuários:** pertencem a quem cria, sem exigência de crédito, inclusive a partir dos presets e das imagens deles.
- **Terceiros:** os 13 pacotes incluídos na build usam MIT (11), ISC (1) e BSD-3-Clause (1). Os avisos acompanham a build em `THIRD-PARTY-NOTICES.txt`. As imagens dos presets são originais.
- Os READMEs informam que contribuições são aceitas sob a mesma licença. É a prática usual, mas a frase é minha: confirme se concorda.

## Entrega

- **Projeto portátil:** Salvar e Ctrl+S gravam `.vfxproj`, com as imagens originais e conferência de integridade. Salvar JSON continua disponível.
- **Imagens:** quadro atual, sequência e spritesheet, com escala, fundo transparente ou sólido, 1 a 120 quadros por segundo, intervalo, nomes e grade ajustáveis. O que não cabe em uma folha é dividido.
- **Metadados:** JSON com tempos, retângulos, âncora, ordem, configurações, créditos e orientação de mistura.
- **Receita:** JSON com camadas, curvas, seed e mistura por camada, mais as imagens. Um teste reconstrói as partículas dos seis presets usando só a receita e a documentação. O teste não cobre rastros, halos e sprites.
- **Diálogo de exportação:** prévia real, estimativas, avisos, progresso e cancelamento. Exportar não altera projeto, histórico ou dirty.

### Formatos e contratos

| Formato | Versão | Documento |
|---|---|---|
| Projeto (JSON) | schema 2, sem mudança | [schema v2](../model/schema-v2.md) |
| `.vfxproj` | 1 | [vfxproj](../formats/vfxproj.md) |
| Metadados de imagens | 1 | [frames](../formats/frames.md) |
| Receita | 1 | [recipe](../formats/recipe.md) |

Decisões e custos: [ADR-003](../adr/ADR-003-exportacao.md). Nenhuma dependência foi acrescentada.

### Erro antigo corrigido

Trocar de projeto podia gerar um aviso do PixiJS sobre uma textura já destruída. Existia desde a V0.1B e não afetava o desenho.

## Exemplos e capturas

- Um arquivo real de cada tipo em [`examples/v0.1c/`](../../examples/v0.1c/), descritos em [`examples/README.md`](../../examples/README.md).
- Capturas em [`docs/evidence/v0.1c/`](../evidence/v0.1c/). As de versões anteriores foram mantidas.

## Testes

| Comando | Resultado |
|---|---|
| `npm test` | 233 de 233 |
| `npm run build` (inclui typecheck) | Sem erros; aviso do tamanho do bundle (809 kB; 251 kB com gzip) |
| `npm run test:build` | 2 de 2 |
| `npm run test:e2e` | 92 de 92: 46 cenários em cada navegador |
| `npm run evidence` | 4 de 4; 2 capturas feitas só no Chrome foram puladas no Edge, por definição |
| `npm audit` | 0 vulnerabilidades |
| Clone limpo da branch, com `npm ci` | 233 de 233, build, 2 de 2 e 92 de 92 |

Ambiente: Windows 11, i5-12400, RTX 3060 Ti, Chrome e Edge 159. Nenhuma janela foi aberta. O desempenho não foi medido nesta etapa.

### Compatibilidade

| Arquivo | Abre na V0.1C | Evidência |
|---|---|---|
| JSON da V0.1A | Sim, com conversão | Estados iguais aos gravados na V0.1A |
| JSON da V0.1B | Sim | Dois projetos e seus estados, gravados antes de qualquer mudança no core |
| Preview antes e depois da V0.1C | — | 72 capturas de pixels idênticas: 6 presets, 3 fundos e 4 instantes, no Chrome |

O JSON salvo pela V0.1C também abre na V0.1B: o modelo e a validação não mudaram, e um teste confirma que os projetos da V0.1B são regravados com o mesmo conteúdo. O `.vfxproj` não abre em versões anteriores.

## Homologação

Na branch `feat/v0.1c-export-persistence`: `npm ci`, depois `npm run dev`, e abrir http://127.0.0.1:5176 no Chrome ou Edge.

| # | Ação | Resultado esperado |
|---|---|---|
| 1 | Montar um efeito com três camadas, uma imagem sua e uma curva; clicar em Salvar | A janela do sistema abre e grava um `.vfxproj` |
| 2 | Abrir outro preset e reabrir o arquivo | O efeito volta igual, com a imagem |
| 3 | Abrir um projeto seu da V0.1A ou da V0.1B | Mesmo efeito de antes |
| 4 | Renomear uma imagem qualquer para `.vfxproj` e abri-la | Mensagem clara; o projeto aberto não muda |
| 5 | Pausar em um instante e exportar o Quadro atual | PNG transparente igual ao preview, sem grade nem origem |
| 6 | Exportar uma Sequência | ZIP com quadros numerados e um JSON |
| 7 | Exportar um Spritesheet da Chama arcana, a 1× e 30 quadros por segundo | O resumo avisa que serão duas folhas |
| 8 | Com o Reator de plasma, ver a prévia sobre fundo Claro e marcar Ver com mistura aditiva | O escurecimento desaparece |
| 9 | Exportar uma Sequência em 4× e cancelar no meio | A interface responde; nada é gravado |
| 10 | Editar algo sem salvar, exportar e fechar o diálogo | O aviso de alterações não salvas e o Desfazer continuam como estavam |
| 11 | Exportar a Receita e abrir `recipe.json` | Camadas e curvas legíveis |
| 12 | Usar um PNG ou spritesheet em outra ferramenta sua | Transparência e posição corretas |

## Limitações

- Efeitos com as duas misturas não têm PNG exato.
- Sem exportação direta para engines, GIF ou vídeo.
- Ampliar parte do efeito já composto, sem criar detalhes.
- Efeitos contínuos começam vazios; a repetição pode mostrar a emenda.
- Até 3.600 quadros, 4096 px por quadro e 4 GB de pixels por exportação.
- As opções de exportação não ficam no projeto.
- Programas que ignoram transparência mostram cores chapadas no lugar do brilho.
- Uma única máquina testada, com GPU dedicada; sem Firefox, Safari ou GPU integrada.

## Backlog

Registrados em [`docs/backlog.md`](../backlog.md), sem investigação nem implementação: **VFX-STUDIO-PERF-001** (edição em projetos extremos) e **VFX-INTEROP-001** (uso em engines, com foco na Unity).

## Decisões do Diretor

1. Homologar ou apontar ajustes.
2. Autorizar o merge da V0.1C em `main`.
3. Definir a próxima etapa.

**Isolamento:** nenhum outro projeto foi alterado. Sem assets de terceiros.

**Solicita-se a homologação humana do VFX-STUDIO-CP-003.**
