# VFX-RET-CC-001 — retorno Claude Code → VFX

Data: 23/12/2026
Estado: **implementado; não homologado.** Aguarda avaliação do Diretor.
Referências: VFX-HND-CC-001, VFX-STUDIO-CP-001

## Resumo

A V0.1A está funcional: um editor real, com dois presets originais editáveis, simulação reproduzível, preview em WebGL e salvamento em JSON. Todos os testes passam no Chrome e no Edge instalados. Não há bloqueios.

Três pontos pedem atenção na homologação:

1. **Desempenho:** 60 fps com 1.000 partículas, sem quadros perdidos. O p95 ficou no limite do alvo candidato de 16,7 ms: 16,7 ms no Chrome e 16,8 ms no Edge.
2. **Salvar:** a janela nativa de "salvar como" não pode ser automatizada e precisa de conferência manual.
3. **Aparência:** a qualidade visual de Plasma e Impacto é julgamento do Diretor.

## Ambiente e Git

| Item | Valor |
|---|---|
| Diretório | `vfx-studio`, independente, sem repositório acima |
| Branch | `feat/v0.1a-foundation`; não existe `main` |
| Commit da implementação | `eda9d79` (base do scaffold: `b281a06`). Este relatório está no commit seguinte. |
| Remoto e push | Nenhum |
| Sistema | Windows 11 Pro, Node 26.15.0, npm 11.21.3 |
| Hardware | Intel i5-12400, 32 GB, NVIDIA RTX 3060 Ti |
| Navegadores | Chrome 159.0.8154.113 e Edge 159.0.4402.72, WebGL 2 |

Versões e licenças das dependências estão no ADR-001. A única faixa alterada foi a do Vitest (3 → 5), por vulnerabilidades críticas conhecidas; `npm audit` agora aponta zero.

## Entrega efetiva

- **Modelo:** schema v1 com validação completa e limites explícitos (`docs/model/schema-v1.md`).
- **Simulação:** passo fixo de 120 Hz, aleatoriedade isolada por emissor, emissão contínua e burst, limite de partículas com aviso, reinício, passo e seek por replay.
- **Preview:** PixiJS 8 em WebGL, seis formas, halo, mistura normal e aditiva, zoom de 25% a 800%, nearest neighbor ou suavizado. Recupera-se da perda do contexto gráfico e avisa quando não há WebGL.
- **Editor:** presets, lista de camadas, inspector (Básico, Avançado, Projeto), controles de tempo, desfazer e refazer, indicador de alterações e atalhos.
- **Arquivos:** salvar e abrir JSON; arquivo inválido é recusado por inteiro, com os motivos.

Decisões que o Diretor pode querer rever:

- Os presets têm 4 e 5 camadas, todas selecionáveis e editáveis. Adicionar, duplicar, reordenar e ocultar ficaram de fora, por serem V0.1B.
- Tamanho, cor e opacidade variam de um valor inicial a um final ao longo da vida da partícula. Não é o editor de curvas.
- O loop reinicia do zero. Por isso o Plasma se dissipa antes do fim dos seus 6 s.
- O botão Exportar do wireframe não aparece, pois ainda não teria função.

## Evidências

### Testes executados

| Comando | Resultado |
|---|---|
| `npm ci` | 102 pacotes, 0 vulnerabilidades |
| `npm run typecheck` | Sem erros |
| `npm test` | 70 de 70 |
| `npm run build` | Concluído, com aviso do tamanho do bundle (702 kB; 211 kB com gzip) |
| `npm run test:e2e` | 38 de 38: 19 cenários em cada navegador |
| `npm run evidence` | 4 de 4 |

Os testes de navegador leem os pixels desenhados pela GPU e falham com qualquer erro ou aviso inesperado no console. Cobrem repetição por seed, mistura, halo, zoom, foco e scroll durante a reprodução, arraste como uma só entrada no histórico, salvar e reabrir, arquivos inválidos e acúmulo de recursos gráficos em 12 ciclos de troca de projeto.

### Desempenho

