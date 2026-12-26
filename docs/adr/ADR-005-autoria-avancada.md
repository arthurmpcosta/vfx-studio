# ADR-005 — Autoria avançada e contrato v2

Estado: IMPLEMENTADO em 26/12/2026, na branch `feat/v0.3-advanced-authoring`. Aguarda a homologação VFX-STUDIO-CP-005.

A stack não mudou e nenhuma dependência foi acrescentada. O projeto passa ao [schema v3](../model/schema-v3.md); a receita e a publicação ganham a [versão 2](../formats/recipe-v2.md).

## Decisões

| Decisão | Motivo | Custo aceito |
|---|---|---|
| Hierarquia em lista plana, com o grupo antes das camadas dele e tudo contíguo | A ordem de desenho continua sendo a da lista; ciclos e órfãos são impossíveis | Mover e agrupar precisam manter a contiguidade |
| Matriz inteira no snapshot e na receita | Grupos com escala desigual cisalham; posição, ângulo e escala perderiam isso | Consumidores precisam aceitar uma matriz |
| Grupo multiplica opacidade, sem framebuffer próprio | Barato, e preserva a alternância entre mistura normal e aditiva | Um grupo meio transparente deixa ver uma camada através da outra |
| Ponto de composição como rótulo opaco | O consumidor precisa separar corpo e luz em profundidades; o Studio não pode conhecer engines | O significado é combinado fora do arquivo |
| Keyframes como função pura do passo | Seek, repetição e exportação exatos, sem estado | O valor é recalculado a cada quadro |
| Bézier resolvida por bisseção fixa | Mesmo número em qualquer motor; √x e outras curvas são exatas | 40 iterações por trilha com curva |
| Formas viram triângulos no núcleo | Preview, exportação e consumidores usam a mesma geometria | O consumidor cuida da suavização das bordas |
| Formas consecutivas com a mesma mistura e o mesmo ponto em uma só malha | Menos draw calls **sem reordenar** nada | Alternar misturas camada a camada custa um draw call por camada |
| MSAA só em projetos com formas | Bordas limpas, sem mudar os pixels dos projetos antigos | Memória a mais nesses projetos |
| Material do rastro como opção; o antigo intocado | Os projetos existentes não podem mudar | Dois caminhos de desenho |
| Faixas sobre a mesma trajetória | Corpo e núcleo luminosos sem criar partículas nem sorteios | Limite próprio de fitas |
| Limite de geometria no pior caso da animação | Um projeto válido nunca cresce além do teto durante a reprodução | Recusa alguns projetos que caberiam com raios pequenos |
| Exportar na versão 1 quando não há perda | Consumidores atuais seguem funcionando | Duas versões para manter |
| Versão 1 impossível bloqueia e explica | Sem downgrade silencioso | — |
| Testar com o código original de `a69cd16`, extraído do Git | Prova a compatibilidade com o que o consumidor de fato copiou, e não com a nossa leitura dele | O teste exige histórico completo do Git |
| Identidade da publicação lembrada no navegador, fora do projeto | Evita digitar a cada vez sem duplicar a identidade nas cópias do arquivo | Não acompanha o usuário em outro computador; é só sugestão |

## Alternativas descartadas

- **Árvore aninhada no JSON:** mudaria a ordem de desenho e todos os comandos existentes.
- **Grupo com framebuffer:** a mistura aditiva dentro do grupo deixaria de somar com o fundo.
- **Curvas resolvidas por Newton:** o número de iterações, e o resultado, dependeriam do motor.
- **Campos opcionais na versão 1:** quem já a lê recusa o que não conhece, por contrato.
- **Reordenar camadas para desenhar mais rápido:** mudaria a imagem.
- **Repetidor radial:** as cópias já podem ser feitas com grupos; fica no backlog.
