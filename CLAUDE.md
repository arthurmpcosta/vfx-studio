# VFX Studio — instruções permanentes para Claude Code

## Missão e autoridade

- Produto independente de autoria de VFX 2D. O Diretor aprova; Claude Code é o executor principal.
- Leia `docs/01-especificacao.md`, `docs/02-ui-ux.md`, `docs/03-criterios-aceitacao.md`, `docs/model/schema-v3.md`, `docs/formats/`, `docs/interop.md`, `docs/testing.md`, os ADRs em `docs/adr/` e o checkpoint vigente.
- V0.1A, V0.1B, V0.1C e V0.2A homologadas (VFX-STUDIO-CP-001 a CP-004). O P01.A (contrato v1) está na branch `feat/vfx-int-p01a-contract` e não foi incorporado à `main`. Escopo ativo exclusivo: VFX-ACC-001 / V0.3, autoria avançada (materiais de rastro, keyframes, formas, grupos, experiência de autoria e contrato v2), na branch `feat/v0.3-advanced-authoring`, até o VFX-STUDIO-CP-005. V0.2B, adaptadores para engines e os itens de `docs/backlog.md` são planejamento, não autorização para antecipar implementação.

## Regras de trabalho

1. Pre-flight: confirme raiz e diretório independente, Git, Node/npm, navegador/WebGL, porta livre e estado do scaffold. Se houver arquivos existentes, preserve trabalho alheio. Inicialize Git local se ausente. Não configure remoto sem autorização. Verifique versões compatíveis e licenças; ajuste as faixas candidatas com justificativa e gere lockfile.
2. TypeScript estrito. Core/model não importam React, PixiJS, APIs DOM ou módulos de jogo. Renderer consome snapshots; UI opera por comandos; estado de simulação não causa render React por partícula. Persistência serializa dados, não objetos GPU. Código simples, fronteiras explícitas, sem abstrações prematuras.
3. Projetos inválidos devem ser rejeitados atomicamente. Sem execução de código vindo de arquivos. Valores finitos, limites explícitos, IDs estáveis, PRNG isolado, unidades documentadas. Assets de teste originais; sem copiar assets de jogos.
4. Edição não destrutiva, undo/redo, dirty e foco/scroll estáveis; preview real, não mockup. Não mascarar falhas com dados de demonstração inventados. Recursos gráficos e listeners liberados no ciclo de vida.
5. Testes proporcionais e reproduzíveis. Não marcar verificação como aprovada se não executada. Registre comandos, resultados, ambiente, limitações e capturas reais. Se WebGL/browser não funcionar, documente bloqueio e alternativa; não declare validação concluída.
6. Sem escrita concorrente de agentes. Não mobilize outros repositórios ou agentes sem necessidade.
7. Repositório público: https://github.com/arthurmpcosta/vfx-studio. Commits pequenos após testes; push comum só na branch de desenvolvimento autorizada. Sem merge em `main`, release, force push ou outra publicação sem autorização. Antes de cada push, confira que não há dados privados, caminhos locais, links internos ou recursos de terceiros. Não alterar outros projetos.
8. Contratos com consumidores: `interop/` na raiz é a **v1, congelada** no commit `a69cd16`; nunca a regere nem edite. A v2 fica em `interop/v2/`: não a altere sem coordenação e, depois de uma mudança autorizada, rode `npm run interop`. Receitas e publicações v1 continuam saindo e sendo lidas com o mesmo significado.
9. Pare na entrega do relatório da missão. Registre somente fatos verificados. Aguarde a decisão humana; não avance automaticamente.

## Comandos

`npm install` inicialmente (gera lockfile); depois `npm ci`, `npm run dev`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:e2e`, `npm run validate`. Ajuste scripts/configurações quando necessário e registre. Não assuma que os testes do scaffold são evidência da funcionalidade final.

## Testes de navegador (OP-BROWSER-01)

O Diretor usa o computador durante o trabalho. Metodologia completa em `docs/testing.md`.

- Headless é o padrão: `npm run test:e2e` e `npm run evidence`. Isso vale também para scripts temporários de diagnóstico (`launch()` sem `headless: false`).
- Abrir janelas (`npm run test:e2e:headed`, `npm run measure`) só quando a depuração, a homologação ou a medição exigir; avise antes, com a duração prevista, e não repita sem motivo.
- Mantenha no máximo 2 navegadores simultâneos.
- Use apenas perfis temporários do Playwright; nunca o perfil ou a sessão pessoal (`launchPersistentContext` sobre perfil do usuário, `connectOverCDP`).
- A porta 5176 é do Diretor (`npm run dev`); os testes usam a 5177 e a 4176. Não encerre um servidor que você não iniciou.
- Encerre somente processos iniciados pelos testes, por PID e após conferir a linha de comando. Nunca por nome (`taskkill /IM chrome.exe`, `Stop-Process -Name msedge`).
- WebGL por software (SwiftShader) não valida o preview; não contorne essa falha.