Build de produção em janela visível, canvas 512×512, pixel ratio 1, 1.000 partículas vivas, 3 s de aquecimento e 10 s de medição.

| Medida | Chrome | Edge |
|---|---|---|
| Quadros por segundo | 60 | 60 |
| Intervalo entre quadros, p50 / p95 / máximo | 16,7 / **16,7** / 16,8 ms | 16,7 / **16,8** / 17,2 ms |
| Quadros acima de 20 ms | 0 | 0 |
| Simulação em CPU, p95 | 0,1 ms | 0,1 ms |
| Envio do desenho em CPU, p95 | 0,3 ms | 0,3 ms |
| Pior replay causado por uma edição | 265 ms | 260 ms |

A tabela mostra a última de três medições; nas duas anteriores o p95 foi de 16,8 ms nos dois navegadores.

O monitor é de 60 Hz, então o intervalo inclui a espera pela tela (16,67 ms) e o navegador arredonda tempos a 0,1 ms. Os custos de CPU mostram folga, mas o tempo de GPU não foi medido. "Pior replay" é o caso extremo permitido: 30 s com 10.000 partículas.

**Ocorrências durante as medições:**

- A primeira medição no Edge registrou p95 de 7,8 ms na simulação. Não se repetiu em 20 rodadas curtas seguintes nem nas duas medições completas posteriores. Causa não determinada.
- Em duas rodadas de diagnóstico o ritmo de quadros caiu (5 quadros em 5 s no Edge; 209 de 300 no Chrome). Na do Chrome, um contador independente do aplicativo caiu igualmente, o que indica pausa do navegador ou do sistema. Na do Edge esse contador ainda não existia.
- Uma rodada de diagnóstico no Edge terminou com "Target crashed" quando meu limite de 100 s encerrou o processo. Nenhuma queda ocorreu nas 18 rodadas seguintes com contador, nem há registro de falha no Windows. A causa provável é o próprio encerramento, sem confirmação.

### Arquivos em `docs/evidence/`

- `chrome-plasma.png`, `edge-plasma.png`: Plasma aos 2 s.
- `chrome-plasma-zoom-300-nearest.png`: zoom de 300% com nearest neighbor.
- `chrome-impacto-117ms.png`, `chrome-impacto-417ms.png`: Impacto em dois momentos.
- `chrome-editado-e-arquivo-rejeitado.png`: projeto editado preservado após recusa de arquivo.
- `performance-chrome.json`, `performance-edge.json`: medições completas.

## Teste humano

Na pasta do projeto: `npm ci`, depois `npm run dev`, e abrir http://127.0.0.1:5176 no Chrome ou Edge.

| # | Ação | Resultado esperado |
|---|---|---|
| 1 | Abrir a página | Plasma em reprodução. Com movimento reduzido no Windows, um aviso pede para usar Reproduzir. |
| 2 | Clicar em Impacto | Explosão curta em repetição, bem diferente do Plasma |
| 3 | Pausar, usar +1 e +10, Reiniciar | O efeito avança aos poucos e volta ao vazio |
| 4 | Selecionar Fagulhas e arrastar Velocidade durante a reprodução | O efeito muda na hora; surge "Alterações não salvas" |
| 5 | Desfazer uma vez | O arraste inteiro é desfeito e o aviso some |
| 6 | Em Avançado, rolar o painel e digitar em um campo sem confirmar | Foco, texto e rolagem não se alteram |
| 7 | Digitar `abc` em Vida útil e Enter | Mensagem com o intervalo aceito; o efeito não muda |
| 8 | Em Projeto, trocar a seed e depois desfazer | A dispersão muda e volta exatamente à anterior |
| 9 | Aumentar o zoom e alternar Suavizar | Pixels nítidos sem suavização, borrados com ela |
| 10 | **Salvar JSON pela janela do navegador**, cancelar uma vez e salvar na outra | Cancelar mantém "Alterações não salvas"; salvar limpa o aviso |
| 11 | Alterar algo, abrir o arquivo salvo e confirmar o descarte | O editor pergunta antes; o projeto volta como foi salvo |
| 12 | Abrir um arquivo qualquer renomeado para `.json` | Recusa com o motivo; o projeto aberto não muda |

## Limitações

- Testado em uma única máquina, com GPU dedicada. Sem teste em GPU integrada, monitor acima de 60 Hz, Firefox ou Safari.
- O preview não tem deslocamento: com zoom alto, só a região central aparece.
- Cada salvamento pede o destino novamente.
- Onde não há janela nativa de salvar, o arquivo é baixado e o editor o considera salvo ao iniciar o download.
- Projetos próximos do limite de partículas e duração podem travar por até cerca de 0,3 s a cada edição.
- A interface requer cerca de 960 px de largura.

## Continuidade

Recomendações para a V0.1B, **não iniciadas**: gestão de camadas, rampas e curvas por vida, scrubbing (o core já permite seek), deslocamento do preview e teste em GPU integrada.

Decisões pendentes do Diretor: homologar ou apontar ajustes, confirmar o nome `vfx-studio` e definir remoto Git e branch principal.

**Isolamento:** nenhum outro projeto foi alterado. Sem integração com jogos, assets externos, publicação ou merge.

**Solicita-se a homologação humana do VFX-STUDIO-CP-001.**

---

## Adendo 1 — testes de navegador sem janelas (23/12/2026)

Motivo: a abertura repetida de janelas durante a V0.1A atrapalhou o uso do computador pelo Diretor. Nada em `src/`, nos presets ou na simulação mudou. A V0.1B não foi iniciada.

### Causa

A suíte `npm run test:e2e` já rodava em headless. As janelas vieram de:

1. `npm run evidence`, configurado com `headless: false` e executado várias vezes;
2. sondas de diagnóstico temporárias de desempenho, que abriam janelas seguidas (até três simultâneas).

### O que mudou

| Item | Antes | Agora |
|---|---|---|
| `test:e2e` | headless por omissão, 6 navegadores | headless declarado, 2 navegadores |
| Modo visível dos testes | sem comando | `npm run test:e2e:headed`, um por vez |
| `evidence` | capturas e medição, com janelas | só capturas, sem janelas |
| Medição de desempenho | dentro de `evidence` | `npm run measure`, com janelas; é pulada em headless |
| WebGL por software | passaria despercebido | o teste de WebGL falha e registra backend e GPU |

Diretrizes de operação em `CLAUDE.md`; comandos no `README.md`.

### Verificação

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | Sem erros |
| `npm run test:e2e` | 38 de 38, cerca de 23 s |
| Navegadores simultâneos observados | 2 |
| Janelas visíveis em headless | Nenhuma, em 100 amostras durante a suíte completa |
| Perfis | Só temporários do Playwright (`Temp\playwright_*`) |
| Capturas em headless | 2 de 2; medição pulada como previsto. As imagens regeneradas foram descartadas. |
| `npm run measure` | Só a seleção foi conferida (`--list`); benchmarks não repetidos |

### Headless e visível

Comparação no mesmo passo do Plasma, em Chrome e Edge: nos dois modos, WebGL 2 sobre ANGLE/Direct3D 11 na RTX 3060 Ti, com o mesmo hash dos pixels lidos da GPU. Nesta máquina não há diferença de backend nem de imagem. Em outra máquina, ou sem GPU disponível, isso precisa ser conferido de novo. A comparação não cobre o ritmo de quadros, por isso a medição continua exigindo janela.

### Processos

Restava um renderer do Edge da V0.1A, deixado por uma sonda interrompida por tempo limite (perfil temporário do Playwright). Ele foi encerrado por PID. O Windows ainda lista a entrada, já marcada como finalizada, sem janela nem atividade; deve sumir ao reiniciar. Os demais processos de teste são abertos e encerrados pelo próprio Playwright.

Isso também esclarece a ocorrência "Target crashed" do relatório: a sonda foi de fato interrompida pelo meu limite de tempo.

**VFX-STUDIO-CP-001 permanece aguardando homologação humana.**
